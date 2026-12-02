-- 0020_fix_assign_village_admin_auth.sql
-- Memperbaiki pembuatan user otomatis pada assign_village_admin (dari 0007):
-- 1. Backfill kolom token teks di auth.users yang NULL menjadi '' agar GoTrue tidak gagal
--    ("Database error querying schema" / scan NULL ke string saat signInWithPassword).
-- 2. Backfill baris auth.identities ('email') untuk user auth.users yang belum memilikinya.
-- 3. Memperbarui RPC assign_village_admin agar user baru mengisi kolom token '' + auth.identities.

-- 1. BACKFILL KOLOM TOKEN NULL PADA AUTH.USERS EKSISTING
-- Catatan: Jangan ubah kolom phone karena memiliki unique index untuk user tanpa nomor telepon.
UPDATE auth.users
SET
  confirmation_token = COALESCE(confirmation_token, ''),
  recovery_token = COALESCE(recovery_token, ''),
  email_change = COALESCE(email_change, ''),
  email_change_token_new = COALESCE(email_change_token_new, ''),
  email_change_token_current = COALESCE(email_change_token_current, ''),
  phone_change = COALESCE(phone_change, ''),
  phone_change_token = COALESCE(phone_change_token, ''),
  reauthentication_token = COALESCE(reauthentication_token, '')
WHERE
  confirmation_token IS NULL
  OR recovery_token IS NULL
  OR email_change IS NULL
  OR email_change_token_new IS NULL
  OR email_change_token_current IS NULL
  OR phone_change IS NULL
  OR phone_change_token IS NULL
  OR reauthentication_token IS NULL;

-- 2. BACKFILL AUTH.IDENTITIES UNTUK USER EMAIL YANG BELUM MEMILIKI IDENTITAS
INSERT INTO auth.identities (
  id,
  user_id,
  provider_id,
  identity_data,
  provider,
  last_sign_in_at,
  created_at,
  updated_at
)
SELECT
  gen_random_uuid(),
  u.id,
  u.id::text,
  jsonb_build_object(
    'sub', u.id::text,
    'email', u.email,
    'email_verified', true,
    'phone_verified', false
  ),
  'email',
  COALESCE(u.last_sign_in_at, u.created_at, now()),
  COALESCE(u.created_at, now()),
  now()
FROM auth.users u
WHERE u.email IS NOT NULL
  AND NOT EXISTS (
    SELECT 1
    FROM auth.identities i
    WHERE i.user_id = u.id
      AND i.provider = 'email'
  )
ON CONFLICT (provider_id, provider) DO NOTHING;

