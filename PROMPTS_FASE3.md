# Prompt Pengembangan Fase 3: Persewaan Kendaraan KDKMP (16 Desa Kec. Sidayu)

Aturan global, token desain, konvensi, protokol sesi: [AGENTS.md](AGENTS.md) (otomatis terbaca). Konsep: [KONSEP_FASE3_PERSEWAAN_KENDARAAN.md](KONSEP_FASE3_PERSEWAAN_KENDARAAN.md). Status Fase 3: [PROGRESS_FASE3.md](PROGRESS_FASE3.md).

> **Strategi Hemat Token per Sesi Chat**:
> 1. **1 chat baru = 1 sesi (`F3-XX`)**. Jangan muat `PROGRESS.md`, `PROGRESS_FASE2.md`, atau `KONSEP_FASE3_PERSEWAAN_KENDARAAN.md`; seluruh keputusan bisnis & teknis sudah diringkas di **§A**.
> 2. **Modul baru terpisah**: Kode Fase 3 ditulis di file terpisah (`src/lib/rental.js`, `src/lib/rentalApi.js`, `src/lib/rentalDemoData.js`, `src/features/rental/*`, `src/admin/rentalAdmin.test.jsx`) agar tidak membaca atau membengkakkan file legacy berukuran besar (`api.js` 5.751 baris, `demoData.js` 5.705 baris, `admin.test.jsx` 7.050 baris).
> 3. **Baca selektif dengan rentang baris**: Saat menyentuh file besar eksisting, baca **hanya rentang baris** yang tercantum di prompt (jangan baca seluruh file).
> 4. **Verifikasi bertarget**: Pada `F3-01`–`F3-04` jalankan `npx eslint` pada file tersentuh + `npx vitest run` pada file test terkait + `npm run build` + audit R4; full suite (`npm run test`) & QA menyeluruh dijalankan di `F3-05`. (Abaikan temuan pra-ada di luar scope pada `src/admin/AdminLoginPage.jsx:75` kecuali diminta memperbaiki).

---

## A. Keputusan Desain Terkunci (Fase 3)

| # | Topik | Keputusan Terkunci | Dampak Teknis |
|---|---|---|---|
| 1 | **Cakupan 16 desa Kec. Sidayu** | Aktif hanya pada desa dengan `villages.rental_enabled = true` (`DEFAULT false`) | Kolom `rental_enabled` dikunci oleh `protect_village_immutable_fields()` agar hanya **Super Admin** (via `/admin/wilayah`) yang dapat mengaktifkan layanan persewaan pada 16 desa Kec. Sidayu. |
| 2 | **Armada standar per desa** | `2` Tosa/Kaisar (`motor_3_roda`), `1` Pikap 4x4 Mahindra (`pikap_4x4`), `1` Truk 6 Ban Mitsubishi (`truk_6_ban`) | Disediakan RPC `seed_default_village_vehicles(p_village_id)` & tombol **Buat 4 Armada Standar** di `/admin/armada` dengan patokan tarif awal Kec. Sidayu. |
| 3 | **Multi-Member Pengurus & Isolasi** | Tetap `1 akun = 1 KDKMP`; `1 KDKMP = 1 Manajer Utama (is_primary) + Member Pengurus` | `public.admins` melepas `UNIQUE(village_id)`, menambah `full_name`, `phone`, `is_primary`, `access_store`, `access_rental`, `is_active` + partial unique index 1 `is_primary` per desa; maks. `15` member aktif/desa. `is_village_admin(vid)` diarahkan menjadi alias `can_access_store(vid)` sehingga seluruh tabel/RPC Gerai (`0002`–`0024`) otomatis aman tanpa diubah ulang! |
| 4 | **Dasar Tarif & Durasi** | 4 paket (`per_rit`, `half_day`, `daily_12h`, `daily_24h`), WIB (`Asia/Jakarta`), exclude BBM | **Tarif Unit** dipisah dari **Jasa Sopir** (`unit_price` + `driver_fee`); BBM ditanggung penyewa (kecuali centang `includes_fuel` opsional khusus `per_rit`); jeda buffer antar jadwal `rental_buffer_minutes` (default `60` menit). |
| 5 | **Aturan Sopir & Lepas Kunci** | Truk 6 Ban wajib sopir; 4x4 default wajib sopir; Tosa boleh lepas kunci | `vehicles.vehicle_type = 'truk_6_ban'` memaksa `allow_self_drive = false` di DB constraint/trigger & UI; `pikap_4x4` default `false` (dapat diaktifkan per unit oleh admin); `motor_3_roda` default `true`. |
| 6 | **Anti Double-Booking & Privasi** | Slot ditahan sejak `pending` / `confirmed` / `ongoing` + tanpa ekspos PII di publik | `submit_public_vehicle_booking` & `save_admin_vehicle_booking` mengunci baris via `pg_advisory_xact_lock` per `vehicle_id` dan menolak irisan `[start_at, end_at + buffer]`. `vehicle_bookings` tanpa policy `SELECT` untuk `anon`. Publik hanya menerima rentang waktu terisi melalui `get_village_rental_catalog`. |
| 7 | **1 RPC Katalog & Lazy Bundle** | Banner di `/:kecamatan/:desa` dari `get_village_catalog`; halaman `/sewa` di-`lazy()` load | `get_village_catalog` menambah `rental_enabled` & `rental_summary` (0 extra request). `VillageRentalPage` di-`lazy()` di `src/App.jsx` agar bundle awal publik tetap `<= 200 KB` gzip. |
| 8 | **Kepatuhan R1–R4 & Terminologi** | Merah `#d7262f` + putih `#ffffff`, 0 gradient, `<Money>`/`<Num>`/`<DateText>`, `min-h-11` | Gunakan istilah `KDKMP`, `Koperasi`, `Gerai`, `Persewaan Kendaraan`, `Member Pengurus` (`0` `"BUMDes"`/`"Toko"`). Foto armada pakai kompresi WebP `<= 800 px / <= 100 KB` ke bucket `product-images` (`is_village_member`), atau ikon bawaan (`0 KB` storage). |

