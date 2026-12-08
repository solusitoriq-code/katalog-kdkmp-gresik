-- =============================================================================
-- 0021_simplify_po_and_reports.sql
-- Penyederhanaan Operasional sesuai Realcase KDKMP:
-- 1. Catatan PO Sederhana (tanpa HPP/hutang/parsial/retur):
--    - Hanya catat tanggal PO, supplier (PO dari siapa), item (product_id) & jumlah
--    - 2 Status: 'draft' (Menunggu POS Asli) -> 'received' (Disetujui POS Asli / Stok Masuk)
--    - RPC atomik create_po_note & approve_po_note untuk menambah stock_qty produk
--      tanpa mengubah cost_price (HPP)
-- 2. Pembaruan RPC get_operational_report:
--    - Hanya 2 bagian: 'sales' (transaksi aplikasi non-POS kasir) & 'inventory'
--    - 'inventory' dilengkapi daftar manual_adjustments (catatan stok manual POS asli/koreksi)
-- =============================================================================

-- 1. RPC CREATE_PO_NOTE
-- Membuat Catatan PO baru (Menunggu POS Asli = 'draft', atau langsung Disetujui = 'received' + tambah stok)
CREATE OR REPLACE FUNCTION public.create_po_note(
  p_village_id UUID,
  p_supplier_id UUID DEFAULT NULL,
  p_purchase_date DATE DEFAULT NULL,
  p_items JSONB DEFAULT '[]'::jsonb,
  p_note TEXT DEFAULT NULL,
  p_approve BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_effective_date DATE := COALESCE(p_purchase_date, (now() AT TIME ZONE 'Asia/Jakarta')::date);
  v_clean_note TEXT := NULLIF(trim(COALESCE(p_note, '')), '');
  v_approve BOOLEAN := COALESCE(p_approve, false);
  v_po_id UUID;
  v_po_number TEXT;
  v_req JSONB;
  v_product_id UUID;
  v_qty INTEGER;
  v_product public.products%ROWTYPE;
  v_old_qty INTEGER;
  v_new_qty INTEGER;
  v_move_note TEXT;
  v_seen UUID[] := ARRAY[]::UUID[];
BEGIN
  IF p_village_id IS NULL OR v_uid IS NULL OR NOT public.is_village_admin(p_village_id) THEN
    RAISE EXCEPTION 'Akses ditolak.' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.villages WHERE id = p_village_id) THEN
    RAISE EXCEPTION 'KDKMP tidak ditemukan.' USING ERRCODE = 'P0002';
  END IF;

  IF p_supplier_id IS NOT NULL THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.suppliers
      WHERE id = p_supplier_id AND village_id = p_village_id
    ) THEN
      RAISE EXCEPTION 'Supplier tidak valid untuk KDKMP ini.' USING ERRCODE = '22023';
    END IF;
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Daftar produk Catatan PO tidak boleh kosong.' USING ERRCODE = '22023';
  END IF;

  PERFORM set_config('app.via_po_rpc', '1', true);

  v_po_number := public.generate_po_number(v_effective_date);

  INSERT INTO public.purchase_orders (
    po_number,
    village_id,
    supplier_id,
    purchase_date,
    status,
    payment_status,
    due_date,
    total_amount,
    paid_amount,
    note,
    created_by,
    ordered_at,
    received_at
  ) VALUES (
    v_po_number,
    p_village_id,
    p_supplier_id,
    v_effective_date,
    CASE WHEN v_approve THEN 'received' ELSE 'draft' END,
    CASE WHEN v_approve THEN 'paid' ELSE 'unpaid' END,
    v_effective_date,
    0,
    0,
    v_clean_note,
    v_uid,
    CASE WHEN v_approve THEN now() ELSE NULL END,
    CASE WHEN v_approve THEN now() ELSE NULL END
  )
  RETURNING id INTO v_po_id;

  FOR v_req IN
    SELECT value
    FROM jsonb_array_elements(p_items)
    ORDER BY COALESCE(NULLIF(trim(COALESCE(value->>'product_id', '')), ''), '') ASC
  LOOP
    v_product_id := NULLIF(trim(COALESCE(v_req->>'product_id', '')), '')::UUID;
    v_qty := COALESCE(
      NULLIF(v_req->>'qty', '')::INTEGER,
      NULLIF(v_req->>'qty_ordered', '')::INTEGER,
      0
    );

    IF v_product_id IS NULL THEN
      RAISE EXCEPTION 'Produk wajib dipilih.' USING ERRCODE = '22023';
    END IF;

    IF v_product_id = ANY(v_seen) THEN
      RAISE EXCEPTION 'Setiap produk hanya dapat muncul satu baris dalam Catatan PO.' USING ERRCODE = '22023';
    END IF;
    v_seen := array_append(v_seen, v_product_id);

    IF v_qty <= 0 THEN
      RAISE EXCEPTION 'Jumlah produk pada Catatan PO harus lebih dari 0.' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_product
    FROM public.products
    WHERE id = v_product_id AND village_id = p_village_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Produk tidak valid untuk KDKMP ini.' USING ERRCODE = '22023';
    END IF;

    INSERT INTO public.purchase_order_items (
      po_id,
      product_id,
      qty_ordered,
      qty_received,
      qty_returned,
      unit_cost,
      subtotal
    ) VALUES (
      v_po_id,
      v_product.id,
      v_qty,
      CASE WHEN v_approve THEN v_qty ELSE 0 END,
      0,
      0,
      0
    );

    IF v_approve THEN
      v_old_qty := GREATEST(0, COALESCE(v_product.stock_qty, 0));
      v_new_qty := v_old_qty + v_qty;

      UPDATE public.products
      SET stock_qty = v_new_qty
      WHERE id = v_product.id;

      v_move_note := COALESCE(
        v_clean_note,
        'Disetujui POS Asli · ' || v_po_number || ' (' || to_char(v_effective_date, 'DD/MM/YYYY') || ')'
      );

      INSERT INTO public.stock_movements (
        village_id,
        product_id,
        movement_type,
        qty_before,
        qty_delta,
        qty_after,
        unit_cost,
        ref_table,
        ref_id,
        note,
        created_by
      ) VALUES (
        p_village_id,
        v_product.id,
        'po_receive',
        v_old_qty,
        v_qty,
        v_new_qty,
        COALESCE(v_product.cost_price, 0),
        'purchase_orders',
        v_po_id,
        v_move_note,
        v_uid
      );
    END IF;
  END LOOP;

  RETURN public._build_purchase_order_json(v_po_id);
