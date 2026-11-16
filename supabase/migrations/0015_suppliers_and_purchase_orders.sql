-- F2-05: Supplier, Purchase Order (PO), Pembelian Langsung & Moving Average HPP
-- Menambahkan:
-- 1. Tabel public.suppliers (data supplier per KDKMP)
-- 2. Tabel public.purchase_orders & public.purchase_order_items (PO bertahap & pembelian langsung)
-- 3. RLS ketat: village_admin baca/tulis miliknya, super_admin baca-saja
-- 4. Guard trigger agar mutasi stok, penerimaan, retur, & pelunasan melewati RPC atomik
-- 5. RPC atomik:
--    - receive_purchase_order
--    - create_direct_purchase
--    - return_purchase_order_items
--    - record_po_payment

-- 1. TABEL PUBLIC.SUPPLIERS
CREATE TABLE IF NOT EXISTS public.suppliers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  village_id UUID NOT NULL REFERENCES public.villages(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  phone TEXT,
  address TEXT,
  payment_term_days INTEGER NOT NULL DEFAULT 0 CHECK (payment_term_days >= 0),
  note TEXT,
  is_po_agrinas BOOLEAN NOT NULL DEFAULT false,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.suppliers
  ADD COLUMN IF NOT EXISTS is_po_agrinas BOOLEAN NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_suppliers_village_active_name
  ON public.suppliers(village_id, is_active, name);

DROP TRIGGER IF EXISTS trg_suppliers_updated_at ON public.suppliers;
CREATE TRIGGER trg_suppliers_updated_at
  BEFORE UPDATE ON public.suppliers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS suppliers_select_admin ON public.suppliers;
CREATE POLICY suppliers_select_admin
  ON public.suppliers FOR SELECT
  TO authenticated
  USING (
    public.is_super_admin()
    OR public.is_village_admin(village_id)
  );

DROP POLICY IF EXISTS suppliers_insert_village_admin ON public.suppliers;
CREATE POLICY suppliers_insert_village_admin
  ON public.suppliers FOR INSERT
  TO authenticated
  WITH CHECK (public.is_village_admin(village_id));

DROP POLICY IF EXISTS suppliers_update_village_admin ON public.suppliers;
CREATE POLICY suppliers_update_village_admin
  ON public.suppliers FOR UPDATE
  TO authenticated
  USING (public.is_village_admin(village_id))
  WITH CHECK (public.is_village_admin(village_id));

DROP POLICY IF EXISTS suppliers_delete_village_admin ON public.suppliers;
CREATE POLICY suppliers_delete_village_admin
  ON public.suppliers FOR DELETE
  TO authenticated
  USING (public.is_village_admin(village_id));

REVOKE ALL ON public.suppliers FROM public, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.suppliers TO authenticated;

-- 2. TABEL PUBLIC.PURCHASE_ORDERS
CREATE TABLE IF NOT EXISTS public.purchase_orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  po_number TEXT NOT NULL UNIQUE,
  village_id UUID NOT NULL REFERENCES public.villages(id) ON DELETE CASCADE,
  supplier_id UUID NULL REFERENCES public.suppliers(id) ON DELETE SET NULL,
  purchase_date DATE NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Jakarta')::date,
  status TEXT NOT NULL DEFAULT 'draft' CHECK (
    status IN ('draft', 'ordered', 'partial', 'received', 'cancelled')
  ),
  payment_status TEXT NOT NULL DEFAULT 'unpaid' CHECK (
    payment_status IN ('unpaid', 'partial', 'paid')
  ),
  due_date DATE NULL,
  total_amount INTEGER NOT NULL DEFAULT 0 CHECK (total_amount >= 0),
  paid_amount INTEGER NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  note TEXT,
  created_by UUID NULL REFERENCES auth.users(id) ON DELETE SET NULL,
  ordered_at TIMESTAMPTZ NULL,
  received_at TIMESTAMPTZ NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT purchase_orders_paid_lte_total CHECK (paid_amount <= total_amount)
);

