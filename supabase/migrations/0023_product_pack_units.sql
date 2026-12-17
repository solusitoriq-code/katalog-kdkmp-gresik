-- =============================================================================
-- 0023_product_pack_units.sql
-- Dukungan Multi-Satuan Jual (Eceran + Karton/Kemasan) dalam 1 Stok Dasar:
-- - Seed satuan 'karton' & 'ctn' pada public.product_units
-- - Kolom pack_unit & pack_qty pada public.master_products & public.products
-- - Sinkronisasi & proteksi field kemasan pada produk adopsi Master (0018)
-- - Produk dengan batas pembelian KTP/KK (subsidi) khusus eceran saja
-- - Normalisasi & validasi item transaksi (orders) beserta potong stok base_qty
-- - Dukungan satuan kemasan pada Catatan PO (create_po_note & approve_po_note)
-- =============================================================================

-- 1. SEED SATUAN KARTON & CTN PADA PRODUCT_UNITS
INSERT INTO public.product_units (name, sort_order)
VALUES
  ('karton', 11),
  ('ctn', 12)
ON CONFLICT DO NOTHING;

-- 2. TAMBAH KOLOM PACK_UNIT & PACK_QTY PADA MASTER_PRODUCTS & PRODUCTS
ALTER TABLE public.master_products
  ADD COLUMN IF NOT EXISTS pack_unit VARCHAR(30) NULL,
  ADD COLUMN IF NOT EXISTS pack_qty INTEGER NULL;

ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS pack_unit VARCHAR(30) NULL,
  ADD COLUMN IF NOT EXISTS pack_qty INTEGER NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'master_products_pack_pair_check'
      AND conrelid = 'public.master_products'::regclass
  ) THEN
    ALTER TABLE public.master_products
      ADD CONSTRAINT master_products_pack_pair_check
      CHECK (
        (pack_unit IS NULL AND pack_qty IS NULL)
        OR (
          pack_unit IS NOT NULL
          AND TRIM(pack_unit) <> ''
          AND pack_qty IS NOT NULL
          AND pack_qty >= 2
          AND LOWER(TRIM(pack_unit)) <> LOWER(TRIM(unit))
        )
      );
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'products_pack_pair_check'
      AND conrelid = 'public.products'::regclass
  ) THEN
    ALTER TABLE public.products
      ADD CONSTRAINT products_pack_pair_check
      CHECK (
        (pack_unit IS NULL AND pack_qty IS NULL)
        OR (
          pack_unit IS NOT NULL
          AND TRIM(pack_unit) <> ''
          AND pack_qty IS NOT NULL
          AND pack_qty >= 2
          AND LOWER(TRIM(pack_unit)) <> LOWER(TRIM(unit))
        )
      );
  END IF;
END;
$$;

-- 3. PERBARUI SINKRONISASI MASTER_PRODUCTS -> PRODUCTS (0018)
CREATE OR REPLACE FUNCTION public.sync_master_product_to_products()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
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
     OR NEW.cost_price IS DISTINCT FROM OLD.cost_price THEN
    PERFORM set_config('app.via_master_sync', '1', true);

    UPDATE public.products
    SET
      name = NEW.name,
      image_url = NEW.image_url,
      category_id = NEW.category_id,
      unit = NEW.unit,
      pack_unit = NEW.pack_unit,
      pack_qty = NEW.pack_qty,
      barcode = NEW.barcode,
      description = NEW.description,
      price = NEW.price,
      original_price = NEW.original_price,
      cost_price = NEW.cost_price
    WHERE master_product_id = NEW.id;
  END IF;

  RETURN NEW;
END;
$$;

-- 4. PERBARUI PROTEKSI FIELD MASTER & PRODUK SUBSIDI KHUSUS ECERAN (0018)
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

-- 5. PERBARUI ADOPT_MASTER_PRODUCT (SERTAKAN PACK_UNIT & PACK_QTY)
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
  p_purchase_limit_period TEXT DEFAULT 'daily'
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