---

## B. Pembagian Sesi, Dependensi, & Peta Modul

1. **Dependensi linear**: `F3-01` → `F3-02` → (`F3-03`, `F3-04`) → `F3-05`.
2. **File baru Fase 3**: `src/lib/rental.js`, `src/lib/rentalApi.js`, `src/lib/rentalDemoData.js`, `src/lib/rentalReportCsv.js`, `src/features/rental/*`, `src/pages/VillageRentalPage.jsx`, `src/admin/AdminMembersPage.jsx`, `AdminVehiclesPage.jsx`, `VehicleFormSheet.jsx`, `AdminRentalSettingsPage.jsx`, `AdminRentalsPage.jsx`, `RentalBookingFormSheet.jsx`, `RentalBookingDetailSheet.jsx`, `AdminRentalReportsPage.jsx`, plus test `src/lib/rental.test.js`, `src/lib/rentalApi.test.js`, `src/features/rental/rental.test.jsx`, `src/admin/rentalAdmin.test.jsx`.

| ID | Fokus | Bobot | Migrasi | Butuh |
|---|---|---|---|---|
| `F3-01` | Multi-Member Pengurus & RBAC (Gerai / Persewaan) | Berat | `0025` | — |
| `F3-02` | Fondasi DB Persewaan, Helper Domain, & Data Layer | Berat | `0026` | `F3-01` |
| `F3-03` | Admin Armada, Paket Tarif, & Pengaturan Sewa (+ Aktivasi Sidayu) | Sedang | — | `F3-02` |
| `F3-04` | Banner `/{kec}/{desa}` & Halaman Pemesanan Publik `/{kec}/{desa}/sewa` | Berat | — | `F3-02` |
| `F3-05` | Admin Operasional Sewa, Agenda, Laporan CSV, & QA Menyeluruh | Berat | `0027` | `F3-01`..`F3-04` |

---

## C. Prompt per Sesi

> Buka chat baru → salin **1 blok** di bawah → kirim. Jangan muat file histori Fase 1/2.

### F3-01 · Multi-Member Pengurus & RBAC (Gerai / Persewaan) · Berat

