-- OPT-01: Perbaikan Trigger Guard ON DELETE CASCADE & RPC Hapus Atomik
-- Memperbaiki:
-- 1. Bug HTTP 500 / P0002 saat DELETE stock_opnames berstatus 'draft' karena ON DELETE CASCADE
--    memicu guard_stock_opname_item_mutations() setelah baris induk hilang & sebelum cek v_via_rpc.
-- 2. Pencegahan pola identik pada purchase_orders / guard_purchase_order_item_mutations().
-- 3. RPC atomik delete_stock_opname_session(p_opname_id UUID) & delete_purchase_order(p_po_id UUID).

-- 1. PERBAIKI TRIGGER GUARD STOCK OPNAME
CREATE OR REPLACE FUNCTION public.guard_stock_opname_mutations()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_via_rpc BOOLEAN := COALESCE(current_setting('app.via_opname_rpc', true), '') = '1';
  v_prev_deleting_id TEXT;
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

    -- Hapus item anak sebelum baris induk hilang agar ON DELETE CASCADE tidak memicu P0002
    v_prev_deleting_id := current_setting('app.deleting_opname_id', true);
    PERFORM set_config('app.deleting_opname_id', OLD.id::text, true);
    DELETE FROM public.stock_opname_items WHERE opname_id = OLD.id;
    PERFORM set_config('app.deleting_opname_id', COALESCE(v_prev_deleting_id, ''), true);

    RETURN OLD;
  END IF;

  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.guard_stock_opname_item_mutations()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_via_rpc BOOLEAN := COALESCE(current_setting('app.via_opname_rpc', true), '') = '1';
  v_deleting_opname_id TEXT := COALESCE(current_setting('app.deleting_opname_id', true), '');
  v_opname_id UUID;
  v_opname public.stock_opnames%ROWTYPE;
BEGIN
  IF v_via_rpc THEN
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  END IF;

  IF TG_OP = 'DELETE' AND v_deleting_opname_id = OLD.opname_id::text THEN
    RETURN OLD;
  END IF;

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

-- 2. PERBAIKI TRIGGER GUARD PURCHASE ORDER (PENCEGAHAN CASCADE DELETE)
CREATE OR REPLACE FUNCTION public.guard_purchase_order_mutations()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_via_rpc BOOLEAN := COALESCE(current_setting('app.via_po_rpc', true), '') = '1';
  v_has_received BOOLEAN := false;
  v_prev_deleting_id TEXT;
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

    -- Hapus item anak sebelum baris induk hilang agar ON DELETE CASCADE tidak memicu P0002
    v_prev_deleting_id := current_setting('app.deleting_po_id', true);
    PERFORM set_config('app.deleting_po_id', OLD.id::text, true);
    DELETE FROM public.purchase_order_items WHERE po_id = OLD.id;
    PERFORM set_config('app.deleting_po_id', COALESCE(v_prev_deleting_id, ''), true);

    RETURN OLD;
  END IF;

  RETURN NEW;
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
  v_deleting_po_id TEXT := COALESCE(current_setting('app.deleting_po_id', true), '');
  v_po_id UUID;
  v_po public.purchase_orders%ROWTYPE;
BEGIN
  IF v_via_rpc THEN
    RETURN CASE WHEN TG_OP = 'DELETE' THEN OLD ELSE NEW END;
  END IF;

  IF TG_OP = 'DELETE' AND v_deleting_po_id = OLD.po_id::text THEN
    RETURN OLD;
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

-- 3. RPC ATOMIK DELETE_STOCK_OPNAME_SESSION
CREATE OR REPLACE FUNCTION public.delete_stock_opname_session(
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

  IF v_so.status = 'finalized' THEN
    RAISE EXCEPTION 'Sesi stock opname yang sudah difinalisasi terkunci permanen dan tidak dapat dihapus.' USING ERRCODE = '42501';
  END IF;

  IF v_so.status <> 'draft' THEN
    RAISE EXCEPTION 'Hanya sesi stock opname berstatus draft yang dapat dihapus.' USING ERRCODE = '42501';
  END IF;

  PERFORM set_config('app.via_opname_rpc', '1', true);

  DELETE FROM public.stock_opname_items
  WHERE opname_id = v_so.id;

  DELETE FROM public.stock_opnames
  WHERE id = v_so.id;

  PERFORM set_config('app.via_opname_rpc', '', true);

  RETURN jsonb_build_object(
    'success', true,
    'id', v_so.id
  );
END;
$$;

-- 4. RPC ATOMIK DELETE_PURCHASE_ORDER
CREATE OR REPLACE FUNCTION public.delete_purchase_order(
  p_po_id UUID
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_po public.purchase_orders%ROWTYPE;
  v_has_received BOOLEAN := false;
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

  IF v_po.status NOT IN ('draft', 'cancelled') OR COALESCE(v_po.paid_amount, 0) > 0 THEN
    RAISE EXCEPTION 'Hanya PO berstatus draft atau cancelled tanpa pembayaran yang dapat dihapus.' USING ERRCODE = '42501';
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.purchase_order_items poi
    WHERE poi.po_id = v_po.id AND poi.qty_received > 0
  ) INTO v_has_received;

  IF v_has_received THEN
    RAISE EXCEPTION 'PO yang sudah pernah menerima barang tidak dapat dihapus.' USING ERRCODE = '42501';
  END IF;

  PERFORM set_config('app.via_po_rpc', '1', true);

  DELETE FROM public.purchase_order_items
  WHERE po_id = v_po.id;

  DELETE FROM public.purchase_orders
  WHERE id = v_po.id;

  PERFORM set_config('app.via_po_rpc', '', true);

  RETURN jsonb_build_object(
    'success', true,
    'id', v_po.id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.delete_stock_opname_session(UUID) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.delete_stock_opname_session(UUID) TO authenticated;

REVOKE ALL ON FUNCTION public.delete_purchase_order(UUID) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.delete_purchase_order(UUID) TO authenticated;
