-- =============================================================================
-- 0026_delivery_and_payment_options.sql
-- Pengaturan layanan pengiriman per KDKMP (delivery_enabled) dan daftar pilihan
-- pembayaran dinamis (payment_methods, default ["Cash"]).
-- =============================================================================

-- 1. TAMBAH KOLOM DELIVERY_ENABLED & PAYMENT_METHODS PADA PUBLIC.VILLAGES
ALTER TABLE public.villages
  ADD COLUMN IF NOT EXISTS delivery_enabled BOOLEAN NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS payment_methods JSONB NOT NULL DEFAULT '["Cash"]'::jsonb;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'villages_payment_methods_check'
      AND conrelid = 'public.villages'::regclass
  ) THEN
    ALTER TABLE public.villages
      ADD CONSTRAINT villages_payment_methods_check CHECK (
        jsonb_typeof(payment_methods) = 'array'
        AND jsonb_array_length(payment_methods) >= 1
      );
  END IF;
END;
$$;

-- 2. PERBARUI VIEW V_VILLAGE_DIRECTORY (APPEND DELIVERY_ENABLED & PAYMENT_METHODS)
CREATE OR REPLACE VIEW public.v_village_directory
WITH (security_invoker = true)
AS
SELECT
  v.id,
  v.code,
  v.name,
  v.slug,
  v.type,
  v.business_name,
  v.whatsapp_number,
  v.address,
  v.gmaps_url,
  v.logo_url,
  to_char(v.opening_hour, 'HH24:MI') AS opening_hour,
  to_char(v.closing_hour, 'HH24:MI') AS closing_hour,
  v.free_delivery_min,
  v.delivery_note,
  v.is_active,
  v.subdistrict_id,
  s.code AS subdistrict_code,
  s.name AS subdistrict_name,
  s.slug AS subdistrict_slug,
  s.sort_order AS subdistrict_sort_order,
  COUNT(p.id)::INTEGER AS product_count,
  COUNT(p.id) FILTER (WHERE p.stock_status <> 'habis')::INTEGER AS ready_product_count,
  v.created_at,
  v.updated_at,
  v.is_temp_closed,
  v.temp_close_note,
  v.delivery_fee,
  v.operating_hours,
  v.delivery_enabled,
  v.payment_methods
FROM public.villages v
JOIN public.subdistricts s ON s.id = v.subdistrict_id
LEFT JOIN public.products p ON p.village_id = v.id
WHERE v.is_active = true
  AND s.is_active = true
GROUP BY
  v.id,
  s.id
ORDER BY
  s.sort_order ASC,
  v.name ASC;

GRANT SELECT ON public.v_village_directory TO anon, authenticated;

