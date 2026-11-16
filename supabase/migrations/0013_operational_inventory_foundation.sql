-- =============================================================================
-- 0013_operational_inventory_foundation.sql
-- Fondasi DB Operasional Fase 2:
-- - Kondisi koperasi (tutup sementara & tarif ongkir dasar) pada public.villages
-- - Stok numerik, stok minimum, HPP (cost_price), kontrol stok pada public.products
-- - Backfill aman untuk produk eksisting agar katalog live tidak berubah 'habis'
-- - Trigger sinkronisasi stock_status <-> stock_qty (saat track_stock = true)
-- - Buku besar pergerakan stok (public.stock_movements) + RLS read-only admin
-- - Pembaruan v_village_directory & get_village_catalog (tanpa ekspos cost_price)
-- - RPC adjust_product_stock & get_product_stock_movements
-- =============================================================================

-- 1. ALTER PUBLIC.VILLAGES: kondisi tutup sementara & tarif ongkir dasar
ALTER TABLE public.villages
  ADD COLUMN IF NOT EXISTS is_temp_closed BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS temp_close_note VARCHAR(120),
  ADD COLUMN IF NOT EXISTS delivery_fee INTEGER NOT NULL DEFAULT 0;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'villages_delivery_fee_check'
      AND conrelid = 'public.villages'::regclass
  ) THEN
    ALTER TABLE public.villages
      ADD CONSTRAINT villages_delivery_fee_check CHECK (delivery_fee >= 0);
  END IF;
END;
$$;

-- 2. ALTER PUBLIC.PRODUCTS: stok numerik, min_stock, cost_price, track_stock + backfill aman
DO $$
DECLARE
  v_track_stock_existed BOOLEAN;
BEGIN
  SELECT EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'products'
      AND column_name = 'track_stock'
  ) INTO v_track_stock_existed;

  ALTER TABLE public.products
    ADD COLUMN IF NOT EXISTS stock_qty INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS min_stock INTEGER NOT NULL DEFAULT 5,
    ADD COLUMN IF NOT EXISTS cost_price INTEGER NOT NULL DEFAULT 0,
    ADD COLUMN IF NOT EXISTS track_stock BOOLEAN NOT NULL DEFAULT true;

  -- Backfill aman (hanya saat migrasi pertama kali menambah track_stock):
  -- produk eksisting yang berstatus 'ready' atau 'pre-order' tidak otomatis
  -- berubah menjadi 'habis' sebelum admin mengisi stok awal / mengaktifkan track_stock.
  IF NOT v_track_stock_existed THEN
    UPDATE public.products
    SET track_stock = false
    WHERE stock_status IN ('ready', 'pre-order');
  END IF;
END;
$$;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'products_stock_qty_check'
      AND conrelid = 'public.products'::regclass
  ) THEN
    ALTER TABLE public.products
      ADD CONSTRAINT products_stock_qty_check CHECK (stock_qty >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'products_min_stock_check'
      AND conrelid = 'public.products'::regclass
  ) THEN
    ALTER TABLE public.products
      ADD CONSTRAINT products_min_stock_check CHECK (min_stock >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'products_cost_price_check'
      AND conrelid = 'public.products'::regclass
  ) THEN
    ALTER TABLE public.products
      ADD CONSTRAINT products_cost_price_check CHECK (cost_price >= 0);
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_products_village_track_stock
  ON public.products(village_id, track_stock, stock_qty);

-- 3. TRIGGER SINKRONISASI STOCK_STATUS <-> STOCK_QTY
CREATE OR REPLACE FUNCTION public.sync_product_stock_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  IF COALESCE(NEW.track_stock, true) AND NEW.stock_status <> 'pre-order' THEN
    IF COALESCE(NEW.stock_qty, 0) <= 0 THEN
      NEW.stock_status := 'habis';
    ELSIF NEW.stock_status = 'habis' AND NEW.stock_qty > 0 THEN
      NEW.stock_status := 'ready';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_products_sync_stock_status ON public.products;
CREATE TRIGGER trg_products_sync_stock_status
  BEFORE INSERT OR UPDATE ON public.products
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_product_stock_status();

