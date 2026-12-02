-- =============================================================================
-- 0018_master_products.sql
-- Master Produk Pusat (khusus Super Admin: tambah & ubah) dan adopsi oleh KDKMP
-- - Tabel public.master_products + RLS (SELECT admin, INSERT/UPDATE khusus super_admin)
-- - Kolom public.products.master_product_id + unique per (village_id, master_product_id)
-- - Trigger sinkronisasi otomatis: update master_products -> update semua products tertaut
-- - Trigger sinkronisasi otomatis: update master_products -> update semua products tertaut
-- - Trigger proteksi: village_admin tidak boleh edit data produk master (hanya stok/unggulan/hapus)
-- - RPC atomik adopt_master_product untuk salin produk master + stok awal & kartu stok
-- =============================================================================

-- 1. TABEL PUBLIC.MASTER_PRODUCTS
CREATE TABLE IF NOT EXISTS public.master_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category_id UUID NULL REFERENCES public.categories(id) ON DELETE SET NULL,
  name VARCHAR(150) NOT NULL,
  barcode VARCHAR(50) NULL,
  description TEXT,
  price INTEGER NOT NULL CHECK (price >= 0),
  original_price INTEGER NULL CHECK (original_price IS NULL OR original_price > price),
  cost_price INTEGER NOT NULL DEFAULT 0 CHECK (cost_price >= 0),
  unit VARCHAR(30) NOT NULL DEFAULT 'pcs',
  image_url TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_by UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_master_products_active_sort
  ON public.master_products(is_active, sort_order, name);

CREATE INDEX IF NOT EXISTS idx_master_products_category
  ON public.master_products(category_id);

CREATE UNIQUE INDEX IF NOT EXISTS uq_master_products_barcode
  ON public.master_products(LOWER(TRIM(barcode)))
  WHERE barcode IS NOT NULL AND TRIM(barcode) <> '';

DROP TRIGGER IF EXISTS trg_master_products_updated_at ON public.master_products;
CREATE TRIGGER trg_master_products_updated_at
  BEFORE UPDATE ON public.master_products
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.master_products ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS master_products_select_admin ON public.master_products;
CREATE POLICY master_products_select_admin
  ON public.master_products
  FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.admins a
      WHERE a.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS master_products_insert_super_admin ON public.master_products;
CREATE POLICY master_products_insert_super_admin
  ON public.master_products
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_super_admin());

DROP POLICY IF EXISTS master_products_update_super_admin ON public.master_products;
CREATE POLICY master_products_update_super_admin
  ON public.master_products
  FOR UPDATE
  TO authenticated
  USING (public.is_super_admin())
  WITH CHECK (public.is_super_admin());

REVOKE ALL ON public.master_products FROM public, anon;
GRANT SELECT, INSERT, UPDATE ON public.master_products TO authenticated;

-- 2. TAMBAH REFERENSI MASTER_PRODUCT_ID PADA PUBLIC.PRODUCTS
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS master_product_id UUID NULL REFERENCES public.master_products(id) ON DELETE SET NULL;

CREATE UNIQUE INDEX IF NOT EXISTS uq_products_village_master
  ON public.products(village_id, master_product_id)
  WHERE master_product_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_products_master_product_id
  ON public.products(master_product_id)
  WHERE master_product_id IS NOT NULL;

-- 3. TRIGGER SINKRONISASI MASTER_PRODUCTS -> PRODUCTS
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

DROP TRIGGER IF EXISTS trg_master_products_sync_to_products ON public.master_products;
CREATE TRIGGER trg_master_products_sync_to_products
  AFTER UPDATE ON public.master_products
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_master_product_to_products();

-- 4. TRIGGER PROTEKSI DATA PRODUK MASTER DI PUBLIC.PRODUCTS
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

DROP TRIGGER IF EXISTS trg_products_protect_master_fields ON public.products;
CREATE TRIGGER trg_products_protect_master_fields
  BEFORE INSERT OR UPDATE ON public.products
  FOR EACH ROW
  EXECUTE FUNCTION public.protect_master_product_fields();

-- 5. RPC ATOMIK: ADOPT_MASTER_PRODUCT
CREATE OR REPLACE FUNCTION public.adopt_master_product(
  p_village_id UUID,
  p_master_product_id UUID,
  p_stock_qty INTEGER DEFAULT 0,
  p_min_stock INTEGER DEFAULT 5,
  p_track_stock BOOLEAN DEFAULT true,
  p_stock_status TEXT DEFAULT 'ready',
  p_is_featured BOOLEAN DEFAULT false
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
    stock_status,
    stock_qty,
    min_stock,
    track_stock,
    image_url,
    is_featured,
    sort_order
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
    v_stock_status,
    v_stock_qty,
    v_min_stock,
    v_track_stock,
    v_master.image_url,
    COALESCE(p_is_featured, false),
    v_next_sort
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
    'stock_status', v_inserted.stock_status,
    'stock_qty', v_inserted.stock_qty,
    'min_stock', v_inserted.min_stock,
    'track_stock', v_inserted.track_stock,
    'image_url', v_inserted.image_url,
    'is_featured', v_inserted.is_featured,
    'sort_order', v_inserted.sort_order,
    'updated_at', v_inserted.updated_at
  );
END;
$$;

REVOKE ALL ON FUNCTION public.adopt_master_product(UUID, UUID, INTEGER, INTEGER, BOOLEAN, TEXT, BOOLEAN) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.adopt_master_product(UUID, UUID, INTEGER, INTEGER, BOOLEAN, TEXT, BOOLEAN) TO authenticated;

-- 6. PERBARUI GET_VILLAGE_CATALOG (SERTAKAN MASTER_PRODUCT_ID, TETAP TANPA COST_PRICE/MIN_STOCK)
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

  -- Penting: JANGAN pernah mengekspos cost_price atau min_stock ke RPC katalog publik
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
        'stock_status', p.stock_status,
        'stock_qty', p.stock_qty,
        'track_stock', p.track_stock,
        'image_url', p.image_url,
        'is_featured', p.is_featured,
        'sort_order', p.sort_order,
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
