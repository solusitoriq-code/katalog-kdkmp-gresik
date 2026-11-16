-- F2-06: Stock Opname
-- Menambahkan:
-- 1. Tabel public.stock_opnames & public.stock_opname_items
-- 2. RLS: is_village_admin(village_id) kelola sesi 'draft'; sesi 'finalized' terkunci permanen; is_super_admin() baca-saja
-- 3. Trigger pengaman mutasi agar sesi 'finalized'/'cancelled' terkunci permanen & perubahan stok lewat RPC atomik
-- 4. RPC atomik:
--    - create_stock_opname_session(p_village_id, p_scope_type, p_category_id, p_product_ids, p_note)
--    - save_opname_counts(p_opname_id, p_items)
--    - finalize_stock_opname(p_opname_id)

-- 1. TABEL PUBLIC.STOCK_OPNAMES
CREATE TABLE IF NOT EXISTS public.stock_opnames (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opname_number TEXT NOT NULL UNIQUE,
  village_id UUID NOT NULL REFERENCES public.villages(id) ON DELETE CASCADE,
  scope_type TEXT NOT NULL CHECK (
    scope_type IN ('all', 'category', 'low_stock', 'selected')
  ),
  category_id UUID NULL REFERENCES public.categories(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (
    status IN ('draft', 'finalized', 'cancelled')
  ),
  total_items INTEGER NOT NULL DEFAULT 0 CHECK (total_items >= 0),
  total_diff_qty INTEGER NOT NULL DEFAULT 0,
  total_diff_value INTEGER NOT NULL DEFAULT 0,
  note TEXT,
  created_by UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  finalized_by UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  finalized_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_stock_opnames_village_status_created
  ON public.stock_opnames(village_id, status, created_at DESC);

DROP TRIGGER IF EXISTS trg_stock_opnames_updated_at ON public.stock_opnames;
CREATE TRIGGER trg_stock_opnames_updated_at
  BEFORE UPDATE ON public.stock_opnames
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.stock_opnames ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS stock_opnames_select_admin ON public.stock_opnames;
CREATE POLICY stock_opnames_select_admin
  ON public.stock_opnames FOR SELECT
  TO authenticated
  USING (
    public.is_super_admin()
    OR public.is_village_admin(village_id)
  );

DROP POLICY IF EXISTS stock_opnames_insert_village_admin ON public.stock_opnames;
CREATE POLICY stock_opnames_insert_village_admin
  ON public.stock_opnames FOR INSERT
  TO authenticated
  WITH CHECK (
    public.is_village_admin(village_id)
    AND status = 'draft'
  );

DROP POLICY IF EXISTS stock_opnames_update_village_admin ON public.stock_opnames;
CREATE POLICY stock_opnames_update_village_admin
  ON public.stock_opnames FOR UPDATE
  TO authenticated
  USING (
    public.is_village_admin(village_id)
    AND status = 'draft'
  )
  WITH CHECK (
    public.is_village_admin(village_id)
    AND status IN ('draft', 'cancelled')
  );

DROP POLICY IF EXISTS stock_opnames_delete_village_admin ON public.stock_opnames;
CREATE POLICY stock_opnames_delete_village_admin
  ON public.stock_opnames FOR DELETE
  TO authenticated
  USING (
    public.is_village_admin(village_id)
    AND status = 'draft'
  );

REVOKE ALL ON public.stock_opnames FROM public, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.stock_opnames TO authenticated;

-- 2. TABEL PUBLIC.STOCK_OPNAME_ITEMS
CREATE TABLE IF NOT EXISTS public.stock_opname_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  opname_id UUID NOT NULL REFERENCES public.stock_opnames(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  system_qty INTEGER NOT NULL DEFAULT 0 CHECK (system_qty >= 0),
  physical_qty INTEGER NULL CHECK (physical_qty IS NULL OR physical_qty >= 0),
  diff_qty INTEGER NOT NULL DEFAULT 0,
  unit_cost INTEGER NOT NULL DEFAULT 0 CHECK (unit_cost >= 0),
  diff_value INTEGER NOT NULL DEFAULT 0,
  reason TEXT NOT NULL DEFAULT 'none' CHECK (
    reason IN ('none', 'rusak', 'kedaluwarsa', 'susut', 'hilang', 'salah_input', 'lainnya')
  ),
  note TEXT,
  CONSTRAINT stock_opname_items_unique_product UNIQUE (opname_id, product_id)
);

CREATE INDEX IF NOT EXISTS idx_stock_opname_items_opname_id
  ON public.stock_opname_items(opname_id);

CREATE INDEX IF NOT EXISTS idx_stock_opname_items_product_id
  ON public.stock_opname_items(product_id);

ALTER TABLE public.stock_opname_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS stock_opname_items_select_admin ON public.stock_opname_items;
CREATE POLICY stock_opname_items_select_admin
  ON public.stock_opname_items FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.stock_opnames so
      WHERE so.id = opname_id
        AND (
          public.is_super_admin()
          OR public.is_village_admin(so.village_id)
        )
    )
  );

