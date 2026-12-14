-- =============================================================================
-- 0022_product_purchase_limits.sql
-- Pembatasan Pembelian Produk Per KDKMP Desa (KTP / KK, Harian / Rolling 7 Hari)
-- - Kolom pembatasan pada public.products (bebas diatur per KDKMP, tidak dikunci Master)
-- - Tabel public.village_customers (data warga per KDKMP: nik unik/desa, kk_number)
-- - Kolom customer_nik & customer_kk pada public.orders + index
-- - Pembaruan get_village_catalog & adopt_master_product
-- - Helper internal _evaluate_purchase_limits (Asia/Jakarta, rolling 7 hari = today - 6)
-- - RPC publik: check_public_purchase_limit (tanpa bocor PII) & submit_public_order
-- - RPC admin: check_admin_purchase_limit & save_admin_order_with_limits
-- - Guard trigger untuk mencegah bypass REST insert pada produk berbatas
-- =============================================================================

-- 1. KOLOM PEMBATASAN PEMBELIAN PADA PUBLIC.PRODUCTS
ALTER TABLE public.products
  ADD COLUMN IF NOT EXISTS purchase_limit_enabled BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS purchase_limit_identity VARCHAR(10) NOT NULL DEFAULT 'ktp',
  ADD COLUMN IF NOT EXISTS purchase_limit_max_qty INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS purchase_limit_period VARCHAR(10) NOT NULL DEFAULT 'daily';

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'products_purchase_limit_identity_check'
      AND conrelid = 'public.products'::regclass
  ) THEN
    ALTER TABLE public.products
      ADD CONSTRAINT products_purchase_limit_identity_check
      CHECK (purchase_limit_identity IN ('ktp', 'kk'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'products_purchase_limit_max_qty_check'
      AND conrelid = 'public.products'::regclass
  ) THEN
    ALTER TABLE public.products
      ADD CONSTRAINT products_purchase_limit_max_qty_check
      CHECK (purchase_limit_max_qty >= 1);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'products_purchase_limit_period_check'
      AND conrelid = 'public.products'::regclass
  ) THEN
    ALTER TABLE public.products
      ADD CONSTRAINT products_purchase_limit_period_check
      CHECK (purchase_limit_period IN ('daily', 'weekly'));
  END IF;
END;
$$;

-- 2. TABEL DATA PEMBELI PER KDKMP (PUBLIC.VILLAGE_CUSTOMERS)
CREATE TABLE IF NOT EXISTS public.village_customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  village_id UUID NOT NULL REFERENCES public.villages(id) ON DELETE CASCADE,
  nik VARCHAR(16) NOT NULL CHECK (nik ~ '^[0-9]{16}$'),
  kk_number VARCHAR(16) NULL CHECK (kk_number IS NULL OR kk_number ~ '^[0-9]{16}$'),
  full_name VARCHAR(150) NOT NULL DEFAULT '',
  phone VARCHAR(25) NULL,
  address TEXT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT uq_village_customers_village_nik UNIQUE (village_id, nik)
);

CREATE INDEX IF NOT EXISTS idx_village_customers_village_kk
  ON public.village_customers(village_id, kk_number)
  WHERE kk_number IS NOT NULL;

DROP TRIGGER IF EXISTS trg_village_customers_updated_at ON public.village_customers;
CREATE TRIGGER trg_village_customers_updated_at
  BEFORE UPDATE ON public.village_customers
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.village_customers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "village_customers_select_admin" ON public.village_customers;
CREATE POLICY "village_customers_select_admin"
  ON public.village_customers
  FOR SELECT
  TO authenticated
  USING (
    public.is_village_admin(village_id)
    OR public.is_super_admin()
  );

DROP POLICY IF EXISTS "village_customers_insert_village_admin" ON public.village_customers;
CREATE POLICY "village_customers_insert_village_admin"
  ON public.village_customers
  FOR INSERT
  TO authenticated
  WITH CHECK (public.is_village_admin(village_id));

DROP POLICY IF EXISTS "village_customers_update_village_admin" ON public.village_customers;
CREATE POLICY "village_customers_update_village_admin"
  ON public.village_customers
  FOR UPDATE
  TO authenticated
  USING (public.is_village_admin(village_id))
  WITH CHECK (public.is_village_admin(village_id));

DROP POLICY IF EXISTS "village_customers_delete_village_admin" ON public.village_customers;
CREATE POLICY "village_customers_delete_village_admin"
  ON public.village_customers
  FOR DELETE
  TO authenticated
  USING (public.is_village_admin(village_id));

REVOKE ALL ON public.village_customers FROM public, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.village_customers TO authenticated;