-- 6. PERBARUI ADJUST_PRODUCT_STOCK (SERTAKAN PACK_UNIT & PACK_QTY)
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

-- 7. PERBARUI GET_VILLAGE_CATALOG (SERTAKAN PACK_UNIT/PACK_QTY, SEMBUNYIKAN JIKA PRODUK SUBSIDI)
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
        'pack_unit', CASE WHEN p.purchase_limit_enabled THEN NULL ELSE p.pack_unit END,
        'pack_qty', CASE WHEN p.purchase_limit_enabled THEN NULL ELSE p.pack_qty END,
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

-- 8. HELPER INTERNAL NORMALISASI ITEM ORDER & VALIDASI SATUAN KEMASAN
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

-- Trigger BEFORE INSERT/UPDATE pada public.orders (berjalan sebelum guard lain via awalan 01)
CREATE OR REPLACE FUNCTION public.normalize_order_pack_units_trigger()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND COALESCE(OLD.stock_deducted, false) = true THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'INSERT' OR (TG_OP = 'UPDATE' AND NEW.items IS DISTINCT FROM OLD.items) THEN
    IF jsonb_typeof(NEW.items) = 'array' THEN
      NEW.items := public._normalize_order_items_with_packs(NEW.village_id, NEW.items);
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_01_normalize_order_pack_units ON public.orders;
CREATE TRIGGER trg_01_normalize_order_pack_units
  BEFORE INSERT OR UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.normalize_order_pack_units_trigger();

