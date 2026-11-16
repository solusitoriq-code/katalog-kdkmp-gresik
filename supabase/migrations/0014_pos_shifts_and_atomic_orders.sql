-- 0014_pos_shifts_and_atomic_orders.sql
-- Fondasi POS Kasir Koperasi, Shift Kasir (Opsional) & Transaksi/Stok Atomik

-- 1. Tabel cash_shifts (shift kasir per KDKMP, opsional sesuai kebijakan F2-04)
CREATE TABLE IF NOT EXISTS public.cash_shifts (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  village_id   UUID NOT NULL REFERENCES public.villages(id) ON DELETE CASCADE,
  opened_by    UUID NULL,
  opened_at    TIMESTAMPTZ NOT NULL DEFAULT now(),
  opening_cash INTEGER NOT NULL DEFAULT 0 CHECK (opening_cash >= 0),
  closed_by    UUID NULL,
  closed_at    TIMESTAMPTZ NULL,
  expected_cash INTEGER NULL,
  actual_cash  INTEGER NULL CHECK (actual_cash IS NULL OR actual_cash >= 0),
  diff_cash    INTEGER NULL,
  status       VARCHAR(20) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'closed')),
  note         TEXT NOT NULL DEFAULT '',
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_cash_shifts_open_village
  ON public.cash_shifts(village_id)
  WHERE status = 'open';

CREATE INDEX IF NOT EXISTS idx_cash_shifts_village_opened
  ON public.cash_shifts(village_id, opened_at DESC);

DROP TRIGGER IF EXISTS trg_cash_shifts_updated_at ON public.cash_shifts;
CREATE TRIGGER trg_cash_shifts_updated_at
  BEFORE UPDATE ON public.cash_shifts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.cash_shifts ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS cash_shifts_select_admin ON public.cash_shifts;
CREATE POLICY cash_shifts_select_admin
  ON public.cash_shifts FOR SELECT
  TO authenticated
  USING (
    public.is_super_admin()
    OR public.is_village_admin(village_id)
  );

DROP POLICY IF EXISTS cash_shifts_insert_village_admin ON public.cash_shifts;
CREATE POLICY cash_shifts_insert_village_admin
  ON public.cash_shifts FOR INSERT
  TO authenticated
  WITH CHECK (public.is_village_admin(village_id));

DROP POLICY IF EXISTS cash_shifts_update_village_admin ON public.cash_shifts;
CREATE POLICY cash_shifts_update_village_admin
  ON public.cash_shifts FOR UPDATE
  TO authenticated
  USING (public.is_village_admin(village_id))
  WITH CHECK (public.is_village_admin(village_id));

DROP POLICY IF EXISTS cash_shifts_delete_village_admin ON public.cash_shifts;
CREATE POLICY cash_shifts_delete_village_admin
  ON public.cash_shifts FOR DELETE
  TO authenticated
  USING (public.is_village_admin(village_id));