DROP POLICY IF EXISTS stock_opname_items_insert_village_admin ON public.stock_opname_items;
CREATE POLICY stock_opname_items_insert_village_admin
  ON public.stock_opname_items FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.stock_opnames so
      WHERE so.id = opname_id
        AND public.is_village_admin(so.village_id)
        AND so.status = 'draft'
    )
  );

DROP POLICY IF EXISTS stock_opname_items_update_village_admin ON public.stock_opname_items;
CREATE POLICY stock_opname_items_update_village_admin
  ON public.stock_opname_items FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.stock_opnames so
      WHERE so.id = opname_id
        AND public.is_village_admin(so.village_id)
        AND so.status = 'draft'
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.stock_opnames so
      WHERE so.id = opname_id
        AND public.is_village_admin(so.village_id)
        AND so.status = 'draft'
    )
  );

DROP POLICY IF EXISTS stock_opname_items_delete_village_admin ON public.stock_opname_items;
CREATE POLICY stock_opname_items_delete_village_admin
  ON public.stock_opname_items FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.stock_opnames so
      WHERE so.id = opname_id
        AND public.is_village_admin(so.village_id)
        AND so.status = 'draft'
    )
  );

REVOKE ALL ON public.stock_opname_items FROM public, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.stock_opname_items TO authenticated;

-- 3. GENERATOR NOMOR OPNAME & TRIGGER PENGUNCIAN PERMANEN
CREATE OR REPLACE FUNCTION public.generate_opname_number(p_date DATE DEFAULT NULL)
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
  v_date DATE := COALESCE(p_date, (now() AT TIME ZONE 'Asia/Jakarta')::date);
