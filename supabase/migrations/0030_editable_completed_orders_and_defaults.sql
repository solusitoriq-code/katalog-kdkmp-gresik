-- =============================================================================
-- 0030_editable_completed_orders_and_defaults.sql
-- 1. Mengizinkan edit metadata pada transaksi berstatus 'completed' (Selesai):
--    - Memperbarui trigger prevent_terminal_order_mutation agar transaksi
--      'completed' dapat di-UPDATE pada kolom non-finansial/non-item
--      (customer_nik, customer_kk, customer_name, customer_phone,
--       customer_address, delivery_method, payment_method, note, created_at)
--      while tetap mengunci DELETE, status 'cancelled', serta items/total/status.
-- 2. Nama pembeli tidak wajib saat create/edit transaksi admin (default
--    'Pelanggan Umum' di orders tanpa menimpa nama asli di village_customers).
-- 3. Default metode pengiriman admin di save_admin_order_with_limits =
--    'Ambil di Koperasi'.
-- 4. Mendukung pengubahan tanggal pembelian (p_created_at) dan evaluasi kuota
--    pembelian berdasar tanggal transaksi (p_reference_date).
-- =============================================================================

-- 1. PERBARUI TRIGGER PENGUNCI TRANSAKSI TERMINAL ('completed' / 'cancelled')
CREATE OR REPLACE FUNCTION public.prevent_terminal_order_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.status IN ('completed', 'cancelled') THEN
      RAISE EXCEPTION 'Transaksi dengan status selesai atau dibatalkan tidak dapat dihapus.'
        USING ERRCODE = 'P0001';
    END IF;
    RETURN OLD;
  END IF;

  IF OLD.status = 'cancelled' THEN
    RAISE EXCEPTION 'Transaksi dengan status dibatalkan tidak dapat diubah.'
      USING ERRCODE = 'P0001';
  END IF;

  IF OLD.status = 'completed' THEN
    IF NEW.status IS DISTINCT FROM OLD.status
       OR NEW.village_id IS DISTINCT FROM OLD.village_id
       OR NEW.stock_deducted IS DISTINCT FROM OLD.stock_deducted
       OR NEW.items IS DISTINCT FROM OLD.items
       OR NEW.items_count IS DISTINCT FROM OLD.items_count
       OR NEW.subtotal IS DISTINCT FROM OLD.subtotal
       OR NEW.discount_amount IS DISTINCT FROM OLD.discount_amount
       OR NEW.delivery_fee IS DISTINCT FROM OLD.delivery_fee
       OR NEW.total IS DISTINCT FROM OLD.total
       OR NEW.cost_total IS DISTINCT FROM OLD.cost_total THEN
      RAISE EXCEPTION 'Daftar produk, nominal, dan status transaksi yang sudah selesai tidak dapat diubah.'
        USING ERRCODE = 'P0001';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

-- 2. PERBARUI _EVALUATE_PURCHASE_LIMITS DENGAN P_REFERENCE_DATE (DEFAULT NOW())
DROP FUNCTION IF EXISTS public._evaluate_purchase_limits(UUID, TEXT, TEXT, JSONB, UUID, BOOLEAN);

CREATE OR REPLACE FUNCTION public._evaluate_purchase_limits(
  p_village_id UUID,
  p_nik TEXT,
  p_kk_number TEXT DEFAULT NULL,
  p_items JSONB DEFAULT '[]'::jsonb,
  p_exclude_order_id UUID DEFAULT NULL,
  p_allow_override_kk BOOLEAN DEFAULT false,
  p_reference_date DATE DEFAULT NULL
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
  v_today DATE := COALESCE(p_reference_date, (now() AT TIME ZONE 'Asia/Jakarta')::date);
  v_has_limited_items BOOLEAN := false;
  v_requires_kk BOOLEAN := false;
  v_all_allowed BOOLEAN := true;
  v_first_reason TEXT := NULL;
  v_results JSONB := '[]'::jsonb;
  v_req RECORD;
  v_window_start DATE;
  v_window_start_ts TIMESTAMPTZ;
  v_window_end_ts TIMESTAMPTZ;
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

  v_window_end_ts := ((v_today + 1)::timestamp AT TIME ZONE 'Asia/Jakarta');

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
        (p.purchase_limit_identity = 'kk' OR COALESCE(p.purchase_limit_require_kk, false)) AS require_kk,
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
        BOOL_OR(require_kk) AS require_kk,
        sort_order,
        SUM(qty * conv_factor)::integer AS requested_qty,
        BOOL_OR(is_pack_req) AS has_pack_req
      FROM matched_items
      GROUP BY 1, 2, 3, 4, 5, 6, 8
    )
    SELECT *
    FROM agg_items
    ORDER BY sort_order ASC, product_name ASC
  LOOP
    v_has_limited_items := true;
    v_id_label := CASE WHEN v_req.purchase_limit_identity = 'kk' THEN 'KK' ELSE 'KTP' END;

    IF v_req.require_kk AND NOT v_has_kk THEN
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
        AND o.created_at < v_window_end_ts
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
    ELSIF v_req.require_kk AND v_effective_kk IS NULL THEN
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
        'limit_require_kk', v_req.require_kk,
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