-- 3. KOLOM IDENTITAS PADA PUBLIC.ORDERS
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS customer_nik VARCHAR(16) NULL,
  ADD COLUMN IF NOT EXISTS customer_kk VARCHAR(16) NULL;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'orders_customer_nik_check'
      AND conrelid = 'public.orders'::regclass
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_customer_nik_check
      CHECK (customer_nik IS NULL OR customer_nik ~ '^[0-9]{16}$');
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'orders_customer_kk_check'
      AND conrelid = 'public.orders'::regclass
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_customer_kk_check
      CHECK (customer_kk IS NULL OR customer_kk ~ '^[0-9]{16}$');
  END IF;
END;
$$;

CREATE INDEX IF NOT EXISTS idx_orders_village_nik_created
  ON public.orders(village_id, customer_nik, created_at DESC)
  WHERE customer_nik IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_orders_village_kk_created
  ON public.orders(village_id, customer_kk, created_at DESC)
  WHERE customer_kk IS NOT NULL;

-- 4. PERBARUI ADOPT_MASTER_PRODUCT DENGAN OPSI PEMBATASAN PER KDKMP
DROP FUNCTION IF EXISTS public.adopt_master_product(UUID, UUID, INTEGER, INTEGER, BOOLEAN, TEXT, BOOLEAN);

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

REVOKE ALL ON FUNCTION public.adopt_master_product(UUID, UUID, INTEGER, INTEGER, BOOLEAN, TEXT, BOOLEAN, BOOLEAN, TEXT, INTEGER, TEXT) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.adopt_master_product(UUID, UUID, INTEGER, INTEGER, BOOLEAN, TEXT, BOOLEAN, BOOLEAN, TEXT, INTEGER, TEXT) TO authenticated;

-- 5. PERBARUI GET_VILLAGE_CATALOG (SERTAKAN ATURAN PEMBATASAN, TETAP TANPA COST_PRICE/MIN_STOCK)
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

-- 6. HELPER INTERNAL EVALUASI PEMBATASAN PEMBELIAN (ZONA ASIA/JAKARTA, ROLLING 7 HARI = TODAY - 6)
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
        GREATEST(1, COALESCE((elem->>'qty')::integer, 1)) AS qty
      FROM jsonb_array_elements(
        CASE WHEN jsonb_typeof(p_items) = 'array' THEN p_items ELSE '[]'::jsonb END
      ) AS elem
    ),
    agg_items AS (
      SELECT
        raw_pid::uuid AS product_id,
        SUM(qty)::integer AS requested_qty
      FROM parsed_items
      WHERE raw_pid ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      GROUP BY 1
    )
    SELECT
      p.id AS product_id,
      p.name AS product_name,
      p.unit,
      p.purchase_limit_identity,
      GREATEST(1, COALESCE(p.purchase_limit_max_qty, 1)) AS purchase_limit_max_qty,
      p.purchase_limit_period,
      a.requested_qty
    FROM agg_items a
    JOIN public.products p ON p.id = a.product_id
    WHERE p.village_id = p_village_id
      AND p.purchase_limit_enabled = true
    ORDER BY p.sort_order ASC, p.name ASC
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
        COALESCE(SUM(GREATEST(0, COALESCE((it->>'qty')::integer, 0))), 0)::integer,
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

    IF NOT v_nik_valid THEN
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

REVOKE ALL ON FUNCTION public._evaluate_purchase_limits(UUID, TEXT, TEXT, JSONB, UUID, BOOLEAN) FROM public, anon, authenticated;