BEGIN
  RETURN 'OPN-' || to_char(v_date, 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
END;
$$;

CREATE OR REPLACE FUNCTION public.guard_stock_opname_mutations()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_via_rpc BOOLEAN := COALESCE(current_setting('app.via_opname_rpc', true), '') = '1';
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NULLIF(trim(COALESCE(NEW.opname_number, '')), '') IS NULL THEN
      NEW.opname_number := public.generate_opname_number();
    END IF;

    IF NOT v_via_rpc THEN
      IF NEW.status <> 'draft' THEN
        RAISE EXCEPTION 'Sesi stock opname baru harus berstatus draft.' USING ERRCODE = '42501';
      END IF;
      NEW.finalized_by := NULL;
      NEW.finalized_at := NULL;
      IF NEW.created_by IS NULL THEN
        NEW.created_by := auth.uid();
      END IF;
    END IF;

    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF OLD.status = 'finalized' THEN
      RAISE EXCEPTION 'Sesi stock opname yang sudah difinalisasi terkunci permanen.' USING ERRCODE = '42501';
    END IF;

    IF OLD.status = 'cancelled' THEN
      RAISE EXCEPTION 'Sesi stock opname yang sudah dibatalkan tidak dapat diubah.' USING ERRCODE = '42501';
    END IF;

    IF NEW.village_id IS DISTINCT FROM OLD.village_id THEN
      RAISE EXCEPTION 'KDKMP pada sesi stock opname tidak dapat diubah.' USING ERRCODE = '42501';
    END IF;

    IF NEW.opname_number IS DISTINCT FROM OLD.opname_number THEN
      RAISE EXCEPTION 'Nomor stock opname tidak dapat diubah.' USING ERRCODE = '42501';
    END IF;

    IF NOT v_via_rpc THEN
      IF NEW.status = 'finalized' THEN
        RAISE EXCEPTION 'Finalisasi stock opname wajib melalui fungsi finalize_stock_opname.' USING ERRCODE = '42501';
      END IF;

      IF NEW.finalized_by IS DISTINCT FROM OLD.finalized_by
         OR NEW.finalized_at IS DISTINCT FROM OLD.finalized_at
         OR NEW.total_items IS DISTINCT FROM OLD.total_items
         OR NEW.total_diff_qty IS DISTINCT FROM OLD.total_diff_qty
         OR NEW.total_diff_value IS DISTINCT FROM OLD.total_diff_value THEN
        RAISE EXCEPTION 'Perhitungan ringkasan dan finalisasi stock opname wajib melalui fungsi RPC.' USING ERRCODE = '42501';
      END IF;
    END IF;

    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    IF OLD.status = 'finalized' THEN
      RAISE EXCEPTION 'Sesi stock opname yang sudah difinalisasi terkunci permanen dan tidak dapat dihapus.' USING ERRCODE = '42501';
    END IF;

    IF NOT v_via_rpc AND OLD.status <> 'draft' THEN
      RAISE EXCEPTION 'Hanya sesi stock opname berstatus draft yang dapat dihapus.' USING ERRCODE = '42501';
    END IF;

    RETURN OLD;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_stock_opname_mutations ON public.stock_opnames;
CREATE TRIGGER trg_guard_stock_opname_mutations
  BEFORE INSERT OR UPDATE OR DELETE ON public.stock_opnames
  FOR EACH ROW EXECUTE FUNCTION public.guard_stock_opname_mutations();

CREATE OR REPLACE FUNCTION public.guard_stock_opname_item_mutations()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_via_rpc BOOLEAN := COALESCE(current_setting('app.via_opname_rpc', true), '') = '1';
  v_opname_id UUID;
  v_opname public.stock_opnames%ROWTYPE;
BEGIN
  v_opname_id := CASE WHEN TG_OP = 'DELETE' THEN OLD.opname_id ELSE NEW.opname_id END;

  SELECT * INTO v_opname
  FROM public.stock_opnames
  WHERE id = v_opname_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sesi stock opname tidak ditemukan.' USING ERRCODE = 'P0002';
  END IF;

  IF v_opname.status <> 'draft' THEN
    RAISE EXCEPTION 'Item stock opname terkunci karena sesi berstatus %.', v_opname.status USING ERRCODE = '42501';
  END IF;

  IF v_via_rpc THEN
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  END IF;

  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    IF NOT EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = NEW.product_id AND p.village_id = v_opname.village_id
    ) THEN
      RAISE EXCEPTION 'Produk tidak valid untuk KDKMP pada sesi stock opname ini.' USING ERRCODE = '22023';
    END IF;

    IF NEW.physical_qty IS NULL THEN
      NEW.diff_qty := 0;
      NEW.diff_value := 0;
      NEW.reason := 'none';
    ELSE
      NEW.diff_qty := NEW.physical_qty - NEW.system_qty;
      NEW.diff_value := NEW.diff_qty * NEW.unit_cost;
      IF NEW.diff_qty = 0 THEN
        NEW.reason := 'none';
      END IF;
    END IF;
    RETURN NEW;
  END IF;

  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_stock_opname_item_mutations ON public.stock_opname_items;
CREATE TRIGGER trg_guard_stock_opname_item_mutations
  BEFORE INSERT OR UPDATE OR DELETE ON public.stock_opname_items
  FOR EACH ROW EXECUTE FUNCTION public.guard_stock_opname_item_mutations();