````text
Sesi F3-01 · Multi-Member Pengurus KDKMP & RBAC (Gerai / Persewaan Kendaraan).
Baca: PROGRESS_FASE3.md, PROMPTS_FASE3.md §A (#3, #8).
Baca selektif (JANGAN baca utuh file >1000 baris):
- supabase/migrations/0001_schema.sql (#L76-88), 0002_rls.sql (#L1-60 & #L162-186), 0004_storage.sql (#L18-52), 0020_fix_assign_village_admin_auth.sql
- src/lib/api.js (#L425-500 & #L3697-3850)
- src/lib/demoData.js (#L1490-1628)
- src/admin/AuthContext.jsx, src/admin/AdminGuard.jsx, src/admin/AdminLayout.jsx, src/admin/AdminApp.jsx (#L1-125)

Tugas:
1. Buat `supabase/migrations/0025_village_members_rbac.sql` (+ update `supabase/README.md`):
   - Alter `public.admins`: hapus constraint UNIQUE pada `village_id`, tambah `full_name VARCHAR(120) NOT NULL DEFAULT ''`, `phone VARCHAR(20) NULL`, `is_primary BOOLEAN NOT NULL DEFAULT false`, `access_store BOOLEAN NOT NULL DEFAULT true`, `access_rental BOOLEAN NOT NULL DEFAULT false`, `is_active BOOLEAN NOT NULL DEFAULT true`, constraint `CHECK (role = 'super_admin' OR access_store OR access_rental)`, dan partial unique index `uq_admins_primary_per_village` pada `(village_id)` `WHERE role = 'village_admin' AND is_primary = true`.
   - Backfill akun `village_admin` eksisting → `is_primary = true, access_store = true, access_rental = true, is_active = true`.
   - Helper RLS (`SECURITY DEFINER STABLE search_path = public`): `is_village_member(vid)`, `can_access_store(vid)`, `can_access_rental(vid)`, `can_manage_village_members(vid)`. Arahkan `is_village_admin(vid)` menjadi alias `can_access_store(vid)` agar tabel/RPC Gerai lama otomatis memblokir member khusus persewaan. Update `is_subdistrict_of_village_admin`, policy `villages_select_village_admin`, dan `can_manage_storage_object` agar memakai `is_village_member` / `a.is_active = true`.
   - Policy `admins_select_village_primary` (baca daftar member desanya sendiri untuk `can_manage_village_members(village_id)`).
   - RPC: `list_village_members(p_village_id UUID)`, `upsert_village_member(p_village_id UUID, p_email TEXT, p_full_name TEXT, p_phone TEXT, p_access_store BOOLEAN, p_access_rental BOOLEAN, p_initial_password TEXT DEFAULT NULL)` (hanya `can_manage_village_members` atau `is_super_admin`, pola GoTrue `0020` `auth.users` + `auth.identities`, tolak lintas KDKMP & batas `15` member aktif per desa), `set_village_member_active(p_target_user_id UUID, p_is_active BOOLEAN)`, `reset_village_member_password(p_target_user_id UUID, p_new_password TEXT)`, serta perbarui `assign_village_admin` & `list_village_admins` (`0020`/`0007`) agar bekerja pada baris `is_primary = true`.
2. Update `AGENTS.md` §1 secara minimal (`1 Akun = 1 KDKMP`; `1 KDKMP = 1 Manajer Utama + Member Pengurus`, plus referensi `PROMPTS_FASE3.md`/`PROGRESS_FASE3.md`).
3. Buat `src/lib/rentalApi.js` (bagian manajemen member pengurus) & `src/lib/rentalDemoData.js` (state demo member dengan dynamic import pola OPT-02). Update `src/lib/api.js` (`fetchAdminProfileUncached` memuat kolom baru + `is_active`, serta `assignVillageAdmin`) dan `src/lib/demoData.js` (`getDemoAdminByUserId`, `assignDemoVillageAdmin`, `getDemoVillageAdmins`).
4. Update `AuthContext.jsx` (ekspor `isPrimary`, `accessStore`, `accessRental`, `isActive`), `AdminGuard.jsx` (cek `is_active` + `StoreAccessGuard`, `RentalAccessGuard`, `PrimaryMemberGuard`), `AdminLayout.jsx` (filter menu Gerai vs Persewaan vs Member Pengurus; bottom nav mobile tetap `<= 5` item), dan `AdminApp.jsx` (rute `/admin/member` + landing `/admin` otomatis ke `/admin/sewa` bila `access_rental && !access_store`).
5. Buat `src/admin/AdminMembersPage.jsx` (`/admin/member`: daftar member desa, tambah/ubah akses Gerai & Persewaan, salin & kirim kredensial via WA, reset sandi, aktif/nonaktifkan; Super Admin read-only kecuali lewat Wilayah).
6. Buat `src/admin/rentalAdmin.test.jsx` untuk menguji RBAC, guard, redirect member khusus persewaan, CRUD member demo & mock RPC, serta SSR `AdminLayout` & `AdminMembersPage`.

Verifikasi: `npx eslint` pada file tersentuh, `npx vitest run src/admin/rentalAdmin.test.jsx`, `npm run build`, grep gradient R4 = 0, update `PROGRESS_FASE3.md`.
DoD: 1 KDKMP dapat memiliki banyak akun pengurus dengan akses Gerai dan/atau Persewaan yang terisolasi di UI & RLS tanpa regresi akun lama.
````

### F3-02 · Fondasi DB Persewaan, Helper Domain, & Data Layer · Berat

````text
Sesi F3-02 · Fondasi DB Persewaan Kendaraan, Helper Domain, & Data Layer.
Baca: PROGRESS_FASE3.md, PROMPTS_FASE3.md §A (#1, #2, #4, #5, #6, #7).
Baca selektif:
- supabase/migrations/0002_rls.sql (#L59-115), 0024_product_retail_only.sql (#L464-610 `get_village_catalog`)
- src/lib/demoData.js (#L1440-1489 `getDemoVillageCatalog`)
- src/lib/rentalApi.js, src/lib/rentalDemoData.js (hasil F3-01)

Tugas:
1. Buat `supabase/migrations/0026_vehicle_rental_foundation.sql` (+ update `supabase/README.md`):
   - Alter `public.villages`: `rental_enabled BOOLEAN NOT NULL DEFAULT false`, `rental_whatsapp_number VARCHAR(20) NULL CHECK (rental_whatsapp_number IS NULL OR rental_whatsapp_number ~ '^62[0-9]{8,13}$')`, `rental_opening_hour TIME NOT NULL DEFAULT '07:00'`, `rental_closing_hour TIME NOT NULL DEFAULT '19:00'`, `rental_buffer_minutes INTEGER NOT NULL DEFAULT 60 CHECK (rental_buffer_minutes BETWEEN 0 AND 240)`, `rental_terms TEXT`. Perbarui `protect_village_immutable_fields()` agar `rental_enabled` juga hanya dapat diubah `is_super_admin()`.
   - Tabel `public.vehicles` (`id`, `village_id`, `name`, `vehicle_type CHECK IN ('motor_3_roda','pikap_4x4','truk_6_ban','lainnya')`, `plate_number`, `capacity_label`, `image_url`, `allow_self_drive BOOLEAN NOT NULL DEFAULT false`, `status CHECK IN ('available','maintenance','inactive')`, `sort_order`, `created_at`, `updated_at`), dengan constraint/trigger: `vehicle_type = 'truk_6_ban'` wajib `allow_self_drive = false`.
   - Tabel `public.vehicle_rate_plans` (`id`, `vehicle_id`, `village_id`, `plan_code CHECK IN ('per_rit','half_day','daily_12h','daily_24h')`, `label`, `duration_minutes INTEGER CHECK (> 0)`, `unit_price INTEGER CHECK (>= 0)`, `driver_fee INTEGER CHECK (>= 0)`, `includes_fuel BOOLEAN NOT NULL DEFAULT false`, `is_active BOOLEAN NOT NULL DEFAULT true`, `sort_order`, `UNIQUE(vehicle_id, plan_code)`).
   - Tabel `public.vehicle_bookings` (`id`, `booking_number UNIQUE`, `village_id`, `vehicle_id`, `rate_plan_id`, `booking_type CHECK IN ('customer','internal_block')`, `customer_name`, `customer_nik`, `customer_phone`, `destination`, `cargo_note`, `with_driver BOOLEAN NOT NULL DEFAULT true`, `start_at TIMESTAMPTZ NOT NULL`, `end_at TIMESTAMPTZ NOT NULL`, `qty INTEGER DEFAULT 1`, `unit_price_total`, `driver_fee_total`, `extra_fee`, `total_amount`, `paid_amount`, `payment_method`, `payment_status CHECK IN ('unpaid','dp','paid')`, `status CHECK IN ('pending','confirmed','ongoing','completed','cancelled')`, `odometer_start`, `odometer_end`, `condition_out_note`, `condition_in_note`, `block_reason`, `created_by`, `created_at`, `updated_at`), constraint `end_at > start_at`. Index `(vehicle_id, status, start_at, end_at)` & `(village_id, created_at DESC)`.
   - RLS: `vehicles` & `vehicle_rate_plans` baca publik untuk desa `is_active && rental_enabled` + tulis `can_access_rental(village_id)` + baca-saja `is_super_admin()`; `vehicle_bookings` HANYA `can_access_rental(village_id)` (tulis) & `is_super_admin()` (baca-saja) — DILARANG policy `SELECT` untuk `anon`.
   - Perbarui `get_village_catalog(p_kecamatan, p_desa)` (berdasar `0024` #L464) agar menyertakan `rental_enabled` dan `rental_summary` (`active_vehicle_count`, `min_unit_price`, `vehicle_types`) di objek `village` (tetap 1 RPC).
   - Buat RPC:
     * `get_village_rental_catalog(p_kecamatan, p_desa)` (`SECURITY DEFINER`, baca publik): kembalikan profil sewa desa, armada (`status IN ('available','maintenance')`), paket tarif aktif, dan **hanya** `booked_slots` (`vehicle_id, start_at, end_at, status`) untuk booking `pending`/`confirmed`/`ongoing` (0 PII warga).
     * `submit_public_vehicle_booking(...)` (`SECURITY DEFINER`, `anon`/`authenticated`): validasi `rental_enabled`, unit `available`, NIK 16 digit, aturan `allow_self_drive`, kunci `pg_advisory_xact_lock`, cek irisan `[start_at, end_at + buffer]`, sinkronisasi `village_customers`, simpan status `'pending'`.
     * `seed_default_village_vehicles(p_village_id)` (`can_access_rental`): buat 4 armada standar (2 Tosa Kaisar, 1 Pikap 4x4 Mahindra, 1 Truk 6 Ban Mitsubishi) + paket tarif awal bila belum ada.
     * `update_village_rental_settings(...)` (`can_access_rental`), `save_admin_vehicle_booking(...)` (catat manual & blokir jadwal internal), & `transition_vehicle_booking_status(...)` (`confirmed`/`ongoing`/`completed`/`cancelled`, catat KM/BBM/DP/denda/ekstra).
2. Buat `src/lib/rental.js`: konstanta armada standar & patokan tarif Kec. Sidayu, generator slot jadwal WIB, deteksi bentrok jadwal + buffer, kalkulasi estimasi unit + sopir, validasi form booking, dan label status/durasi.
3. Lengkapi `src/lib/rentalApi.js` & `src/lib/rentalDemoData.js` (seed demo pilot Sidayu/Golokan aktif, seluruh fungsi publik & admin); update `getDemoVillageCatalog` di `src/lib/demoData.js` (#L1440–1489) agar menyertakan `rental_enabled` & `rental_summary`.
4. Buat `src/lib/rental.test.js` & `src/lib/rentalApi.test.js` (uji durasi/harga, bentrok + buffer, blokir lepas kunci truk, isolasi PII, paritas demo vs mock RPC).

Verifikasi: `npx eslint` file tersentuh, `npx vitest run src/lib/rental.test.js src/lib/rentalApi.test.js`, `npm run build`, grep gradient R4 = 0, update `PROGRESS_FASE3.md`.
DoD: Skema DB & RPC anti double-booking siap pakai, helper & API teruji dengan paritas mode demo.
````

### F3-03 · Admin Armada, Paket Tarif, & Pengaturan Sewa (+ Aktivasi Sidayu) · Sedang

````text
Sesi F3-03 · Admin Armada, Paket Tarif, Pengaturan Sewa, & Aktivasi 16 Desa Kec. Sidayu.
Baca: PROGRESS_FASE3.md, PROMPTS_FASE3.md §A (#1, #2, #4, #5, #8).
Baca selektif:
- src/lib/rental.js, src/lib/rentalApi.js
- src/lib/image.js (#L97-143 & #L224-260)
- src/admin/AdminWilayahPage.jsx (#L367-550 & #L1514-1740 untuk Tab Koperasi & sheet ubah koperasi)
- src/admin/AdminLayout.jsx, src/admin/AdminApp.jsx

Tugas:
1. Update `src/admin/AdminWilayahPage.jsx` & `src/lib/api.js` (`updateAdminVillage` #L3612-3695, `normalizeAdminVillage` #L154-180, `validateVillagePayload` #L3363-3451) agar **Super Admin** dapat mengaktifkan/menonaktifkan `rental_enabled` (Layanan Persewaan Kendaraan) dan melihat badge aktifnya pada daftar Koperasi Kec. Sidayu.
2. Buat `src/admin/AdminVehiclesPage.jsx` (`/admin/armada`):
   - Daftar armada unit milik desa (kartu mobile + tabel desktop R2/R3), lencana status (`Tersedia`, `Servis`, `Nonaktif`), tombol cepat ubah status unit (`Tersedia` / `Servis`), & info jumlah paket tarif aktif.
   - Tombol cepat **"Buat 4 Armada Standar KDKMP"** (memanggil `seedDefaultVillageVehicles`, tampil saat armada masih kosong).
   - Super Admin dalam mode baca-saja (*read-only*).
3. Buat `src/admin/VehicleFormSheet.jsx`:
   - Form tambah/ubah unit: Nama Unit, Jenis (`motor_3_roda`, `pikap_4x4`, `truk_6_ban`, `lainnya`), Plat Nomor (opsional), Kapasitas Muat, Foto (kompres WebP `<= 800 px / <= 100 KB` via `compressImageToWebp` & upload ke `product-images` `{village_id}/{uuid}.webp`, atau biarkan kosong memakai ikon bawaan), Status Unit, & Saklar `Izinkan Lepas Kunci` (otomatis terkunci nonaktif untuk `truk_6_ban`).
   - Editor 4 paket tarif (`Per Rit`, `6 Jam`, `12 Jam`, `24 Jam`): aktif/nonaktif per paket, input `Tarif Unit (Rp)` & `Jasa Sopir (Rp)` (`tabular-nums`, rata kanan), plus centang opsional `Termasuk BBM lokal` khusus `Per Rit`.
4. Buat `src/admin/AdminRentalSettingsPage.jsx` (`/admin/sewa/pengaturan`):
   - Menampilkan status aktivasi `rental_enabled` dari Super Admin; form Nomor WA Khusus Persewaan (opsional), Jam Buka–Tutup Sewa (WIB), Jeda Buffer antar jadwal (menit), Ketentuan & Syarat Sewa singkat, serta salin URL & unduh QR `/{kecamatan}/{desa}/sewa`.
5. Daftarkan `/admin/armada` & `/admin/sewa/pengaturan` pada `AdminApp.jsx` (`RentalAccessGuard`) dan `AdminLayout.jsx`.
6. Tambah unit/SSR test pada `src/admin/rentalAdmin.test.jsx` (aktivasi `rental_enabled` Super Admin, tombol 4 Armada Standar, kunci lepas kunci Truk 6 Ban, Super Admin read-only, pengaturan sewa).

Verifikasi: `npx eslint` file tersentuh, `npx vitest run src/admin/rentalAdmin.test.jsx`, `npm run build`, grep gradient R4 = 0, cek kelas responsif 360/768/1280 & `min-h-11`, update `PROGRESS_FASE3.md`.
DoD: Super Admin bisa mengaktifkan 16 desa Kec. Sidayu, admin desa bisa menyiapkan 4 armada standar, mengatur tarif, & menyimpan pengaturan sewa.
````

### F3-04 · Banner `/{kec}/{desa}` & Halaman Pemesanan Publik `/{kec}/{desa}/sewa` · Berat

````text
Sesi F3-04 · Banner Persewaan di /{kec}/{desa} & Halaman Pemesanan Publik /{kec}/{desa}/sewa.
Baca: PROGRESS_FASE3.md, PROMPTS_FASE3.md §A (#1, #4, #5, #6, #7, #8).
Baca selektif:
- src/lib/rental.js, src/lib/rentalApi.js
- src/lib/whatsapp.js (#L68-177), src/features/checkout/checkoutUtils.js (helper `preOpenWhatsAppTab`)
- src/pages/VillageCatalogPage.jsx (#L413-520), src/App.jsx
- src/lib/wilayahMeta.js (#L120-210), scripts/prerenderWilayahHtml.js

Tugas:
1. Tambah `buildRentalBookingMessage` di `src/lib/whatsapp.js` (format monospace rincian Kode Booking, Unit, Paket, Jadwal WIB, Opsi Sopir, Estimasi Tarif Unit + Jasa Sopir, keterangan BBM/tol/kuli muat, Data Penyewa NIK/WA/Tujuan/Muatan) + test di `src/lib/whatsapp.test.js`.
2. Buat `src/features/rental/RentalBanner.jsx` & sisipkan di `src/pages/VillageCatalogPage.jsx` tepat di bawah `<StoreHeader />`:
   - Tampil HANYA jika `village.rental_enabled === true` dan `rental_summary.active_vehicle_count > 0`.
   - Desain R1–R4 merah-putih tanpa gradient (`bg-primary-50 border-primary-700/25`, tombol `bg-primary-700` `min-h-11` menuju `/${subdistrictSlug}/${village.slug}/sewa`). Tampilkan ringkasan jumlah unit & tarif mulai via `<Money>`/`<Num>`.
3. Buat `src/features/rental/VehicleCard.jsx`, `VehicleBookingSheet.jsx`, `index.js`, & `src/pages/VillageRentalPage.jsx`:
   - Daftarkan route `/:kecamatan/:desa/sewa` dengan `lazy()` import di `src/App.jsx` (menjaga bundle awal `index-*.js` tidak membesar).
   - Jika `rental_enabled = false`, tampilkan status layanan persewaan belum tersedia + tombol kembali ke katalog `/:kecamatan/:desa`.
   - Daftar armada: foto WebP atau ikon unit, kapasitas muat, aturan sopir (`Lepas Kunci / Dengan Sopir` vs `Wajib Sopir KDKMP`), status (`Tersedia` / `Sedang Servis`), tarif paket (`<Money>`), tombol `Pilih & Cek Jadwal`.
   - Sheet/Form pemesanan: pilih paket durasi, jumlah hari (untuk harian), tanggal & jam mulai (WIB), tampilkan daftar slot terisi sekitar tanggal itu (tanpa PII) & indikator `Tersedia` / `Jadwal Bentrok`, opsi sopir (terkunci bila `allow_self_drive = false`), input Nama, NIK (16 digit), No. WA, Tujuan, Jenis Muatan/Catatan, Metode Pembayaran, ringkasan estimasi (`<Money>`), lalu kirim via `submitPublicVehicleBooking` + `preOpenWhatsAppTab` + `WaBlockedSheet` ke WA khusus sewa (fallback ke `village.whatsapp_number`).
4. Update `src/lib/wilayahMeta.js` & `scripts/prerenderWilayahHtml.js` (beserta `src/lib/wilayahMeta.test.js`) untuk ikut mem-prerender `dist/sidayu/{desa}/sewa.html` (khusus Kec. Sidayu = 21 file) agar preview link WA menampilkan judul *"Persewaan Kendaraan – KDKMP ..."*.
5. Buat `src/features/rental/rental.test.jsx` (banner muncul/sembunyi, cek jadwal bentrok, penguncian sopir truk, validasi NIK, submit publik + WA, SSR `/sidayu/golokan/sewa`).

Verifikasi: `npx eslint` file tersentuh, `npx vitest run src/features/rental/rental.test.jsx src/lib/whatsapp.test.js src/lib/wilayahMeta.test.js`, `npm run build` (pastikan bundle awal publik `<= 200 KB` gzip & file prerender `/sidayu/*/sewa.html` tercetak), grep gradient R4 = 0, update `PROGRESS_FASE3.md`.
DoD: Warga di 16 desa Kec. Sidayu melihat banner di katalog & dapat mengajukan sewa anti bentrok jadwal ke WhatsApp tanpa login.
````

### F3-05 · Admin Operasional Sewa, Agenda, Laporan CSV, & QA Menyeluruh · Berat

````text
Sesi F3-05 · Admin Operasional Sewa, Agenda, Laporan CSV, & QA Menyeluruh Fase 3.
Baca: PROGRESS_FASE3.md, PROMPTS_FASE3.md §A (#1–#8).
Baca selektif:
- src/lib/rental.js, src/lib/rentalApi.js, src/lib/rentalDemoData.js
- src/lib/exportCsv.js (helper escape & BOM CSV), src/admin/AdminApp.jsx, src/admin/AdminLayout.jsx

Tugas:
1. Buat `supabase/migrations/0027_rental_reports_rpc.sql` (+ update `supabase/README.md`):
   - RPC `get_rental_report(p_village UUID, p_from DATE, p_to DATE)` (`authenticated`, cek `can_access_rental(p_village)` atau `is_super_admin()`): kembalikan ringkasan sewa `completed` (jumlah sewa, pendapatan unit, total jasa sopir, denda/biaya tambahan, total dibayar & piutang), rekap per unit armada, serta bila `p_village IS NULL` (`super_admin`) kembalikan rekap per desa Kec. Sidayu yang mengaktifkan layanan sewa.
2. Buat `src/admin/AdminRentalsPage.jsx` (`/admin/sewa`):
   - Filter tab status (`Semua`, `Menunggu`, `Terjadwal`, `Sedang Dipakai`, `Selesai`, `Dibatalkan`) + toggle tampilan **Daftar** vs **Agenda Harian** (hari ini / pilih tanggal).
   - Tombol `+ Catat Sewa` & `Blokir Jadwal Internal` (Super Admin baca-saja; filter pilih desa Sidayu).
3. Buat `src/admin/RentalBookingFormSheet.jsx` & `src/admin/RentalBookingDetailSheet.jsx`:
   - Form manual mendukung mode `Sewa Penyewa` (input NIK 16 digit dengan auto-prefill dari `getAdminCustomers` / data pelanggan desa, tujuan, muatan, paket, jadwal, cek bentrok) & mode `Blokir Jadwal Internal` (alasan mis. *Servis* / *Angkut PO Koperasi*).
   - Detail & aksi 1 klik: `Setujui Jadwal` (`pending` -> `confirmed`, dapat sesuaikan total/catat DP), `Serahkan Unit` (`confirmed` -> `ongoing`, opsional input KM keluar & catatan kondisi/BBM), `Selesaikan` (`ongoing` -> `completed`, opsional input KM masuk, biaya tambahan/overtime, pelunasan), `Batalkan`, & `Kirim Pesan WA` ke penyewa.
4. Buat `src/lib/rentalReportCsv.js` & `src/admin/AdminRentalReportsPage.jsx` (`/admin/sewa/laporan`):
   - Filter rentang tanggal, preset (`Hari ini`, `7 Hari`, `30 Hari`, `Bulan ini`), Unduh CSV UTF-8 BOM & Cetak (`@media print` tanpa library baru).
5. Daftarkan `/admin/sewa` & `/admin/sewa/laporan` di `AdminApp.jsx` & `AdminLayout.jsx` (`RentalAccessGuard`).
6. Tambah test operasional & laporan di `src/admin/rentalAdmin.test.jsx`.
7. **QA Menyeluruh Fase 3**:
   - Jalankan `npm run build`, `npx eslint` seluruh file Fase 3 (dan catat status lint global), `npm run test` (verifikasi 100% file test Fase 3 & seluruh test pra-ada lulus, catat bila isu pra-ada `AdminLoginPage.jsx:75` belum disentuh).
   - Audit E3 (R4 gradient = `0`, hex di luar `src/index.css` = `0`, `0` kata `"BUMDes"`/`"Toko"`, semua angka memakai `<Money>`/`<Num>`/`<DateText>`, bundle awal publik `<= 200 KB` gzip, kelas responsif 360/768/1024/1280 & `min-h-11`).
   - Update `PROGRESS_FASE3.md` ke `DONE`.

Verifikasi & DoD: Seluruh fitur Persewaan Kendaraan & Multi-Member berjalan end-to-end (live RPC & mode demo), laporan & CSV akurat, QA E3 bersih.
````

---

## D. Template Pendukung Fase 3

### F3-E1 · Lanjutan Sesi

````text
Lanjutkan sesi {F3-XX}.
Baca: PROGRESS_FASE3.md bagian {F3-XX} (checklist & handoff terakhir), PROMPTS_FASE3.md §C prompt {F3-XX}.
Kerjakan hanya item {F3-XX} yang belum tercentang secara hemat token (baca selektif file target saja).
````

### F3-E2 · Perbaikan Bug Fase 3

````text
Perbaikan bug Fase 3.
Gejala: {singkat}. Route: {route}. Viewport: {360/768/1280}. Reproduksi: {1..n}.
Baca: PROGRESS_FASE3.md, {file terkait}.
Perbaiki akar masalah secara minimal, tambah test regresi di rental.test.js / rental.test.jsx / rentalAdmin.test.jsx. Catat di Log Bug PROGRESS_FASE3.md.
````

### F3-E3 · Audit R1–R4 & Bundle Fase 3

````text
Audit kepatuhan AGENTS.md §2 di src/:
- R4 gradient: Get-ChildItem src -Recurse -Include *.jsx,*.js,*.css | Select-String -Pattern 'gradient|bg-linear|bg-radial|bg-conic|\bfrom-\w|\bvia-\w'
- R4 hex literal: Get-ChildItem src -Recurse -Include *.jsx,*.js | Select-String -Pattern '#[0-9a-fA-F]{3,6}\b'
- R2 formatter langsung: Get-ChildItem src -Recurse -Include *.jsx | Select-String -Pattern 'formatRupiah\(|formatDate\(|formatPercent\(|toLocaleString'
- R1 teks terlarang ("BUMDes"/"Toko") & sub-teks fluff.
- R3 base mobile-first & viewport 360/768/1280, target sentuh min-h-11.
- Bundle budget: npm run build (pastikan chunk awal publik <= 200 KB gzip).
````