-- 9. PERBARUI _EVALUATE_PURCHASE_LIMITS (BLOKIR KEMASAN UNTUK PRODUK SUBSIDI & HITUNG BASE_QTY)
CREATE OR REPLACE FUNCTION public._evaluate_purchase_limits(
  p_village_id UUID,
  p_nik TEXT,
  p_kk_number TEXT DEFAULT NULL,
  p_items JSONB DEFAULT '[]'::jsonb,
  p_exclude_order_id UUID DEFAULT NULL,
  p_allow_override_kk BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_nik TEXT := NULLIF(regexp_replace(COALESCE(p_nik, ''), '\D', '', 'g'), '');
  v_input_kk TEXT := NULLIF(regexp_replace(COALESCE(p_kk_number, ''), '\D', '', 'g'), '');
  v_nik_valid BOOLEAN := false;
  v_kk_input_valid BOOLEAN := false;
  v_cust public.village_customers%ROWTYPE;
  v_nik_registered BOOLEAN := false;
  v_stored_kk TEXT := NULL;
  v_has_kk BOOLEAN := false;
  v_effective_kk TEXT := NULL;
  v_today DATE := (now() AT TIME ZONE 'Asia/Jakarta')::date;
  v_has_limited_items BOOLEAN := false;
  v_requires_kk BOOLEAN := false;
  v_all_allowed BOOLEAN := true;
  v_first_reason TEXT := NULL;
  v_results JSONB := '[]'::jsonb;
  v_req RECORD;
  v_window_start DATE;
  v_window_start_ts TIMESTAMPTZ;
  v_used_qty INTEGER;
  v_oldest_tx_date DATE;
  v_remaining_qty INTEGER;
  v_item_allowed BOOLEAN;
  v_item_reason TEXT;
  v_next_date DATE;
  v_next_date_label TEXT;
  v_id_label TEXT;
BEGIN
  v_nik_valid := (v_nik IS NOT NULL AND v_nik ~ '^[0-9]{16}$');
  v_kk_input_valid := (v_input_kk IS NOT NULL AND v_input_kk ~ '^[0-9]{16}$');

  IF v_nik_valid THEN
    SELECT * INTO v_cust
    FROM public.village_customers
    WHERE village_id = p_village_id
      AND nik = v_nik
    LIMIT 1;

    IF FOUND THEN
      v_nik_registered := true;
      v_stored_kk := NULLIF(trim(COALESCE(v_cust.kk_number, '')), '');
    END IF;
  END IF;

  v_has_kk := (v_stored_kk IS NOT NULL);

  IF p_allow_override_kk AND v_kk_input_valid THEN
    v_effective_kk := v_input_kk;
  ELSIF v_has_kk THEN
    v_effective_kk := v_stored_kk;
  ELSIF v_kk_input_valid THEN
    v_effective_kk := v_input_kk;
  ELSE
    v_effective_kk := NULL;
  END IF;

  FOR v_req IN
    WITH parsed_items AS (
      SELECT
        COALESCE(NULLIF(elem->>'product_id', ''), NULLIF(elem->>'id', '')) AS raw_pid,
        GREATEST(1, COALESCE((elem->>'qty')::integer, 1)) AS qty,
        GREATEST(1, COALESCE((elem->>'conversion_factor')::integer, 1)) AS conv_factor,
        lower(trim(COALESCE(elem->>'unit', ''))) AS req_unit
      FROM jsonb_array_elements(
        CASE WHEN jsonb_typeof(p_items) = 'array' THEN p_items ELSE '[]'::jsonb END
      ) AS elem
    ),
    matched_items AS (
      SELECT
        p.id AS product_id,
        p.name AS product_name,
        p.unit,
        p.pack_unit,
        p.purchase_limit_identity,
        GREATEST(1, COALESCE(p.purchase_limit_max_qty, 1)) AS purchase_limit_max_qty,
        p.purchase_limit_period,
        p.sort_order,
        pi.qty,
        pi.conv_factor,
        (
          pi.conv_factor > 1
          OR (
            p.pack_unit IS NOT NULL
            AND trim(p.pack_unit) <> ''
            AND pi.req_unit = lower(trim(p.pack_unit))
          )
        ) AS is_pack_req
      FROM parsed_items pi
      JOIN public.products p
        ON pi.raw_pid ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
       AND p.id = pi.raw_pid::uuid
      WHERE p.village_id = p_village_id
        AND p.purchase_limit_enabled = true
    ),
    agg_items AS (
      SELECT
        product_id,
        product_name,
        unit,
        purchase_limit_identity,
        purchase_limit_max_qty,
        purchase_limit_period,
        sort_order,
        SUM(qty * conv_factor)::integer AS requested_qty,
        BOOL_OR(is_pack_req) AS has_pack_req
      FROM matched_items
      GROUP BY 1, 2, 3, 4, 5, 6, 7
    )
    SELECT *
    FROM agg_items
    ORDER BY sort_order ASC, product_name ASC
  LOOP
    v_has_limited_items := true;
    v_id_label := CASE WHEN v_req.purchase_limit_identity = 'kk' THEN 'KK' ELSE 'KTP' END;

    IF v_req.purchase_limit_identity = 'kk' AND NOT v_has_kk THEN
      v_requires_kk := true;
    END IF;

    v_window_start := CASE
      WHEN v_req.purchase_limit_period = 'weekly' THEN (v_today - 6)
      ELSE v_today
    END;
    v_window_start_ts := (v_window_start::timestamp AT TIME ZONE 'Asia/Jakarta');

    v_used_qty := 0;
    v_oldest_tx_date := NULL;

    IF (v_req.purchase_limit_identity = 'ktp' AND v_nik_valid)
       OR (v_req.purchase_limit_identity = 'kk' AND v_effective_kk IS NOT NULL) THEN
      SELECT
        COALESCE(
          SUM(
            COALESCE(
              NULLIF(it->>'base_qty', '')::integer,
              GREATEST(0, COALESCE((it->>'qty')::integer, 0))
                * GREATEST(1, COALESCE((it->>'conversion_factor')::integer, 1))
            )
          ),
          0
        )::integer,
        MIN((o.created_at AT TIME ZONE 'Asia/Jakarta')::date)
      INTO v_used_qty, v_oldest_tx_date
      FROM public.orders o
      CROSS JOIN LATERAL jsonb_array_elements(
        CASE WHEN jsonb_typeof(o.items) = 'array' THEN o.items ELSE '[]'::jsonb END
      ) AS it
      WHERE o.village_id = p_village_id
        AND o.status <> 'cancelled'
        AND (p_exclude_order_id IS NULL OR o.id <> p_exclude_order_id)
        AND o.created_at >= v_window_start_ts
        AND COALESCE(NULLIF(it->>'product_id', ''), NULLIF(it->>'id', '')) = v_req.product_id::text
        AND (
          (v_req.purchase_limit_identity = 'ktp' AND o.customer_nik = v_nik)
          OR
          (
            v_req.purchase_limit_identity = 'kk'
            AND (
              o.customer_kk = v_effective_kk
              OR o.customer_nik IN (
                SELECT vc.nik
                FROM public.village_customers vc
                WHERE vc.village_id = p_village_id
                  AND vc.kk_number = v_effective_kk
              )
            )
          )
        );
    END IF;

    v_remaining_qty := GREATEST(0, v_req.purchase_limit_max_qty - v_used_qty);
    v_item_allowed := true;
    v_item_reason := NULL;
    v_next_date := NULL;

    IF v_req.has_pack_req THEN
      v_item_allowed := false;
      v_item_reason := 'Produk ' || v_req.product_name || ' dengan pembatasan pembelian hanya dapat dibeli eceran (' || v_req.unit || ').';
    ELSIF NOT v_nik_valid THEN
      v_item_allowed := false;
      v_item_reason := 'NIK wajib 16 digit angka.';
    ELSIF v_req.purchase_limit_identity = 'kk' AND v_effective_kk IS NULL THEN
      v_item_allowed := false;
      v_item_reason := 'No. KK (16 digit) wajib diisi untuk pembelian ' || v_req.product_name || '.';
    ELSIF v_req.requested_qty > v_remaining_qty THEN
      v_item_allowed := false;
      v_next_date := CASE
        WHEN v_req.purchase_limit_period = 'weekly' THEN COALESCE(v_oldest_tx_date, v_today) + 7
        ELSE v_today + 1
      END;
      v_next_date_label := to_char(v_next_date, 'DD/MM/YYYY');

      IF v_remaining_qty = 0 THEN
        v_item_reason := 'Kuota ' || v_req.product_name || ' untuk ' || v_id_label || ' ini sudah habis (' ||
          v_used_qty || '/' || v_req.purchase_limit_max_qty || ' ' ||
          CASE WHEN v_req.purchase_limit_period = 'weekly' THEN 'dalam 7 hari terakhir' ELSE 'hari ini' END ||
          '). Bisa beli lagi mulai ' || v_next_date_label || '.';
      ELSE
        v_item_reason := 'Jumlah ' || v_req.product_name || ' melebihi sisa kuota ' || v_id_label ||
          ' (sisa ' || v_remaining_qty || ' dari maks. ' || v_req.purchase_limit_max_qty || ' ' ||
          CASE WHEN v_req.purchase_limit_period = 'weekly' THEN 'per 7 hari' ELSE 'hari ini' END || ').';
      END IF;
    END IF;

    IF NOT v_item_allowed THEN
      v_all_allowed := false;
      IF v_first_reason IS NULL THEN
        v_first_reason := v_item_reason;
      END IF;
    END IF;

    v_results := v_results || jsonb_build_array(
      jsonb_build_object(
        'product_id', v_req.product_id,
        'product_name', v_req.product_name,
        'unit', v_req.unit,
        'limit_identity', v_req.purchase_limit_identity,
        'limit_max_qty', v_req.purchase_limit_max_qty,
        'limit_period', v_req.purchase_limit_period,
        'requested_qty', v_req.requested_qty,
        'used_qty', v_used_qty,
        'remaining_qty', v_remaining_qty,
        'allowed', v_item_allowed,
        'next_available_date', CASE WHEN v_next_date IS NOT NULL THEN to_char(v_next_date, 'YYYY-MM-DD') ELSE NULL END,
        'reason', v_item_reason
      )
    );
  END LOOP;

  RETURN jsonb_build_object(
    'nik_valid', v_nik_valid,
    'nik_registered', v_nik_registered,
    'has_kk', v_has_kk,
    'requires_kk', v_requires_kk,
    'has_limited_items', v_has_limited_items,
    'allowed', CASE WHEN v_has_limited_items THEN v_all_allowed ELSE true END,
    'reason', v_first_reason,
    'items', v_results
  );
END;
$$;

-- 10. PERBARUI SUBMIT_PUBLIC_ORDER & SAVE_ADMIN_ORDER_WITH_LIMITS AGAR NORMALISASI PACK
CREATE OR REPLACE FUNCTION public.submit_public_order(
  p_village_id UUID,
  p_customer_name TEXT,
  p_customer_phone TEXT DEFAULT NULL,
  p_customer_address TEXT DEFAULT NULL,
  p_delivery_method TEXT DEFAULT 'Diantar',
  p_payment_method TEXT DEFAULT 'COD',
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
  v_clean_payment TEXT := COALESCE(NULLIF(trim(COALESCE(p_payment_method, '')), ''), 'COD');
  v_clean_note TEXT := NULLIF(trim(COALESCE(p_note, '')), '');
  v_nik TEXT := NULLIF(regexp_replace(COALESCE(p_customer_nik, ''), '\D', '', 'g'), '');
  v_input_kk TEXT := NULLIF(regexp_replace(COALESCE(p_customer_kk, ''), '\D', '', 'g'), '');
  v_stored_kk TEXT := NULL;
  v_effective_kk TEXT := NULL;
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

  IF NOT EXISTS (
    SELECT 1
    FROM public.villages v
    JOIN public.subdistricts s ON s.id = v.subdistrict_id
    WHERE v.id = p_village_id
      AND v.is_active = true
      AND s.is_active = true
  ) THEN
    RAISE EXCEPTION 'KDKMP tidak aktif atau tidak ditemukan.' USING ERRCODE = 'P0002';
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

-- 11. PERBARUI TRANSITION_ORDER_STATUS (POTONG STOK DALAM SATUAN DASAR / BASE_QTY)
CREATE OR REPLACE FUNCTION public.transition_order_status(
  p_order_id UUID,
  p_next_status TEXT
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_order public.orders%ROWTYPE;
  v_updated public.orders%ROWTYPE;
  v_next TEXT := lower(trim(COALESCE(p_next_status, '')));
  v_next_stock_deducted BOOLEAN;
  v_computed_cost_total INTEGER := 0;
  v_item RECORD;
  v_mv RECORD;
  v_prod public.products%ROWTYPE;
  v_qty_before INTEGER;
  v_qty_after INTEGER;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Akses ditolak.' USING ERRCODE = '42501';
  END IF;

  IF v_next NOT IN ('pending', 'processing', 'completed', 'cancelled') THEN
    RAISE EXCEPTION 'Status transaksi tidak valid.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Transaksi tidak ditemukan.' USING ERRCODE = 'P0002';
  END IF;

  IF NOT public.is_village_admin(v_order.village_id) THEN
    RAISE EXCEPTION 'Akses ditolak.' USING ERRCODE = '42501';
  END IF;

  IF v_order.status IN ('completed', 'cancelled') THEN
    RAISE EXCEPTION 'Transaksi dengan status selesai atau dibatalkan tidak dapat diubah atau dihapus.'
      USING ERRCODE = '22023';
  END IF;

  IF v_order.status = v_next THEN
    RETURN v_order;
  END IF;

  v_next_stock_deducted := v_order.stock_deducted;

  IF v_next IN ('processing', 'completed') AND v_order.stock_deducted = false THEN
    FOR v_item IN
      SELECT
        COALESCE(
          NULLIF(elem->>'product_id', '')::uuid,
          NULLIF(elem->>'id', '')::uuid
        ) AS product_id,
        SUM(
          COALESCE(
            NULLIF(elem->>'base_qty', '')::integer,
            GREATEST(0, COALESCE((elem->>'qty')::integer, 0))
              * GREATEST(1, COALESCE((elem->>'conversion_factor')::integer, 1))
          )
        )::integer AS total_qty
      FROM jsonb_array_elements(COALESCE(v_order.items, '[]'::jsonb)) AS elem
      WHERE COALESCE(NULLIF(elem->>'product_id', ''), NULLIF(elem->>'id', '')) IS NOT NULL
      GROUP BY 1
      ORDER BY 1
    LOOP
      IF v_item.total_qty <= 0 THEN
        CONTINUE;
      END IF;

      SELECT * INTO v_prod
      FROM public.products
      WHERE id = v_item.product_id AND village_id = v_order.village_id
      FOR UPDATE;

      IF NOT FOUND THEN
        CONTINUE;
      END IF;

      v_computed_cost_total := v_computed_cost_total + (COALESCE(v_prod.cost_price, 0) * v_item.total_qty);

      IF v_prod.track_stock AND v_prod.stock_status <> 'pre-order' THEN
        IF v_prod.stock_qty < v_item.total_qty THEN
          RAISE EXCEPTION 'Stok "%" tidak mencukupi untuk memproses transaksi (tersedia % %, diminta % %).',
            v_prod.name, v_prod.stock_qty, v_prod.unit, v_item.total_qty, v_prod.unit
            USING ERRCODE = '22023';
        END IF;

        v_qty_before := v_prod.stock_qty;
        v_qty_after := v_qty_before - v_item.total_qty;

        UPDATE public.products
        SET stock_qty = v_qty_after
        WHERE id = v_prod.id;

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
          v_order.village_id,
          v_prod.id,
          'sale_pos',
          v_qty_before,
          -v_item.total_qty,
          v_qty_after,
          COALESCE(v_prod.cost_price, 0),
          'orders',
          v_order.id,
          'Proses transaksi #' || v_order.order_number,
          v_uid
        );
      END IF;
    END LOOP;

    v_next_stock_deducted := true;

  ELSIF v_next = 'cancelled' AND v_order.stock_deducted = true THEN
    FOR v_mv IN
      SELECT
        product_id,
        SUM(-qty_delta)::integer AS restore_qty
      FROM public.stock_movements
      WHERE ref_table = 'orders'
        AND ref_id = v_order.id
        AND movement_type = 'sale_pos'
      GROUP BY product_id
      ORDER BY product_id
    LOOP
      IF v_mv.restore_qty <= 0 THEN
        CONTINUE;
      END IF;

      SELECT * INTO v_prod
      FROM public.products
      WHERE id = v_mv.product_id AND village_id = v_order.village_id
      FOR UPDATE;

      IF NOT FOUND THEN
        CONTINUE;
      END IF;

      v_qty_before := v_prod.stock_qty;
      v_qty_after := v_qty_before + v_mv.restore_qty;

      UPDATE public.products
      SET stock_qty = v_qty_after
      WHERE id = v_prod.id;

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
        v_order.village_id,
        v_prod.id,
        'sale_cancel',
        v_qty_before,
        v_mv.restore_qty,
        v_qty_after,
        COALESCE(v_prod.cost_price, 0),
        'orders',
        v_order.id,
        'Pembatalan transaksi #' || v_order.order_number,
        v_uid
      );
    END LOOP;

    v_next_stock_deducted := false;
  END IF;

  PERFORM set_config('app.via_order_rpc', '1', true);

  UPDATE public.orders
  SET
    status = v_next,
    stock_deducted = v_next_stock_deducted,
    payment_status = CASE WHEN v_next = 'completed' THEN 'paid' ELSE payment_status END,
    cost_total = CASE
      WHEN cost_total = 0 AND v_computed_cost_total > 0 THEN v_computed_cost_total
      ELSE cost_total
    END
  WHERE id = v_order.id
  RETURNING * INTO v_updated;

  RETURN v_updated;
END;
$$;

-- 12. DUKUNGAN SATUAN KEMASAN PADA PURCHASE_ORDER_ITEMS & CATATAN PO (0015 & 0021)
ALTER TABLE public.purchase_order_items
  ADD COLUMN IF NOT EXISTS unit VARCHAR(30) NULL,
  ADD COLUMN IF NOT EXISTS conversion_factor INTEGER NOT NULL DEFAULT 1;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'purchase_order_items_conversion_factor_check'
      AND conrelid = 'public.purchase_order_items'::regclass
  ) THEN
    ALTER TABLE public.purchase_order_items
      ADD CONSTRAINT purchase_order_items_conversion_factor_check
      CHECK (conversion_factor >= 1);
  END IF;