-- 3. PERBARUI RPC ASSIGN_VILLAGE_ADMIN AGAR SESUAI SKEMA GOTRUE
CREATE OR REPLACE FUNCTION public.assign_village_admin(
  p_email TEXT,
  p_village UUID,
  p_auto_create BOOLEAN DEFAULT FALSE,
  p_initial_password TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, auth, extensions
AS $$
DECLARE
  v_user_id UUID;
  v_user_email TEXT;
  v_is_new BOOLEAN := FALSE;
  v_password TEXT := p_initial_password;
  v_instance_id UUID;
  v_now TIMESTAMPTZ := now();
BEGIN
  IF NOT public.is_super_admin() THEN
    RAISE EXCEPTION 'Akses ditolak. Hanya super admin yang dapat menetapkan manager KDKMP.'
      USING ERRCODE = '42501';
  END IF;

  IF p_email IS NULL OR trim(p_email) = '' THEN
    RAISE EXCEPTION 'Email wajib diisi.'
      USING ERRCODE = '22023';
  END IF;

  IF p_village IS NULL OR NOT EXISTS (SELECT 1 FROM public.villages WHERE id = p_village) THEN
    RAISE EXCEPTION 'Koperasi tidak ditemukan.'
      USING ERRCODE = 'P0002';
  END IF;

  SELECT u.id, u.email
  INTO v_user_id, v_user_email
  FROM auth.users u
  WHERE lower(u.email) = lower(trim(p_email))
  LIMIT 1;

  IF v_user_id IS NULL THEN
    IF NOT p_auto_create THEN
      RAISE EXCEPTION 'Email belum terdaftar. Undang via Supabase Dashboard.'
        USING ERRCODE = 'P0002';
    END IF;

    IF EXISTS (
      SELECT 1
      FROM public.admins a
      WHERE a.village_id = p_village
        AND a.role = 'village_admin'
    ) THEN
      RAISE EXCEPTION 'KDKMP ini sudah memiliki manager aktif (1 KDKMP = 1 manager).'
        USING ERRCODE = '23505';
    END IF;

    -- Otomatis buat akun baru di auth.users & auth.identities sesuai skema GoTrue
    v_user_id := gen_random_uuid();
    v_user_email := lower(trim(p_email));
    v_is_new := TRUE;

    SELECT COALESCE(
      (SELECT u.instance_id FROM auth.users u LIMIT 1),
      '00000000-0000-0000-0000-000000000000'::uuid
    )
    INTO v_instance_id;

    IF v_password IS NULL OR length(trim(v_password)) < 6 THEN
      v_password := 'Kdkmp-' || substr(md5(random()::text), 1, 6);
    END IF;

    INSERT INTO auth.users (
      instance_id,
      id,
      aud,
      role,
      email,
      encrypted_password,
      email_confirmed_at,
      confirmation_token,
      recovery_token,
      email_change,
      email_change_token_new,
      email_change_token_current,
      phone_change,
      phone_change_token,
      reauthentication_token,
      raw_app_meta_data,
      raw_user_meta_data,
      created_at,
      updated_at
    ) VALUES (
      v_instance_id,
      v_user_id,
      'authenticated',
      'authenticated',
      v_user_email,
      extensions.crypt(v_password, extensions.gen_salt('bf')),
      v_now,
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '{"provider":"email","providers":["email"]}'::jsonb,
      jsonb_build_object(
        'sub', v_user_id::text,
        'email', v_user_email,
        'email_verified', true,
        'phone_verified', false,
        'must_change_password', true
      ),
      v_now,
      v_now
    );

    INSERT INTO auth.identities (
      id,
      user_id,
      provider_id,
      identity_data,
      provider,
      last_sign_in_at,
      created_at,
      updated_at
    ) VALUES (
      gen_random_uuid(),
      v_user_id,
      v_user_id::text,
      jsonb_build_object(
        'sub', v_user_id::text,
        'email', v_user_email,
        'email_verified', true,
        'phone_verified', false
      ),
      'email',
      v_now,
      v_now,
      v_now
    );
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.admins a
    WHERE a.user_id = v_user_id
      AND a.role = 'super_admin'
  ) THEN
    RAISE EXCEPTION 'Akun super admin tidak dapat ditetapkan sebagai manager KDKMP.'
      USING ERRCODE = '23505';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.admins a
    WHERE a.user_id = v_user_id
      AND a.village_id IS DISTINCT FROM p_village
  ) THEN
    RAISE EXCEPTION 'Akun ini sudah menjadi manager di KDKMP lain (1 manager = 1 KDKMP).'
      USING ERRCODE = '23505';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.admins a
    WHERE a.village_id = p_village
      AND a.user_id <> v_user_id
      AND a.role = 'village_admin'
  ) THEN
    RAISE EXCEPTION 'KDKMP ini sudah memiliki manager aktif (1 KDKMP = 1 manager).'
      USING ERRCODE = '23505';
  END IF;

  INSERT INTO public.admins (user_id, role, village_id)
  VALUES (v_user_id, 'village_admin', p_village)
  ON CONFLICT (user_id) DO UPDATE
    SET role = 'village_admin',
        village_id = p_village;

  RETURN jsonb_build_object(
    'user_id', v_user_id,
    'email', v_user_email,
    'role', 'village_admin',
    'village_id', p_village,
    'is_new', v_is_new,
    'initial_password', CASE WHEN v_is_new THEN v_password ELSE NULL END
  );
END;
$$;

GRANT EXECUTE ON FUNCTION public.assign_village_admin(TEXT, UUID, BOOLEAN, TEXT) TO authenticated;