END;
$$;

-- 2. RPC APPROVE_PO_NOTE
-- Menyetujui Catatan PO yang masih berstatus Menunggu POS Asli ('draft'/'ordered'/'partial'),
-- menambahkan sisa qty ke products.stock_qty, mencatat stock_movements ('po_receive'), dan mengunci ke 'received'.
CREATE OR REPLACE FUNCTION public.approve_po_note(
  p_po_id UUID,
  p_note TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_po public.purchase_orders%ROWTYPE;
  v_clean_note TEXT := NULLIF(trim(COALESCE(p_note, '')), '');
  v_poi RECORD;
  v_remaining INTEGER;
  v_old_qty INTEGER;
  v_new_qty INTEGER;
  v_move_note TEXT;
BEGIN
  IF p_po_id IS NULL THEN
    RAISE EXCEPTION 'ID Catatan PO wajib diisi.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_po
  FROM public.purchase_orders
  WHERE id = p_po_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Catatan PO tidak ditemukan.' USING ERRCODE = 'P0002';
  END IF;

  IF v_uid IS NULL OR NOT public.is_village_admin(v_po.village_id) THEN
    RAISE EXCEPTION 'Akses ditolak.' USING ERRCODE = '42501';
  END IF;

  IF v_po.status NOT IN ('draft', 'ordered', 'partial') THEN
    RAISE EXCEPTION 'Catatan PO berstatus % tidak dapat disetujui lagi.', v_po.status USING ERRCODE = '22023';
  END IF;

  PERFORM set_config('app.via_po_rpc', '1', true);

  FOR v_poi IN
    SELECT
      poi.id AS poi_id,
      poi.product_id,
      poi.qty_ordered,
      poi.qty_received,
      p.stock_qty,
      p.cost_price
    FROM public.purchase_order_items poi
    JOIN public.products p ON p.id = poi.product_id
    WHERE poi.po_id = v_po.id
    ORDER BY poi.product_id ASC
    FOR UPDATE
  LOOP
    v_remaining := GREATEST(0, COALESCE(v_poi.qty_ordered, 0) - COALESCE(v_poi.qty_received, 0));

    IF v_remaining > 0 THEN
      v_old_qty := GREATEST(0, COALESCE(v_poi.stock_qty, 0));
      v_new_qty := v_old_qty + v_remaining;

      UPDATE public.products
      SET stock_qty = v_new_qty
      WHERE id = v_poi.product_id;

      UPDATE public.purchase_order_items
      SET qty_received = v_poi.qty_ordered
      WHERE id = v_poi.poi_id;

      v_move_note := COALESCE(
        v_clean_note,
        'Disetujui POS Asli · ' || v_po.po_number || ' (' || to_char(v_po.purchase_date, 'DD/MM/YYYY') || ')'
      );

      INSERT INTO public.stock_movements (
        village_id,
        product_id,
        movement_type,
        qty_before,
        qty_delta,
        qty_after,
        unit_cost,
        ref_table,
        ref_id,
        note,
        created_by
      ) VALUES (
        v_po.village_id,
        v_poi.product_id,
        'po_receive',
        v_old_qty,
        v_remaining,
        v_new_qty,
        COALESCE(v_poi.cost_price, 0),
        'purchase_orders',
        v_po.id,
        v_move_note,
        v_uid
      );
    END IF;
  END LOOP;

  UPDATE public.purchase_orders
  SET
    status = 'received',
    ordered_at = COALESCE(ordered_at, now()),
    received_at = COALESCE(received_at, now()),
    note = CASE
      WHEN v_clean_note IS NULL THEN note
      WHEN NULLIF(trim(COALESCE(note, '')), '') IS NULL THEN v_clean_note
      ELSE note || E'\n' || v_clean_note
    END
  WHERE id = v_po.id;

  RETURN public._build_purchase_order_json(v_po.id);
END;
$$;

REVOKE ALL ON FUNCTION public.create_po_note(UUID, UUID, DATE, JSONB, TEXT, BOOLEAN) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_po_note(UUID, UUID, DATE, JSONB, TEXT, BOOLEAN) TO authenticated;

REVOKE ALL ON FUNCTION public.approve_po_note(UUID, TEXT) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.approve_po_note(UUID, TEXT) TO authenticated;

-- 3. PEMBARUAN RPC GET_OPERATIONAL_REPORT
-- Hanya mendukung 'sales' (transaksi aplikasi saja, non-POS kasir) dan 'inventory' (+ manual_adjustments)
CREATE OR REPLACE FUNCTION public.get_operational_report(
  p_village UUID DEFAULT NULL,
  p_from DATE DEFAULT NULL,
  p_to DATE DEFAULT NULL,
  p_section TEXT DEFAULT 'sales'
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public, auth
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_is_super BOOLEAN := false;
  v_today DATE := (now() AT TIME ZONE 'Asia/Jakarta')::date;
  v_to DATE;
  v_from DATE;
  v_start_ts TIMESTAMPTZ;
  v_end_ts TIMESTAMPTZ;
  v_section TEXT := lower(trim(COALESCE(p_section, 'sales')));

  v_sales_summary JSONB := '{}'::jsonb;
  v_by_payment_method JSONB := '[]'::jsonb;
  v_by_delivery_method JSONB := '[]'::jsonb;
  v_daily JSONB := '[]'::jsonb;

  v_inventory_summary JSONB := '{}'::jsonb;
  v_low_stock_products JSONB := '[]'::jsonb;
  v_movements_summary JSONB := '[]'::jsonb;
  v_manual_adjustments JSONB := '[]'::jsonb;

  v_by_village JSONB := '[]'::jsonb;
  v_by_subdistrict JSONB := '[]'::jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Akses ditolak.' USING ERRCODE = '42501';
  END IF;

  v_is_super := public.is_super_admin();

  IF p_village IS NOT NULL THEN
    IF NOT (v_is_super OR public.is_village_admin(p_village)) THEN
      RAISE EXCEPTION 'Akses ditolak.' USING ERRCODE = '42501';
    END IF;
  ELSE
    IF NOT v_is_super THEN
      RAISE EXCEPTION 'Akses ditolak. Rekap seluruh koperasi hanya untuk super admin.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  IF v_section NOT IN ('sales', 'inventory') THEN
    RAISE EXCEPTION 'Jenis laporan tidak valid: %', p_section USING ERRCODE = '22023';
  END IF;

  v_to := COALESCE(p_to, v_today);
  v_from := COALESCE(p_from, v_to - 6);

  IF v_from > v_to THEN
    RAISE EXCEPTION 'Tanggal awal tidak boleh melebihi tanggal akhir.' USING ERRCODE = '22023';
  END IF;

  IF (v_to - v_from) > 366 THEN
    RAISE EXCEPTION 'Rentang laporan maksimal 366 hari.' USING ERRCODE = '22023';
  END IF;

  v_start_ts := (v_from::timestamp AT TIME ZONE 'Asia/Jakarta');
  v_end_ts := ((v_to + 1)::timestamp AT TIME ZONE 'Asia/Jakarta');

  -- ===========================================================================
  -- 1. SECTION: SALES (Transaksi Aplikasi Saja: channel <> 'pos')
  -- ===========================================================================
  IF v_section = 'sales' THEN
    SELECT jsonb_build_object(
      'order_count', COUNT(*)::bigint,
      'items_count', COALESCE(SUM(o.items_count), 0)::bigint,
      'subtotal_sales', COALESCE(SUM(
        CASE
          WHEN COALESCE(o.subtotal, 0) > 0 THEN o.subtotal
          ELSE GREATEST(0, o.total - COALESCE(o.delivery_fee, 0) + COALESCE(o.discount_amount, 0))
        END
      ), 0)::bigint,
      'discount_total', COALESCE(SUM(COALESCE(o.discount_amount, 0)), 0)::bigint,
      'delivery_fee_total', COALESCE(SUM(COALESCE(o.delivery_fee, 0)), 0)::bigint,
      'product_sales', COALESCE(SUM(GREATEST(0, o.total - COALESCE(o.delivery_fee, 0))), 0)::bigint,
      'net_sales', COALESCE(SUM(GREATEST(0, o.total)), 0)::bigint,
      'average_order_value', CASE
        WHEN COUNT(*) > 0 THEN ROUND(SUM(GREATEST(0, o.total))::numeric / COUNT(*))::bigint
        ELSE 0::bigint
      END
    )
    INTO v_sales_summary
    FROM public.orders o
    WHERE o.status = 'completed'
      AND COALESCE(NULLIF(trim(o.channel), ''), 'catalog_wa') <> 'pos'
      AND (p_village IS NULL OR o.village_id = p_village)
      AND o.created_at >= v_start_ts
      AND o.created_at < v_end_ts;

    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'payment_method', pm.payment_method,
          'order_count', pm.order_count,
          'net_sales', pm.net_sales
        )
        ORDER BY pm.net_sales DESC, pm.order_count DESC, pm.payment_method ASC
      ),
      '[]'::jsonb
    )
    INTO v_by_payment_method
    FROM (
      SELECT
        COALESCE(NULLIF(trim(o.payment_method), ''), 'Lainnya') AS payment_method,
        COUNT(*)::bigint AS order_count,
        COALESCE(SUM(GREATEST(0, o.total)), 0)::bigint AS net_sales
      FROM public.orders o
      WHERE o.status = 'completed'
        AND COALESCE(NULLIF(trim(o.channel), ''), 'catalog_wa') <> 'pos'
        AND (p_village IS NULL OR o.village_id = p_village)
        AND o.created_at >= v_start_ts
        AND o.created_at < v_end_ts
      GROUP BY 1
    ) pm;

    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'delivery_method', dm.delivery_method,
          'order_count', dm.order_count,
          'net_sales', dm.net_sales
        )
        ORDER BY dm.net_sales DESC, dm.order_count DESC, dm.delivery_method ASC
      ),
      '[]'::jsonb
    )
    INTO v_by_delivery_method
    FROM (
      SELECT
        COALESCE(NULLIF(trim(o.delivery_method), ''), 'Lainnya') AS delivery_method,
        COUNT(*)::bigint AS order_count,
        COALESCE(SUM(GREATEST(0, o.total)), 0)::bigint AS net_sales
      FROM public.orders o
      WHERE o.status = 'completed'
        AND COALESCE(NULLIF(trim(o.channel), ''), 'catalog_wa') <> 'pos'
        AND (p_village IS NULL OR o.village_id = p_village)
        AND o.created_at >= v_start_ts
        AND o.created_at < v_end_ts
      GROUP BY 1
    ) dm;

    WITH day_series AS (
      SELECT gs::date AS day_date
      FROM generate_series(v_from::timestamp, v_to::timestamp, '1 day'::interval) AS gs
    ),
    daily_agg AS (
      SELECT
        (o.created_at AT TIME ZONE 'Asia/Jakarta')::date AS order_date,
        COUNT(*)::bigint AS order_count,
        COALESCE(SUM(GREATEST(0, o.total)), 0)::bigint AS net_sales
      FROM public.orders o
      WHERE o.status = 'completed'
        AND COALESCE(NULLIF(trim(o.channel), ''), 'catalog_wa') <> 'pos'
        AND (p_village IS NULL OR o.village_id = p_village)
        AND o.created_at >= v_start_ts
        AND o.created_at < v_end_ts
      GROUP BY 1
    )
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'date', to_char(ds.day_date, 'YYYY-MM-DD'),
          'day_label', to_char(ds.day_date, 'DD/MM'),
          'order_count', COALESCE(da.order_count, 0),
          'net_sales', COALESCE(da.net_sales, 0)
        )
        ORDER BY ds.day_date ASC
      ),
      '[]'::jsonb
    )
    INTO v_daily
    FROM day_series ds
    LEFT JOIN daily_agg da ON da.order_date = ds.day_date;

    IF p_village IS NULL THEN
      WITH village_sales AS (
        SELECT
          o.village_id,
          COUNT(*)::bigint AS order_count,
          COALESCE(SUM(GREATEST(0, o.total)), 0)::bigint AS net_sales,
          COALESCE(SUM(GREATEST(0, o.total - COALESCE(o.delivery_fee, 0))), 0)::bigint AS product_sales,
          COALESCE(SUM(COALESCE(o.discount_amount, 0)), 0)::bigint AS discount_total,
          COALESCE(SUM(COALESCE(o.delivery_fee, 0)), 0)::bigint AS delivery_fee_total
        FROM public.orders o
        WHERE o.status = 'completed'
          AND COALESCE(NULLIF(trim(o.channel), ''), 'catalog_wa') <> 'pos'
          AND o.created_at >= v_start_ts
          AND o.created_at < v_end_ts
        GROUP BY o.village_id
      )
      SELECT COALESCE(
        jsonb_agg(
          jsonb_build_object(
            'village_id', v.id,
            'village_name', COALESCE(NULLIF(trim(v.business_name), ''), 'KDKMP ' || initcap(v.type) || ' ' || v.name),
            'subdistrict_name', s.name,
            'order_count', COALESCE(vs.order_count, 0),
            'net_sales', COALESCE(vs.net_sales, 0),
            'product_sales', COALESCE(vs.product_sales, 0),
            'discount_total', COALESCE(vs.discount_total, 0),
            'delivery_fee_total', COALESCE(vs.delivery_fee_total, 0)
          )
          ORDER BY COALESCE(vs.net_sales, 0) DESC, COALESCE(vs.order_count, 0) DESC, v.name ASC
        ),
        '[]'::jsonb
      )
      INTO v_by_village
      FROM public.villages v
      JOIN public.subdistricts s ON s.id = v.subdistrict_id
      LEFT JOIN village_sales vs ON vs.village_id = v.id
      WHERE (v.is_active = true AND s.is_active = true) OR COALESCE(vs.order_count, 0) > 0;

      WITH subdistrict_sales AS (
        SELECT
          v.subdistrict_id,
          COUNT(*)::bigint AS order_count,
          COALESCE(SUM(GREATEST(0, o.total)), 0)::bigint AS net_sales,
          COALESCE(SUM(GREATEST(0, o.total - COALESCE(o.delivery_fee, 0))), 0)::bigint AS product_sales
        FROM public.orders o
        JOIN public.villages v ON v.id = o.village_id
        WHERE o.status = 'completed'
          AND COALESCE(NULLIF(trim(o.channel), ''), 'catalog_wa') <> 'pos'
          AND o.created_at >= v_start_ts
          AND o.created_at < v_end_ts
        GROUP BY v.subdistrict_id
      )
      SELECT COALESCE(
        jsonb_agg(
          jsonb_build_object(
            'subdistrict_id', s.id,
            'subdistrict_name', s.name,
            'order_count', COALESCE(ss.order_count, 0),
            'net_sales', COALESCE(ss.net_sales, 0),
            'product_sales', COALESCE(ss.product_sales, 0)
          )
          ORDER BY COALESCE(ss.net_sales, 0) DESC, COALESCE(ss.order_count, 0) DESC, s.name ASC
        ),
        '[]'::jsonb
      )
      INTO v_by_subdistrict
      FROM public.subdistricts s
      LEFT JOIN subdistrict_sales ss ON ss.subdistrict_id = s.id
      WHERE s.is_active = true OR COALESCE(ss.order_count, 0) > 0;
    END IF;

    RETURN jsonb_build_object(
      'section', v_section,
      'from_date', to_char(v_from, 'YYYY-MM-DD'),
      'to_date', to_char(v_to, 'YYYY-MM-DD'),
      'village_id', p_village,
      'summary', v_sales_summary,
      'by_payment_method', v_by_payment_method,
      'by_delivery_method', v_by_delivery_method,
      'daily', v_daily,
      'by_village', v_by_village,
      'by_subdistrict', v_by_subdistrict
    );
  END IF;

  -- ===========================================================================
  -- 2. SECTION: INVENTORY (Stok Menipis, Mutasi & Catatan Edit Stok Manual)
  -- ===========================================================================
  SELECT jsonb_build_object(
    'total_sku', COUNT(*)::bigint,
    'tracked_sku', COUNT(*) FILTER (WHERE p.track_stock = true)::bigint,
    'total_units', COALESCE(SUM(GREATEST(0, p.stock_qty)), 0)::bigint,
    'low_stock_count', COUNT(*) FILTER (WHERE p.track_stock = true AND p.stock_qty <= p.min_stock)::bigint,
    'out_of_stock_count', COUNT(*) FILTER (WHERE p.stock_status = 'habis' OR (p.track_stock = true AND p.stock_qty <= 0))::bigint
  )
  INTO v_inventory_summary
  FROM public.products p
  WHERE (p_village IS NULL OR p.village_id = p_village);

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'product_id', ls.product_id,
        'name', ls.name,
        'category_name', ls.category_name,
        'unit', ls.unit,
        'stock_qty', ls.stock_qty,
        'min_stock', ls.min_stock,
        'price', ls.price,
        'stock_status', ls.stock_status,
        'village_id', ls.village_id,
        'kdkmp_name', ls.kdkmp_name
      )
    ),
    '[]'::jsonb
  )
  INTO v_low_stock_products
  FROM (
    SELECT
      p.id AS product_id,
      p.name,
      c.name AS category_name,
      p.unit,
      p.stock_qty,
      p.min_stock,
      p.price,
      p.stock_status,
      p.village_id,
      COALESCE(NULLIF(trim(v.business_name), ''), 'KDKMP ' || initcap(v.type) || ' ' || v.name) AS kdkmp_name
    FROM public.products p
    JOIN public.villages v ON v.id = p.village_id
    LEFT JOIN public.categories c ON c.id = p.category_id
    WHERE (p_village IS NULL OR p.village_id = p_village)
      AND p.track_stock = true
      AND p.stock_qty <= p.min_stock
    ORDER BY (p.stock_qty - p.min_stock) ASC, p.stock_qty ASC, p.name ASC
    LIMIT 200
  ) ls;

  WITH mv_types(movement_type, label, sort_idx, core) AS (
    VALUES
      ('sale_pos'::text, 'Penjualan Aplikasi'::text, 1, true),
      ('sale_cancel'::text, 'Batal Transaksi'::text, 2, true),
      ('po_receive'::text, 'Catatan PO (POS Asli)'::text, 3, true),
      ('manual_adjust'::text, 'Edit Manual Stok (POS/Koreksi)'::text, 4, true),
      ('po_return'::text, 'Retur Supplier'::text, 5, false),
      ('opname'::text, 'Stock Opname'::text, 6, false)
  ),
  mv_agg AS (
    SELECT
      sm.movement_type,
      COUNT(*)::bigint AS movement_count,
      COALESCE(SUM(CASE WHEN sm.qty_delta > 0 THEN sm.qty_delta ELSE 0 END), 0)::bigint AS total_in,
      COALESCE(SUM(CASE WHEN sm.qty_delta < 0 THEN -sm.qty_delta ELSE 0 END), 0)::bigint AS total_out,
      COALESCE(SUM(sm.qty_delta), 0)::bigint AS net_qty
    FROM public.stock_movements sm
    WHERE (p_village IS NULL OR sm.village_id = p_village)
      AND sm.created_at >= v_start_ts
      AND sm.created_at < v_end_ts
    GROUP BY sm.movement_type
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'movement_type', mt.movement_type,
        'label', mt.label,
        'movement_count', COALESCE(ma.movement_count, 0),
        'total_in', COALESCE(ma.total_in, 0),
        'total_out', COALESCE(ma.total_out, 0),
        'net_qty', COALESCE(ma.net_qty, 0)
      )
      ORDER BY mt.sort_idx ASC
    ),
    '[]'::jsonb
  )
  INTO v_movements_summary
  FROM mv_types mt
  LEFT JOIN mv_agg ma ON ma.movement_type = mt.movement_type
  WHERE mt.core = true OR COALESCE(ma.movement_count, 0) > 0;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', ma.id,
        'product_id', ma.product_id,
        'product_name', ma.product_name,
        'unit', ma.unit,
        'village_id', ma.village_id,
        'kdkmp_name', ma.kdkmp_name,
        'qty_before', ma.qty_before,
        'qty_delta', ma.qty_delta,
        'qty_after', ma.qty_after,
        'note', ma.note,
        'created_at', ma.created_at
      )
    ),
    '[]'::jsonb
  )
  INTO v_manual_adjustments
  FROM (
    SELECT
      sm.id,
      sm.product_id,
      COALESCE(p.name, 'Produk') AS product_name,
      COALESCE(p.unit, 'pcs') AS unit,
      sm.village_id,
      COALESCE(NULLIF(trim(v.business_name), ''), 'KDKMP ' || initcap(v.type) || ' ' || v.name) AS kdkmp_name,
      sm.qty_before,
      sm.qty_delta,
      sm.qty_after,
      sm.note,
      sm.created_at
    FROM public.stock_movements sm
    LEFT JOIN public.products p ON p.id = sm.product_id
    JOIN public.villages v ON v.id = sm.village_id
    WHERE sm.movement_type = 'manual_adjust'
      AND (p_village IS NULL OR sm.village_id = p_village)
      AND sm.created_at >= v_start_ts
      AND sm.created_at < v_end_ts
    ORDER BY sm.created_at DESC
    LIMIT 100
  ) ma;

  IF p_village IS NULL THEN
    WITH village_inv AS (
      SELECT
        p.village_id,
        COUNT(*)::bigint AS total_sku,
        COALESCE(SUM(GREATEST(0, p.stock_qty)), 0)::bigint AS total_units,
        COUNT(*) FILTER (WHERE p.track_stock = true AND p.stock_qty <= p.min_stock)::bigint AS low_stock_count
      FROM public.products p
      GROUP BY p.village_id
    )
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'village_id', v.id,
          'village_name', COALESCE(NULLIF(trim(v.business_name), ''), 'KDKMP ' || initcap(v.type) || ' ' || v.name),
          'subdistrict_name', s.name,
          'total_sku', COALESCE(vi.total_sku, 0),
          'total_units', COALESCE(vi.total_units, 0),
          'low_stock_count', COALESCE(vi.low_stock_count, 0)
        )
        ORDER BY COALESCE(vi.low_stock_count, 0) DESC, COALESCE(vi.total_units, 0) DESC, v.name ASC
      ),
      '[]'::jsonb
    )
    INTO v_by_village
    FROM public.villages v
    JOIN public.subdistricts s ON s.id = v.subdistrict_id
    LEFT JOIN village_inv vi ON vi.village_id = v.id
    WHERE (v.is_active = true AND s.is_active = true) OR COALESCE(vi.total_sku, 0) > 0;

    WITH subdistrict_inv AS (
      SELECT
        v.subdistrict_id,
        COUNT(p.id)::bigint AS total_sku,
        COALESCE(SUM(GREATEST(0, p.stock_qty)), 0)::bigint AS total_units,
        COUNT(p.id) FILTER (WHERE p.track_stock = true AND p.stock_qty <= p.min_stock)::bigint AS low_stock_count
      FROM public.products p
      JOIN public.villages v ON v.id = p.village_id
      GROUP BY v.subdistrict_id
    )
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'subdistrict_id', s.id,
          'subdistrict_name', s.name,
          'total_sku', COALESCE(si.total_sku, 0),
          'total_units', COALESCE(si.total_units, 0),
          'low_stock_count', COALESCE(si.low_stock_count, 0)
        )
        ORDER BY COALESCE(si.low_stock_count, 0) DESC, COALESCE(si.total_units, 0) DESC, s.name ASC
      ),
      '[]'::jsonb
    )
    INTO v_by_subdistrict
    FROM public.subdistricts s
    LEFT JOIN subdistrict_inv si ON si.subdistrict_id = s.id
    WHERE s.is_active = true OR COALESCE(si.total_sku, 0) > 0;
  END IF;

  RETURN jsonb_build_object(
    'section', v_section,
    'from_date', to_char(v_from, 'YYYY-MM-DD'),
    'to_date', to_char(v_to, 'YYYY-MM-DD'),
    'village_id', p_village,
    'summary', v_inventory_summary,
    'low_stock_products', v_low_stock_products,
    'movements_summary', v_movements_summary,
    'manual_adjustments', v_manual_adjustments,
    'by_village', v_by_village,
    'by_subdistrict', v_by_subdistrict
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_operational_report(UUID, DATE, DATE, TEXT) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_operational_report(UUID, DATE, DATE, TEXT) TO authenticated;
