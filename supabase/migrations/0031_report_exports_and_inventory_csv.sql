-- =============================================================================
-- 0031_report_exports_and_inventory_csv.sql
-- Ekspor CSV Laporan Operasional (Penjualan per Transaksi/Item/Produk & Persediaan)
-- 1. get_sales_export_data:
--    - Mengambil transaksi berstatus 'completed' (non-POS) dalam rentang tanggal WIB
--    - Dipanggil on-demand saat unduh CSV agar muat awal /admin/laporan tetap hemat egress
--    - Mengembalikan transactions + peta product_categories untuk produk terkait
-- 2. get_inventory_export_data:
--    - Mengambil dataset persediaan utuh tanpa batas LIMIT 100/200 saat ekspor CSV:
--      'all_products' | 'low_stock' | 'stock_movements' | 'manual_adjustments'
--    - Tanpa cost_price / unit_cost
-- =============================================================================

CREATE INDEX IF NOT EXISTS idx_stock_movements_created_type
  ON public.stock_movements(created_at DESC, movement_type);

-- 1. RPC GET_SALES_EXPORT_DATA
CREATE OR REPLACE FUNCTION public.get_sales_export_data(
  p_village UUID DEFAULT NULL,
  p_from DATE DEFAULT NULL,
  p_to DATE DEFAULT NULL,
  p_channel TEXT DEFAULT 'all'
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
  v_channel TEXT := lower(COALESCE(NULLIF(trim(p_channel), ''), 'all'));
  v_transactions JSONB := '[]'::jsonb;
  v_product_categories JSONB := '{}'::jsonb;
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
      RAISE EXCEPTION 'Akses ditolak. Ekspor seluruh koperasi hanya untuk super admin.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  IF v_channel NOT IN ('all', 'catalog_wa', 'kopdes') THEN
    RAISE EXCEPTION 'Filter sumber transaksi tidak valid: %', p_channel USING ERRCODE = '22023';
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

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', o.id,
        'order_number', o.order_number,
        'village_id', o.village_id,
        'kdkmp_name', COALESCE(NULLIF(trim(v.business_name), ''), 'KDKMP ' || initcap(v.type) || ' ' || v.name),
        'subdistrict_name', s.name,
        'channel', COALESCE(NULLIF(trim(o.channel), ''), 'catalog_wa'),
        'status', o.status,
        'customer_name', COALESCE(NULLIF(trim(o.customer_name), ''), 'Pelanggan Umum'),
        'customer_phone', COALESCE(o.customer_phone, ''),
        'customer_address', COALESCE(o.customer_address, ''),
        'customer_nik', o.customer_nik,
        'customer_kk', o.customer_kk,
        'delivery_method', COALESCE(NULLIF(trim(o.delivery_method), ''), 'Diantar'),
        'payment_method', COALESCE(NULLIF(trim(o.payment_method), ''), 'COD'),
        'items', COALESCE(o.items, '[]'::jsonb),
        'items_count', COALESCE(o.items_count, 0),
        'subtotal', CASE
          WHEN COALESCE(o.subtotal, 0) > 0 THEN o.subtotal
          ELSE GREATEST(0, o.total - COALESCE(o.delivery_fee, 0) + COALESCE(o.discount_amount, 0))
        END,
        'discount_amount', COALESCE(o.discount_amount, 0),
        'delivery_fee', COALESCE(o.delivery_fee, 0),
        'total', GREATEST(0, o.total),
        'note', COALESCE(o.note, ''),
        'created_at', o.created_at
      )
      ORDER BY o.created_at ASC, o.order_number ASC
    ),
    '[]'::jsonb
  )
  INTO v_transactions
  FROM public.orders o
  JOIN public.villages v ON v.id = o.village_id
  JOIN public.subdistricts s ON s.id = v.subdistrict_id
  WHERE o.status = 'completed'
    AND COALESCE(NULLIF(trim(o.channel), ''), 'catalog_wa') <> 'pos'
    AND (v_channel = 'all' OR COALESCE(NULLIF(trim(o.channel), ''), 'catalog_wa') = v_channel)
    AND (p_village IS NULL OR o.village_id = p_village)
    AND o.created_at >= v_start_ts
    AND o.created_at < v_end_ts;

  WITH used_pids AS (
    SELECT DISTINCT
      COALESCE(NULLIF(elem->>'product_id', ''), NULLIF(elem->>'id', '')) AS raw_pid
    FROM jsonb_array_elements(v_transactions) AS tx
    CROSS JOIN LATERAL jsonb_array_elements(
      CASE WHEN jsonb_typeof(tx->'items') = 'array' THEN tx->'items' ELSE '[]'::jsonb END
    ) AS elem
  )
  SELECT COALESCE(
    jsonb_object_agg(p.id::text, c.name),
    '{}'::jsonb
  )
  INTO v_product_categories
  FROM used_pids up
  JOIN public.products p
    ON up.raw_pid ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
   AND p.id = up.raw_pid::uuid
  JOIN public.categories c ON c.id = p.category_id;

  RETURN jsonb_build_object(
    'from_date', to_char(v_from, 'YYYY-MM-DD'),
    'to_date', to_char(v_to, 'YYYY-MM-DD'),
    'village_id', p_village,
    'channel', v_channel,
    'transactions', v_transactions,
    'product_categories', v_product_categories
  );
