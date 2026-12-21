-- =============================================================================
-- 0028_order_channel_and_wa_stats.sql
-- Pembedaan sumber transaksi ('catalog_wa' vs 'kopdes' vs legacy 'pos') serta
-- pembaruan RPC get_village_stats agar Statistik Checkout WA membaca tabel
-- orders (channel = 'catalog_wa' AND status <> 'cancelled') sehingga transaksi
-- yang dibatalkan atau order manual Kopdes tidak ikut terhitung di Ringkasan.
-- =============================================================================

-- 1. PERLUAS CHECK CONSTRAINT orders.channel & INDEX STATISTIK WA
ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS orders_channel_check;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_channel_check CHECK (channel IN ('catalog_wa', 'kopdes', 'pos'));

CREATE INDEX IF NOT EXISTS idx_orders_channel_status_created
  ON public.orders(channel, status, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_orders_village_channel_status_created
  ON public.orders(village_id, channel, status, created_at DESC);

-- 2. TRIGGER PENGAMAN INSERT PUBLIK (PAKSA channel = 'catalog_wa' UNTUK PUBLIK)
CREATE OR REPLACE FUNCTION public.guard_public_order_store_open()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_via_public BOOLEAN := COALESCE(current_setting('app.via_public_order_rpc', true), '') = '1';
  v_via_admin BOOLEAN := COALESCE(current_setting('app.via_admin_order_rpc', true), '') = '1';
  v_via_pos BOOLEAN := COALESCE(current_setting('app.via_order_rpc', true), '') = '1';
  v_delivery_enabled BOOLEAN := true;
  v_payment_methods JSONB := '["Cash"]'::jsonb;
BEGIN
  IF v_via_admin OR v_via_pos THEN
    RETURN NEW;
  END IF;

  IF NOT v_via_public AND auth.uid() IS NOT NULL AND public.is_village_admin(NEW.village_id) THEN
    RETURN NEW;
  END IF;

  -- Checkout publik selalu tercatat sebagai 'catalog_wa'
  NEW.channel := 'catalog_wa';

  IF NOT public.is_village_open_now(NEW.village_id, now()) THEN
    RAISE EXCEPTION 'Koperasi sedang tutup. Checkout tidak dapat diproses.'
      USING ERRCODE = 'P0001';
  END IF;

  SELECT v.delivery_enabled, v.payment_methods
  INTO v_delivery_enabled, v_payment_methods
  FROM public.villages v
  WHERE v.id = NEW.village_id
  LIMIT 1;

  IF FOUND AND NOT COALESCE(v_delivery_enabled, true) AND NEW.delivery_method <> 'Ambil di Koperasi' THEN
    RAISE EXCEPTION 'Koperasi ini tidak melayani pengiriman.'
      USING ERRCODE = '22023';
  END IF;

  IF FOUND
     AND jsonb_typeof(v_payment_methods) = 'array'
     AND jsonb_array_length(v_payment_methods) > 0
     AND NOT EXISTS (
       SELECT 1
       FROM jsonb_array_elements_text(v_payment_methods) AS m(val)
       WHERE lower(trim(m.val)) = lower(trim(COALESCE(NEW.payment_method, '')))
     ) THEN
    RAISE EXCEPTION 'Pilihan pembayaran tidak tersedia untuk koperasi ini.'
      USING ERRCODE = '22023';
  END IF;

  RETURN NEW;
END;
$$;

-- 3. PERBARUI save_admin_order_with_limits AGAR ORDER BARU ADMIN BER-CHANNEL 'kopdes'
CREATE OR REPLACE FUNCTION public.save_admin_order_with_limits(
  p_village_id UUID,
  p_order_id UUID DEFAULT NULL,
  p_customer_name TEXT DEFAULT '',
  p_customer_phone TEXT DEFAULT NULL,
  p_customer_address TEXT DEFAULT NULL,
  p_delivery_method TEXT DEFAULT 'Diantar',
  p_payment_method TEXT DEFAULT 'COD',
  p_items JSONB DEFAULT '[]'::jsonb,
  p_items_count INTEGER DEFAULT NULL,
  p_total INTEGER DEFAULT NULL,
  p_note TEXT DEFAULT NULL,
  p_customer_nik TEXT DEFAULT NULL,
  p_customer_kk TEXT DEFAULT NULL,
  p_allow_override_kk BOOLEAN DEFAULT false
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_existing public.orders%ROWTYPE;
  v_clean_name TEXT := NULLIF(trim(COALESCE(p_customer_name, '')), '');
  v_clean_phone TEXT := NULLIF(trim(COALESCE(p_customer_phone, '')), '');
  v_clean_address TEXT := NULLIF(trim(COALESCE(p_customer_address, '')), '');
  v_clean_delivery TEXT := COALESCE(NULLIF(trim(COALESCE(p_delivery_method, '')), ''), 'Diantar');
  v_clean_payment TEXT := COALESCE(NULLIF(trim(COALESCE(p_payment_method, '')), ''), 'COD');
  v_clean_note TEXT := NULLIF(trim(COALESCE(p_note, '')), '');
  v_nik TEXT := NULLIF(regexp_replace(COALESCE(p_customer_nik, ''), '\D', '', 'g'), '');
  v_input_kk TEXT := NULLIF(regexp_replace(COALESCE(p_customer_kk, ''), '\D', '', 'g'), '');
  v_stored_kk TEXT := NULL;
  v_effective_kk TEXT := NULL;
  v_eval JSONB;
  v_has_limited BOOLEAN := false;
  v_items_count INTEGER;
  v_total INTEGER;
  v_order public.orders%ROWTYPE;
  v_items_to_check JSONB;
BEGIN
  IF v_uid IS NULL OR p_village_id IS NULL OR NOT public.is_village_admin(p_village_id) THEN
    RAISE EXCEPTION 'Akses ditolak.' USING ERRCODE = '42501';
  END IF;

  IF v_clean_name IS NULL THEN
    RAISE EXCEPTION 'Nama pemesan wajib diisi.' USING ERRCODE = '22023';
  END IF;

  IF v_nik IS NOT NULL AND v_nik !~ '^[0-9]{16}$' THEN
    RAISE EXCEPTION 'NIK harus 16 digit angka.' USING ERRCODE = '22023';
  END IF;

  IF v_input_kk IS NOT NULL AND v_input_kk !~ '^[0-9]{16}$' THEN
    RAISE EXCEPTION 'No. KK harus 16 digit angka.' USING ERRCODE = '22023';
  END IF;

  IF p_order_id IS NOT NULL THEN
    SELECT * INTO v_existing
    FROM public.orders
    WHERE id = p_order_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Transaksi tidak ditemukan.' USING ERRCODE = 'P0002';
    END IF;

    IF v_existing.village_id <> p_village_id THEN
      RAISE EXCEPTION 'Akses ditolak.' USING ERRCODE = '42501';
    END IF;

    IF v_existing.status IN ('completed', 'cancelled') THEN
      RAISE EXCEPTION 'Transaksi dengan status selesai atau dibatalkan tidak dapat diubah.' USING ERRCODE = '22023';
    END IF;

    v_items_to_check := CASE
      WHEN v_existing.stock_deducted THEN v_existing.items
      ELSE public._normalize_order_items_with_packs(p_village_id, p_items)
    END;
  ELSE
    v_items_to_check := public._normalize_order_items_with_packs(p_village_id, p_items);
  END IF;

  IF v_items_to_check IS NULL OR jsonb_typeof(v_items_to_check) <> 'array' OR jsonb_array_length(v_items_to_check) = 0 THEN
    RAISE EXCEPTION 'Daftar produk tidak boleh kosong.' USING ERRCODE = '22023';
  END IF;

  IF v_nik IS NOT NULL THEN
    SELECT NULLIF(trim(COALESCE(vc.kk_number, '')), '')
    INTO v_stored_kk
    FROM public.village_customers vc
    WHERE vc.village_id = p_village_id
      AND vc.nik = v_nik
    LIMIT 1;
  END IF;

  IF COALESCE(p_allow_override_kk, false) AND v_input_kk IS NOT NULL THEN
    v_effective_kk := v_input_kk;
  ELSE
    v_effective_kk := COALESCE(v_stored_kk, v_input_kk);
  END IF;

  IF v_effective_kk IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtext(p_village_id::text || ':kk:' || v_effective_kk));
  END IF;
  IF v_nik IS NOT NULL THEN
    PERFORM pg_advisory_xact_lock(hashtext(p_village_id::text || ':nik:' || v_nik));
  END IF;

  v_eval := public._evaluate_purchase_limits(
    p_village_id,
    v_nik,
    v_effective_kk,
    v_items_to_check,
    p_order_id,
    COALESCE(p_allow_override_kk, false)
  );

  v_has_limited := COALESCE((v_eval->>'has_limited_items')::boolean, false);

  IF v_has_limited THEN
    IF v_nik IS NULL THEN
      RAISE EXCEPTION 'NIK (16 digit) wajib diisi untuk produk dengan pembatasan pembelian.' USING ERRCODE = '22023';
    END IF;
    IF NOT COALESCE((v_eval->>'allowed')::boolean, false) THEN
      RAISE EXCEPTION '%', COALESCE(NULLIF(v_eval->>'reason', ''), 'Melebihi batas pembelian produk.')
        USING ERRCODE = '22023';
    END IF;
  END IF;

  IF v_nik IS NOT NULL THEN
    INSERT INTO public.village_customers (
      village_id,
      nik,
      kk_number,
      full_name,
      phone,
      address
    )
    VALUES (
      p_village_id,
      v_nik,
      v_effective_kk,
      v_clean_name,
      v_clean_phone,
      v_clean_address
    )
    ON CONFLICT (village_id, nik) DO UPDATE
    SET
      kk_number = CASE
        WHEN COALESCE(p_allow_override_kk, false) AND EXCLUDED.kk_number IS NOT NULL THEN EXCLUDED.kk_number
        ELSE COALESCE(public.village_customers.kk_number, EXCLUDED.kk_number)
      END,
      full_name = COALESCE(EXCLUDED.full_name, public.village_customers.full_name),
      phone = COALESCE(EXCLUDED.phone, public.village_customers.phone),
      address = COALESCE(EXCLUDED.address, public.village_customers.address);
  END IF;

  SELECT COALESCE(SUM(GREATEST(1, COALESCE((elem->>'qty')::integer, 1))), 1)::integer
  INTO v_items_count
  FROM jsonb_array_elements(v_items_to_check) AS elem;
  v_items_count := GREATEST(1, COALESCE(p_items_count, v_items_count));

  SELECT COALESCE(SUM(
    GREATEST(1, COALESCE((elem->>'qty')::integer, 1))
    * GREATEST(0, COALESCE((elem->>'price')::integer, 0))
  ), 0)::integer
  INTO v_total
  FROM jsonb_array_elements(v_items_to_check) AS elem;
  v_total := GREATEST(0, COALESCE(p_total, v_total));

  PERFORM set_config('app.via_admin_order_rpc', '1', true);

  IF p_order_id IS NOT NULL THEN
    UPDATE public.orders
    SET
      customer_name = v_clean_name,
      customer_phone = v_clean_phone,
      customer_address = v_clean_address,
      customer_nik = v_nik,
      customer_kk = v_effective_kk,
      delivery_method = v_clean_delivery,
      payment_method = v_clean_payment,
      note = v_clean_note,
      items = CASE WHEN v_existing.stock_deducted THEN items ELSE v_items_to_check END,
      items_count = CASE WHEN v_existing.stock_deducted THEN items_count ELSE v_items_count END,
      total = CASE WHEN v_existing.stock_deducted THEN total ELSE v_total END,
      subtotal = CASE WHEN v_existing.stock_deducted THEN subtotal ELSE v_total END
    WHERE id = p_order_id
    RETURNING * INTO v_order;
  ELSE
    INSERT INTO public.orders (
      village_id,
      channel,
      customer_name,
      customer_phone,
      customer_address,
      customer_nik,
      customer_kk,
      delivery_method,
      payment_method,
      items,
      items_count,
      total,
      subtotal,
      note,
      status
    )
    VALUES (
      p_village_id,
      'kopdes',
      v_clean_name,
      v_clean_phone,
      v_clean_address,
      v_nik,
      v_effective_kk,
      v_clean_delivery,
      v_clean_payment,
      v_items_to_check,
      v_items_count,
      v_total,
      v_total,
      v_clean_note,
      'pending'
    )
    RETURNING * INTO v_order;
  END IF;

  RETURN v_order;
END;
$$;

REVOKE ALL ON FUNCTION public.save_admin_order_with_limits(UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, INTEGER, INTEGER, TEXT, TEXT, TEXT, BOOLEAN) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.save_admin_order_with_limits(UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, INTEGER, INTEGER, TEXT, TEXT, TEXT, BOOLEAN) TO authenticated;

-- 4. PERBARUI get_village_stats: SUMBER DARI orders (channel = 'catalog_wa' AND status <> 'cancelled')
CREATE OR REPLACE FUNCTION public.get_village_stats(
  p_village UUID DEFAULT NULL,
  p_days INTEGER DEFAULT 7
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_days INTEGER;
  v_start_time TIMESTAMPTZ;
  v_checkout_count BIGINT := 0;
  v_total_value BIGINT := 0;
  v_average_value BIGINT := 0;
  v_top_products JSONB := '[]'::jsonb;
  v_daily_stats JSONB := '[]'::jsonb;
  v_by_village JSONB := '[]'::jsonb;
  v_by_subdistrict JSONB := '[]'::jsonb;
BEGIN
  IF p_village IS NOT NULL THEN
    IF NOT (public.is_super_admin() OR public.is_village_admin(p_village)) THEN
      RAISE EXCEPTION 'Akses ditolak.' USING ERRCODE = '42501';
    END IF;
  ELSE
    IF NOT public.is_super_admin() THEN
      RAISE EXCEPTION 'Akses ditolak. Agregat seluruh koperasi hanya untuk super admin.'
        USING ERRCODE = '42501';
    END IF;
  END IF;

  v_days := GREATEST(COALESCE(p_days, 7), 1);
  v_start_time := (date_trunc('day', now() AT TIME ZONE 'Asia/Jakarta') - ((v_days - 1) || ' days')::interval) AT TIME ZONE 'Asia/Jakarta';

  -- Ringkasan metrik (hanya checkout WA aktif/selesai, tidak termasuk cancelled & order kopdes/pos)
  SELECT
    COUNT(*)::bigint,
    COALESCE(SUM(o.total), 0)::bigint
  INTO
    v_checkout_count,
    v_total_value
  FROM public.orders o
  WHERE (p_village IS NULL OR o.village_id = p_village)
    AND COALESCE(NULLIF(trim(o.channel), ''), 'catalog_wa') = 'catalog_wa'
    AND o.status <> 'cancelled'
    AND o.created_at >= v_start_time;

  IF v_checkout_count > 0 THEN
    v_average_value := ROUND(v_total_value::numeric / v_checkout_count)::bigint;
  ELSE
    v_average_value := 0;
  END IF;

  -- Top 5 Produk Checkout WA
  WITH unnested_items AS (
    SELECT
      COALESCE(NULLIF(item->>'product_id', ''), NULLIF(item->>'id', '')) AS product_id_str,
      COALESCE((item->>'qty')::numeric, 0) AS qty,
      COALESCE((item->>'price')::numeric, 0) AS price
    FROM public.orders o,
    jsonb_array_elements(COALESCE(o.items, '[]'::jsonb)) AS item
    WHERE (p_village IS NULL OR o.village_id = p_village)
      AND COALESCE(NULLIF(trim(o.channel), ''), 'catalog_wa') = 'catalog_wa'
      AND o.status <> 'cancelled'
      AND o.created_at >= v_start_time
  ),
  aggregated_products AS (
    SELECT
      ui.product_id_str AS product_id,
      COALESCE(p.name, 'Produk Tidak Diketahui') AS name,
      SUM(ui.qty)::bigint AS qty,
      SUM(ui.qty * ui.price)::bigint AS total_value
    FROM unnested_items ui
    LEFT JOIN public.products p ON p.id::text = ui.product_id_str
    GROUP BY ui.product_id_str, p.name
    ORDER BY qty DESC, total_value DESC
    LIMIT 5
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'product_id', ap.product_id,
        'name', ap.name,
        'qty', ap.qty,
        'total_value', ap.total_value
      )
    ),
    '[]'::jsonb
  )
  INTO v_top_products
  FROM aggregated_products ap;

  -- Statistik Harian
  WITH day_series AS (
    SELECT (date_trunc('day', now() AT TIME ZONE 'Asia/Jakarta') - (n || ' days')::interval)::date AS day_date
    FROM generate_series(v_days - 1, 0, -1) AS n
  ),
  daily_agg AS (
    SELECT
      (o.created_at AT TIME ZONE 'Asia/Jakarta')::date AS order_date,
      COUNT(*)::bigint AS checkout_count,
      COALESCE(SUM(o.total), 0)::bigint AS total_value
    FROM public.orders o
    WHERE (p_village IS NULL OR o.village_id = p_village)
      AND COALESCE(NULLIF(trim(o.channel), ''), 'catalog_wa') = 'catalog_wa'
      AND o.status <> 'cancelled'
      AND o.created_at >= v_start_time
    GROUP BY (o.created_at AT TIME ZONE 'Asia/Jakarta')::date
  )
  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'date', to_char(ds.day_date, 'YYYY-MM-DD'),
        'day_label', to_char(ds.day_date, 'DD/MM'),
        'checkout_count', COALESCE(da.checkout_count, 0),
        'total_value', COALESCE(da.total_value, 0)
      )
      ORDER BY ds.day_date ASC
    ),
    '[]'::jsonb
  )
  INTO v_daily_stats
  FROM day_series ds
  LEFT JOIN daily_agg da ON da.order_date = ds.day_date;

  -- Agregasi per Koperasi (khusus super admin)
  IF p_village IS NULL THEN
    WITH village_orders AS (
      SELECT
        o.village_id,
        COUNT(*)::bigint AS checkout_count,
        COALESCE(SUM(o.total), 0)::bigint AS total_value
      FROM public.orders o
      WHERE COALESCE(NULLIF(trim(o.channel), ''), 'catalog_wa') = 'catalog_wa'
        AND o.status <> 'cancelled'
        AND o.created_at >= v_start_time
      GROUP BY o.village_id
    )
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'village_id', v.id,
          'village_name', v.business_name,
          'village_type', v.type,
          'village_slug', v.slug,
          'subdistrict_name', s.name,
          'subdistrict_slug', s.slug,
          'checkout_count', COALESCE(vo.checkout_count, 0),
          'total_value', COALESCE(vo.total_value, 0)
        )
        ORDER BY COALESCE(vo.total_value, 0) DESC, COALESCE(vo.checkout_count, 0) DESC, v.name ASC
      ),
      '[]'::jsonb
    )
    INTO v_by_village
    FROM public.villages v
    JOIN public.subdistricts s ON s.id = v.subdistrict_id
    LEFT JOIN village_orders vo ON vo.village_id = v.id
    WHERE v.is_active = true OR COALESCE(vo.checkout_count, 0) > 0;

    -- Agregasi per Kecamatan (khusus super admin)
    WITH subdistrict_orders AS (
      SELECT
        v.subdistrict_id,
        COUNT(*)::bigint AS checkout_count,
        COALESCE(SUM(o.total), 0)::bigint AS total_value
      FROM public.orders o
      JOIN public.villages v ON v.id = o.village_id
      WHERE COALESCE(NULLIF(trim(o.channel), ''), 'catalog_wa') = 'catalog_wa'
        AND o.status <> 'cancelled'
        AND o.created_at >= v_start_time
      GROUP BY v.subdistrict_id
    )
    SELECT COALESCE(
      jsonb_agg(
        jsonb_build_object(
          'subdistrict_id', s.id,
          'subdistrict_name', s.name,
          'subdistrict_slug', s.slug,
          'checkout_count', COALESCE(so.checkout_count, 0),
          'total_value', COALESCE(so.total_value, 0)
        )
        ORDER BY COALESCE(so.total_value, 0) DESC, COALESCE(so.checkout_count, 0) DESC, s.name ASC
      ),
      '[]'::jsonb
    )
    INTO v_by_subdistrict
    FROM public.subdistricts s
    LEFT JOIN subdistrict_orders so ON so.subdistrict_id = s.id
    WHERE s.is_active = true OR COALESCE(so.checkout_count, 0) > 0;
  END IF;

  RETURN jsonb_build_object(
    'period_days', v_days,
    'summary', jsonb_build_object(
      'checkout_count', v_checkout_count,
      'total_value', v_total_value,
      'average_value', v_average_value
    ),
    'top_products', v_top_products,
    'daily_stats', v_daily_stats,
    'by_village', v_by_village,
    'by_subdistrict', v_by_subdistrict
  );
END;
$$;

REVOKE ALL ON FUNCTION public.get_village_stats(UUID, INTEGER) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_village_stats(UUID, INTEGER) TO authenticated;