END;
$$;

CREATE OR REPLACE FUNCTION public.guard_purchase_order_item_mutations()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_via_rpc BOOLEAN := COALESCE(current_setting('app.via_po_rpc', true), '') = '1';
  v_po_id UUID;
  v_po public.purchase_orders%ROWTYPE;
  v_prod public.products%ROWTYPE;
  v_req_unit TEXT;
BEGIN
  IF v_via_rpc THEN
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  END IF;

  v_po_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.po_id ELSE NEW.po_id END;

  SELECT * INTO v_po
  FROM public.purchase_orders
  WHERE id = v_po_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PO tidak ditemukan.' USING ERRCODE = 'P0002';
  END IF;

  IF v_po.status NOT IN ('draft', 'ordered') THEN
    RAISE EXCEPTION 'Item PO tidak dapat diubah langsung setelah barang diterima atau PO dibatalkan.' USING ERRCODE = '42501';
  END IF;

  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    SELECT * INTO v_prod
    FROM public.products p
    WHERE p.id = NEW.product_id AND p.village_id = v_po.village_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Produk tidak valid untuk KDKMP pada PO ini.' USING ERRCODE = '22023';
    END IF;

    v_req_unit := lower(trim(COALESCE(NEW.unit, '')));
    IF v_prod.pack_unit IS NOT NULL
       AND trim(v_prod.pack_unit) <> ''
       AND v_prod.pack_qty IS NOT NULL
       AND v_prod.pack_qty >= 2
       AND (
         v_req_unit = lower(trim(v_prod.pack_unit))
         OR (v_req_unit = '' AND COALESCE(NEW.conversion_factor, 1) = v_prod.pack_qty)
       ) THEN
      NEW.unit := v_prod.pack_unit;
      NEW.conversion_factor := v_prod.pack_qty;
    ELSE
      NEW.unit := v_prod.unit;
      NEW.conversion_factor := 1;
    END IF;

    NEW.qty_received := 0;
    NEW.qty_returned := 0;
    NEW.subtotal := NEW.qty_ordered * NEW.unit_cost;
    RETURN NEW;
  END IF;

  RETURN OLD;
