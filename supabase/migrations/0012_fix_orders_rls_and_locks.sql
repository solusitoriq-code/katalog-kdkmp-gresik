-- =============================================================================
-- 0012_fix_orders_rls_and_locks.sql
-- Perketat RLS tabel public.orders agar Super Admin hanya read-only, serta
-- tambah trigger BEFORE UPDATE OR DELETE untuk mengunci transaksi terminal
-- ('completed' dan 'cancelled') di level database.
-- =============================================================================

-- 1. Perketat Policy UPDATE: hanya village_admin koperasi pemilik data
DROP POLICY IF EXISTS "orders_update_admin" ON public.orders;
CREATE POLICY "orders_update_admin"
  ON public.orders
  FOR UPDATE
  TO authenticated
  USING (public.is_village_admin(village_id))
  WITH CHECK (public.is_village_admin(village_id));

-- 2. Perketat Policy DELETE: hanya village_admin koperasi pemilik data
DROP POLICY IF EXISTS "orders_delete_admin" ON public.orders;
CREATE POLICY "orders_delete_admin"
  ON public.orders
  FOR DELETE
  TO authenticated
  USING (public.is_village_admin(village_id));

-- 3. Trigger pengunci transaksi terminal ('completed', 'cancelled')
CREATE OR REPLACE FUNCTION public.prevent_terminal_order_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF OLD.status IN ('completed', 'cancelled') THEN
    RAISE EXCEPTION 'Transaksi dengan status selesai atau dibatalkan tidak dapat diubah atau dihapus.'
      USING ERRCODE = 'P0001';
  END IF;

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_terminal_order_mutation ON public.orders;
CREATE TRIGGER trg_prevent_terminal_order_mutation
  BEFORE UPDATE OR DELETE ON public.orders
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_terminal_order_mutation();
