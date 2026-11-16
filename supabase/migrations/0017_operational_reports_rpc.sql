-- =============================================================================
-- 0017_operational_reports_rpc.sql
-- F2-07: RPC Laporan Operasional Terpadu (Agregasi Server-Side)
-- Mendukung 5 bagian:
--   1. 'sales'             : Penjualan riil berbasis orders.status = 'completed'
--   2. 'profit'            : Laba kotor, HPP, margin %, Top 10 terlaris & slow-moving
--   3. 'inventory'         : Valuasi persediaan, stok menipis & ringkasan mutasi stok
--   4. 'purchasing'        : Belanja PO diterima, rekap per supplier, hutang & jatuh tempo
--   5. 'opname_and_shifts' : Rekap susut/surplus opname 'finalized' & selisih tutup shift
-- Keamanan:
--   - Hanya authenticated (anon ditolak)
--   - is_village_admin(p_village) atau is_super_admin()
--   - p_village IS NULL hanya diizinkan untuk is_super_admin()
-- =============================================================================

-- Index pendukung performa laporan rentang tanggal
CREATE INDEX IF NOT EXISTS idx_orders_village_status_created
  ON public.orders(village_id, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_stock_movements_village_created
  ON public.stock_movements(village_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_cash_shifts_village_status_closed
  ON public.cash_shifts(village_id, status, closed_at DESC);

CREATE INDEX IF NOT EXISTS idx_stock_opnames_village_status_finalized
  ON public.stock_opnames(village_id, status, finalized_at DESC);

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

  -- Variabel bagian sales
  v_sales_summary JSONB := '{}'::jsonb;
  v_by_channel JSONB := '[]'::jsonb;
  v_by_payment_method JSONB := '[]'::jsonb;
  v_by_delivery_method JSONB := '[]'::jsonb;
  v_daily JSONB := '[]'::jsonb;

  -- Variabel bagian profit
  v_profit_summary JSONB := '{}'::jsonb;
  v_top_products JSONB := '[]'::jsonb;
  v_slow_moving JSONB := '[]'::jsonb;
  v_slow_moving_count BIGINT := 0;

  -- Variabel bagian inventory
  v_inventory_summary JSONB := '{}'::jsonb;
  v_low_stock_products JSONB := '[]'::jsonb;
  v_movements_summary JSONB := '[]'::jsonb;

  -- Variabel bagian purchasing
  v_purchasing_summary JSONB := '{}'::jsonb;
  v_by_supplier JSONB := '[]'::jsonb;
  v_unpaid_pos JSONB := '[]'::jsonb;

  -- Variabel bagian opname_and_shifts
  v_opname_summary JSONB := '{}'::jsonb;
  v_opname_by_reason JSONB := '[]'::jsonb;
  v_opname_sessions JSONB := '[]'::jsonb;
  v_shift_summary JSONB := '{}'::jsonb;
  v_shifts JSONB := '[]'::jsonb;

  -- Rekap wilayah (super admin)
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

  IF v_section NOT IN ('sales', 'profit', 'inventory', 'purchasing', 'opname_and_shifts') THEN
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
  -- 1. SECTION: SALES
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
      AND (p_village IS NULL OR o.village_id = p_village)
      AND o.created_at >= v_start_ts
      AND o.created_at < v_end_ts;

    WITH channel_defs(channel, label) AS (
      VALUES
        ('pos'::text, 'Kasir (POS)'::text),
        ('catalog_wa'::text, 'Katalog WA'::text)
    ),
    channel_agg AS (
      SELECT
        COALESCE(NULLIF(trim(o.channel), ''), 'catalog_wa') AS channel,
        COUNT(*)::bigint AS order_count,
        COALESCE(SUM(GREATEST(0, o.total)), 0)::bigint AS net_sales,
        COALESCE(SUM(GREATEST(0, o.total - COALESCE(o.delivery_fee, 0))), 0)::bigint AS product_sales,
        COALESCE(SUM(COALESCE(o.discount_amount, 0)), 0)::bigint AS discount_total,
        COALESCE(SUM(COALESCE(o.delivery_fee, 0)), 0)::bigint AS delivery_fee_total
      FROM public.orders o
      WHERE o.status = 'completed'
        AND (p_village IS NULL OR o.village_id = p_village)
        AND o.created_at >= v_start_ts
        AND o.created_at < v_end_ts
      GROUP BY 1
    )
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'channel', cd.channel,
          'label', cd.label,
          'order_count', COALESCE(ca.order_count, 0),
          'net_sales', COALESCE(ca.net_sales, 0),
          'product_sales', COALESCE(ca.product_sales, 0),
          'discount_total', COALESCE(ca.discount_total, 0),
          'delivery_fee_total', COALESCE(ca.delivery_fee_total, 0)
        )
        ORDER BY CASE WHEN cd.channel = 'pos' THEN 1 ELSE 2 END
      ),
      '[]'::jsonb
    )
    INTO v_by_channel
    FROM channel_defs cd
    LEFT JOIN channel_agg ca ON ca.channel = cd.channel;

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
        COALESCE(SUM(GREATEST(0, o.total)), 0)::bigint AS net_sales,
        COALESCE(SUM(GREATEST(0, o.total)) FILTER (WHERE o.channel = 'pos'), 0)::bigint AS pos_sales,
        COALESCE(SUM(GREATEST(0, o.total)) FILTER (WHERE COALESCE(o.channel, 'catalog_wa') <> 'pos'), 0)::bigint AS catalog_wa_sales
      FROM public.orders o
      WHERE o.status = 'completed'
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
          'net_sales', COALESCE(da.net_sales, 0),
          'pos_sales', COALESCE(da.pos_sales, 0),
          'catalog_wa_sales', COALESCE(da.catalog_wa_sales, 0)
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
      'by_channel', v_by_channel,
      'by_payment_method', v_by_payment_method,
      'by_delivery_method', v_by_delivery_method,
      'daily', v_daily,
      'by_village', v_by_village,
      'by_subdistrict', v_by_subdistrict
    );
  END IF;

  -- ===========================================================================
  -- 2. SECTION: PROFIT
  -- ===========================================================================
  IF v_section = 'profit' THEN
    WITH completed_orders AS (
      SELECT
        o.id,
        o.village_id,
        GREATEST(0, o.total - COALESCE(o.delivery_fee, 0))::bigint AS product_revenue,
        GREATEST(0, COALESCE(o.cost_total, 0))::bigint AS cost_total
      FROM public.orders o
      WHERE o.status = 'completed'
        AND (p_village IS NULL OR o.village_id = p_village)
        AND o.created_at >= v_start_ts
        AND o.created_at < v_end_ts
    ),
    totals AS (
      SELECT
        COUNT(*)::bigint AS order_count,
        COALESCE(SUM(product_revenue), 0)::bigint AS product_revenue,
        COALESCE(SUM(cost_total), 0)::bigint AS cost_total
      FROM completed_orders
    )
    SELECT jsonb_build_object(
      'order_count', t.order_count,
      'product_revenue', t.product_revenue,
      'cost_total', t.cost_total,
      'gross_profit', (t.product_revenue - t.cost_total)::bigint,
      'margin_percent', CASE
        WHEN t.product_revenue > 0
          THEN ROUND(((t.product_revenue - t.cost_total)::numeric / t.product_revenue::numeric) * 100, 1)
        ELSE 0::numeric
      END
    )
    INTO v_profit_summary
    FROM totals t;

    WITH order_items AS (
      SELECT
        o.village_id,
        CASE
          WHEN COALESCE(NULLIF(trim(item->>'product_id'), ''), NULLIF(trim(item->>'id'), '')) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
            THEN COALESCE(NULLIF(trim(item->>'product_id'), ''), NULLIF(trim(item->>'id'), ''))::uuid
          ELSE NULL
        END AS product_id,
        COALESCE(NULLIF(trim(item->>'name'), ''), 'Produk') AS item_name,
        COALESCE(NULLIF(trim(item->>'unit'), ''), 'pcs') AS item_unit,
        GREATEST(0, COALESCE(NULLIF(trim(item->>'qty'), '')::numeric, 0)) AS qty,
        GREATEST(
          0,
          COALESCE(
            NULLIF(trim(item->>'line_total'), '')::numeric,
            GREATEST(
              0,
              COALESCE(NULLIF(trim(item->>'price'), '')::numeric, 0)
              * GREATEST(0, COALESCE(NULLIF(trim(item->>'qty'), '')::numeric, 0))
              - COALESCE(NULLIF(trim(item->>'discount_amount'), '')::numeric, 0)
            )
          )
        ) AS line_revenue,
        NULLIF(trim(item->>'cost_price'), '')::numeric AS snap_cost_price
      FROM public.orders o,
      jsonb_array_elements(COALESCE(o.items, '[]'::jsonb)) AS item
      WHERE o.status = 'completed'
        AND (p_village IS NULL OR o.village_id = p_village)
        AND o.created_at >= v_start_ts
        AND o.created_at < v_end_ts
    ),
    agg_products AS (
      SELECT
        COALESCE(oi.product_id::text, oi.item_name || '|' || oi.village_id::text) AS product_key,
        oi.product_id,
        COALESCE(p.name, MAX(oi.item_name)) AS name,
        COALESCE(p.unit, MAX(oi.item_unit), 'pcs') AS unit,
        oi.village_id,
        COALESCE(NULLIF(trim(v.business_name), ''), 'KDKMP ' || initcap(v.type) || ' ' || v.name) AS kdkmp_name,
        SUM(oi.qty)::bigint AS qty_sold,
        ROUND(SUM(oi.line_revenue))::bigint AS revenue,
        ROUND(SUM(COALESCE(oi.snap_cost_price, p.cost_price, 0) * oi.qty))::bigint AS cost_total
      FROM order_items oi
      LEFT JOIN public.products p ON p.id = oi.product_id
      LEFT JOIN public.villages v ON v.id = oi.village_id
      WHERE oi.qty > 0
      GROUP BY 1, oi.product_id, p.name, p.unit, oi.village_id, v.business_name, v.type, v.name
      ORDER BY qty_sold DESC, revenue DESC, name ASC
      LIMIT 10
    )
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'product_id', ap.product_id,
          'name', ap.name,
          'unit', ap.unit,
          'village_id', ap.village_id,
          'kdkmp_name', ap.kdkmp_name,
          'qty_sold', ap.qty_sold,
          'revenue', ap.revenue,
          'cost_total', ap.cost_total,
          'gross_profit', (ap.revenue - ap.cost_total)::bigint,
          'margin_percent', CASE
            WHEN ap.revenue > 0
              THEN ROUND(((ap.revenue - ap.cost_total)::numeric / ap.revenue::numeric) * 100, 1)
            ELSE 0::numeric
          END
        )
      ),
      '[]'::jsonb
    )
    INTO v_top_products
    FROM agg_products ap;

    WITH sold_product_ids AS (
      SELECT DISTINCT
        COALESCE(NULLIF(trim(item->>'product_id'), ''), NULLIF(trim(item->>'id'), ''))::uuid AS product_id
      FROM public.orders o,
      jsonb_array_elements(COALESCE(o.items, '[]'::jsonb)) AS item
      WHERE o.status = 'completed'
        AND (p_village IS NULL OR o.village_id = p_village)
        AND o.created_at >= v_start_ts
        AND o.created_at < v_end_ts
        AND COALESCE(NULLIF(trim(item->>'product_id'), ''), NULLIF(trim(item->>'id'), '')) ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
        AND COALESCE(NULLIF(trim(item->>'qty'), '')::numeric, 0) > 0
    ),
    slow_base AS (
      SELECT
        p.id AS product_id,
        p.name,
        c.name AS category_name,
        p.unit,
        p.price,
        p.cost_price,
        p.stock_qty,
        p.stock_status,
        p.track_stock,
        (GREATEST(0, p.stock_qty)::bigint * GREATEST(0, p.cost_price)::bigint) AS stock_value,
        p.village_id,
        COALESCE(NULLIF(trim(v.business_name), ''), 'KDKMP ' || initcap(v.type) || ' ' || v.name) AS kdkmp_name
      FROM public.products p
      JOIN public.villages v ON v.id = p.village_id
      LEFT JOIN public.categories c ON c.id = p.category_id
      WHERE (p_village IS NULL OR p.village_id = p_village)
        AND NOT EXISTS (SELECT 1 FROM sold_product_ids sp WHERE sp.product_id = p.id)
    )
    SELECT
      (SELECT COUNT(*)::bigint FROM slow_base),
      COALESCE(
        (
          SELECT jsonb_agg(
            jsonb_build_object(
              'product_id', sb.product_id,
              'name', sb.name,
              'category_name', sb.category_name,
              'unit', sb.unit,
              'price', sb.price,
              'cost_price', sb.cost_price,
              'stock_qty', sb.stock_qty,
              'stock_status', sb.stock_status,
              'track_stock', sb.track_stock,
              'stock_value', sb.stock_value,
              'village_id', sb.village_id,
              'kdkmp_name', sb.kdkmp_name
            )
          )
          FROM (
            SELECT * FROM slow_base
            ORDER BY stock_value DESC, stock_qty DESC, name ASC
            LIMIT 100
          ) sb
        ),
        '[]'::jsonb
      )
    INTO v_slow_moving_count, v_slow_moving;

    v_profit_summary := v_profit_summary || jsonb_build_object('slow_moving_count', COALESCE(v_slow_moving_count, 0));

    IF p_village IS NULL THEN
      WITH village_profit AS (
        SELECT
          o.village_id,
          COUNT(*)::bigint AS order_count,
          COALESCE(SUM(GREATEST(0, o.total - COALESCE(o.delivery_fee, 0))), 0)::bigint AS product_revenue,
          COALESCE(SUM(GREATEST(0, COALESCE(o.cost_total, 0))), 0)::bigint AS cost_total
        FROM public.orders o
        WHERE o.status = 'completed'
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
            'order_count', COALESCE(vp.order_count, 0),
            'product_revenue', COALESCE(vp.product_revenue, 0),
            'cost_total', COALESCE(vp.cost_total, 0),
            'gross_profit', (COALESCE(vp.product_revenue, 0) - COALESCE(vp.cost_total, 0))::bigint,
            'margin_percent', CASE
              WHEN COALESCE(vp.product_revenue, 0) > 0
                THEN ROUND((((vp.product_revenue - vp.cost_total)::numeric) / vp.product_revenue::numeric) * 100, 1)
              ELSE 0::numeric
            END
          )
          ORDER BY (COALESCE(vp.product_revenue, 0) - COALESCE(vp.cost_total, 0)) DESC, COALESCE(vp.product_revenue, 0) DESC, v.name ASC
        ),
        '[]'::jsonb
      )
      INTO v_by_village
      FROM public.villages v
      JOIN public.subdistricts s ON s.id = v.subdistrict_id
      LEFT JOIN village_profit vp ON vp.village_id = v.id
      WHERE (v.is_active = true AND s.is_active = true) OR COALESCE(vp.order_count, 0) > 0;

      WITH subdistrict_profit AS (
        SELECT
          v.subdistrict_id,
          COUNT(*)::bigint AS order_count,
          COALESCE(SUM(GREATEST(0, o.total - COALESCE(o.delivery_fee, 0))), 0)::bigint AS product_revenue,
          COALESCE(SUM(GREATEST(0, COALESCE(o.cost_total, 0))), 0)::bigint AS cost_total
        FROM public.orders o
        JOIN public.villages v ON v.id = o.village_id
        WHERE o.status = 'completed'
          AND o.created_at >= v_start_ts
          AND o.created_at < v_end_ts
        GROUP BY v.subdistrict_id
      )
      SELECT COALESCE(
        jsonb_agg(
          jsonb_build_object(
            'subdistrict_id', s.id,
            'subdistrict_name', s.name,
            'order_count', COALESCE(sp.order_count, 0),
            'product_revenue', COALESCE(sp.product_revenue, 0),
            'cost_total', COALESCE(sp.cost_total, 0),
            'gross_profit', (COALESCE(sp.product_revenue, 0) - COALESCE(sp.cost_total, 0))::bigint,
            'margin_percent', CASE
              WHEN COALESCE(sp.product_revenue, 0) > 0
                THEN ROUND((((sp.product_revenue - sp.cost_total)::numeric) / sp.product_revenue::numeric) * 100, 1)
              ELSE 0::numeric
            END
          )
          ORDER BY (COALESCE(sp.product_revenue, 0) - COALESCE(sp.cost_total, 0)) DESC, COALESCE(sp.product_revenue, 0) DESC, s.name ASC
        ),
        '[]'::jsonb
      )
      INTO v_by_subdistrict
      FROM public.subdistricts s
      LEFT JOIN subdistrict_profit sp ON sp.subdistrict_id = s.id
      WHERE s.is_active = true OR COALESCE(sp.order_count, 0) > 0;
    END IF;

    RETURN jsonb_build_object(
      'section', v_section,
      'from_date', to_char(v_from, 'YYYY-MM-DD'),
      'to_date', to_char(v_to, 'YYYY-MM-DD'),
      'village_id', p_village,
      'summary', v_profit_summary,
      'top_products', v_top_products,
      'slow_moving_products', v_slow_moving,
      'by_village', v_by_village,
      'by_subdistrict', v_by_subdistrict
    );
  END IF;

  -- ===========================================================================
  -- 3. SECTION: INVENTORY
  -- ===========================================================================
  IF v_section = 'inventory' THEN
    SELECT jsonb_build_object(
      'total_sku', COUNT(*)::bigint,
      'tracked_sku', COUNT(*) FILTER (WHERE p.track_stock = true)::bigint,
      'total_units', COALESCE(SUM(GREATEST(0, p.stock_qty)), 0)::bigint,
      'inventory_valuation', COALESCE(SUM(GREATEST(0, p.stock_qty)::bigint * GREATEST(0, p.cost_price)::bigint), 0)::bigint,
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
          'cost_price', ls.cost_price,
          'price', ls.price,
          'valuation', ls.valuation,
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
        p.cost_price,
        p.price,
        (GREATEST(0, p.stock_qty)::bigint * GREATEST(0, p.cost_price)::bigint) AS valuation,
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

    WITH mv_types(movement_type, label, sort_idx) AS (
      VALUES
        ('sale_pos'::text, 'Penjualan'::text, 1),
        ('sale_cancel'::text, 'Pembatalan Jual'::text, 2),
        ('po_receive'::text, 'Terima PO'::text, 3),
        ('po_return'::text, 'Retur Supplier'::text, 4),
        ('opname'::text, 'Stock Opname'::text, 5),
        ('manual_adjust'::text, 'Penyesuaian Manual'::text, 6)
    ),
    mv_agg AS (
      SELECT
        sm.movement_type,
        COUNT(*)::bigint AS movement_count,
        COALESCE(SUM(CASE WHEN sm.qty_delta > 0 THEN sm.qty_delta ELSE 0 END), 0)::bigint AS total_in,
        COALESCE(SUM(CASE WHEN sm.qty_delta < 0 THEN -sm.qty_delta ELSE 0 END), 0)::bigint AS total_out,
        COALESCE(SUM(sm.qty_delta), 0)::bigint AS net_qty,
        COALESCE(SUM(sm.qty_delta::bigint * GREATEST(0, sm.unit_cost)::bigint), 0)::bigint AS total_value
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
          'net_qty', COALESCE(ma.net_qty, 0),
          'total_value', COALESCE(ma.total_value, 0)
        )
        ORDER BY mt.sort_idx ASC
      ),
      '[]'::jsonb
    )
    INTO v_movements_summary
    FROM mv_types mt
    LEFT JOIN mv_agg ma ON ma.movement_type = mt.movement_type;

    IF p_village IS NULL THEN
      WITH village_inv AS (
        SELECT
          p.village_id,
          COUNT(*)::bigint AS total_sku,
          COALESCE(SUM(GREATEST(0, p.stock_qty)), 0)::bigint AS total_units,
          COALESCE(SUM(GREATEST(0, p.stock_qty)::bigint * GREATEST(0, p.cost_price)::bigint), 0)::bigint AS inventory_valuation,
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
            'inventory_valuation', COALESCE(vi.inventory_valuation, 0),
            'low_stock_count', COALESCE(vi.low_stock_count, 0)
          )
          ORDER BY COALESCE(vi.inventory_valuation, 0) DESC, v.name ASC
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
          COALESCE(SUM(GREATEST(0, p.stock_qty)::bigint * GREATEST(0, p.cost_price)::bigint), 0)::bigint AS inventory_valuation,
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
            'inventory_valuation', COALESCE(si.inventory_valuation, 0),
            'low_stock_count', COALESCE(si.low_stock_count, 0)
          )
          ORDER BY COALESCE(si.inventory_valuation, 0) DESC, s.name ASC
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
      'by_village', v_by_village,
      'by_subdistrict', v_by_subdistrict
    );
  END IF;

  -- ===========================================================================
  -- 4. SECTION: PURCHASING
  -- ===========================================================================
  IF v_section = 'purchasing' THEN
    WITH received_pos AS (
      SELECT
        po.id,
        po.village_id,
        po.supplier_id,
        po.status,
        po.total_amount,
        po.paid_amount,
        CASE
          WHEN po.status = 'received' THEN po.total_amount::bigint
          ELSE COALESCE((
            SELECT SUM(GREATEST(0, poi.qty_received - poi.qty_returned)::bigint * poi.unit_cost::bigint)
            FROM public.purchase_order_items poi
            WHERE poi.po_id = po.id
          ), 0)::bigint
        END AS received_spend
      FROM public.purchase_orders po
      WHERE po.status IN ('partial', 'received')
        AND (p_village IS NULL OR po.village_id = p_village)
        AND po.purchase_date >= v_from
        AND po.purchase_date <= v_to
    ),
    unpaid_active AS (
      SELECT
        po.id,
        po.po_number,
        po.village_id,
        po.supplier_id,
        po.purchase_date,
        po.due_date,
        po.status,
        po.payment_status,
        po.total_amount,
        po.paid_amount,
        GREATEST(0, po.total_amount - po.paid_amount)::bigint AS remaining_debt
      FROM public.purchase_orders po
      WHERE po.status IN ('ordered', 'partial', 'received')
        AND po.payment_status IN ('unpaid', 'partial')
        AND (po.total_amount - po.paid_amount) > 0
        AND (p_village IS NULL OR po.village_id = p_village)
    )
    SELECT jsonb_build_object(
      'po_count', (SELECT COUNT(*)::bigint FROM received_pos),
      'received_po_count', (SELECT COUNT(*) FILTER (WHERE status = 'received')::bigint FROM received_pos),
      'partial_po_count', (SELECT COUNT(*) FILTER (WHERE status = 'partial')::bigint FROM received_pos),
      'total_spend', (SELECT COALESCE(SUM(received_spend), 0)::bigint FROM received_pos),
      'paid_in_period', (SELECT COALESCE(SUM(paid_amount), 0)::bigint FROM received_pos),
      'unpaid_po_count', (SELECT COUNT(*)::bigint FROM unpaid_active),
      'total_outstanding_debt', (SELECT COALESCE(SUM(remaining_debt), 0)::bigint FROM unpaid_active),
      'overdue_count', (SELECT COUNT(*) FILTER (WHERE due_date IS NOT NULL AND due_date < v_today)::bigint FROM unpaid_active),
      'overdue_debt', (SELECT COALESCE(SUM(remaining_debt) FILTER (WHERE due_date IS NOT NULL AND due_date < v_today), 0)::bigint FROM unpaid_active)
    )
    INTO v_purchasing_summary;

    WITH received_pos AS (
      SELECT
        po.id,
        po.supplier_id,
        po.total_amount,
        po.paid_amount,
        CASE
          WHEN po.status = 'received' THEN po.total_amount::bigint
          ELSE COALESCE((
            SELECT SUM(GREATEST(0, poi.qty_received - poi.qty_returned)::bigint * poi.unit_cost::bigint)
            FROM public.purchase_order_items poi
            WHERE poi.po_id = po.id
          ), 0)::bigint
        END AS received_spend
      FROM public.purchase_orders po
      WHERE po.status IN ('partial', 'received')
        AND (p_village IS NULL OR po.village_id = p_village)
        AND po.purchase_date >= v_from
        AND po.purchase_date <= v_to
    )
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'supplier_id', sr.supplier_id,
          'supplier_name', sr.supplier_name,
          'is_po_agrinas', sr.is_po_agrinas,
          'po_count', sr.po_count,
          'total_spend', sr.total_spend,
          'paid_amount', sr.paid_amount,
          'remaining_debt', sr.remaining_debt
        )
        ORDER BY sr.total_spend DESC, sr.po_count DESC, sr.supplier_name ASC
      ),
      '[]'::jsonb
    )
    INTO v_by_supplier
    FROM (
      SELECT
        rp.supplier_id,
        COALESCE(s.name, 'Pembelian Langsung (Tunai)') AS supplier_name,
        COALESCE(s.is_po_agrinas, false) AS is_po_agrinas,
        COUNT(*)::bigint AS po_count,
        COALESCE(SUM(rp.received_spend), 0)::bigint AS total_spend,
        COALESCE(SUM(rp.paid_amount), 0)::bigint AS paid_amount,
        COALESCE(SUM(GREATEST(0, rp.total_amount - rp.paid_amount)), 0)::bigint AS remaining_debt
      FROM received_pos rp
      LEFT JOIN public.suppliers s ON s.id = rp.supplier_id
      GROUP BY rp.supplier_id, s.name, s.is_po_agrinas
    ) sr;

    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'po_id', ua.id,
          'po_number', ua.po_number,
          'village_id', ua.village_id,
          'kdkmp_name', ua.kdkmp_name,
          'supplier_id', ua.supplier_id,
          'supplier_name', ua.supplier_name,
          'is_po_agrinas', ua.is_po_agrinas,
          'purchase_date', to_char(ua.purchase_date, 'YYYY-MM-DD'),
          'due_date', CASE WHEN ua.due_date IS NOT NULL THEN to_char(ua.due_date, 'YYYY-MM-DD') ELSE NULL END,
          'days_overdue', ua.days_overdue,
          'status', ua.status,
          'payment_status', ua.payment_status,
          'total_amount', ua.total_amount,
          'paid_amount', ua.paid_amount,
          'remaining_debt', ua.remaining_debt
        )
      ),
      '[]'::jsonb
    )
    INTO v_unpaid_pos
    FROM (
      SELECT
        po.id,
        po.po_number,
        po.village_id,
        COALESCE(NULLIF(trim(v.business_name), ''), 'KDKMP ' || initcap(v.type) || ' ' || v.name) AS kdkmp_name,
        po.supplier_id,
        COALESCE(s.name, 'Pembelian Langsung (Tunai)') AS supplier_name,
        COALESCE(s.is_po_agrinas, false) AS is_po_agrinas,
        po.purchase_date,
        po.due_date,
        CASE
          WHEN po.due_date IS NOT NULL AND po.due_date < v_today THEN (v_today - po.due_date)::integer
          ELSE 0
        END AS days_overdue,
        po.status,
        po.payment_status,
        po.total_amount,
        po.paid_amount,
        GREATEST(0, po.total_amount - po.paid_amount)::bigint AS remaining_debt
      FROM public.purchase_orders po
      JOIN public.villages v ON v.id = po.village_id
      LEFT JOIN public.suppliers s ON s.id = po.supplier_id
      WHERE po.status IN ('ordered', 'partial', 'received')
        AND po.payment_status IN ('unpaid', 'partial')
        AND (po.total_amount - po.paid_amount) > 0
        AND (p_village IS NULL OR po.village_id = p_village)
      ORDER BY po.due_date ASC NULLS LAST, po.purchase_date ASC, po.created_at ASC
      LIMIT 200
    ) ua;

    IF p_village IS NULL THEN
      WITH village_spend AS (
        SELECT
          po.village_id,
          COUNT(*) FILTER (WHERE po.status IN ('partial', 'received') AND po.purchase_date >= v_from AND po.purchase_date <= v_to)::bigint AS po_count,
          COALESCE(SUM(
            CASE
              WHEN po.status = 'received' AND po.purchase_date >= v_from AND po.purchase_date <= v_to THEN po.total_amount::bigint
              WHEN po.status = 'partial' AND po.purchase_date >= v_from AND po.purchase_date <= v_to THEN COALESCE((
                SELECT SUM(GREATEST(0, poi.qty_received - poi.qty_returned)::bigint * poi.unit_cost::bigint)
                FROM public.purchase_order_items poi
                WHERE poi.po_id = po.id
              ), 0)::bigint
              ELSE 0::bigint
            END
          ), 0)::bigint AS total_spend,
          COALESCE(SUM(po.paid_amount) FILTER (WHERE po.status IN ('partial', 'received') AND po.purchase_date >= v_from AND po.purchase_date <= v_to), 0)::bigint AS paid_amount,
          COALESCE(SUM(GREATEST(0, po.total_amount - po.paid_amount)) FILTER (WHERE po.status IN ('ordered', 'partial', 'received') AND po.payment_status IN ('unpaid', 'partial')), 0)::bigint AS outstanding_debt
        FROM public.purchase_orders po
        GROUP BY po.village_id
      )
      SELECT COALESCE(
        jsonb_agg(
          jsonb_build_object(
            'village_id', v.id,
            'village_name', COALESCE(NULLIF(trim(v.business_name), ''), 'KDKMP ' || initcap(v.type) || ' ' || v.name),
            'subdistrict_name', s.name,
            'po_count', COALESCE(vs.po_count, 0),
            'total_spend', COALESCE(vs.total_spend, 0),
            'paid_amount', COALESCE(vs.paid_amount, 0),
            'outstanding_debt', COALESCE(vs.outstanding_debt, 0)
          )
          ORDER BY COALESCE(vs.total_spend, 0) DESC, COALESCE(vs.outstanding_debt, 0) DESC, v.name ASC
        ),
        '[]'::jsonb
      )
      INTO v_by_village
      FROM public.villages v
      JOIN public.subdistricts s ON s.id = v.subdistrict_id
      LEFT JOIN village_spend vs ON vs.village_id = v.id
      WHERE (v.is_active = true AND s.is_active = true)
         OR COALESCE(vs.po_count, 0) > 0
         OR COALESCE(vs.outstanding_debt, 0) > 0;

      WITH subdistrict_spend AS (
        SELECT
          v.subdistrict_id,
          COUNT(*) FILTER (WHERE po.status IN ('partial', 'received') AND po.purchase_date >= v_from AND po.purchase_date <= v_to)::bigint AS po_count,
          COALESCE(SUM(
            CASE
              WHEN po.status = 'received' AND po.purchase_date >= v_from AND po.purchase_date <= v_to THEN po.total_amount::bigint
              WHEN po.status = 'partial' AND po.purchase_date >= v_from AND po.purchase_date <= v_to THEN COALESCE((
                SELECT SUM(GREATEST(0, poi.qty_received - poi.qty_returned)::bigint * poi.unit_cost::bigint)
                FROM public.purchase_order_items poi
                WHERE poi.po_id = po.id
              ), 0)::bigint
              ELSE 0::bigint
            END
          ), 0)::bigint AS total_spend,
          COALESCE(SUM(po.paid_amount) FILTER (WHERE po.status IN ('partial', 'received') AND po.purchase_date >= v_from AND po.purchase_date <= v_to), 0)::bigint AS paid_amount,
          COALESCE(SUM(GREATEST(0, po.total_amount - po.paid_amount)) FILTER (WHERE po.status IN ('ordered', 'partial', 'received') AND po.payment_status IN ('unpaid', 'partial')), 0)::bigint AS outstanding_debt
        FROM public.purchase_orders po
        JOIN public.villages v ON v.id = po.village_id
        GROUP BY v.subdistrict_id
      )
      SELECT COALESCE(
        jsonb_agg(
          jsonb_build_object(
            'subdistrict_id', s.id,
            'subdistrict_name', s.name,
            'po_count', COALESCE(ss.po_count, 0),
            'total_spend', COALESCE(ss.total_spend, 0),
            'paid_amount', COALESCE(ss.paid_amount, 0),
            'outstanding_debt', COALESCE(ss.outstanding_debt, 0)
          )
          ORDER BY COALESCE(ss.total_spend, 0) DESC, COALESCE(ss.outstanding_debt, 0) DESC, s.name ASC
        ),
        '[]'::jsonb
      )
      INTO v_by_subdistrict
      FROM public.subdistricts s
      LEFT JOIN subdistrict_spend ss ON ss.subdistrict_id = s.id
      WHERE s.is_active = true
         OR COALESCE(ss.po_count, 0) > 0
         OR COALESCE(ss.outstanding_debt, 0) > 0;
    END IF;

    RETURN jsonb_build_object(
      'section', v_section,
      'from_date', to_char(v_from, 'YYYY-MM-DD'),
      'to_date', to_char(v_to, 'YYYY-MM-DD'),
      'village_id', p_village,
      'summary', v_purchasing_summary,
      'by_supplier', v_by_supplier,
      'unpaid_pos', v_unpaid_pos,
      'by_village', v_by_village,
      'by_subdistrict', v_by_subdistrict
    );
  END IF;

  -- ===========================================================================
  -- 5. SECTION: OPNAME_AND_SHIFTS
  -- ===========================================================================
  WITH finalized_opnames AS (
    SELECT
      so.id,
      so.opname_number,
      so.village_id,
      so.scope_type,
      so.total_items,
      so.total_diff_qty,
      so.total_diff_value,
      so.note,
      COALESCE(so.finalized_at, so.updated_at, so.created_at) AS effective_finalized_at
    FROM public.stock_opnames so
    WHERE so.status = 'finalized'
      AND (p_village IS NULL OR so.village_id = p_village)
      AND COALESCE(so.finalized_at, so.updated_at, so.created_at) >= v_start_ts
      AND COALESCE(so.finalized_at, so.updated_at, so.created_at) < v_end_ts
  ),
  opname_items_agg AS (
    SELECT
      COALESCE(SUM(CASE WHEN soi.diff_qty > 0 THEN soi.diff_qty ELSE 0 END), 0)::bigint AS surplus_qty,
      COALESCE(SUM(CASE WHEN soi.diff_qty > 0 THEN soi.diff_value ELSE 0 END), 0)::bigint AS surplus_value,
      COALESCE(SUM(CASE WHEN soi.diff_qty < 0 THEN -soi.diff_qty ELSE 0 END), 0)::bigint AS shrinkage_qty,
      COALESCE(SUM(CASE WHEN soi.diff_qty < 0 THEN -soi.diff_value ELSE 0 END), 0)::bigint AS shrinkage_value
    FROM public.stock_opname_items soi
    JOIN finalized_opnames fo ON fo.id = soi.opname_id
  )
  SELECT jsonb_build_object(
    'session_count', (SELECT COUNT(*)::bigint FROM finalized_opnames),
    'total_items_checked', (SELECT COALESCE(SUM(total_items), 0)::bigint FROM finalized_opnames),
    'surplus_qty', (SELECT surplus_qty FROM opname_items_agg),
    'surplus_value', (SELECT surplus_value FROM opname_items_agg),
    'shrinkage_qty', (SELECT shrinkage_qty FROM opname_items_agg),
    'shrinkage_value', (SELECT shrinkage_value FROM opname_items_agg),
    'net_diff_qty', (SELECT COALESCE(SUM(total_diff_qty), 0)::bigint FROM finalized_opnames),
    'net_diff_value', (SELECT COALESCE(SUM(total_diff_value), 0)::bigint FROM finalized_opnames)
  )
  INTO v_opname_summary;

  WITH finalized_opnames AS (
    SELECT so.id
    FROM public.stock_opnames so
    WHERE so.status = 'finalized'
      AND (p_village IS NULL OR so.village_id = p_village)
      AND COALESCE(so.finalized_at, so.updated_at, so.created_at) >= v_start_ts
      AND COALESCE(so.finalized_at, so.updated_at, so.created_at) < v_end_ts
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'reason', r.reason,
        'item_count', r.item_count,
        'net_diff_qty', r.net_diff_qty,
        'net_diff_value', r.net_diff_value
      )
      ORDER BY ABS(r.net_diff_value) DESC, r.item_count DESC, r.reason ASC
    ),
    '[]'::jsonb
  )
  INTO v_opname_by_reason
  FROM (
    SELECT
      soi.reason,
      COUNT(*)::bigint AS item_count,
      COALESCE(SUM(soi.diff_qty), 0)::bigint AS net_diff_qty,
      COALESCE(SUM(soi.diff_value), 0)::bigint AS net_diff_value
    FROM public.stock_opname_items soi
    JOIN finalized_opnames fo ON fo.id = soi.opname_id
    WHERE soi.diff_qty <> 0
    GROUP BY soi.reason
  ) r;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', fo.id,
        'opname_number', fo.opname_number,
        'village_id', fo.village_id,
        'kdkmp_name', fo.kdkmp_name,
        'scope_type', fo.scope_type,
        'total_items', fo.total_items,
        'total_diff_qty', fo.total_diff_qty,
        'total_diff_value', fo.total_diff_value,
        'note', fo.note,
        'finalized_at', fo.effective_finalized_at
      )
    ),
    '[]'::jsonb
  )
  INTO v_opname_sessions
  FROM (
    SELECT
      so.id,
      so.opname_number,
      so.village_id,
      COALESCE(NULLIF(trim(v.business_name), ''), 'KDKMP ' || initcap(v.type) || ' ' || v.name) AS kdkmp_name,
      so.scope_type,
      so.total_items,
      so.total_diff_qty,
      so.total_diff_value,
      so.note,
      COALESCE(so.finalized_at, so.updated_at, so.created_at) AS effective_finalized_at
    FROM public.stock_opnames so
    JOIN public.villages v ON v.id = so.village_id
    WHERE so.status = 'finalized'
      AND (p_village IS NULL OR so.village_id = p_village)
      AND COALESCE(so.finalized_at, so.updated_at, so.created_at) >= v_start_ts
      AND COALESCE(so.finalized_at, so.updated_at, so.created_at) < v_end_ts
    ORDER BY effective_finalized_at DESC
    LIMIT 100
  ) fo;

  SELECT jsonb_build_object(
    'closed_shift_count', COUNT(*)::bigint,
    'matched_shift_count', COUNT(*) FILTER (WHERE COALESCE(cs.diff_cash, 0) = 0)::bigint,
    'shortage_shift_count', COUNT(*) FILTER (WHERE COALESCE(cs.diff_cash, 0) < 0)::bigint,
    'surplus_shift_count', COUNT(*) FILTER (WHERE COALESCE(cs.diff_cash, 0) > 0)::bigint,
    'total_opening_cash', COALESCE(SUM(cs.opening_cash), 0)::bigint,
    'total_expected_cash', COALESCE(SUM(COALESCE(cs.expected_cash, 0)), 0)::bigint,
    'total_actual_cash', COALESCE(SUM(COALESCE(cs.actual_cash, 0)), 0)::bigint,
    'total_diff_cash', COALESCE(SUM(COALESCE(cs.diff_cash, 0)), 0)::bigint
  )
  INTO v_shift_summary
  FROM public.cash_shifts cs
  WHERE cs.status = 'closed'
    AND (p_village IS NULL OR cs.village_id = p_village)
    AND cs.closed_at >= v_start_ts
    AND cs.closed_at < v_end_ts;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', s_row.id,
        'village_id', s_row.village_id,
        'kdkmp_name', s_row.kdkmp_name,
        'opened_at', s_row.opened_at,
        'closed_at', s_row.closed_at,
        'opening_cash', s_row.opening_cash,
        'expected_cash', s_row.expected_cash,
        'actual_cash', s_row.actual_cash,
        'diff_cash', s_row.diff_cash,
        'note', s_row.note
      )
    ),
    '[]'::jsonb
  )
  INTO v_shifts
  FROM (
    SELECT
      cs.id,
      cs.village_id,
      COALESCE(NULLIF(trim(v.business_name), ''), 'KDKMP ' || initcap(v.type) || ' ' || v.name) AS kdkmp_name,
      cs.opened_at,
      cs.closed_at,
      cs.opening_cash,
      COALESCE(cs.expected_cash, 0) AS expected_cash,
      COALESCE(cs.actual_cash, 0) AS actual_cash,
      COALESCE(cs.diff_cash, 0) AS diff_cash,
      cs.note
    FROM public.cash_shifts cs
    JOIN public.villages v ON v.id = cs.village_id
    WHERE cs.status = 'closed'
      AND (p_village IS NULL OR cs.village_id = p_village)
      AND cs.closed_at >= v_start_ts
      AND cs.closed_at < v_end_ts
    ORDER BY cs.closed_at DESC
    LIMIT 100
  ) s_row;

  IF p_village IS NULL THEN
    WITH village_op AS (
      SELECT
        so.village_id,
        COUNT(*)::bigint AS opname_count,
        COALESCE(SUM(so.total_diff_value), 0)::bigint AS net_diff_value
      FROM public.stock_opnames so
      WHERE so.status = 'finalized'
        AND COALESCE(so.finalized_at, so.updated_at, so.created_at) >= v_start_ts
        AND COALESCE(so.finalized_at, so.updated_at, so.created_at) < v_end_ts
      GROUP BY so.village_id
    ),
    village_sh AS (
      SELECT
        cs.village_id,
        COUNT(*)::bigint AS closed_shift_count,
        COALESCE(SUM(COALESCE(cs.diff_cash, 0)), 0)::bigint AS total_diff_cash
      FROM public.cash_shifts cs
      WHERE cs.status = 'closed'
        AND cs.closed_at >= v_start_ts
        AND cs.closed_at < v_end_ts
      GROUP BY cs.village_id
    )
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'village_id', v.id,
          'village_name', COALESCE(NULLIF(trim(v.business_name), ''), 'KDKMP ' || initcap(v.type) || ' ' || v.name),
          'subdistrict_name', s.name,
          'opname_count', COALESCE(vo.opname_count, 0),
          'net_diff_value', COALESCE(vo.net_diff_value, 0),
          'closed_shift_count', COALESCE(vs.closed_shift_count, 0),
          'total_diff_cash', COALESCE(vs.total_diff_cash, 0)
        )
        ORDER BY COALESCE(vo.opname_count, 0) DESC, COALESCE(vs.closed_shift_count, 0) DESC, v.name ASC
      ),
      '[]'::jsonb
    )
    INTO v_by_village
    FROM public.villages v
    JOIN public.subdistricts s ON s.id = v.subdistrict_id
    LEFT JOIN village_op vo ON vo.village_id = v.id
    LEFT JOIN village_sh vs ON vs.village_id = v.id
    WHERE (v.is_active = true AND s.is_active = true)
       OR COALESCE(vo.opname_count, 0) > 0
       OR COALESCE(vs.closed_shift_count, 0) > 0;

    WITH sub_op AS (
      SELECT
        v.subdistrict_id,
        COUNT(*)::bigint AS opname_count,
        COALESCE(SUM(so.total_diff_value), 0)::bigint AS net_diff_value
      FROM public.stock_opnames so
      JOIN public.villages v ON v.id = so.village_id
      WHERE so.status = 'finalized'
        AND COALESCE(so.finalized_at, so.updated_at, so.created_at) >= v_start_ts
        AND COALESCE(so.finalized_at, so.updated_at, so.created_at) < v_end_ts
      GROUP BY v.subdistrict_id
    ),
    sub_sh AS (
      SELECT
        v.subdistrict_id,
        COUNT(*)::bigint AS closed_shift_count,
        COALESCE(SUM(COALESCE(cs.diff_cash, 0)), 0)::bigint AS total_diff_cash
      FROM public.cash_shifts cs
      JOIN public.villages v ON v.id = cs.village_id
      WHERE cs.status = 'closed'
        AND cs.closed_at >= v_start_ts
        AND cs.closed_at < v_end_ts
      GROUP BY v.subdistrict_id
    )
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'subdistrict_id', s.id,
          'subdistrict_name', s.name,
          'opname_count', COALESCE(sop.opname_count, 0),
          'net_diff_value', COALESCE(sop.net_diff_value, 0),
          'closed_shift_count', COALESCE(ssh.closed_shift_count, 0),
          'total_diff_cash', COALESCE(ssh.total_diff_cash, 0)
        )
        ORDER BY COALESCE(sop.opname_count, 0) DESC, COALESCE(ssh.closed_shift_count, 0) DESC, s.name ASC
      ),
      '[]'::jsonb
    )
    INTO v_by_subdistrict
    FROM public.subdistricts s
    LEFT JOIN sub_op sop ON sop.subdistrict_id = s.id
    LEFT JOIN sub_sh ssh ON ssh.subdistrict_id = s.id
    WHERE s.is_active = true
       OR COALESCE(sop.opname_count, 0) > 0
       OR COALESCE(ssh.closed_shift_count, 0) > 0;
  END IF;

  RETURN jsonb_build_object(
    'section', v_section,
    'from_date', to_char(v_from, 'YYYY-MM-DD'),
    'to_date', to_char(v_to, 'YYYY-MM-DD'),
    'village_id', p_village,
    'opname_summary', v_opname_summary,
    'opname_by_reason', v_opname_by_reason,
    'opname_sessions', v_opname_sessions,
    'shift_summary', v_shift_summary,
    'shifts', v_shifts,
    'by_village', v_by_village,
    'by_subdistrict', v_by_subdistrict
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_operational_report(UUID, DATE, DATE, TEXT) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_operational_report(UUID, DATE, DATE, TEXT) TO authenticated;