CREATE INDEX IF NOT EXISTS idx_purchase_orders_village_status_date
  ON public.purchase_orders(village_id, status, purchase_date DESC, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_purchase_orders_village_supplier
  ON public.purchase_orders(village_id, supplier_id);

CREATE INDEX IF NOT EXISTS idx_purchase_orders_village_due_date
  ON public.purchase_orders(village_id, payment_status, due_date);

DROP TRIGGER IF EXISTS trg_purchase_orders_updated_at ON public.purchase_orders;
CREATE TRIGGER trg_purchase_orders_updated_at
  BEFORE UPDATE ON public.purchase_orders
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.purchase_orders ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS purchase_orders_select_admin ON public.purchase_orders;
CREATE POLICY purchase_orders_select_admin
  ON public.purchase_orders FOR SELECT
  TO authenticated
  USING (
    public.is_super_admin()
    OR public.is_village_admin(village_id)
  );

DROP POLICY IF EXISTS purchase_orders_insert_village_admin ON public.purchase_orders;
CREATE POLICY purchase_orders_insert_village_admin
  ON public.purchase_orders FOR INSERT
  TO authenticated
  WITH CHECK (public.is_village_admin(village_id));

DROP POLICY IF EXISTS purchase_orders_update_village_admin ON public.purchase_orders;
CREATE POLICY purchase_orders_update_village_admin
  ON public.purchase_orders FOR UPDATE
  TO authenticated
  USING (public.is_village_admin(village_id))
  WITH CHECK (public.is_village_admin(village_id));

DROP POLICY IF EXISTS purchase_orders_delete_village_admin ON public.purchase_orders;
CREATE POLICY purchase_orders_delete_village_admin
  ON public.purchase_orders FOR DELETE
  TO authenticated
  USING (public.is_village_admin(village_id));

REVOKE ALL ON public.purchase_orders FROM public, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.purchase_orders TO authenticated;

-- 3. TABEL PUBLIC.PURCHASE_ORDER_ITEMS
CREATE TABLE IF NOT EXISTS public.purchase_order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  po_id UUID NOT NULL REFERENCES public.purchase_orders(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE RESTRICT,
  qty_ordered INTEGER NOT NULL CHECK (qty_ordered > 0),
  qty_received INTEGER NOT NULL DEFAULT 0 CHECK (qty_received >= 0),
  qty_returned INTEGER NOT NULL DEFAULT 0 CHECK (qty_returned >= 0),
  unit_cost INTEGER NOT NULL CHECK (unit_cost >= 0),
  subtotal INTEGER NOT NULL CHECK (subtotal >= 0),
  CONSTRAINT purchase_order_items_unique_product UNIQUE (po_id, product_id),
  CONSTRAINT purchase_order_items_received_lte_ordered CHECK (qty_received <= qty_ordered),
  CONSTRAINT purchase_order_items_returned_lte_received CHECK (qty_returned <= qty_received)
);

CREATE INDEX IF NOT EXISTS idx_purchase_order_items_po_id
  ON public.purchase_order_items(po_id);

CREATE INDEX IF NOT EXISTS idx_purchase_order_items_product_id
  ON public.purchase_order_items(product_id);

ALTER TABLE public.purchase_order_items ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS purchase_order_items_select_admin ON public.purchase_order_items;
CREATE POLICY purchase_order_items_select_admin
  ON public.purchase_order_items FOR SELECT
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.purchase_orders po
      WHERE po.id = po_id
        AND (
          public.is_super_admin()
          OR public.is_village_admin(po.village_id)
        )
    )
  );

DROP POLICY IF EXISTS purchase_order_items_insert_village_admin ON public.purchase_order_items;
CREATE POLICY purchase_order_items_insert_village_admin
  ON public.purchase_order_items FOR INSERT
  TO authenticated
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.purchase_orders po
      WHERE po.id = po_id
        AND public.is_village_admin(po.village_id)
    )
  );

DROP POLICY IF EXISTS purchase_order_items_update_village_admin ON public.purchase_order_items;
CREATE POLICY purchase_order_items_update_village_admin
  ON public.purchase_order_items FOR UPDATE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.purchase_orders po
      WHERE po.id = po_id
        AND public.is_village_admin(po.village_id)
    )
  )
  WITH CHECK (
    EXISTS (
      SELECT 1
      FROM public.purchase_orders po
      WHERE po.id = po_id
        AND public.is_village_admin(po.village_id)
    )
  );

DROP POLICY IF EXISTS purchase_order_items_delete_village_admin ON public.purchase_order_items;
CREATE POLICY purchase_order_items_delete_village_admin
  ON public.purchase_order_items FOR DELETE
  TO authenticated
  USING (
    EXISTS (
      SELECT 1
      FROM public.purchase_orders po
      WHERE po.id = po_id
        AND public.is_village_admin(po.village_id)
    )
  );

REVOKE ALL ON public.purchase_order_items FROM public, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.purchase_order_items TO authenticated;

-- 4. GUARD TRIGGERS & GENERATOR NOMOR PO
CREATE OR REPLACE FUNCTION public.generate_po_number(p_date DATE DEFAULT NULL)
RETURNS TEXT
LANGUAGE plpgsql
AS $$
DECLARE
  v_date DATE := COALESCE(p_date, (now() AT TIME ZONE 'Asia/Jakarta')::date);