-- 3. PERBARUI GET_VILLAGE_CATALOG (SERTAKAN DELIVERY_ENABLED & PAYMENT_METHODS)
CREATE OR REPLACE FUNCTION public.get_village_catalog(
  p_kecamatan TEXT,
  p_desa TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
DECLARE
  v_subdistrict RECORD;
  v_village RECORD;
  v_categories JSONB;
  v_products JSONB;
BEGIN
  IF p_kecamatan IS NULL OR p_desa IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT
    s.id,
    s.code,
    s.name,
    s.slug,
    s.sort_order
  INTO v_subdistrict
  FROM public.subdistricts s
  WHERE s.slug = lower(trim(p_kecamatan))
    AND s.is_active = true
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT
    v.id,
    v.code,
    v.subdistrict_id,
    v.name,
    v.slug,
    v.type,
    v.business_name,
    v.whatsapp_number,
    v.address,
    v.gmaps_url,
    v.logo_url,
    to_char(v.opening_hour, 'HH24:MI') AS opening_hour,
    to_char(v.closing_hour, 'HH24:MI') AS closing_hour,
    v.operating_hours,
    v.delivery_enabled,
    v.payment_methods,
    v.free_delivery_min,
    v.delivery_note,
    v.is_temp_closed,
    v.temp_close_note,
    v.delivery_fee,
    v.is_active,
    v.created_at,
    v.updated_at
  INTO v_village
  FROM public.villages v
  WHERE v.subdistrict_id = v_subdistrict.id
    AND v.slug = lower(trim(p_desa))
    AND v.is_active = true
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', c.id,
        'name', c.name,
        'sort_order', c.sort_order
      )
      ORDER BY c.sort_order ASC, c.name ASC
    ),
    '[]'::jsonb
  )
  INTO v_categories
  FROM public.categories c
  WHERE EXISTS (
    SELECT 1
    FROM public.products p
    WHERE p.village_id = v_village.id
      AND p.category_id = c.id
  );

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', p.id,
        'village_id', p.village_id,
        'master_product_id', p.master_product_id,
        'category_id', p.category_id,
        'category_name', c.name,
        'name', p.name,
        'barcode', p.barcode,
        'description', p.description,
        'price', p.price,
        'original_price', p.original_price,
        'unit', p.unit,
        'pack_unit', CASE WHEN p.purchase_limit_enabled OR COALESCE(p.retail_only, true) THEN NULL ELSE p.pack_unit END,
        'pack_qty', CASE WHEN p.purchase_limit_enabled OR COALESCE(p.retail_only, true) THEN NULL ELSE p.pack_qty END,
        'retail_only', COALESCE(p.retail_only, true),
        'stock_status', p.stock_status,
        'stock_qty', p.stock_qty,
        'track_stock', p.track_stock,
        'image_url', p.image_url,
        'is_featured', p.is_featured,
        'sort_order', p.sort_order,
        'purchase_limit_enabled', p.purchase_limit_enabled,
        'purchase_limit_identity', p.purchase_limit_identity,
        'purchase_limit_max_qty', p.purchase_limit_max_qty,
        'purchase_limit_period', p.purchase_limit_period,
        'updated_at', p.updated_at
      )
      ORDER BY p.sort_order ASC, p.name ASC
    ),
    '[]'::jsonb
  )
  INTO v_products
  FROM public.products p
  LEFT JOIN public.categories c ON c.id = p.category_id
  WHERE p.village_id = v_village.id;

  RETURN jsonb_build_object(
    'subdistrict', jsonb_build_object(
      'id', v_subdistrict.id,
      'code', v_subdistrict.code,
      'name', v_subdistrict.name,
      'slug', v_subdistrict.slug,
      'sort_order', v_subdistrict.sort_order
    ),
    'village', jsonb_build_object(
      'id', v_village.id,
      'code', v_village.code,
      'subdistrict_id', v_village.subdistrict_id,
      'subdistrict_code', v_subdistrict.code,
      'subdistrict_name', v_subdistrict.name,
      'subdistrict_slug', v_subdistrict.slug,
      'name', v_village.name,
      'slug', v_village.slug,
      'type', v_village.type,
      'business_name', v_village.business_name,
      'whatsapp_number', v_village.whatsapp_number,
      'address', v_village.address,
      'gmaps_url', v_village.gmaps_url,
      'logo_url', v_village.logo_url,
      'opening_hour', v_village.opening_hour,
      'closing_hour', v_village.closing_hour,
      'operating_hours', v_village.operating_hours,
      'delivery_enabled', v_village.delivery_enabled,
      'payment_methods', v_village.payment_methods,
      'free_delivery_min', v_village.free_delivery_min,
      'delivery_note', v_village.delivery_note,
      'is_temp_closed', v_village.is_temp_closed,
      'temp_close_note', v_village.temp_close_note,
      'delivery_fee', v_village.delivery_fee,
      'is_active', v_village.is_active,
      'created_at', v_village.created_at,
      'updated_at', v_village.updated_at
    ),
    'categories', v_categories,
    'products', v_products
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.get_village_catalog(TEXT, TEXT) TO anon, authenticated;

-- 4. VALIDASI DELIVERY_ENABLED & PAYMENT_METHODS SAAT CHECKOUT PUBLIK
CREATE OR REPLACE FUNCTION public.submit_public_order(
  p_village_id UUID,
  p_customer_name TEXT,
  p_customer_phone TEXT DEFAULT NULL,
  p_customer_address TEXT DEFAULT NULL,
  p_delivery_method TEXT DEFAULT 'Diantar',
  p_payment_method TEXT DEFAULT 'Cash',
  p_items JSONB DEFAULT '[]'::jsonb,
  p_items_count INTEGER DEFAULT NULL,
  p_total INTEGER DEFAULT NULL,
  p_note TEXT DEFAULT NULL,
  p_customer_nik TEXT DEFAULT NULL,
  p_customer_kk TEXT DEFAULT NULL
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_clean_name TEXT := NULLIF(trim(COALESCE(p_customer_name, '')), '');
  v_clean_phone TEXT := NULLIF(trim(COALESCE(p_customer_phone, '')), '');
  v_clean_address TEXT := NULLIF(trim(COALESCE(p_customer_address, '')), '');
  v_clean_delivery TEXT := COALESCE(NULLIF(trim(COALESCE(p_delivery_method, '')), ''), 'Diantar');
  v_clean_payment TEXT := COALESCE(NULLIF(trim(COALESCE(p_payment_method, '')), ''), 'Cash');
  v_clean_note TEXT := NULLIF(trim(COALESCE(p_note, '')), '');
  v_nik TEXT := NULLIF(regexp_replace(COALESCE(p_customer_nik, ''), '\D', '', 'g'), '');
  v_input_kk TEXT := NULLIF(regexp_replace(COALESCE(p_customer_kk, ''), '\D', '', 'g'), '');
  v_stored_kk TEXT := NULL;
  v_effective_kk TEXT := NULL;
  v_delivery_enabled BOOLEAN := true;
  v_payment_methods JSONB := '["Cash"]'::jsonb;
  v_normalized_items JSONB;
  v_eval JSONB;
  v_has_limited BOOLEAN := false;
  v_items_count INTEGER;
  v_total INTEGER;
  v_order public.orders%ROWTYPE;
BEGIN
  IF p_village_id IS NULL THEN
    RAISE EXCEPTION 'KDKMP wajib dipilih.' USING ERRCODE = '22023';
  END IF;

  SELECT v.delivery_enabled, v.payment_methods
  INTO v_delivery_enabled, v_payment_methods
  FROM public.villages v
  JOIN public.subdistricts s ON s.id = v.subdistrict_id
  WHERE v.id = p_village_id
    AND v.is_active = true
    AND s.is_active = true
  LIMIT 1;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'KDKMP tidak aktif atau tidak ditemukan.' USING ERRCODE = 'P0002';
  END IF;

  IF NOT public.is_village_open_now(p_village_id, now()) THEN
    RAISE EXCEPTION 'Koperasi sedang tutup. Checkout tidak dapat diproses.' USING ERRCODE = 'P0001';
  END IF;

  IF NOT COALESCE(v_delivery_enabled, true) THEN
    IF v_clean_delivery <> 'Ambil di Koperasi' THEN
      RAISE EXCEPTION 'Koperasi ini tidak melayani pengiriman.' USING ERRCODE = '22023';
    END IF;
    v_clean_address := NULL;
  END IF;

  IF jsonb_typeof(v_payment_methods) = 'array'
     AND jsonb_array_length(v_payment_methods) > 0
     AND NOT EXISTS (
       SELECT 1
       FROM jsonb_array_elements_text(v_payment_methods) AS m(val)
       WHERE lower(trim(m.val)) = lower(v_clean_payment)
     ) THEN
    RAISE EXCEPTION 'Pilihan pembayaran tidak tersedia untuk koperasi ini.' USING ERRCODE = '22023';
  END IF;

  IF v_clean_name IS NULL THEN
    RAISE EXCEPTION 'Nama penerima wajib diisi.' USING ERRCODE = '22023';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Keranjang belanja masih kosong.' USING ERRCODE = '22023';
  END IF;

  IF v_nik IS NOT NULL AND v_nik !~ '^[0-9]{16}$' THEN
    RAISE EXCEPTION 'NIK harus 16 digit angka.' USING ERRCODE = '22023';
  END IF;

  IF v_input_kk IS NOT NULL AND v_input_kk !~ '^[0-9]{16}$' THEN
    RAISE EXCEPTION 'No. KK harus 16 digit angka.' USING ERRCODE = '22023';
  END IF;

  v_normalized_items := public._normalize_order_items_with_packs(p_village_id, p_items);

  IF v_nik IS NOT NULL THEN
    SELECT NULLIF(trim(COALESCE(vc.kk_number, '')), '')
    INTO v_stored_kk
    FROM public.village_customers vc
    WHERE vc.village_id = p_village_id
      AND vc.nik = v_nik
    LIMIT 1;
  END IF;

  v_effective_kk := COALESCE(v_stored_kk, v_input_kk);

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
    v_normalized_items,
    NULL,
    false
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
      kk_number = COALESCE(public.village_customers.kk_number, EXCLUDED.kk_number),
      full_name = CASE
        WHEN NULLIF(trim(COALESCE(public.village_customers.full_name, '')), '') IS NULL
          THEN EXCLUDED.full_name
        ELSE public.village_customers.full_name
      END,
      phone = COALESCE(NULLIF(trim(COALESCE(public.village_customers.phone, '')), ''), EXCLUDED.phone),
      address = COALESCE(NULLIF(trim(COALESCE(public.village_customers.address, '')), ''), EXCLUDED.address);
  END IF;

  SELECT COALESCE(SUM(GREATEST(1, COALESCE((elem->>'qty')::integer, 1))), 1)::integer
  INTO v_items_count
  FROM jsonb_array_elements(v_normalized_items) AS elem;

  v_items_count := GREATEST(1, COALESCE(p_items_count, v_items_count));

  SELECT COALESCE(SUM(
    GREATEST(1, COALESCE((elem->>'qty')::integer, 1))
    * GREATEST(0, COALESCE((elem->>'price')::integer, 0))
  ), 0)::integer
  INTO v_total
  FROM jsonb_array_elements(v_normalized_items) AS elem;

  v_total := GREATEST(0, COALESCE(p_total, v_total));

  PERFORM set_config('app.via_public_order_rpc', '1', true);

  INSERT INTO public.orders (
    village_id,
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
    v_clean_name,
    v_clean_phone,
    v_clean_address,
    v_nik,
    v_effective_kk,
    v_clean_delivery,
    v_clean_payment,
    v_normalized_items,
    v_items_count,
    v_total,
    v_total,
    v_clean_note,
    'pending'
  )
  RETURNING * INTO v_order;

  RETURN v_order;
END;
$$;

REVOKE ALL ON FUNCTION public.submit_public_order(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, INTEGER, INTEGER, TEXT, TEXT, TEXT) FROM public;
GRANT EXECUTE ON FUNCTION public.submit_public_order(UUID, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, INTEGER, INTEGER, TEXT, TEXT, TEXT) TO anon, authenticated;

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