-- 4. HELPER INTERNAL JSONB SESI OPNAME + ITEMS
CREATE OR REPLACE FUNCTION public._build_stock_opname_json(p_opname_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_so public.stock_opnames%ROWTYPE;
  v_kdkmp_name TEXT;
  v_category_name TEXT;
  v_items JSONB;
BEGIN
  SELECT * INTO v_so
  FROM public.stock_opnames
  WHERE id = p_opname_id;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT COALESCE(
    NULLIF(trim(COALESCE(v.business_name, '')), ''),
    'KDKMP ' || initcap(COALESCE(v.type, 'desa')) || ' ' || v.name,
    'KDKMP'
  )
  INTO v_kdkmp_name
  FROM public.villages v
  WHERE v.id = v_so.village_id;

  IF v_so.category_id IS NOT NULL THEN
    SELECT c.name INTO v_category_name
    FROM public.categories c
    WHERE c.id = v_so.category_id;
  ELSE
    v_category_name := NULL;
  END IF;

  SELECT COALESCE(
    jsonb_agg(
      jsonb_build_object(
        'id', soi.id,
        'opname_id', soi.opname_id,
        'product_id', soi.product_id,
        'product_name', p.name,
        'product_unit', p.unit,
        'product_barcode', p.barcode,
        'category_id', p.category_id,
        'category_name', c.name,
        'track_stock', p.track_stock,
        'system_qty', soi.system_qty,
        'physical_qty', soi.physical_qty,
        'diff_qty', soi.diff_qty,
        'unit_cost', soi.unit_cost,
        'diff_value', soi.diff_value,
        'reason', soi.reason,
        'note', soi.note
      )
      ORDER BY p.name ASC, soi.id ASC
    ),
    '[]'::jsonb
  )
  INTO v_items
  FROM public.stock_opname_items soi
  JOIN public.products p ON p.id = soi.product_id
  LEFT JOIN public.categories c ON c.id = p.category_id
  WHERE soi.opname_id = v_so.id;

  RETURN jsonb_build_object(
    'id', v_so.id,
    'opname_number', v_so.opname_number,
    'village_id', v_so.village_id,
    'kdkmp_name', COALESCE(v_kdkmp_name, 'KDKMP'),
    'scope_type', v_so.scope_type,
    'category_id', v_so.category_id,
    'category_name', v_category_name,
    'status', v_so.status,
    'total_items', v_so.total_items,
    'total_diff_qty', v_so.total_diff_qty,
    'total_diff_value', v_so.total_diff_value,
    'note', v_so.note,
    'created_by', v_so.created_by,
    'finalized_by', v_so.finalized_by,
    'finalized_at', v_so.finalized_at,
    'created_at', v_so.created_at,
    'updated_at', v_so.updated_at,
    'items', v_items
  );
END;
$$;

REVOKE ALL ON FUNCTION public._build_stock_opname_json(UUID) FROM public, anon, authenticated;

-- 5. RPC CREATE_STOCK_OPNAME_SESSION
CREATE OR REPLACE FUNCTION public.create_stock_opname_session(
  p_village_id UUID,
  p_scope_type TEXT,
  p_category_id UUID DEFAULT NULL,
  p_product_ids UUID[] DEFAULT NULL,
  p_note TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_scope TEXT := lower(trim(COALESCE(p_scope_type, '')));
  v_category_id UUID := NULL;
  v_clean_note TEXT := NULLIF(trim(COALESCE(p_note, '')), '');
  v_opname_id UUID;
  v_opname_number TEXT;
  v_total_items INTEGER := 0;
BEGIN
  IF v_scope = 'category' THEN
    v_category_id := p_category_id;
  END IF;
  IF p_village_id IS NULL OR v_uid IS NULL OR NOT public.is_village_admin(p_village_id) THEN
    RAISE EXCEPTION 'Akses ditolak. Hanya manager KDKMP yang dapat membuat sesi stock opname.' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.villages WHERE id = p_village_id) THEN
    RAISE EXCEPTION 'KDKMP tidak ditemukan.' USING ERRCODE = 'P0002';
  END IF;

  IF v_scope NOT IN ('all', 'category', 'low_stock', 'selected') THEN
    RAISE EXCEPTION 'Cakupan stock opname tidak valid: %', p_scope_type USING ERRCODE = '22023';
  END IF;

  IF v_scope = 'category' THEN
    IF v_category_id IS NULL THEN
      RAISE EXCEPTION 'Kategori wajib dipilih untuk cakupan Per Kategori.' USING ERRCODE = '22023';
    END IF;
    IF NOT EXISTS (
      SELECT 1 FROM public.categories c
      WHERE c.id = v_category_id
        AND (c.village_id IS NULL OR c.village_id = p_village_id)
    ) THEN
      RAISE EXCEPTION 'Kategori tidak ditemukan untuk KDKMP ini.' USING ERRCODE = 'P0002';
    END IF;
  END IF;

  IF v_scope = 'selected' THEN
    IF p_product_ids IS NULL OR COALESCE(array_length(p_product_ids, 1), 0) = 0 THEN
      RAISE EXCEPTION 'Pilih minimal 1 produk untuk cakupan Pilih Manual.' USING ERRCODE = '22023';
    END IF;
  END IF;

  PERFORM set_config('app.via_opname_rpc', '1', true);

  v_opname_number := public.generate_opname_number();

  INSERT INTO public.stock_opnames (
    opname_number,
    village_id,
    scope_type,
    category_id,
    status,
    total_items,
    total_diff_qty,
    total_diff_value,
    note,
    created_by
  ) VALUES (
    v_opname_number,
    p_village_id,
    v_scope,
    v_category_id,
    'draft',
    0,
    0,
    0,
    v_clean_note,
    v_uid
  )
  RETURNING id INTO v_opname_id;

  -- Kunci dan snapshot produk sesuai cakupan secara deterministik
  INSERT INTO public.stock_opname_items (
    opname_id,
    product_id,
    system_qty,
    physical_qty,
    diff_qty,
    unit_cost,
    diff_value,
    reason,
    note
  )
  SELECT
    v_opname_id,
    p.id,
    GREATEST(0, COALESCE(p.stock_qty, 0)),
    NULL,
    0,
    GREATEST(0, COALESCE(p.cost_price, 0)),
    0,
    'none',
    NULL
  FROM (
    SELECT prod.*
    FROM public.products prod
    WHERE prod.village_id = p_village_id
      AND (
        v_scope = 'all'
        OR (v_scope = 'category' AND prod.category_id = v_category_id)
        OR (v_scope = 'low_stock' AND prod.track_stock = true AND prod.stock_qty <= prod.min_stock)
        OR (v_scope = 'selected' AND prod.id = ANY(p_product_ids))
      )
    ORDER BY prod.id ASC
    FOR UPDATE
  ) p;

  GET DIAGNOSTICS v_total_items = ROW_COUNT;

  IF v_total_items = 0 THEN
    RAISE EXCEPTION 'Tidak ada produk yang sesuai dengan cakupan opname.' USING ERRCODE = '22023';
  END IF;

  UPDATE public.stock_opnames
  SET total_items = v_total_items
  WHERE id = v_opname_id;

  RETURN public._build_stock_opname_json(v_opname_id);
END;
$$;

-- 6. RPC SAVE_OPNAME_COUNTS
CREATE OR REPLACE FUNCTION public.save_opname_counts(
  p_opname_id UUID,
  p_items JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_so public.stock_opnames%ROWTYPE;
  v_req JSONB;
  v_item_id UUID;
  v_product_id UUID;
  v_item public.stock_opname_items%ROWTYPE;
  v_physical_qty INTEGER;
  v_diff_qty INTEGER;
  v_diff_value INTEGER;
  v_reason TEXT;
  v_note TEXT;
  v_total_items INTEGER := 0;
  v_total_diff_qty INTEGER := 0;
  v_total_diff_value INTEGER := 0;
BEGIN
  IF p_opname_id IS NULL THEN
    RAISE EXCEPTION 'ID sesi stock opname wajib diisi.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_so
  FROM public.stock_opnames
  WHERE id = p_opname_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sesi stock opname tidak ditemukan.' USING ERRCODE = 'P0002';
  END IF;

  IF v_uid IS NULL OR NOT public.is_village_admin(v_so.village_id) THEN
    RAISE EXCEPTION 'Akses ditolak.' USING ERRCODE = '42501';
  END IF;

  IF v_so.status <> 'draft' THEN
    RAISE EXCEPTION 'Sesi stock opname berstatus % terkunci dan tidak dapat diubah.', v_so.status USING ERRCODE = '42501';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Daftar item hitungan opname tidak boleh kosong.' USING ERRCODE = '22023';
  END IF;

  PERFORM set_config('app.via_opname_rpc', '1', true);

  PERFORM 1
  FROM public.stock_opname_items soi
  WHERE soi.opname_id = v_so.id
  ORDER BY soi.id ASC
  FOR UPDATE;

  FOR v_req IN
    SELECT value FROM jsonb_array_elements(p_items)
  LOOP
    v_item_id := NULLIF(trim(COALESCE(v_req->>'item_id', v_req->>'id', '')), '')::UUID;
    v_product_id := NULLIF(trim(COALESCE(v_req->>'product_id', '')), '')::UUID;

    IF v_item_id IS NOT NULL THEN
      SELECT * INTO v_item
      FROM public.stock_opname_items
      WHERE id = v_item_id AND opname_id = v_so.id;
    ELSIF v_product_id IS NOT NULL THEN
      SELECT * INTO v_item
      FROM public.stock_opname_items
      WHERE product_id = v_product_id AND opname_id = v_so.id;
    ELSE
      RAISE EXCEPTION 'Setiap baris opname harus menyertakan item_id atau product_id.' USING ERRCODE = '22023';
    END IF;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Item stock opname tidak ditemukan pada sesi ini.' USING ERRCODE = 'P0002';
    END IF;

    IF NOT (v_req ? 'physical_qty')
       OR jsonb_typeof(v_req->'physical_qty') = 'null'
       OR trim(COALESCE(v_req->>'physical_qty', '')) = '' THEN
      v_physical_qty := NULL;
      v_diff_qty := 0;
      v_diff_value := 0;
      v_reason := 'none';
    ELSE
      v_physical_qty := (v_req->>'physical_qty')::INTEGER;
      IF v_physical_qty < 0 THEN
        RAISE EXCEPTION 'Jumlah fisik tidak boleh negatif.' USING ERRCODE = '22023';
      END IF;

      v_diff_qty := v_physical_qty - v_item.system_qty;
      v_diff_value := v_diff_qty * v_item.unit_cost;

      IF v_diff_qty = 0 THEN
        v_reason := 'none';
      ELSE
        v_reason := lower(trim(COALESCE(NULLIF(v_req->>'reason', ''), v_item.reason, 'none')));
        IF v_reason NOT IN ('none', 'rusak', 'kedaluwarsa', 'susut', 'hilang', 'salah_input', 'lainnya') THEN
          RAISE EXCEPTION 'Alasan selisih tidak valid: %', v_reason USING ERRCODE = '22023';
        END IF;
      END IF;
    END IF;

    v_note := CASE
      WHEN v_req ? 'note' THEN NULLIF(trim(COALESCE(v_req->>'note', '')), '')
      ELSE v_item.note
    END;

    UPDATE public.stock_opname_items
    SET
      physical_qty = v_physical_qty,
      diff_qty = v_diff_qty,
      diff_value = v_diff_value,
      reason = v_reason,
      note = v_note
    WHERE id = v_item.id;
  END LOOP;

  SELECT
    COUNT(*)::INTEGER,
    COALESCE(SUM(CASE WHEN physical_qty IS NOT NULL THEN diff_qty ELSE 0 END), 0)::INTEGER,
    COALESCE(SUM(CASE WHEN physical_qty IS NOT NULL THEN diff_value ELSE 0 END), 0)::INTEGER
  INTO v_total_items, v_total_diff_qty, v_total_diff_value
  FROM public.stock_opname_items
  WHERE opname_id = v_so.id;

  UPDATE public.stock_opnames
  SET
    total_items = v_total_items,
    total_diff_qty = v_total_diff_qty,
    total_diff_value = v_total_diff_value,
    updated_at = now()
  WHERE id = v_so.id;

  RETURN public._build_stock_opname_json(v_so.id);
END;
$$;

-- 7. RPC FINALIZE_STOCK_OPNAME
CREATE OR REPLACE FUNCTION public.finalize_stock_opname(
  p_opname_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_so public.stock_opnames%ROWTYPE;
  v_total_items INTEGER := 0;
  v_uncounted_count INTEGER := 0;
  v_missing_reason_count INTEGER := 0;
  v_total_diff_qty INTEGER := 0;
  v_total_diff_value INTEGER := 0;
  v_item public.stock_opname_items%ROWTYPE;
  v_product public.products%ROWTYPE;
  v_qty_before INTEGER;
  v_qty_after INTEGER;
  v_qty_delta INTEGER;
  v_move_note TEXT;
BEGIN
  IF p_opname_id IS NULL THEN
    RAISE EXCEPTION 'ID sesi stock opname wajib diisi.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_so
  FROM public.stock_opnames
  WHERE id = p_opname_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Sesi stock opname tidak ditemukan.' USING ERRCODE = 'P0002';
  END IF;

  IF v_uid IS NULL OR NOT public.is_village_admin(v_so.village_id) THEN
    RAISE EXCEPTION 'Akses ditolak.' USING ERRCODE = '42501';
  END IF;

  IF v_so.status <> 'draft' THEN
    RAISE EXCEPTION 'Sesi stock opname berstatus % sudah terkunci.', v_so.status USING ERRCODE = '42501';
  END IF;

  SELECT COUNT(*)::INTEGER INTO v_total_items
  FROM public.stock_opname_items
  WHERE opname_id = v_so.id;

  IF v_total_items = 0 THEN
    RAISE EXCEPTION 'Sesi stock opname tidak memiliki item produk.' USING ERRCODE = '22023';
  END IF;

  SELECT COUNT(*)::INTEGER INTO v_uncounted_count
  FROM public.stock_opname_items
  WHERE opname_id = v_so.id
    AND physical_qty IS NULL;

  IF v_uncounted_count > 0 THEN
    RAISE EXCEPTION 'Masih ada % produk yang belum diisi jumlah fisiknya.', v_uncounted_count USING ERRCODE = '22023';
  END IF;

  SELECT COUNT(*)::INTEGER INTO v_missing_reason_count
  FROM public.stock_opname_items
  WHERE opname_id = v_so.id
    AND diff_qty <> 0
    AND reason = 'none';

  IF v_missing_reason_count > 0 THEN
    RAISE EXCEPTION 'Alasan selisih wajib dipilih untuk % produk yang memiliki selisih.', v_missing_reason_count USING ERRCODE = '22023';
  END IF;

  PERFORM set_config('app.via_opname_rpc', '1', true);

  -- Kunci seluruh item dan produk terlibat secara deterministik
  PERFORM 1
  FROM public.stock_opname_items soi
  JOIN public.products p ON p.id = soi.product_id
  WHERE soi.opname_id = v_so.id
  ORDER BY soi.product_id ASC
  FOR UPDATE;

  FOR v_item IN
    SELECT *
    FROM public.stock_opname_items
    WHERE opname_id = v_so.id
    ORDER BY product_id ASC
  LOOP
    SELECT * INTO v_product
    FROM public.products
    WHERE id = v_item.product_id;

    v_qty_before := COALESCE(v_product.stock_qty, 0);
    v_qty_after := v_item.physical_qty;
    v_qty_delta := v_qty_after - v_qty_before;

    IF v_qty_delta <> 0 THEN
      UPDATE public.products
      SET stock_qty = v_qty_after
      WHERE id = v_product.id;

      v_move_note := 'Stock Opname ' || v_so.opname_number || ' (' || v_item.reason || ')'
        || CASE WHEN NULLIF(trim(COALESCE(v_item.note, '')), '') IS NOT NULL THEN ': ' || trim(v_item.note) ELSE '' END;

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
        v_so.village_id,
        v_product.id,
        'opname',
        v_qty_before,
        v_qty_delta,
        v_qty_after,
        v_item.unit_cost,
        'stock_opnames',
        v_so.id,
        v_move_note,
        v_uid
      );
    END IF;
  END LOOP;

  SELECT
    COUNT(*)::INTEGER,
    COALESCE(SUM(diff_qty), 0)::INTEGER,
    COALESCE(SUM(diff_value), 0)::INTEGER
  INTO v_total_items, v_total_diff_qty, v_total_diff_value
  FROM public.stock_opname_items
  WHERE opname_id = v_so.id;

  UPDATE public.stock_opnames
  SET
    status = 'finalized',
    total_items = v_total_items,
    total_diff_qty = v_total_diff_qty,
    total_diff_value = v_total_diff_value,
    finalized_by = v_uid,
    finalized_at = now()
  WHERE id = v_so.id;

  RETURN public._build_stock_opname_json(v_so.id);
END;
$$;

REVOKE ALL ON FUNCTION public.create_stock_opname_session(UUID, TEXT, UUID, UUID[], TEXT) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_stock_opname_session(UUID, TEXT, UUID, UUID[], TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.save_opname_counts(UUID, JSONB) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.save_opname_counts(UUID, JSONB) TO authenticated;

REVOKE ALL ON FUNCTION public.finalize_stock_opname(UUID) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.finalize_stock_opname(UUID) TO authenticated;