END;
$$;

-- 2. RPC GET_INVENTORY_EXPORT_DATA
CREATE OR REPLACE FUNCTION public.get_inventory_export_data(
  p_village UUID DEFAULT NULL,
  p_from DATE DEFAULT NULL,
  p_to DATE DEFAULT NULL,
  p_dataset TEXT DEFAULT 'all_products'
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
  v_dataset TEXT := lower(COALESCE(NULLIF(trim(p_dataset), ''), 'all_products'));
  v_rows JSONB := '[]'::jsonb;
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
      RAISE EXCEPTION 'Akses ditolak. Ekspor seluruh koperasi hanya untuk super admin.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  IF v_dataset NOT IN ('all_products', 'low_stock', 'stock_movements', 'manual_adjustments') THEN
    RAISE EXCEPTION 'Jenis ekspor persediaan tidak valid: %', p_dataset USING ERRCODE = '22023';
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

  IF v_dataset IN ('all_products', 'low_stock') THEN
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'product_id', p.id,
          'name', p.name,
          'category_name', COALESCE(c.name, ''),
          'barcode', COALESCE(p.barcode, ''),
          'unit', p.unit,
          'pack_unit', p.pack_unit,
          'pack_qty', p.pack_qty,
          'retail_only', COALESCE(p.retail_only, true),
          'track_stock', COALESCE(p.track_stock, false),
          'stock_qty', COALESCE(p.stock_qty, 0),
          'min_stock', COALESCE(p.min_stock, 0),
          'stock_status', p.stock_status,
          'price', COALESCE(p.price, 0),
          'purchase_limit_enabled', COALESCE(p.purchase_limit_enabled, false),
          'village_id', p.village_id,
          'kdkmp_name', COALESCE(NULLIF(trim(v.business_name), ''), 'KDKMP ' || initcap(v.type) || ' ' || v.name),
          'subdistrict_name', s.name,
          'updated_at', p.updated_at
        )
        ORDER BY
          CASE WHEN v_dataset = 'low_stock' THEN (p.stock_qty - p.min_stock) ELSE 0 END ASC,
          CASE WHEN v_dataset = 'low_stock' THEN p.stock_qty ELSE 0 END ASC,
          CASE WHEN v_dataset = 'all_products' THEN COALESCE(NULLIF(trim(v.business_name), ''), v.name) ELSE '' END ASC,
          CASE WHEN v_dataset = 'all_products' THEN COALESCE(c.name, '') ELSE '' END ASC,
          CASE WHEN v_dataset = 'all_products' THEN p.sort_order ELSE 0 END ASC,
          p.name ASC
      ),
      '[]'::jsonb
    )
    INTO v_rows
    FROM public.products p
    JOIN public.villages v ON v.id = p.village_id
    JOIN public.subdistricts s ON s.id = v.subdistrict_id
    LEFT JOIN public.categories c ON c.id = p.category_id
    WHERE (p_village IS NULL OR p.village_id = p_village)
      AND (v_dataset <> 'low_stock' OR (p.track_stock = true AND p.stock_qty <= p.min_stock));
  ELSE
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'id', sm.id,
          'created_at', sm.created_at,
          'village_id', sm.village_id,
          'kdkmp_name', COALESCE(NULLIF(trim(v.business_name), ''), 'KDKMP ' || initcap(v.type) || ' ' || v.name),
          'subdistrict_name', s.name,
          'product_id', sm.product_id,
          'product_name', COALESCE(p.name, 'Produk'),
          'barcode', COALESCE(p.barcode, ''),
          'unit', COALESCE(p.unit, 'pcs'),
          'movement_type', sm.movement_type,
          'qty_before', sm.qty_before,
          'qty_delta', sm.qty_delta,
          'qty_after', sm.qty_after,
          'ref_table', sm.ref_table,
          'note', COALESCE(sm.note, '')
        )
        ORDER BY sm.created_at DESC
      ),
      '[]'::jsonb
    )
    INTO v_rows
    FROM public.stock_movements sm
    LEFT JOIN public.products p ON p.id = sm.product_id
    JOIN public.villages v ON v.id = sm.village_id
    JOIN public.subdistricts s ON s.id = v.subdistrict_id
    WHERE (p_village IS NULL OR sm.village_id = p_village)
      AND sm.created_at >= v_start_ts
      AND sm.created_at < v_end_ts
      AND (v_dataset <> 'manual_adjustments' OR sm.movement_type = 'manual_adjust');
  END IF;

  RETURN jsonb_build_object(
    'dataset', v_dataset,
    'from_date', to_char(v_from, 'YYYY-MM-DD'),
    'to_date', to_char(v_to, 'YYYY-MM-DD'),
    'village_id', p_village,
    'rows', v_rows
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_sales_export_data(UUID, DATE, DATE, TEXT) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_sales_export_data(UUID, DATE, DATE, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.get_inventory_export_data(UUID, DATE, DATE, TEXT) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_inventory_export_data(UUID, DATE, DATE, TEXT) TO authenticated;