BEGIN
  RETURN 'PO-' || to_char(v_date, 'YYYYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
END;
$$;

CREATE OR REPLACE FUNCTION public.guard_purchase_order_mutations()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_via_rpc BOOLEAN := COALESCE(current_setting('app.via_po_rpc', true), '') = '1';
  v_has_received BOOLEAN := false;
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NULLIF(trim(COALESCE(NEW.po_number, '')), '') IS NULL THEN
      NEW.po_number := public.generate_po_number(NEW.purchase_date);
    END IF;

    IF NEW.supplier_id IS NOT NULL THEN
      IF NOT EXISTS (
        SELECT 1 FROM public.suppliers s
        WHERE s.id = NEW.supplier_id AND s.village_id = NEW.village_id
      ) THEN
        RAISE EXCEPTION 'Supplier tidak valid untuk KDKMP ini.' USING ERRCODE = '22023';
      END IF;
    END IF;

    IF NOT v_via_rpc THEN
      IF NEW.status NOT IN ('draft', 'ordered') THEN
        RAISE EXCEPTION 'Status awal PO dari klien hanya boleh draft atau ordered.' USING ERRCODE = '42501';
      END IF;
      NEW.paid_amount := 0;
      NEW.payment_status := 'unpaid';
      NEW.received_at := NULL;
      IF NEW.status = 'ordered' AND NEW.ordered_at IS NULL THEN
        NEW.ordered_at := now();
      END IF;
      IF NEW.created_by IS NULL THEN
        NEW.created_by := auth.uid();
      END IF;
    END IF;

    RETURN NEW;
  END IF;

  IF TG_OP = 'UPDATE' THEN
    IF NEW.village_id IS DISTINCT FROM OLD.village_id THEN
      RAISE EXCEPTION 'KDKMP pada PO tidak dapat diubah.' USING ERRCODE = '42501';
    END IF;

    IF NEW.supplier_id IS NOT NULL THEN
      IF NOT EXISTS (
        SELECT 1 FROM public.suppliers s
        WHERE s.id = NEW.supplier_id AND s.village_id = NEW.village_id
      ) THEN
        RAISE EXCEPTION 'Supplier tidak valid untuk KDKMP ini.' USING ERRCODE = '22023';
      END IF;
    END IF;

    IF NOT v_via_rpc THEN
      IF NEW.paid_amount IS DISTINCT FROM OLD.paid_amount
         OR NEW.payment_status IS DISTINCT FROM OLD.payment_status
         OR NEW.received_at IS DISTINCT FROM OLD.received_at THEN
        RAISE EXCEPTION 'Pembayaran dan penerimaan barang wajib melalui fungsi RPC.' USING ERRCODE = '42501';
      END IF;

      IF OLD.status IN ('partial', 'received', 'cancelled') THEN
        RAISE EXCEPTION 'PO berstatus % tidak dapat diubah langsung.' , OLD.status USING ERRCODE = '42501';
      END IF;

      IF NEW.status NOT IN ('draft', 'ordered', 'cancelled') THEN
        RAISE EXCEPTION 'Penerimaan PO wajib melalui fungsi receive_purchase_order.' USING ERRCODE = '42501';
      END IF;

      IF NEW.status = 'ordered' AND OLD.ordered_at IS NULL AND NEW.ordered_at IS NULL THEN
        NEW.ordered_at := now();
      END IF;
    END IF;

    RETURN NEW;
  END IF;

  IF TG_OP = 'DELETE' THEN
    IF NOT v_via_rpc THEN
      IF OLD.status NOT IN ('draft', 'cancelled') OR OLD.paid_amount > 0 THEN
        RAISE EXCEPTION 'Hanya PO berstatus draft atau cancelled tanpa pembayaran yang dapat dihapus.' USING ERRCODE = '42501';
      END IF;

      SELECT EXISTS (
        SELECT 1 FROM public.purchase_order_items poi
        WHERE poi.po_id = OLD.id AND poi.qty_received > 0
      ) INTO v_has_received;

      IF v_has_received THEN
        RAISE EXCEPTION 'PO yang sudah pernah menerima barang tidak dapat dihapus.' USING ERRCODE = '42501';
      END IF;
    END IF;

    RETURN OLD;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_purchase_order_mutations ON public.purchase_orders;
CREATE TRIGGER trg_guard_purchase_order_mutations
  BEFORE INSERT OR UPDATE OR DELETE ON public.purchase_orders
  FOR EACH ROW EXECUTE FUNCTION public.guard_purchase_order_mutations();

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
    IF NOT EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = NEW.product_id AND p.village_id = v_po.village_id
    ) THEN
      RAISE EXCEPTION 'Produk tidak valid untuk KDKMP pada PO ini.' USING ERRCODE = '22023';
    END IF;

    NEW.qty_received := 0;
    NEW.qty_returned := 0;
    NEW.subtotal := NEW.qty_ordered * NEW.unit_cost;
    RETURN NEW;
  END IF;

  RETURN OLD;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_purchase_order_item_mutations ON public.purchase_order_items;
CREATE TRIGGER trg_guard_purchase_order_item_mutations
  BEFORE INSERT OR UPDATE OR DELETE ON public.purchase_order_items
  FOR EACH ROW EXECUTE FUNCTION public.guard_purchase_order_item_mutations();