-- 4. TABEL PUBLIC.STOCK_MOVEMENTS (BUKU BESAR STOK)
CREATE TABLE IF NOT EXISTS public.stock_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  village_id UUID NOT NULL REFERENCES public.villages(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  movement_type VARCHAR(30) NOT NULL CHECK (
    movement_type IN ('sale_pos', 'sale_cancel', 'po_receive', 'po_return', 'opname', 'manual_adjust')
  ),
  qty_before INTEGER NOT NULL,
  qty_delta INTEGER NOT NULL,
  qty_after INTEGER NOT NULL,
  unit_cost INTEGER NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
  ref_table VARCHAR(30),
  ref_id UUID,
  note TEXT,
  created_by UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_stock_movements_village_product_created
  ON public.stock_movements(village_id, product_id, created_at DESC);

-- RLS stock_movements: SELECT hanya village_admin atau super_admin; mutasi langsung oleh klien dilarang
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "stock_movements_select_admin" ON public.stock_movements;
CREATE POLICY "stock_movements_select_admin"
  ON public.stock_movements
  FOR SELECT
  TO authenticated
  USING (
    public.is_village_admin(village_id)
    OR public.is_super_admin()
  );

REVOKE ALL ON public.stock_movements FROM public, anon;
REVOKE INSERT, UPDATE, DELETE ON public.stock_movements FROM authenticated;
GRANT SELECT ON public.stock_movements TO authenticated;

-- 5. PERBARUI V_VILLAGE_DIRECTORY & GET_VILLAGE_CATALOG (TANPA EKSPOS COST_PRICE)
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
  v.delivery_fee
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

-- 6. RPC ATOMIK: ADJUST_PRODUCT_STOCK & GET_PRODUCT_STOCK_MOVEMENTS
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
      'category_id', v_updated.category_id,
      'name', v_updated.name,
      'barcode', v_updated.barcode,
      'description', v_updated.description,
      'price', v_updated.price,
      'original_price', v_updated.original_price,
      'unit', v_updated.unit,
      'stock_status', v_updated.stock_status,
      'stock_qty', v_updated.stock_qty,
      'min_stock', v_updated.min_stock,
      'cost_price', v_updated.cost_price,
      'track_stock', v_updated.track_stock,
      'image_url', v_updated.image_url,
      'is_featured', v_updated.is_featured,
      'sort_order', v_updated.sort_order,
      'updated_at', v_updated.updated_at
    ),
    'movement', to_jsonb(v_movement)
  );
END;
$$;

REVOKE ALL ON FUNCTION public.adjust_product_stock(UUID, INTEGER, TEXT) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.adjust_product_stock(UUID, INTEGER, TEXT) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_product_stock_movements(
  p_product_id UUID,
  p_limit INTEGER DEFAULT 50
)
RETURNS SETOF public.stock_movements
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_village_id UUID;
  v_limit INTEGER;
BEGIN
  IF p_product_id IS NULL THEN
    RAISE EXCEPTION 'ID produk wajib diisi.'
      USING ERRCODE = '22023';
  END IF;

  SELECT village_id
  INTO v_village_id
  FROM public.products
  WHERE id = p_product_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Produk tidak ditemukan.'
      USING ERRCODE = 'P0002';
  END IF;

  IF NOT (public.is_village_admin(v_village_id) OR public.is_super_admin()) THEN
    RAISE EXCEPTION 'Akses ditolak.'
      USING ERRCODE = '42501';
  END IF;

  v_limit := LEAST(GREATEST(COALESCE(p_limit, 50), 1), 200);

  RETURN QUERY
  SELECT sm.*
  FROM public.stock_movements sm
  WHERE sm.product_id = p_product_id
    AND sm.village_id = v_village_id
  ORDER BY sm.created_at DESC, sm.id DESC
  LIMIT v_limit;
END;
$$;

REVOKE ALL ON FUNCTION public.get_product_stock_movements(UUID, INTEGER) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.get_product_stock_movements(UUID, INTEGER) TO authenticated;