REVOKE ALL ON FUNCTION public._evaluate_purchase_limits(UUID, TEXT, TEXT, JSONB, UUID, BOOLEAN, DATE) FROM public, anon, authenticated;

-- 3. PERBARUI CHECK_ADMIN_PURCHASE_LIMIT (DENGAN P_REFERENCE_DATE)
DROP FUNCTION IF EXISTS public.check_admin_purchase_limit(UUID, TEXT, TEXT, JSONB, UUID, BOOLEAN);

CREATE OR REPLACE FUNCTION public.check_admin_purchase_limit(
  p_village_id UUID,
  p_nik TEXT,
  p_kk_number TEXT DEFAULT NULL,
  p_items JSONB DEFAULT '[]'::jsonb,
  p_exclude_order_id UUID DEFAULT NULL,
  p_allow_override_kk BOOLEAN DEFAULT false,
  p_reference_date DATE DEFAULT NULL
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
    COALESCE(p_allow_override_kk, false),
    p_reference_date
  );

  RETURN v_eval || jsonb_build_object('customer', v_customer_json);
END;
$$;

REVOKE ALL ON FUNCTION public.check_admin_purchase_limit(UUID, TEXT, TEXT, JSONB, UUID, BOOLEAN, DATE) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.check_admin_purchase_limit(UUID, TEXT, TEXT, JSONB, UUID, BOOLEAN, DATE) TO authenticated;

-- 4. PERBARUI SAVE_ADMIN_ORDER_WITH_LIMITS
--    - Edit diizinkan untuk status 'completed' (hanya metadata/identitas/tanggal)
--    - Nama pemesan tidak wajib (default 'Pelanggan Umum' di orders)
--    - Default pengiriman 'Ambil di Koperasi'
--    - Mendukung p_created_at (tanggal pembelian)
DROP FUNCTION IF EXISTS public.save_admin_order_with_limits(UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, INTEGER, INTEGER, TEXT, TEXT, TEXT, BOOLEAN);

