-- =============================================================================
-- 0024_product_retail_only.sql
-- Pengaturan per KDKMP untuk produk Master (dan lokal) dengan satuan kemasan:
-- - Kolom products.retail_only BOOLEAN NOT NULL DEFAULT true
--   * Default true: produk Master dengan satuan kemasan hanya dijual eceran
--   * Jika diubah false oleh admin KDKMP: dapat dijual eceran maupun kemasan
--     dari stok dasar (stock_qty) yang sama
-- - Backfill produk lokal non-master eksisting yang memiliki pack_unit -> false
-- - Pembaruan trigger protect_master_product_fields() (izinkan edit retail_only)
-- - Pembaruan adopt_master_product(..., p_retail_only BOOLEAN DEFAULT true)
-- - Pembaruan adjust_product_stock, get_village_catalog, & _normalize_order_items_with_packs
-- =============================================================================

-- 1. TAMBAH KOLOM RETAIL_ONLY PADA PUBLIC.PRODUCTS (DEFAULT TRUE)
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS retail_only BOOLEAN NOT NULL DEFAULT true;

-- Produk lokal non-master eksisting yang memang mengonfigurasi kemasan tetap aktif jual kemasan
UPDATE public.products
SET retail_only = false
WHERE master_product_id IS NULL
  AND pack_unit IS NOT NULL
  AND trim(pack_unit) <> ''
  AND pack_qty IS NOT NULL
  AND pack_qty >= 2
  AND COALESCE(purchase_limit_enabled, false) = false;

-- 2. PERBARUI TRIGGER PROTEKSI FIELD MASTER (0018 & 0023)
CREATE OR REPLACE FUNCTION public.protect_master_product_fields()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_via_sync BOOLEAN := COALESCE(current_setting('app.via_master_sync', true), '') = '1';
  v_via_adopt BOOLEAN := COALESCE(current_setting('app.via_master_adopt', true), '') = '1';
  v_via_po BOOLEAN := COALESCE(current_setting('app.via_po_rpc', true), '') = '1';
  v_is_super BOOLEAN := public.is_super_admin();
BEGIN
  -- Produk non-master yang mengaktifkan batas pembelian (subsidi) tidak boleh menyimpan satuan kemasan
  IF NEW.master_product_id IS NULL AND COALESCE(NEW.purchase_limit_enabled, false) THEN
    NEW.pack_unit := NULL;
    NEW.pack_qty := NULL;
  END IF;

  -- Produk subsidi atau tanpa satuan kemasan selalu hanya dijual eceran
  IF COALESCE(NEW.purchase_limit_enabled, false)
     OR NEW.pack_unit IS NULL
     OR trim(NEW.pack_unit) = ''
     OR NEW.pack_qty IS NULL
     OR NEW.pack_qty < 2 THEN
    NEW.retail_only := true;
  ELSIF TG_OP = 'UPDATE'
     AND NEW.master_product_id IS NULL
     AND OLD.master_product_id IS NULL
     AND (OLD.pack_unit IS NULL OR trim(OLD.pack_unit) = '')
     AND NEW.retail_only IS NOT DISTINCT FROM OLD.retail_only THEN
    NEW.retail_only := false;
  END IF;

  IF auth.uid() IS NULL OR v_is_super THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF NEW.master_product_id IS NOT NULL AND NOT v_via_adopt THEN
      RAISE EXCEPTION 'Penambahan produk dari Master Produk wajib melalui fungsi adopt_master_product.'
        USING ERRCODE = '42501';
    END IF;
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF v_via_sync THEN
      RETURN NEW;
    END IF;

    IF NEW.master_product_id IS DISTINCT FROM OLD.master_product_id THEN
      RAISE EXCEPTION 'Referensi Master Produk tidak dapat diubah.'
        USING ERRCODE = '42501';
    END IF;

    IF OLD.master_product_id IS NOT NULL THEN
      IF NEW.name IS DISTINCT FROM OLD.name
         OR NEW.image_url IS DISTINCT FROM OLD.image_url
         OR NEW.category_id IS DISTINCT FROM OLD.category_id
         OR NEW.unit IS DISTINCT FROM OLD.unit
         OR NEW.pack_unit IS DISTINCT FROM OLD.pack_unit
         OR NEW.pack_qty IS DISTINCT FROM OLD.pack_qty
         OR NEW.barcode IS DISTINCT FROM OLD.barcode
         OR NEW.description IS DISTINCT FROM OLD.description
         OR NEW.price IS DISTINCT FROM OLD.price
         OR NEW.original_price IS DISTINCT FROM OLD.original_price
         OR (NOT v_via_po AND NEW.cost_price IS DISTINCT FROM OLD.cost_price) THEN
        RAISE EXCEPTION 'Produk dari Master Produk tidak dapat diubah oleh admin KDKMP.'
          USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- 3. PERBARUI ADOPT_MASTER_PRODUCT (TAMBAH P_RETAIL_ONLY DEFAULT TRUE)