END;
$$;

CREATE OR REPLACE FUNCTION public._build_purchase_order_json(p_po_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_po public.purchase_orders%ROWTYPE;
  v_supplier JSONB;
  v_items JSONB;
BEGIN
  SELECT * INTO v_po
  FROM public.purchase_orders
  WHERE id = p_po_id;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  IF v_po.supplier_id IS NOT NULL THEN
    SELECT jsonb_build_object(
      'id', s.id,
      'village_id', s.village_id,
      'name', s.name,
      'phone', s.phone,
      'address', s.address,
      'payment_term_days', s.payment_term_days,
      'is_po_agrinas', COALESCE(s.is_po_agrinas, false),
      'is_active', s.is_active
    )
    INTO v_supplier
    FROM public.suppliers s
    WHERE s.id = v_po.supplier_id;
  ELSE
    v_supplier := NULL;
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', poi.id,
        'po_id', poi.po_id,
        'product_id', poi.product_id,
        'product_name', p.name,
        'product_unit', p.unit,
        'product_pack_unit', p.pack_unit,
        'product_pack_qty', p.pack_qty,
        'unit', COALESCE(NULLIF(trim(poi.unit), ''), p.unit),
        'conversion_factor', GREATEST(1, COALESCE(poi.conversion_factor, 1)),
        'base_qty', poi.qty_ordered * GREATEST(1, COALESCE(poi.conversion_factor, 1)),
        'product_barcode', p.barcode,
        'current_stock_qty', p.stock_qty,
        'current_cost_price', p.cost_price,
        'qty_ordered', poi.qty_ordered,
        'qty_received', poi.qty_received,
        'qty_returned', poi.qty_returned,
        'unit_cost', poi.unit_cost,
        'subtotal', poi.subtotal
      )
      ORDER BY p.name ASC, poi.id ASC
    ),
    '[]'::jsonb
  )
  INTO v_items
  FROM public.purchase_order_items poi
  JOIN public.products p ON p.id = poi.product_id
  WHERE poi.po_id = v_po.id;

  RETURN jsonb_build_object(
    'id', v_po.id,
    'po_number', v_po.po_number,
    'village_id', v_po.village_id,
    'supplier_id', v_po.supplier_id,
    'supplier', v_supplier,
    'purchase_date', v_po.purchase_date,
    'status', v_po.status,
    'payment_status', v_po.payment_status,
    'due_date', v_po.due_date,
    'total_amount', v_po.total_amount,
    'paid_amount', v_po.paid_amount,
    'note', v_po.note,
    'created_by', v_po.created_by,
    'ordered_at', v_po.ordered_at,
    'received_at', v_po.received_at,
    'created_at', v_po.created_at,
    'updated_at', v_po.updated_at,
    'items', v_items
  );