CREATE OR REPLACE FUNCTION public.save_admin_order_with_limits(
  p_village_id UUID,
  p_order_id UUID DEFAULT NULL,
  p_customer_name TEXT DEFAULT '',
  p_customer_phone TEXT DEFAULT NULL,
  p_customer_address TEXT DEFAULT NULL,
  p_delivery_method TEXT DEFAULT 'Ambil di Koperasi',
  p_payment_method TEXT DEFAULT 'COD',
  p_items JSONB DEFAULT '[]'::jsonb,
  p_items_count INTEGER DEFAULT NULL,
  p_total INTEGER DEFAULT NULL,
  p_note TEXT DEFAULT NULL,
  p_customer_nik TEXT DEFAULT NULL,
  p_customer_kk TEXT DEFAULT NULL,
  p_allow_override_kk BOOLEAN DEFAULT false,
  p_created_at TIMESTAMPTZ DEFAULT NULL
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_existing public.orders%ROWTYPE;
  v_raw_name TEXT := NULLIF(trim(COALESCE(p_customer_name, '')), '');
  v_clean_name TEXT := COALESCE(v_raw_name, 'Pelanggan Umum');
  v_clean_phone TEXT := NULLIF(trim(COALESCE(p_customer_phone, '')), '');
  v_clean_address TEXT := NULLIF(trim(COALESCE(p_customer_address, '')), '');
  v_clean_delivery TEXT := COALESCE(NULLIF(trim(COALESCE(p_delivery_method, '')), ''), 'Ambil di Koperasi');
  v_clean_payment TEXT := COALESCE(NULLIF(trim(COALESCE(p_payment_method, '')), ''), 'COD');
  v_clean_note TEXT := NULLIF(trim(COALESCE(p_note, '')), '');
  v_nik TEXT := NULLIF(regexp_replace(COALESCE(p_customer_nik, ''), '\D', '', 'g'), '');
  v_input_kk TEXT := NULLIF(regexp_replace(COALESCE(p_customer_kk, ''), '\D', '', 'g'), '');
  v_stored_kk TEXT := NULL;
  v_effective_kk TEXT := NULL;
  v_eval JSONB;
  v_has_limited BOOLEAN := false;
  v_items_locked BOOLEAN := false;
  v_items_count INTEGER;
  v_total INTEGER;
  v_target_created_at TIMESTAMPTZ;
  v_ref_date DATE;
  v_order public.orders%ROWTYPE;
  v_items_to_check JSONB;
BEGIN
  IF v_uid IS NULL OR p_village_id IS NULL OR NOT public.is_village_admin(p_village_id) THEN
    RAISE EXCEPTION 'Akses ditolak.' USING ERRCODE = '42501';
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

    IF v_existing.status = 'cancelled' THEN
      RAISE EXCEPTION 'Transaksi dengan status dibatalkan tidak dapat diubah.' USING ERRCODE = '22023';
    END IF;

    v_items_locked := (COALESCE(v_existing.stock_deducted, false) OR v_existing.status = 'completed');

    v_items_to_check := CASE
      WHEN v_items_locked THEN v_existing.items
      ELSE public._normalize_order_items_with_packs(p_village_id, p_items)
    END;

    v_target_created_at := COALESCE(p_created_at, v_existing.created_at);
  ELSE
    v_items_to_check := public._normalize_order_items_with_packs(p_village_id, p_items);
    v_target_created_at := COALESCE(p_created_at, now());
  END IF;

  IF v_items_to_check IS NULL OR jsonb_typeof(v_items_to_check) <> 'array' OR jsonb_array_length(v_items_to_check) = 0 THEN
    RAISE EXCEPTION 'Daftar produk tidak boleh kosong.' USING ERRCODE = '22023';
  END IF;

  v_ref_date := (v_target_created_at AT TIME ZONE 'Asia/Jakarta')::date;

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
    COALESCE(p_allow_override_kk, false),
    v_ref_date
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
      COALESCE(v_raw_name, 'Pelanggan Umum'),
      v_clean_phone,
      v_clean_address
    )
    ON CONFLICT (village_id, nik) DO UPDATE
    SET
      kk_number = CASE
        WHEN COALESCE(p_allow_override_kk, false) AND EXCLUDED.kk_number IS NOT NULL THEN EXCLUDED.kk_number
        ELSE COALESCE(public.village_customers.kk_number, EXCLUDED.kk_number)
      END,
      full_name = CASE
        WHEN v_raw_name IS NOT NULL THEN v_raw_name
        ELSE COALESCE(NULLIF(trim(public.village_customers.full_name), ''), 'Pelanggan Umum')
      END,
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
      created_at = v_target_created_at,
      items = CASE WHEN v_items_locked THEN items ELSE v_items_to_check END,
      items_count = CASE WHEN v_items_locked THEN items_count ELSE v_items_count END,
      total = CASE WHEN v_items_locked THEN total ELSE v_total END,
      subtotal = CASE WHEN v_items_locked THEN subtotal ELSE v_total END
    WHERE id = p_order_id
    RETURNING * INTO v_order;
  ELSE
    INSERT INTO public.orders (
      village_id,
      channel,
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
      status,
      created_at
    )
    VALUES (
      p_village_id,
      'kopdes',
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
      'pending',
      v_target_created_at
    )
    RETURNING * INTO v_order;
  END IF;

  RETURN v_order;
END;
$$;

REVOKE ALL ON FUNCTION public.save_admin_order_with_limits(UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, INTEGER, INTEGER, TEXT, TEXT, TEXT, BOOLEAN, TIMESTAMPTZ) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.save_admin_order_with_limits(UUID, UUID, TEXT, TEXT, TEXT, TEXT, TEXT, JSONB, INTEGER, INTEGER, TEXT, TEXT, TEXT, BOOLEAN, TIMESTAMPTZ) TO authenticated;