-- 2. Tabel cash_drawer_logs (catatan kas masuk/keluar laci selama shift)
CREATE TABLE IF NOT EXISTS public.cash_drawer_logs (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  shift_id   UUID NOT NULL REFERENCES public.cash_shifts(id) ON DELETE CASCADE,
  village_id UUID NOT NULL REFERENCES public.villages(id) ON DELETE CASCADE,
  type       VARCHAR(10) NOT NULL CHECK (type IN ('in', 'out')),
  amount     INTEGER NOT NULL CHECK (amount > 0),
  category   VARCHAR(60) NOT NULL DEFAULT 'lainnya',
  note       TEXT NOT NULL DEFAULT '',
  created_by UUID NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_cash_drawer_logs_shift
  ON public.cash_drawer_logs(shift_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_cash_drawer_logs_village
  ON public.cash_drawer_logs(village_id, created_at DESC);

ALTER TABLE public.cash_drawer_logs ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS cash_drawer_logs_select_admin ON public.cash_drawer_logs;
CREATE POLICY cash_drawer_logs_select_admin
  ON public.cash_drawer_logs FOR SELECT
  TO authenticated
  USING (
    public.is_super_admin()
    OR public.is_village_admin(village_id)
  );

DROP POLICY IF EXISTS cash_drawer_logs_insert_village_admin ON public.cash_drawer_logs;
CREATE POLICY cash_drawer_logs_insert_village_admin
  ON public.cash_drawer_logs FOR INSERT
  TO authenticated
  WITH CHECK (public.is_village_admin(village_id));

DROP POLICY IF EXISTS cash_drawer_logs_update_village_admin ON public.cash_drawer_logs;
CREATE POLICY cash_drawer_logs_update_village_admin
  ON public.cash_drawer_logs FOR UPDATE
  TO authenticated
  USING (public.is_village_admin(village_id))
  WITH CHECK (public.is_village_admin(village_id));

DROP POLICY IF EXISTS cash_drawer_logs_delete_village_admin ON public.cash_drawer_logs;
CREATE POLICY cash_drawer_logs_delete_village_admin
  ON public.cash_drawer_logs FOR DELETE
  TO authenticated
  USING (public.is_village_admin(village_id));

-- 3. Perluas tabel public.orders untuk kanal POS, shift, diskon, ongkir, pembayaran & jejak potong stok
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS channel VARCHAR(20) NOT NULL DEFAULT 'catalog_wa',
  ADD COLUMN IF NOT EXISTS shift_id UUID NULL REFERENCES public.cash_shifts(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS subtotal INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS discount_amount INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS delivery_fee INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cash_tendered INTEGER NULL,
  ADD COLUMN IF NOT EXISTS change_amount INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS payment_status VARCHAR(20) NOT NULL DEFAULT 'unpaid',
  ADD COLUMN IF NOT EXISTS cost_total INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS stock_deducted BOOLEAN NOT NULL DEFAULT false;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'orders_channel_check'
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_channel_check CHECK (channel IN ('catalog_wa', 'pos'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'orders_subtotal_check'
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_subtotal_check CHECK (subtotal >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'orders_discount_amount_check'
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_discount_amount_check CHECK (discount_amount >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'orders_delivery_fee_check'
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_delivery_fee_check CHECK (delivery_fee >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'orders_cash_tendered_check'
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_cash_tendered_check CHECK (cash_tendered IS NULL OR cash_tendered >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'orders_change_amount_check'
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_change_amount_check CHECK (change_amount >= 0);
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'orders_payment_status_check'
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_payment_status_check CHECK (payment_status IN ('unpaid', 'paid'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'orders_cost_total_check'
  ) THEN
    ALTER TABLE public.orders
      ADD CONSTRAINT orders_cost_total_check CHECK (cost_total >= 0);
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS idx_orders_shift_id
  ON public.orders(shift_id)
  WHERE shift_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_orders_village_channel
  ON public.orders(village_id, channel, created_at DESC);

-- Backfill aman hanya untuk baris non-terminal (baris completed/cancelled dilindungi trg_prevent_terminal_order_mutation dari 0012)
UPDATE public.orders
SET subtotal = total
WHERE status NOT IN ('completed', 'cancelled')
  AND subtotal = 0
  AND total > 0;

-- Guard tambahan: perubahan status / stock_deducted wajib lewat RPC transition_order_status,
-- dan item order yang sudah memotong stok tidak bisa diubah manual dari klien.
CREATE OR REPLACE FUNCTION public.guard_order_stock_transition()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF COALESCE(current_setting('app.via_order_rpc', true), '') <> '1' THEN
    IF NEW.status IS DISTINCT FROM OLD.status
       OR NEW.stock_deducted IS DISTINCT FROM OLD.stock_deducted THEN
      RAISE EXCEPTION 'Perubahan status transaksi harus melalui fungsi transition_order_status.'
        USING ERRCODE = '42501';
    END IF;

    IF OLD.stock_deducted = true AND NEW.items IS DISTINCT FROM OLD.items THEN
      RAISE EXCEPTION 'Daftar produk tidak dapat diubah setelah stok dipotong.'
        USING ERRCODE = '22023';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_order_stock_transition ON public.orders;
CREATE TRIGGER trg_guard_order_stock_transition
  BEFORE UPDATE ON public.orders
  FOR EACH ROW EXECUTE FUNCTION public.guard_order_stock_transition();

-- 4. RPC open_cash_shift
CREATE OR REPLACE FUNCTION public.open_cash_shift(
  p_village_id UUID,
  p_opening_cash INTEGER DEFAULT 0,
  p_note TEXT DEFAULT NULL
)
RETURNS public.cash_shifts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_opening INTEGER := COALESCE(p_opening_cash, 0);
  v_existing UUID;
  v_shift public.cash_shifts%ROWTYPE;
BEGIN
  IF v_uid IS NULL OR NOT public.is_village_admin(p_village_id) THEN
    RAISE EXCEPTION 'Akses ditolak.' USING ERRCODE = '42501';
  END IF;

  IF v_opening < 0 THEN
    RAISE EXCEPTION 'Modal awal shift tidak boleh negatif.' USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.villages WHERE id = p_village_id) THEN
    RAISE EXCEPTION 'KDKMP tidak ditemukan.' USING ERRCODE = 'P0002';
  END IF;

  SELECT id INTO v_existing
  FROM public.cash_shifts
  WHERE village_id = p_village_id AND status = 'open'
  LIMIT 1;

  IF v_existing IS NOT NULL THEN
    RAISE EXCEPTION 'Masih ada shift kasir yang sedang aktif di KDKMP ini.' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.cash_shifts (
    village_id,
    opened_by,
    opened_at,
    opening_cash,
    status,
    note
  )
  VALUES (
    p_village_id,
    v_uid,
    now(),
    v_opening,
    'open',
    COALESCE(trim(p_note), '')
  )
  RETURNING * INTO v_shift;

  RETURN v_shift;
END;
$$;

-- 5. RPC add_cash_drawer_log
CREATE OR REPLACE FUNCTION public.add_cash_drawer_log(
  p_shift_id UUID,
  p_type TEXT,
  p_amount INTEGER,
  p_category TEXT DEFAULT 'lainnya',
  p_note TEXT DEFAULT NULL
)
RETURNS public.cash_drawer_logs
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_shift public.cash_shifts%ROWTYPE;
  v_log public.cash_drawer_logs%ROWTYPE;
  v_type TEXT := lower(trim(COALESCE(p_type, '')));
  v_category TEXT := COALESCE(NULLIF(trim(p_category), ''), 'lainnya');
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Akses ditolak.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_shift
  FROM public.cash_shifts
  WHERE id = p_shift_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Shift kasir tidak ditemukan.' USING ERRCODE = 'P0002';
  END IF;

  IF NOT public.is_village_admin(v_shift.village_id) THEN
    RAISE EXCEPTION 'Akses ditolak.' USING ERRCODE = '42501';
  END IF;

  IF v_shift.status <> 'open' THEN
    RAISE EXCEPTION 'Shift kasir sudah ditutup.' USING ERRCODE = '22023';
  END IF;

  IF v_type NOT IN ('in', 'out') THEN
    RAISE EXCEPTION 'Jenis mutasi kas harus in atau out.' USING ERRCODE = '22023';
  END IF;

  IF p_amount IS NULL OR p_amount <= 0 THEN
    RAISE EXCEPTION 'Nominal kas harus lebih besar dari nol.' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.cash_drawer_logs (
    shift_id,
    village_id,
    type,
    amount,
    category,
    note,
    created_by
  )
  VALUES (
    v_shift.id,
    v_shift.village_id,
    v_type,
    p_amount,
    v_category,
    COALESCE(trim(p_note), ''),
    v_uid
  )
  RETURNING * INTO v_log;

  RETURN v_log;
END;
$$;

-- 6. RPC close_cash_shift
CREATE OR REPLACE FUNCTION public.close_cash_shift(
  p_shift_id UUID,
  p_actual_cash INTEGER,
  p_note TEXT DEFAULT NULL
)
RETURNS public.cash_shifts
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_shift public.cash_shifts%ROWTYPE;
  v_updated public.cash_shifts%ROWTYPE;
  v_cash_sales INTEGER := 0;
  v_cash_in INTEGER := 0;
  v_cash_out INTEGER := 0;
  v_expected INTEGER := 0;
  v_diff INTEGER := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Akses ditolak.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_shift
  FROM public.cash_shifts
  WHERE id = p_shift_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Shift kasir tidak ditemukan.' USING ERRCODE = 'P0002';
  END IF;

  IF NOT public.is_village_admin(v_shift.village_id) THEN
    RAISE EXCEPTION 'Akses ditolak.' USING ERRCODE = '42501';
  END IF;

  IF v_shift.status <> 'open' THEN
    RAISE EXCEPTION 'Shift kasir sudah ditutup sebelumnya.' USING ERRCODE = '22023';
  END IF;

  IF p_actual_cash IS NULL OR p_actual_cash < 0 THEN
    RAISE EXCEPTION 'Nominal kas fisik tidak boleh negatif.' USING ERRCODE = '22023';
  END IF;

  SELECT COALESCE(SUM(total), 0)::INTEGER INTO v_cash_sales
  FROM public.orders
  WHERE shift_id = v_shift.id
    AND status <> 'cancelled'
    AND payment_status = 'paid'
    AND lower(payment_method) = 'tunai';

  SELECT COALESCE(SUM(amount), 0)::INTEGER INTO v_cash_in
  FROM public.cash_drawer_logs
  WHERE shift_id = v_shift.id AND type = 'in';

  SELECT COALESCE(SUM(amount), 0)::INTEGER INTO v_cash_out
  FROM public.cash_drawer_logs
  WHERE shift_id = v_shift.id AND type = 'out';

  v_expected := v_shift.opening_cash + v_cash_sales + v_cash_in - v_cash_out;
  v_diff := p_actual_cash - v_expected;

  UPDATE public.cash_shifts
  SET
    closed_by = v_uid,
    closed_at = now(),
    expected_cash = v_expected,
    actual_cash = p_actual_cash,
    diff_cash = v_diff,
    status = 'closed',
    note = COALESCE(NULLIF(trim(p_note), ''), note)
  WHERE id = v_shift.id
  RETURNING * INTO v_updated;

  RETURN v_updated;
END;
$$;

-- 7. RPC create_pos_order (atomik: validasi stok, lock FOR UPDATE, potong stok, snapshot cost_price, shift opsional)
CREATE OR REPLACE FUNCTION public.create_pos_order(
  p_village_id UUID,
  p_items JSONB,
  p_discount_amount INTEGER DEFAULT 0,
  p_delivery_fee INTEGER DEFAULT 0,
  p_customer JSONB DEFAULT '{}'::jsonb,
  p_payment_method TEXT DEFAULT 'Tunai',
  p_cash_tendered INTEGER DEFAULT NULL,
  p_status TEXT DEFAULT 'completed',
  p_note TEXT DEFAULT NULL
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_shift_id UUID := NULL;
  v_order_discount INTEGER := GREATEST(0, COALESCE(p_discount_amount, 0));
  v_delivery_fee INTEGER := GREATEST(0, COALESCE(p_delivery_fee, 0));
  v_payment_method TEXT := COALESCE(NULLIF(trim(p_payment_method), ''), 'Tunai');
  v_status TEXT := COALESCE(NULLIF(trim(p_status), ''), 'completed');
  v_customer JSONB := COALESCE(p_customer, '{}'::jsonb);
  v_customer_name TEXT;
  v_customer_phone TEXT;
  v_customer_address TEXT;
  v_delivery_method TEXT;
  v_agg RECORD;
  v_prod public.products%ROWTYPE;
  v_line JSONB;
  v_line_prod_id UUID;
  v_line_qty INTEGER;
  v_line_discount INTEGER;
  v_line_gross INTEGER;
  v_line_net INTEGER;
  v_items_out JSONB := '[]'::jsonb;
  v_items_count INTEGER := 0;
  v_subtotal INTEGER := 0;
  v_items_discount INTEGER := 0;
  v_total_discount INTEGER := 0;
  v_total INTEGER := 0;
  v_cost_total INTEGER := 0;
  v_cash_tendered INTEGER := p_cash_tendered;
  v_change_amount INTEGER := 0;
  v_order_number TEXT;
  v_order public.orders%ROWTYPE;
  v_qty_before INTEGER;
  v_qty_after INTEGER;
  v_locked_products JSONB := '{}'::jsonb;
BEGIN
  IF v_uid IS NULL OR NOT public.is_village_admin(p_village_id) THEN
    RAISE EXCEPTION 'Akses ditolak.' USING ERRCODE = '42501';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Keranjang POS tidak boleh kosong.' USING ERRCODE = '22023';
  END IF;

  IF COALESCE(p_discount_amount, 0) < 0 OR COALESCE(p_delivery_fee, 0) < 0 THEN
    RAISE EXCEPTION 'Diskon dan ongkir tidak boleh negatif.' USING ERRCODE = '22023';
  END IF;

  IF v_status NOT IN ('completed', 'processing') THEN
    RAISE EXCEPTION 'Status awal transaksi POS harus completed atau processing.' USING ERRCODE = '22023';
  END IF;

  IF v_payment_method NOT IN ('Tunai', 'Transfer / QRIS') THEN
    RAISE EXCEPTION 'Metode pembayaran POS harus Tunai atau Transfer / QRIS.' USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.villages WHERE id = p_village_id) THEN
    RAISE EXCEPTION 'KDKMP tidak ditemukan.' USING ERRCODE = 'P0002';
  END IF;

  -- Kaitkan otomatis ke shift kasir aktif jika ada (shift bersifat opsional)
  SELECT id INTO v_shift_id
  FROM public.cash_shifts
  WHERE village_id = p_village_id AND status = 'open'
  ORDER BY opened_at DESC
  LIMIT 1;

  -- Agregasi qty per produk & kunci baris produk secara deterministik untuk mencegah deadlock
  FOR v_agg IN
    SELECT
      (elem->>'product_id')::uuid AS product_id,
      SUM((elem->>'qty')::integer)::integer AS total_qty
    FROM jsonb_array_elements(p_items) AS elem
    GROUP BY (elem->>'product_id')::uuid
    ORDER BY (elem->>'product_id')::uuid
  LOOP
    IF v_agg.product_id IS NULL OR v_agg.total_qty IS NULL OR v_agg.total_qty <= 0 THEN
      RAISE EXCEPTION 'Item transaksi POS tidak valid.' USING ERRCODE = '22023';
    END IF;

    SELECT * INTO v_prod
    FROM public.products
    WHERE id = v_agg.product_id AND village_id = p_village_id
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Produk pada keranjang tidak ditemukan di KDKMP ini.' USING ERRCODE = 'P0002';
    END IF;

    IF v_prod.stock_status = 'habis' THEN
      RAISE EXCEPTION 'Stok "%" habis.', v_prod.name USING ERRCODE = '22023';
    END IF;

    IF v_prod.track_stock AND v_prod.stock_status <> 'pre-order' THEN
      IF v_prod.stock_qty < v_agg.total_qty THEN
        RAISE EXCEPTION 'Stok "%" tidak mencukupi (tersedia %, diminta %).',
          v_prod.name, v_prod.stock_qty, v_agg.total_qty
          USING ERRCODE = '22023';
      END IF;
    END IF;

    v_locked_products := jsonb_set(
      v_locked_products,
      ARRAY[v_prod.id::text],
      to_jsonb(v_prod)
    );
  END LOOP;

  -- Susun item snapshot & hitung subtotal, diskon, dan HPP
  FOR v_line IN
    SELECT elem FROM jsonb_array_elements(p_items) WITH ORDINALITY AS t(elem, ord)
    ORDER BY ord
  LOOP
    v_line_prod_id := (v_line->>'product_id')::uuid;
    v_line_qty := (v_line->>'qty')::integer;
    SELECT * INTO v_prod FROM jsonb_populate_record(NULL::public.products, v_locked_products->(v_line_prod_id::text));

    v_line_gross := COALESCE(v_prod.price, 0) * v_line_qty;
    v_line_discount := GREATEST(0, COALESCE((v_line->>'discount_amount')::integer, 0));
    IF v_line_discount > v_line_gross THEN
      RAISE EXCEPTION 'Diskon item "%" melebihi subtotal item.', v_prod.name USING ERRCODE = '22023';
    END IF;

    v_line_net := v_line_gross - v_line_discount;
    v_items_count := v_items_count + v_line_qty;
    v_subtotal := v_subtotal + v_line_gross;
    v_items_discount := v_items_discount + v_line_discount;
    v_cost_total := v_cost_total + (COALESCE(v_prod.cost_price, 0) * v_line_qty);

    v_items_out := v_items_out || jsonb_build_array(
      jsonb_build_object(
        'product_id', v_prod.id,
        'name', v_prod.name,
        'price', v_prod.price,
        'qty', v_line_qty,
        'discount_amount', v_line_discount,
        'line_total', v_line_net,
        'unit', COALESCE(v_prod.unit, 'pcs'),
        'cost_price', COALESCE(v_prod.cost_price, 0)
      )
    );
  END LOOP;

  IF v_order_discount > GREATEST(0, v_subtotal - v_items_discount) THEN
    RAISE EXCEPTION 'Diskon nota melebihi total belanja.' USING ERRCODE = '22023';
  END IF;

  v_total_discount := v_items_discount + v_order_discount;
  v_total := GREATEST(0, v_subtotal - v_total_discount) + v_delivery_fee;

  IF v_payment_method = 'Tunai' THEN
    IF v_cash_tendered IS NULL OR v_cash_tendered < v_total THEN
      RAISE EXCEPTION 'Nominal tunai kurang dari total pembayaran.' USING ERRCODE = '22023';
    END IF;
    v_change_amount := v_cash_tendered - v_total;
  ELSE
    v_cash_tendered := NULL;
    v_change_amount := 0;
  END IF;

  v_customer_name := COALESCE(NULLIF(trim(v_customer->>'name'), ''), 'Pelanggan Umum');
  v_customer_phone := COALESCE(trim(v_customer->>'phone'), '');
  v_customer_address := COALESCE(trim(v_customer->>'address'), '');
  v_delivery_method := COALESCE(
    NULLIF(trim(v_customer->>'delivery_method'), ''),
    CASE WHEN v_delivery_fee > 0 THEN 'Diantar' ELSE 'Ambil di Koperasi' END
  );

  v_order_number := 'POS-'
    || to_char(timezone('Asia/Jakarta', now()), 'YYYYMMDDHH24MISS')
    || '-'
    || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 4));

  PERFORM set_config('app.via_order_rpc', '1', true);

  INSERT INTO public.orders (
    order_number,
    village_id,
    channel,
    shift_id,
    customer_name,
    customer_phone,
    customer_address,
    delivery_method,
    payment_method,
    items,
    items_count,
    subtotal,
    discount_amount,
    delivery_fee,
    total,
    cash_tendered,
    change_amount,
    payment_status,
    cost_total,
    stock_deducted,
    note,
    status
  )
  VALUES (
    v_order_number,
    p_village_id,
    'pos',
    v_shift_id,
    v_customer_name,
    v_customer_phone,
    v_customer_address,
    v_delivery_method,
    v_payment_method,
    v_items_out,
    v_items_count,
    v_subtotal,
    v_total_discount,
    v_delivery_fee,
    v_total,
    v_cash_tendered,
    v_change_amount,
    'paid',
    v_cost_total,
    true,
    COALESCE(trim(p_note), ''),
    v_status
  )
  RETURNING * INTO v_order;

  -- Potong stok & catat kartu stok untuk setiap produk terlacak
  FOR v_agg IN
    SELECT
      (elem->>'product_id')::uuid AS product_id,
      SUM((elem->>'qty')::integer)::integer AS total_qty
    FROM jsonb_array_elements(p_items) AS elem
    GROUP BY (elem->>'product_id')::uuid
    ORDER BY (elem->>'product_id')::uuid
  LOOP
    SELECT * INTO v_prod
    FROM jsonb_populate_record(NULL::public.products, v_locked_products->(v_agg.product_id::text));

    IF v_prod.track_stock AND v_prod.stock_status <> 'pre-order' THEN
      v_qty_before := v_prod.stock_qty;
      v_qty_after := v_qty_before - v_agg.total_qty;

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
        p_village_id,
        v_prod.id,
        'sale_pos',
        v_qty_before,
        -v_agg.total_qty,
        v_qty_after,
        COALESCE(v_prod.cost_price, 0),
        'orders',
        v_order.id,
        'Penjualan POS #' || v_order.order_number,
        v_uid
      );
    END IF;
  END LOOP;

  RETURN v_order;
END;
$$;

-- 8. RPC transition_order_status (potong/pulihkan stok atomik & kunci status terminal)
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

  -- Potong stok saat transaksi masuk processing/completed jika stok belum dipotong
  IF v_next IN ('processing', 'completed') AND v_order.stock_deducted = false THEN
    FOR v_item IN
      SELECT
        COALESCE(
          NULLIF(elem->>'product_id', '')::uuid,
          NULLIF(elem->>'id', '')::uuid
        ) AS product_id,
        SUM(GREATEST(0, COALESCE((elem->>'qty')::integer, 0)))::integer AS total_qty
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
          RAISE EXCEPTION 'Stok "%" tidak mencukupi untuk memproses transaksi (tersedia %, diminta %).',
            v_prod.name, v_prod.stock_qty, v_item.total_qty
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

  -- Pulihkan stok persis sejumlah yang pernah dipotong jika dibatalkan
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

-- 9. Permissions RPC
REVOKE ALL ON FUNCTION public.open_cash_shift(UUID, INTEGER, TEXT) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.open_cash_shift(UUID, INTEGER, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.add_cash_drawer_log(UUID, TEXT, INTEGER, TEXT, TEXT) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.add_cash_drawer_log(UUID, TEXT, INTEGER, TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.close_cash_shift(UUID, INTEGER, TEXT) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.close_cash_shift(UUID, INTEGER, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.create_pos_order(UUID, JSONB, INTEGER, INTEGER, JSONB, TEXT, INTEGER, TEXT, TEXT) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.create_pos_order(UUID, JSONB, INTEGER, INTEGER, JSONB, TEXT, INTEGER, TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.transition_order_status(UUID, TEXT) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.transition_order_status(UUID, TEXT) TO authenticated;