-- 7. RPC PUBLIK: CHECK_PUBLIC_PURCHASE_LIMIT (TANPA BOCOR PII)
CREATE OR REPLACE FUNCTION public.check_public_purchase_limit(
  p_village_id UUID,
  p_nik TEXT,
  p_kk_number TEXT DEFAULT NULL,
  p_items JSONB DEFAULT '[]'::jsonb
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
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

  RETURN public._evaluate_purchase_limits(
    p_village_id,
    p_nik,
    p_kk_number,
    p_items,
    NULL,
    false
  );
END;
$$;

REVOKE ALL ON FUNCTION public.check_public_purchase_limit(UUID, TEXT, TEXT, JSONB) FROM public;
GRANT EXECUTE ON FUNCTION public.check_public_purchase_limit(UUID, TEXT, TEXT, JSONB) TO anon, authenticated;

-- 8. RPC PUBLIK: SUBMIT_PUBLIC_ORDER (ATOMIK DENGAN PENGECEKAN & REGISTRASI KTP/KK)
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

  -- Ambil KK tersimpan bila NIK sudah terdaftar agar lock KK seragam lintas anggota keluarga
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
    p_items,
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
  FROM jsonb_array_elements(p_items) AS elem;

  v_items_count := GREATEST(1, COALESCE(p_items_count, v_items_count));

  SELECT COALESCE(SUM(
    GREATEST(1, COALESCE((elem->>'qty')::integer, 1))
    * GREATEST(0, COALESCE((elem->>'price')::integer, 0))
  ), 0)::integer
  INTO v_total
  FROM jsonb_array_elements(p_items) AS elem;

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
    p_items,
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

-- 9. RPC ADMIN: CHECK_ADMIN_PURCHASE_LIMIT & SAVE_ADMIN_ORDER_WITH_LIMITS
CREATE OR REPLACE FUNCTION public.check_admin_purchase_limit(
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
  v_uid UUID := auth.uid();
  v_nik TEXT := NULLIF(regexp_replace(COALESCE(p_nik, ''), '\D', '', 'g'), '');
  v_cust public.village_customers%ROWTYPE;
  v_customer_json JSONB := NULL;
  v_eval JSONB;
BEGIN
  IF v_uid IS NULL OR p_village_id IS NULL OR NOT public.is_village_admin(p_village_id) THEN
    RAISE EXCEPTION 'Akses ditolak.' USING ERRCODE = '42501';
  END IF;

  IF v_nik IS NOT NULL AND v_nik ~ '^[0-9]{16}$' THEN
    SELECT * INTO v_cust
    FROM public.village_customers
    WHERE village_id = p_village_id
      AND nik = v_nik
    LIMIT 1;

    IF FOUND THEN
      v_customer_json := jsonb_build_object(
        'id', v_cust.id,
        'nik', v_cust.nik,
        'kk_number', v_cust.kk_number,
        'full_name', v_cust.full_name,
        'phone', v_cust.phone,
        'address', v_cust.address
      );
    END IF;
  END IF;

  v_eval := public._evaluate_purchase_limits(
    p_village_id,
    p_nik,
    p_kk_number,
    p_items,
    p_exclude_order_id,
    COALESCE(p_allow_override_kk, false)
  );

  RETURN v_eval || jsonb_build_object('customer', v_customer_json);
END;
$$;

REVOKE ALL ON FUNCTION public.check_admin_purchase_limit(UUID, TEXT, TEXT, JSONB, UUID, BOOLEAN) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.check_admin_purchase_limit(UUID, TEXT, TEXT, JSONB, UUID, BOOLEAN) TO authenticated;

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
      ELSE p_items
    END;
  ELSE
    v_items_to_check := p_items;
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

REVOKE ALL ON FUNCTION public.save_admin_order_with_limits(UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, INTEGER, INTEGER, TEXT, TEXT, TEXT, BOOLEAN) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.save_admin_order_with_limits(UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, INTEGER, INTEGER, TEXT, TEXT, TEXT, BOOLEAN) TO authenticated;

-- 10. TRIGGER GUARD PADA PUBLIC.ORDERS AGAR PRODUK BERBATAS TIDAK BISA DI-INSERT/UPDATE LANGSUNG VIA REST
CREATE OR REPLACE FUNCTION public.guard_order_purchase_limits_direct_insert()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_via_public BOOLEAN := COALESCE(current_setting('app.via_public_order_rpc', true), '') = '1';
  v_via_admin BOOLEAN := COALESCE(current_setting('app.via_admin_order_rpc', true), '') = '1';
  v_via_pos BOOLEAN := COALESCE(current_setting('app.via_order_rpc', true), '') = '1';
  v_has_limited BOOLEAN := false;
BEGIN
  IF v_via_public OR v_via_admin OR v_via_pos THEN
    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE'
     AND NEW.items IS NOT DISTINCT FROM OLD.items
     AND NEW.customer_nik IS NOT DISTINCT FROM OLD.customer_nik
     AND NEW.customer_kk IS NOT DISTINCT FROM OLD.customer_kk THEN
    RETURN NEW;
  END IF;

  IF jsonb_typeof(NEW.items) = 'array' THEN
    SELECT EXISTS (
      SELECT 1
      FROM jsonb_array_elements(NEW.items) AS elem
      JOIN public.products p
        ON p.village_id = NEW.village_id
       AND p.purchase_limit_enabled = true
       AND p.id::text = COALESCE(NULLIF(elem->>'product_id', ''), NULLIF(elem->>'id', ''))
    )
    INTO v_has_limited;
  END IF;

  IF v_has_limited THEN
    RAISE EXCEPTION 'Produk dengan pembatasan pembelian wajib diproses melalui verifikasi KTP/KK.'
      USING ERRCODE = '42501';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_order_purchase_limits_direct_insert ON public.orders;
CREATE TRIGGER trg_guard_order_purchase_limits_direct_insert
  BEFORE INSERT OR UPDATE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_order_purchase_limits_direct_insert();

-- 11. SERTAKAN FIELD PURCHASE_LIMIT & MASTER_PRODUCT_ID DI ADJUST_PRODUCT_STOCK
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