END;
$$;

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
  v_req_unit TEXT;
  v_req_factor INTEGER;
  v_unit TEXT;
  v_factor INTEGER;
  v_base_qty INTEGER;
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
    v_req_unit := lower(trim(COALESCE(v_req->>'unit', '')));
    v_req_factor := GREATEST(1, COALESCE(NULLIF(v_req->>'conversion_factor', '')::INTEGER, 1));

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

    IF v_product.pack_unit IS NOT NULL
       AND trim(v_product.pack_unit) <> ''
       AND v_product.pack_qty IS NOT NULL
       AND v_product.pack_qty >= 2
       AND (
         v_req_unit = lower(trim(v_product.pack_unit))
         OR (v_req_unit = '' AND v_req_factor = v_product.pack_qty)
       ) THEN
      v_unit := v_product.pack_unit;
      v_factor := v_product.pack_qty;
    ELSE
      v_unit := v_product.unit;
      v_factor := 1;
    END IF;

    v_base_qty := v_qty * v_factor;

    INSERT INTO public.purchase_order_items (
      po_id,
      product_id,
      unit,
      conversion_factor,
      qty_ordered,
      qty_received,
      qty_returned,
      unit_cost,
      subtotal
    ) VALUES (
      v_po_id,
      v_product.id,
      v_unit,
      v_factor,
      v_qty,
      CASE WHEN v_approve THEN v_qty ELSE 0 END,
      0,
      0,
      0
    );

    IF v_approve THEN
      v_old_qty := GREATEST(0, COALESCE(v_product.stock_qty, 0));
      v_new_qty := v_old_qty + v_base_qty;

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
        v_base_qty,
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
  v_remaining_base INTEGER;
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
      GREATEST(1, COALESCE(poi.conversion_factor, 1)) AS conversion_factor,
      p.stock_qty,
      p.cost_price
    FROM public.purchase_order_items poi
    JOIN public.products p ON p.id = poi.product_id
    WHERE poi.po_id = v_po.id
    ORDER BY poi.product_id ASC
    FOR UPDATE
  LOOP
    v_remaining := GREATEST(0, COALESCE(v_poi.qty_ordered, 0) - COALESCE(v_poi.qty_received, 0));
    v_remaining_base := v_remaining * v_poi.conversion_factor;

    IF v_remaining_base > 0 THEN
      v_old_qty := GREATEST(0, COALESCE(v_poi.stock_qty, 0));
      v_new_qty := v_old_qty + v_remaining_base;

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
        v_remaining_base,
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