DROP FUNCTION IF EXISTS public.adopt_master_product(UUID, UUID, INTEGER, INTEGER, BOOLEAN, TEXT, BOOLEAN, BOOLEAN, TEXT, INTEGER, TEXT);

CREATE OR REPLACE FUNCTION public.adopt_master_product(
  p_village_id UUID,
  p_master_product_id UUID,
  p_stock_qty INTEGER DEFAULT 0,
  p_min_stock INTEGER DEFAULT 5,
  p_track_stock BOOLEAN DEFAULT true,
  p_stock_status TEXT DEFAULT 'ready',
  p_is_featured BOOLEAN DEFAULT false,
  p_purchase_limit_enabled BOOLEAN DEFAULT false,
  p_purchase_limit_identity TEXT DEFAULT 'ktp',
  p_purchase_limit_max_qty INTEGER DEFAULT 1,
  p_purchase_limit_period TEXT DEFAULT 'daily',
  p_retail_only BOOLEAN DEFAULT true
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_master public.master_products%ROWTYPE;
  v_inserted public.products%ROWTYPE;
  v_category_name TEXT;
  v_kdkmp_name TEXT;
  v_village_name TEXT;
  v_next_sort INTEGER := 1;
  v_stock_qty INTEGER := GREATEST(0, COALESCE(p_stock_qty, 0));
  v_min_stock INTEGER := GREATEST(0, COALESCE(p_min_stock, 5));
  v_track_stock BOOLEAN := COALESCE(p_track_stock, true);
  v_stock_status TEXT := COALESCE(NULLIF(trim(p_stock_status), ''), 'ready');
  v_limit_enabled BOOLEAN := COALESCE(p_purchase_limit_enabled, false);
  v_limit_identity TEXT := lower(COALESCE(NULLIF(trim(p_purchase_limit_identity), ''), 'ktp'));
  v_limit_max_qty INTEGER := GREATEST(1, COALESCE(p_purchase_limit_max_qty, 1));
  v_limit_period TEXT := lower(COALESCE(NULLIF(trim(p_purchase_limit_period), ''), 'daily'));
  v_has_master_pack BOOLEAN := false;
  v_retail_only BOOLEAN := true;
BEGIN
  IF p_village_id IS NULL OR p_master_product_id IS NULL THEN
    RAISE EXCEPTION 'KDKMP dan Master Produk wajib diisi.' USING ERRCODE = '22023';
  END IF;

  IF v_uid IS NULL OR NOT public.is_village_admin(p_village_id) THEN
    RAISE EXCEPTION 'Akses ditolak. Hanya manager KDKMP yang dapat menambahkan produk.'
      USING ERRCODE = '42501';
  END IF;

  IF v_stock_status NOT IN ('ready', 'pre-order', 'habis') THEN
    RAISE EXCEPTION 'Status stok tidak valid.' USING ERRCODE = '22023';
  END IF;

  IF COALESCE(p_stock_qty, 0) < 0 OR COALESCE(p_min_stock, 0) < 0 THEN
    RAISE EXCEPTION 'Stok tidak boleh negatif.' USING ERRCODE = '22023';
  END IF;

  IF v_limit_identity NOT IN ('ktp', 'kk') THEN
    RAISE EXCEPTION 'Jenis identitas pembatasan tidak valid.' USING ERRCODE = '22023';
  END IF;

  IF v_limit_period NOT IN ('daily', 'weekly') THEN
    RAISE EXCEPTION 'Periode pembatasan tidak valid.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_master
  FROM public.master_products
  WHERE id = p_master_product_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Master Produk tidak ditemukan.' USING ERRCODE = 'P0002';
  END IF;

  IF NOT v_master.is_active THEN
    RAISE EXCEPTION 'Master Produk sudah tidak aktif.' USING ERRCODE = '22023';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.products p
    WHERE p.village_id = p_village_id
      AND p.master_product_id = p_master_product_id
  ) THEN
    RAISE EXCEPTION 'Produk master ini sudah digunakan di KDKMP Anda.'
      USING ERRCODE = '23505';
  END IF;

  v_has_master_pack := (
    v_master.pack_unit IS NOT NULL
    AND trim(v_master.pack_unit) <> ''
    AND v_master.pack_qty IS NOT NULL
    AND v_master.pack_qty >= 2
  );

  v_retail_only := CASE
    WHEN v_limit_enabled THEN true
    WHEN NOT v_has_master_pack THEN true
    ELSE COALESCE(p_retail_only, true)
  END;

  SELECT COALESCE(MAX(sort_order), 0) + 1
  INTO v_next_sort
  FROM public.products
  WHERE village_id = p_village_id;

  PERFORM set_config('app.via_master_adopt', '1', true);

  INSERT INTO public.products (
    village_id,
    master_product_id,
    category_id,
    name,
    barcode,
    description,
    price,
    original_price,
    cost_price,
    unit,
    pack_unit,
    pack_qty,
    retail_only,
    stock_status,
    stock_qty,
    min_stock,
    track_stock,
    image_url,
    is_featured,
    sort_order,
    purchase_limit_enabled,
    purchase_limit_identity,
    purchase_limit_max_qty,
    purchase_limit_period
  )
  VALUES (
    p_village_id,
    v_master.id,
    v_master.category_id,
    v_master.name,
    v_master.barcode,
    v_master.description,
    v_master.price,
    v_master.original_price,
    v_master.cost_price,
    v_master.unit,
    v_master.pack_unit,
    v_master.pack_qty,
    v_retail_only,
    v_stock_status,
    v_stock_qty,
    v_min_stock,
    v_track_stock,
    v_master.image_url,
    COALESCE(p_is_featured, false),
    v_next_sort,
    v_limit_enabled,
    v_limit_identity,
    v_limit_max_qty,
    v_limit_period
  )
  RETURNING * INTO v_inserted;

  IF v_inserted.track_stock AND v_inserted.stock_qty > 0 THEN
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
    )
    VALUES (
      v_inserted.village_id,
      v_inserted.id,
      'manual_adjust',
      0,
      v_inserted.stock_qty,
      v_inserted.stock_qty,
      COALESCE(v_inserted.cost_price, 0),
      'products',
      v_inserted.id,
      'Stok awal produk master',
      v_uid
    );
  END IF;

  IF v_inserted.category_id IS NOT NULL THEN
    SELECT name INTO v_category_name
    FROM public.categories
    WHERE id = v_inserted.category_id;
  END IF;

  SELECT
    COALESCE(NULLIF(trim(business_name), ''), 'KDKMP ' || initcap(type) || ' ' || name),
    name
  INTO v_kdkmp_name, v_village_name
  FROM public.villages
  WHERE id = v_inserted.village_id;

  RETURN jsonb_build_object(
    'id', v_inserted.id,
    'village_id', v_inserted.village_id,
    'master_product_id', v_inserted.master_product_id,
    'category_id', v_inserted.category_id,
    'category_name', v_category_name,
    'kdkmp_name', v_kdkmp_name,
    'village_name', v_village_name,
    'name', v_inserted.name,
    'barcode', v_inserted.barcode,
    'description', v_inserted.description,
    'price', v_inserted.price,
    'original_price', v_inserted.original_price,
    'cost_price', v_inserted.cost_price,
    'unit', v_inserted.unit,
    'pack_unit', v_inserted.pack_unit,
    'pack_qty', v_inserted.pack_qty,
    'retail_only', v_inserted.retail_only,
    'stock_status', v_inserted.stock_status,
    'stock_qty', v_inserted.stock_qty,
    'min_stock', v_inserted.min_stock,
    'track_stock', v_inserted.track_stock,
    'image_url', v_inserted.image_url,
    'is_featured', v_inserted.is_featured,
    'sort_order', v_inserted.sort_order,
    'purchase_limit_enabled', v_inserted.purchase_limit_enabled,
    'purchase_limit_identity', v_inserted.purchase_limit_identity,
    'purchase_limit_max_qty', v_inserted.purchase_limit_max_qty,
    'purchase_limit_period', v_inserted.purchase_limit_period,
    'updated_at', v_inserted.updated_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.adopt_master_product(UUID, UUID, INTEGER, INTEGER, BOOLEAN, TEXT, BOOLEAN, BOOLEAN, TEXT, INTEGER, TEXT, BOOLEAN) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.adopt_master_product(UUID, UUID, INTEGER, INTEGER, BOOLEAN, TEXT, BOOLEAN, BOOLEAN, TEXT, INTEGER, TEXT, BOOLEAN) TO authenticated;

-- 4. PERBARUI ADJUST_PRODUCT_STOCK (SERTAKAN RETAIL_ONLY)
CREATE OR REPLACE FUNCTION public.adjust_product_stock(
  p_product_id UUID,
  p_new_qty INTEGER,
  p_note TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_product public.products%ROWTYPE;
  v_updated public.products%ROWTYPE;
  v_movement public.stock_movements%ROWTYPE;
  v_qty_before INTEGER;
  v_qty_delta INTEGER;
  v_note TEXT;
BEGIN
  IF p_product_id IS NULL THEN
    RAISE EXCEPTION 'ID produk wajib diisi.'
      USING ERRCODE = '22023';
  END IF;

  IF p_new_qty IS NULL OR p_new_qty < 0 THEN
    RAISE EXCEPTION 'Jumlah stok baru tidak boleh negatif.'
      USING ERRCODE = '22023';
  END IF;

  SELECT *
  INTO v_product
  FROM public.products
  WHERE id = p_product_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Produk tidak ditemukan.'
      USING ERRCODE = 'P0002';
  END IF;

  IF NOT public.is_village_admin(v_product.village_id) THEN
    RAISE EXCEPTION 'Akses ditolak. Hanya manager KDKMP yang dapat menyesuaikan stok.'
      USING ERRCODE = '42501';
  END IF;

  v_qty_before := COALESCE(v_product.stock_qty, 0);
  v_qty_delta := p_new_qty - v_qty_before;
  v_note := NULLIF(trim(COALESCE(p_note, '')), '');

  UPDATE public.products
  SET stock_qty = p_new_qty
  WHERE id = p_product_id
  RETURNING * INTO v_updated;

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
  )
  VALUES (
    v_updated.village_id,
    v_updated.id,
    'manual_adjust',
    v_qty_before,
    v_qty_delta,
    v_updated.stock_qty,
    COALESCE(v_updated.cost_price, 0),
    'products',
    v_updated.id,
    v_note,
    auth.uid()
  )
  RETURNING * INTO v_movement;

  RETURN jsonb_build_object(
    'product', jsonb_build_object(
      'id', v_updated.id,
      'village_id', v_updated.village_id,
      'master_product_id', v_updated.master_product_id,
      'category_id', v_updated.category_id,
      'name', v_updated.name,
      'barcode', v_updated.barcode,
      'description', v_updated.description,
      'price', v_updated.price,
      'original_price', v_updated.original_price,
      'unit', v_updated.unit,
      'pack_unit', v_updated.pack_unit,
      'pack_qty', v_updated.pack_qty,
      'retail_only', v_updated.retail_only,
      'stock_status', v_updated.stock_status,
      'stock_qty', v_updated.stock_qty,
      'min_stock', v_updated.min_stock,
      'cost_price', v_updated.cost_price,
      'track_stock', v_updated.track_stock,
      'image_url', v_updated.image_url,
      'is_featured', v_updated.is_featured,
      'sort_order', v_updated.sort_order,
      'purchase_limit_enabled', v_updated.purchase_limit_enabled,
      'purchase_limit_identity', v_updated.purchase_limit_identity,
      'purchase_limit_max_qty', v_updated.purchase_limit_max_qty,
      'purchase_limit_period', v_updated.purchase_limit_period,
      'updated_at', v_updated.updated_at
    ),
    'movement', to_jsonb(v_movement)
  );
END;
$$;

-- 5. PERBARUI GET_VILLAGE_CATALOG (SEMBUNYIKAN PACK_UNIT/PACK_QTY SAAT RETAIL_ONLY = TRUE)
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

-- 6. PERBARUI _NORMALIZE_ORDER_ITEMS_WITH_PACKS (BLOKIR PENJUALAN KEMASAN JIKA RETAIL_ONLY = TRUE)
CREATE OR REPLACE FUNCTION public._normalize_order_items_with_packs(
  p_village_id UUID,
  p_items JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_elem JSONB;
  v_raw_pid TEXT;
  v_pid UUID;
  v_prod public.products%ROWTYPE;
  v_qty INTEGER;
  v_req_unit TEXT;
  v_req_factor INTEGER;
  v_has_pack BOOLEAN;
  v_wants_pack BOOLEAN;
  v_factor INTEGER;
  v_unit TEXT;
  v_price INTEGER;
  v_base_qty INTEGER;
  v_out JSONB := '[]'::jsonb;
BEGIN
  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' THEN
    RETURN '[]'::jsonb;
  END IF;

  FOR v_elem IN
    SELECT elem
    FROM jsonb_array_elements(p_items) WITH ORDINALITY AS t(elem, ord)
    ORDER BY ord
  LOOP
    v_raw_pid := COALESCE(NULLIF(trim(COALESCE(v_elem->>'product_id', '')), ''), NULLIF(trim(COALESCE(v_elem->>'id', '')), ''));
    v_qty := GREATEST(1, COALESCE((v_elem->>'qty')::integer, 1));
    v_req_unit := lower(trim(COALESCE(v_elem->>'unit', '')));
    v_req_factor := GREATEST(1, COALESCE((v_elem->>'conversion_factor')::integer, 1));

    IF v_raw_pid IS NOT NULL AND v_raw_pid ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN
      v_pid := v_raw_pid::uuid;
      SELECT * INTO v_prod
      FROM public.products
      WHERE id = v_pid AND village_id = p_village_id;
    ELSE
      v_pid := NULL;
    END IF;

    IF v_pid IS NOT NULL AND FOUND THEN
      v_has_pack := (
        v_prod.pack_unit IS NOT NULL
        AND trim(v_prod.pack_unit) <> ''
        AND v_prod.pack_qty IS NOT NULL
        AND v_prod.pack_qty >= 2
      );

      v_wants_pack := (
        (v_has_pack AND v_req_unit = lower(trim(v_prod.pack_unit)))
        OR (v_req_factor > 1 AND (NOT v_has_pack OR v_req_unit = '' OR v_req_unit = lower(trim(v_prod.pack_unit))))
      );

      IF COALESCE(v_prod.purchase_limit_enabled, false) AND (v_wants_pack OR v_req_factor > 1) THEN
        RAISE EXCEPTION 'Produk "%" dengan pembatasan pembelian hanya dapat dibeli dalam satuan eceran (%).',
          v_prod.name, v_prod.unit
          USING ERRCODE = '22023';
      END IF;

      IF COALESCE(v_prod.retail_only, true) AND (v_wants_pack OR v_req_factor > 1) THEN
        RAISE EXCEPTION 'Produk "%" hanya dijual eceran (%) oleh KDKMP ini.',
          v_prod.name, v_prod.unit
          USING ERRCODE = '22023';
      END IF;

      IF v_wants_pack THEN
        IF NOT v_has_pack THEN
          RAISE EXCEPTION 'Produk "%" tidak tersedia dalam satuan kemasan tersebut.', v_prod.name
            USING ERRCODE = '22023';
        END IF;

        v_factor := v_prod.pack_qty;
        v_unit := v_prod.pack_unit;
        v_price := GREATEST(0, COALESCE(v_prod.price, 0)) * v_factor;
        v_base_qty := v_qty * v_factor;

        v_out := v_out || jsonb_build_array(
          v_elem || jsonb_build_object(
            'unit', v_unit,
            'price', v_price,
            'conversion_factor', v_factor,
            'base_qty', v_base_qty,
            'base_unit', v_prod.unit
          )
        );
      ELSE
        v_factor := 1;
        v_unit := COALESCE(NULLIF(trim(COALESCE(v_elem->>'unit', '')), ''), v_prod.unit);
        v_base_qty := v_qty;

        v_out := v_out || jsonb_build_array(
          v_elem || jsonb_build_object(
            'unit', v_unit,
            'conversion_factor', 1,
            'base_qty', v_base_qty
          )
        );
      END IF;
    ELSE
      v_factor := v_req_factor;
      v_base_qty := v_qty * v_factor;
      v_out := v_out || jsonb_build_array(
        v_elem || jsonb_build_object(
          'conversion_factor', v_factor,
          'base_qty', v_base_qty
        )
      );
    END IF;
  END LOOP;

  RETURN v_out;
END;
$$;

REVOKE ALL ON FUNCTION public._normalize_order_items_with_packs(UUID, JSONB) FROM public, anon, authenticated;