-- 5. HELPER INTERNAL UNTUK MEMBENTUK JSONB PO + SUPPLIER + ITEMS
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

REVOKE ALL ON FUNCTION public._build_purchase_order_json(UUID) FROM public, anon, authenticated;

-- 6. RPC RECEIVE_PURCHASE_ORDER
-- Validasi tidak over-receive, dukung backdate p_purchase_date, tambah stock_qty,
-- update cost_price dengan Moving Average, catat stock_movements (po_receive),
-- update status PO (partial / received).
CREATE OR REPLACE FUNCTION public.receive_purchase_order(
  p_po_id UUID,
  p_items JSONB,
  p_purchase_date DATE DEFAULT NULL,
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
  v_payment_term_days INTEGER := 0;
  v_effective_date DATE;
  v_new_due_date DATE;
  v_clean_note TEXT := NULLIF(trim(COALESCE(p_note, '')), '');
  v_req JSONB;
  v_product_id UUID;
  v_item_id UUID;
  v_qty_now INTEGER;
  v_unit_cost INTEGER;
  v_poi public.purchase_order_items%ROWTYPE;
  v_product public.products%ROWTYPE;
  v_old_qty INTEGER;
  v_old_cost INTEGER;
  v_new_qty INTEGER;
  v_new_cost INTEGER;
  v_prev_received INTEGER;
  v_new_received INTEGER;
  v_remaining INTEGER;
  v_new_subtotal INTEGER;
  v_new_item_cost INTEGER;
  v_received_any BOOLEAN := false;
  v_all_received BOOLEAN := false;
  v_new_total INTEGER;
  v_new_payment_status TEXT;
  v_move_note TEXT;
BEGIN
  IF p_po_id IS NULL THEN
    RAISE EXCEPTION 'ID PO wajib diisi.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_po
  FROM public.purchase_orders
  WHERE id = p_po_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PO tidak ditemukan.' USING ERRCODE = 'P0002';
  END IF;

  IF v_uid IS NULL OR NOT public.is_village_admin(v_po.village_id) THEN
    RAISE EXCEPTION 'Akses ditolak.' USING ERRCODE = '42501';
  END IF;

  IF v_po.status NOT IN ('draft', 'ordered', 'partial') THEN
    RAISE EXCEPTION 'PO berstatus % tidak dapat menerima barang lagi.', v_po.status USING ERRCODE = '22023';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Daftar barang yang diterima tidak boleh kosong.' USING ERRCODE = '22023';
  END IF;

  PERFORM set_config('app.via_po_rpc', '1', true);

  -- Kunci item & produk terkait secara deterministik untuk menghindari deadlock
  PERFORM 1
  FROM public.purchase_order_items poi
  JOIN public.products p ON p.id = poi.product_id
  WHERE poi.po_id = v_po.id
  ORDER BY poi.product_id ASC
  FOR UPDATE;

  FOR v_req IN
    SELECT value FROM jsonb_array_elements(p_items)
  LOOP
    v_item_id := NULLIF(trim(COALESCE(v_req->>'item_id', v_req->>'po_item_id', '')), '')::UUID;
    v_product_id := NULLIF(trim(COALESCE(v_req->>'product_id', '')), '')::UUID;
    v_qty_now := COALESCE(
      NULLIF(v_req->>'qty_now', '')::INTEGER,
      NULLIF(v_req->>'qty_received', '')::INTEGER,
      NULLIF(v_req->>'qty', '')::INTEGER,
      0
    );

    IF v_qty_now <= 0 THEN
      CONTINUE;
    END IF;

    IF v_item_id IS NOT NULL THEN
      SELECT * INTO v_poi
      FROM public.purchase_order_items
      WHERE id = v_item_id AND po_id = v_po.id;
    ELSIF v_product_id IS NOT NULL THEN
      SELECT * INTO v_poi
      FROM public.purchase_order_items
      WHERE product_id = v_product_id AND po_id = v_po.id;
    ELSE
      RAISE EXCEPTION 'Setiap baris penerimaan harus menyertakan product_id atau item_id.' USING ERRCODE = '22023';
    END IF;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Item PO tidak ditemukan.' USING ERRCODE = 'P0002';
    END IF;

    IF v_poi.qty_received + v_qty_now > v_poi.qty_ordered THEN
      RAISE EXCEPTION 'Jumlah diterima melebihi jumlah dipesan (maksimal % sisa).',
        (v_poi.qty_ordered - v_poi.qty_received)
        USING ERRCODE = '22023';
    END IF;

    v_unit_cost := COALESCE(
      NULLIF(v_req->>'unit_cost', '')::INTEGER,
      v_poi.unit_cost
    );

    IF v_unit_cost < 0 THEN
      RAISE EXCEPTION 'Harga beli satuan tidak boleh negatif.' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_product
    FROM public.products
    WHERE id = v_poi.product_id;

    v_old_qty := GREATEST(0, COALESCE(v_product.stock_qty, 0));
    v_old_cost := GREATEST(0, COALESCE(v_product.cost_price, 0));
    v_new_qty := v_old_qty + v_qty_now;

    IF v_old_qty <= 0 THEN
      v_new_cost := v_unit_cost;
    ELSE
      v_new_cost := ROUND(
        ((v_old_qty::NUMERIC * v_old_cost::NUMERIC) + (v_qty_now::NUMERIC * v_unit_cost::NUMERIC))
        / NULLIF(v_old_qty + v_qty_now, 0)
      )::INTEGER;
    END IF;

    UPDATE public.products
    SET
      stock_qty = v_new_qty,
      cost_price = v_new_cost
    WHERE id = v_product.id;

    v_prev_received := v_poi.qty_received;
    v_new_received := v_prev_received + v_qty_now;
    v_remaining := GREATEST(0, v_poi.qty_ordered - v_new_received);

    IF v_unit_cost IS DISTINCT FROM v_poi.unit_cost THEN
      v_new_subtotal := GREATEST(
        0,
        (v_prev_received * v_poi.unit_cost)
        + (v_qty_now * v_unit_cost)
        + (v_remaining * v_unit_cost)
        - (v_poi.qty_returned * v_unit_cost)
      );
      v_new_item_cost := ROUND(
        ((v_prev_received::NUMERIC * v_poi.unit_cost::NUMERIC) + ((v_qty_now + v_remaining)::NUMERIC * v_unit_cost::NUMERIC))
        / NULLIF(v_poi.qty_ordered, 0)
      )::INTEGER;
    ELSE
      v_new_item_cost := v_poi.unit_cost;
      v_new_subtotal := GREATEST(0, (v_poi.qty_ordered - v_poi.qty_returned) * v_poi.unit_cost);
    END IF;

    UPDATE public.purchase_order_items
    SET
      qty_received = v_new_received,
      unit_cost = v_new_item_cost,
      subtotal = v_new_subtotal
    WHERE id = v_poi.id;

    v_effective_date := COALESCE(p_purchase_date, v_po.purchase_date);
    v_move_note := COALESCE(
      v_clean_note,
      'Penerimaan ' || v_po.po_number || ' (' || to_char(v_effective_date, 'DD/MM/YYYY') || ')'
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
      v_product.id,
      'po_receive',
      v_old_qty,
      v_qty_now,
      v_new_qty,
      v_unit_cost,
      'purchase_orders',
      v_po.id,
      v_move_note,
      v_uid
    );

    v_received_any := true;
  END LOOP;

  IF NOT v_received_any THEN
    RAISE EXCEPTION 'Minimal satu produk harus memiliki jumlah terima lebih dari 0.' USING ERRCODE = '22023';
  END IF;

  v_effective_date := COALESCE(p_purchase_date, v_po.purchase_date);

  IF v_po.supplier_id IS NOT NULL THEN
    SELECT COALESCE(payment_term_days, 0) INTO v_payment_term_days
    FROM public.suppliers
    WHERE id = v_po.supplier_id;
  END IF;

  IF v_po.due_date IS NULL OR (p_purchase_date IS NOT NULL AND v_po.due_date = v_po.purchase_date + v_payment_term_days) THEN
    v_new_due_date := v_effective_date + v_payment_term_days;
  ELSE
    v_new_due_date := v_po.due_date;
  END IF;

  SELECT COALESCE(SUM(subtotal), 0)::INTEGER INTO v_new_total
  FROM public.purchase_order_items
  WHERE po_id = v_po.id;

  SELECT NOT EXISTS (
    SELECT 1 FROM public.purchase_order_items
    WHERE po_id = v_po.id AND qty_received < qty_ordered
  ) INTO v_all_received;

  IF v_po.paid_amount >= v_new_total THEN
    v_new_payment_status := 'paid';
  ELSIF v_po.paid_amount > 0 THEN
    v_new_payment_status := 'partial';
  ELSE
    v_new_payment_status := 'unpaid';
  END IF;

  UPDATE public.purchase_orders
  SET
    purchase_date = v_effective_date,
    due_date = v_new_due_date,
    status = CASE WHEN v_all_received THEN 'received' ELSE 'partial' END,
    total_amount = v_new_total,
    paid_amount = LEAST(paid_amount, v_new_total),
    payment_status = v_new_payment_status,
    ordered_at = COALESCE(ordered_at, now()),
    received_at = CASE WHEN v_all_received THEN now() ELSE received_at END,
    note = CASE
      WHEN v_clean_note IS NULL THEN note
      WHEN NULLIF(trim(COALESCE(note, '')), '') IS NULL THEN v_clean_note
      ELSE note || E'\n' || v_clean_note
    END
  WHERE id = v_po.id;

  RETURN public._build_purchase_order_json(v_po.id);
END;
$$;

-- 7. RPC CREATE_DIRECT_PURCHASE
-- Pembelian Langsung (Tunai) 1 langkah: membuat PO status received + paid,
-- update stok + HPP Moving Average + stock_movements (po_receive).
CREATE OR REPLACE FUNCTION public.create_direct_purchase(
  p_village_id UUID,
  p_supplier_id UUID DEFAULT NULL,
  p_purchase_date DATE DEFAULT NULL,
  p_items JSONB DEFAULT '[]'::jsonb,
  p_note TEXT DEFAULT NULL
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
  v_po_id UUID;
  v_po_number TEXT;
  v_req JSONB;
  v_product_id UUID;
  v_qty INTEGER;
  v_unit_cost INTEGER;
  v_subtotal INTEGER;
  v_total_amount INTEGER := 0;
  v_product public.products%ROWTYPE;
  v_old_qty INTEGER;
  v_old_cost INTEGER;
  v_new_qty INTEGER;
  v_new_cost INTEGER;
  v_move_note TEXT;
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
    RAISE EXCEPTION 'Daftar barang pembelian langsung tidak boleh kosong.' USING ERRCODE = '22023';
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
    'received',
    'paid',
    v_effective_date,
    0,
    0,
    v_clean_note,
    v_uid,
    now(),
    now()
  )
  RETURNING id INTO v_po_id;

  -- Kunci produk terlibat secara deterministik
  PERFORM 1
  FROM public.products p
  WHERE p.village_id = p_village_id
    AND p.id IN (
      SELECT (value->>'product_id')::UUID
      FROM jsonb_array_elements(p_items)
      WHERE NULLIF(trim(COALESCE(value->>'product_id', '')), '') IS NOT NULL
    )
  ORDER BY p.id ASC
  FOR UPDATE;

  FOR v_req IN
    SELECT value FROM jsonb_array_elements(p_items)
  LOOP
    v_product_id := NULLIF(trim(COALESCE(v_req->>'product_id', '')), '')::UUID;
    v_qty := COALESCE(
      NULLIF(v_req->>'qty', '')::INTEGER,
      NULLIF(v_req->>'qty_ordered', '')::INTEGER,
      NULLIF(v_req->>'qty_received', '')::INTEGER,
      0
    );
    v_unit_cost := COALESCE(NULLIF(v_req->>'unit_cost', '')::INTEGER, -1);

    IF v_product_id IS NULL THEN
      RAISE EXCEPTION 'Setiap item pembelian harus memiliki product_id.' USING ERRCODE = '22023';
    END IF;

    IF v_qty <= 0 THEN
      RAISE EXCEPTION 'Jumlah pembelian tiap produk harus lebih dari 0.' USING ERRCODE = '22023';
    END IF;

    IF v_unit_cost < 0 THEN
      RAISE EXCEPTION 'Harga beli satuan tidak valid.' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_product
    FROM public.products
    WHERE id = v_product_id AND village_id = p_village_id;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Produk tidak ditemukan pada KDKMP ini.' USING ERRCODE = 'P0002';
    END IF;

    v_subtotal := v_qty * v_unit_cost;
    v_total_amount := v_total_amount + v_subtotal;

    INSERT INTO public.purchase_order_items (
      po_id,
      product_id,
      qty_ordered,
      qty_received,
      qty_returned,
      unit_cost,
      subtotal
    ) VALUES (
      v_po_id,
      v_product.id,
      v_qty,
      v_qty,
      0,
      v_unit_cost,
      v_subtotal
    );

    v_old_qty := GREATEST(0, COALESCE(v_product.stock_qty, 0));
    v_old_cost := GREATEST(0, COALESCE(v_product.cost_price, 0));
    v_new_qty := v_old_qty + v_qty;

    IF v_old_qty <= 0 THEN
      v_new_cost := v_unit_cost;
    ELSE
      v_new_cost := ROUND(
        ((v_old_qty::NUMERIC * v_old_cost::NUMERIC) + (v_qty::NUMERIC * v_unit_cost::NUMERIC))
        / NULLIF(v_old_qty + v_qty, 0)
      )::INTEGER;
    END IF;

    UPDATE public.products
    SET
      stock_qty = v_new_qty,
      cost_price = v_new_cost
    WHERE id = v_product.id;

    v_move_note := COALESCE(
      v_clean_note,
      'Pembelian langsung ' || v_po_number || ' (' || to_char(v_effective_date, 'DD/MM/YYYY') || ')'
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
      v_qty,
      v_new_qty,
      v_unit_cost,
      'purchase_orders',
      v_po_id,
      v_move_note,
      v_uid
    );
  END LOOP;

  UPDATE public.purchase_orders
  SET
    total_amount = v_total_amount,
    paid_amount = v_total_amount
  WHERE id = v_po_id;

  RETURN public._build_purchase_order_json(v_po_id);
END;
$$;

-- 8. RPC RETURN_PURCHASE_ORDER_ITEMS
-- Potong stock_qty produk, kurangi tagihan PO, dan catat stock_movements (po_return).
CREATE OR REPLACE FUNCTION public.return_purchase_order_items(
  p_po_id UUID,
  p_items JSONB,
  p_reason TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_po public.purchase_orders%ROWTYPE;
  v_clean_reason TEXT := NULLIF(trim(COALESCE(p_reason, '')), '');
  v_req JSONB;
  v_item_id UUID;
  v_product_id UUID;
  v_return_qty INTEGER;
  v_poi public.purchase_order_items%ROWTYPE;
  v_product public.products%ROWTYPE;
  v_old_qty INTEGER;
  v_new_qty INTEGER;
  v_new_returned INTEGER;
  v_new_subtotal INTEGER;
  v_new_total INTEGER;
  v_new_paid INTEGER;
  v_new_payment_status TEXT;
  v_returned_any BOOLEAN := false;
BEGIN
  IF p_po_id IS NULL THEN
    RAISE EXCEPTION 'ID PO wajib diisi.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_po
  FROM public.purchase_orders
  WHERE id = p_po_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PO tidak ditemukan.' USING ERRCODE = 'P0002';
  END IF;

  IF v_uid IS NULL OR NOT public.is_village_admin(v_po.village_id) THEN
    RAISE EXCEPTION 'Akses ditolak.' USING ERRCODE = '42501';
  END IF;

  IF v_po.status NOT IN ('partial', 'received') THEN
    RAISE EXCEPTION 'Retur hanya dapat dilakukan pada PO yang sudah pernah menerima barang.' USING ERRCODE = '22023';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Daftar barang retur tidak boleh kosong.' USING ERRCODE = '22023';
  END IF;

  PERFORM set_config('app.via_po_rpc', '1', true);

  PERFORM 1
  FROM public.purchase_order_items poi
  JOIN public.products p ON p.id = poi.product_id
  WHERE poi.po_id = v_po.id
  ORDER BY poi.product_id ASC
  FOR UPDATE;

  FOR v_req IN
    SELECT value FROM jsonb_array_elements(p_items)
  LOOP
    v_item_id := NULLIF(trim(COALESCE(v_req->>'item_id', v_req->>'po_item_id', '')), '')::UUID;
    v_product_id := NULLIF(trim(COALESCE(v_req->>'product_id', '')), '')::UUID;
    v_return_qty := COALESCE(
      NULLIF(v_req->>'qty_return', '')::INTEGER,
      NULLIF(v_req->>'qty_returned', '')::INTEGER,
      NULLIF(v_req->>'qty', '')::INTEGER,
      0
    );

    IF v_return_qty <= 0 THEN
      CONTINUE;
    END IF;

    IF v_item_id IS NOT NULL THEN
      SELECT * INTO v_poi
      FROM public.purchase_order_items
      WHERE id = v_item_id AND po_id = v_po.id;
    ELSIF v_product_id IS NOT NULL THEN
      SELECT * INTO v_poi
      FROM public.purchase_order_items
      WHERE product_id = v_product_id AND po_id = v_po.id;
    ELSE
      RAISE EXCEPTION 'Setiap baris retur harus menyertakan product_id atau item_id.' USING ERRCODE = '22023';
    END IF;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Item PO tidak ditemukan.' USING ERRCODE = 'P0002';
    END IF;

    IF v_poi.qty_returned + v_return_qty > v_poi.qty_received THEN
      RAISE EXCEPTION 'Jumlah retur melebihi barang diterima yang tersisa (% unit).',
        (v_poi.qty_received - v_poi.qty_returned)
        USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_product
    FROM public.products
    WHERE id = v_poi.product_id;

    v_old_qty := GREATEST(0, COALESCE(v_product.stock_qty, 0));
    IF v_old_qty < v_return_qty THEN
      RAISE EXCEPTION 'Stok produk % tersisa % unit, tidak cukup untuk retur % unit.',
        v_product.name, v_old_qty, v_return_qty
        USING ERRCODE = '22023';
    END IF;

    v_new_qty := v_old_qty - v_return_qty;

    UPDATE public.products
    SET stock_qty = v_new_qty
    WHERE id = v_product.id;

    v_new_returned := v_poi.qty_returned + v_return_qty;
    v_new_subtotal := GREATEST(0, (v_poi.qty_ordered - v_new_returned) * v_poi.unit_cost);

    UPDATE public.purchase_order_items
    SET
      qty_returned = v_new_returned,
      subtotal = v_new_subtotal
    WHERE id = v_poi.id;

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
      v_product.id,
      'po_return',
      v_old_qty,
      -v_return_qty,
      v_new_qty,
      v_poi.unit_cost,
      'purchase_orders',
      v_po.id,
      COALESCE(v_clean_reason, 'Retur ke supplier ' || v_po.po_number),
      v_uid
    );

    v_returned_any := true;
  END LOOP;

  IF NOT v_returned_any THEN
    RAISE EXCEPTION 'Minimal satu produk harus memiliki jumlah retur lebih dari 0.' USING ERRCODE = '22023';
  END IF;

  SELECT COALESCE(SUM(subtotal), 0)::INTEGER INTO v_new_total
  FROM public.purchase_order_items
  WHERE po_id = v_po.id;

  v_new_paid := LEAST(v_po.paid_amount, v_new_total);
  IF v_new_total = 0 OR v_new_paid >= v_new_total THEN
    v_new_payment_status := 'paid';
  ELSIF v_new_paid > 0 THEN
    v_new_payment_status := 'partial';
  ELSE
    v_new_payment_status := 'unpaid';
  END IF;

  UPDATE public.purchase_orders
  SET
    total_amount = v_new_total,
    paid_amount = v_new_paid,
    payment_status = v_new_payment_status,
    note = CASE
      WHEN v_clean_reason IS NULL THEN note
      WHEN NULLIF(trim(COALESCE(note, '')), '') IS NULL THEN 'Retur: ' || v_clean_reason
      ELSE note || E'\nRetur: ' || v_clean_reason
    END
  WHERE id = v_po.id;

  RETURN public._build_purchase_order_json(v_po.id);
END;
$$;

-- 9. RPC RECORD_PO_PAYMENT
-- Catat pembayaran / pelunasan hutang supplier pada PO.
CREATE OR REPLACE FUNCTION public.record_po_payment(
  p_po_id UUID,
  p_amount INTEGER,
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
  v_amount INTEGER := COALESCE(p_amount, 0);
  v_clean_note TEXT := NULLIF(trim(COALESCE(p_note, '')), '');
  v_new_paid INTEGER;
  v_new_payment_status TEXT;
BEGIN
  IF p_po_id IS NULL THEN
    RAISE EXCEPTION 'ID PO wajib diisi.' USING ERRCODE = '22023';
  END IF;

  SELECT * INTO v_po
  FROM public.purchase_orders
  WHERE id = p_po_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'PO tidak ditemukan.' USING ERRCODE = 'P0002';
  END IF;

  IF v_uid IS NULL OR NOT public.is_village_admin(v_po.village_id) THEN
    RAISE EXCEPTION 'Akses ditolak.' USING ERRCODE = '42501';
  END IF;

  IF v_po.status IN ('draft', 'cancelled') THEN
    RAISE EXCEPTION 'Pembayaran tidak dapat dicatat pada PO berstatus %.', v_po.status USING ERRCODE = '22023';
  END IF;

  IF v_amount <= 0 THEN
    RAISE EXCEPTION 'Nominal pembayaran harus lebih dari 0.' USING ERRCODE = '22023';
  END IF;

  IF v_po.paid_amount + v_amount > v_po.total_amount THEN
    RAISE EXCEPTION 'Nominal pembayaran melebihi sisa tagihan PO (sisa Rp %).',
      GREATEST(0, v_po.total_amount - v_po.paid_amount)
      USING ERRCODE = '22023';
  END IF;

  PERFORM set_config('app.via_po_rpc', '1', true);

  v_new_paid := v_po.paid_amount + v_amount;
  IF v_new_paid >= v_po.total_amount THEN
    v_new_payment_status := 'paid';
  ELSIF v_new_paid > 0 THEN
    v_new_payment_status := 'partial';
  ELSE
    v_new_payment_status := 'unpaid';
  END IF;

  UPDATE public.purchase_orders
  SET
    paid_amount = v_new_paid,
    payment_status = v_new_payment_status,
    note = CASE
      WHEN v_clean_note IS NULL THEN note
      WHEN NULLIF(trim(COALESCE(note, '')), '') IS NULL THEN 'Bayar: ' || v_clean_note
      ELSE note || E'\nBayar: ' || v_clean_note
    END
  WHERE id = v_po.id;

  RETURN public._build_purchase_order_json(v_po.id);
END;
$$;

REVOKE ALL ON FUNCTION public.receive_purchase_order(UUID, JSONB, DATE, TEXT) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.receive_purchase_order(UUID, JSONB, DATE, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.create_direct_purchase(UUID, UUID, DATE, JSONB, TEXT) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_direct_purchase(UUID, UUID, DATE, JSONB, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.return_purchase_order_items(UUID, JSONB, TEXT) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.return_purchase_order_items(UUID, JSONB, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.record_po_payment(UUID, INTEGER, TEXT) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.record_po_payment(UUID, INTEGER, TEXT) TO authenticated;
