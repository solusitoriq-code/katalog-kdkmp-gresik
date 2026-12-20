# PROGRESS FASE 3: Persewaan Kendaraan KDKMP (16 Desa Kec. Sidayu)

Aturan: [AGENTS.md](AGENTS.md) · Konsep: [KONSEP_FASE3_PERSEWAAN_KENDARAAN.md](KONSEP_FASE3_PERSEWAAN_KENDARAAN.md) · Prompt Fase 3: [PROMPTS_FASE3.md](PROMPTS_FASE3.md) · Histori Fase 2: [PROGRESS_FASE2.md](PROGRESS_FASE2.md)

Status: `TODO` · `WIP` · `DONE` · `BLOCKED` · `SKIP`

## Keputusan Desain Terkunci (`PROMPTS_FASE3.md §A`)

- **Cakupan Fase 3**: Khusus **16 desa di Kecamatan Sidayu** (dari 21 desa pada master `35.25`), dikontrol oleh `villages.rental_enabled` (`DEFAULT false`) yang diaktifkan oleh **Super Admin** di Tab Koperasi (`/admin/wilayah`).
- **Armada standar per desa (4 unit)**: `2` Motor Roda 3 Tosa/Kaisar (`motor_3_roda`), `1` Pikap 4x4 Mahindra (`pikap_4x4`), `1` Truk 6 Ban Mitsubishi (`truk_6_ban`) — tersedia tombol cepat **Buat 4 Armada Standar** di `/admin/armada`.
- **Akun pengurus (Member)**: `1 akun = 1 KDKMP` tetap dipertahankan; `1 KDKMP = 1 Manajer Utama (is_primary = true) + Member Pengurus (is_primary = false)` (maks. `15` aktif/desa) dengan flag `access_store` (Gerai) dan `access_rental` (Persewaan Kendaraan). Warga penyewa memesan tanpa login.
- **Skema tarif & durasi**: `4` paket (`per_rit`, `half_day` 6 jam, `daily_12h` 12 jam, `daily_24h` 24 jam) dalam zona `Asia/Jakarta`; **Tarif Unit** dipisah dari **Jasa Sopir**; kebijakan default **Belum Termasuk BBM** (*exclude BBM*, kecuali opsi centang lokal pada `per_rit`); jeda persiapan antar jadwal `rental_buffer_minutes` default `60` menit.
- **Aturan sopir**: Truk 6 ban **wajib dengan sopir KDKMP** (terkunci di UI & DB); Pikap 4x4 default wajib sopir (dapat diizinkan lepas kunci per unit oleh admin); Tosa boleh lepas kunci maupun dengan sopir.
- **Anti double-booking & privasi**: Status `pending`, `confirmed`, dan `ongoing` menahan slot `[start_at, end_at + buffer]` secara atomik (`pg_advisory_xact_lock` per `vehicle_id`); `vehicle_bookings` terblokir `SELECT` bagi `anon`; halaman katalog `/:kecamatan/:desa` tetap **1 RPC** via `get_village_catalog` (`rental_enabled` + `rental_summary`).
- **Arsitektur hemat token**: Modul baru Fase 3 dipisahkan (`rental.js`, `rentalApi.js`, `rentalDemoData.js`, `features/rental/`, `rentalAdmin.test.jsx`) agar tiap sesi tidak perlu membaca penuh `api.js` (5.751 baris), `demoData.js` (5.705 baris), maupun `admin.test.jsx` (7.050 baris).

## Ringkasan Sesi Fase 3

| ID | Fokus | Bobot | Migrasi | Status | Tanggal selesai |
|---|---|---|---|---|---|
| `F3-01` | Multi-Member Pengurus & RBAC (Gerai / Persewaan) | Berat | `0025` | TODO | — |
| `F3-02` | Fondasi DB Persewaan, Helper Domain, & Data Layer | Berat | `0026` | TODO | — |
| `F3-03` | Admin Armada, Paket Tarif, & Pengaturan Sewa (+ Aktivasi Sidayu) | Sedang | — | TODO | — |
| `F3-04` | Banner `/{kec}/{desa}` & Halaman Pemesanan Publik `/{kec}/{desa}/sewa` | Berat | — | TODO | — |
| `F3-05` | Admin Operasional Sewa, Agenda, Laporan CSV, & QA Menyeluruh | Berat | `0027` | TODO | — |

## Gerbang Aturan Fase 3 (cek di setiap sesi)

- [ ] R1 Zero fluff: tanpa sapaan/tagline/kutipan/sub-teks penjelas; istilah `KDKMP`/`Koperasi`/`Desa`/`Kelurahan`/`Gerai`/`Persewaan` (`0` kata `"BUMDes"`/`"Toko"` di teks UI).
- [ ] R2 `Plus Jakarta Sans` + `tabular-nums` di semua angka/uang/jam/tanggal via `<Money>`/`<Num>`/`<DateText>` WIB (`09/11/2026`, `07.00`).
- [ ] R3 Mobile-first 360 / 768 / 1280 px, target sentuh mobile `>= 44 px` (`min-h-11`), bottom nav mobile admin tetap `<= 5` item.
- [ ] R4 Grep gradient = `0`, hanya primary `#d7262f` & surface `#ffffff`, hex hanya di `src/index.css`.
- [ ] Keamanan, Free Tier, & Hemat Token: `vehicle_bookings` tidak dapat dibaca `anon`, katalog tetap 1 RPC, halaman `/sewa` di-`lazy()` load (bundle awal publik `<= 200 KB` gzip), dan kode baru terpisah dari file legacy berukuran besar.

---

## Checklist per Sesi

### F3-01 · Multi-Member Pengurus & RBAC (Gerai / Persewaan)
- [ ] Migrasi `0025_village_members_rbac.sql` (+ `supabase/README.md`): perluas `public.admins` (`full_name`, `phone`, `is_primary`, `access_store`, `access_rental`, `is_active`), lepas `UNIQUE(village_id)`, tambah partial unique index `1 is_primary per village_id`, helper RLS (`is_village_member`, `can_access_store`, `can_access_rental`, `can_manage_village_members`), arahkan `is_village_admin` ke `can_access_store`, update `can_manage_storage_object` (`is_village_member`), serta RPC `list_village_members`, `upsert_village_member` (pola GoTrue `0020`, batas `15` aktif/desa), `set_village_member_active`, `reset_village_member_password`, & update `assign_village_admin`/`list_village_admins`.
- [ ] Update `AGENTS.md` §1 (`1 Akun = 1 KDKMP`; `1 KDKMP = 1 Manajer Utama + Member Pengurus`).
- [ ] Tambah API & demo member di `src/lib/rentalApi.js` & `src/lib/rentalDemoData.js`; perbarui blok auth/profil di `src/lib/api.js` (#L425–498) & `src/lib/demoData.js` (#L1518–1627).
- [ ] Perbarui `AuthContext.jsx`, `AdminGuard.jsx` (`StoreAccessGuard`, `RentalAccessGuard`, `PrimaryMemberGuard`), `AdminLayout.jsx` (menu filter per akses, bottom nav tetap `<= 5`), buat `AdminMembersPage.jsx`, & daftarkan `/admin/member` + redirect otomatis `/admin` untuk member khusus persewaan di `AdminApp.jsx`.
- [ ] Tambah unit/SSR test di `src/admin/rentalAdmin.test.jsx`; `eslint` file tersentuh, test terkait, `build`, & audit R1–R4 lulus.

### F3-02 · Fondasi DB Persewaan, Helper Domain, & Data Layer
- [ ] Migrasi `0026_vehicle_rental_foundation.sql` (+ `supabase/README.md`): tambah kolom sewa di `public.villages` (`rental_enabled`, `rental_whatsapp_number`, `rental_opening_hour`, `rental_closing_hour`, `rental_buffer_minutes`, `rental_terms`) + proteksi `rental_enabled` di `protect_village_immutable_fields()`; buat tabel `vehicles`, `vehicle_rate_plans`, `vehicle_bookings` + RLS (`can_access_rental`, `super_admin` read-only, `anon` tanpa `SELECT`); perbarui `get_village_catalog` (tambah `rental_enabled` & `rental_summary`); buat RPC `get_village_rental_catalog`, `submit_public_vehicle_booking` (`pg_advisory_xact_lock`), `update_village_rental_settings`, `seed_default_village_vehicles`, `save_admin_vehicle_booking`, & `transition_vehicle_booking_status`.
- [ ] Buat `src/lib/rental.js` (konstanta 4 armada standar + patokan tarif Gresik, hitung durasi/slot WIB, cek bentrok + buffer, hitung estimasi unit + sopir, validasi form/NIK, label status).
- [ ] Lengkapi `src/lib/rentalApi.js` & `src/lib/rentalDemoData.js` (CRUD armada/tarif, booking/blokir jadwal, settings sewa, helper katalog publik); perbarui `getDemoVillageCatalog` di `src/lib/demoData.js` (#L1440–1488) untuk menyertakan `rental_enabled` & `rental_summary`.
- [ ] Buat `src/lib/rental.test.js` & `src/lib/rentalApi.test.js`; `eslint` file tersentuh, test `rental`, `build`, & audit R4 lulus.

### F3-03 · Admin Armada, Paket Tarif, & Pengaturan Sewa (+ Aktivasi Sidayu)
- [ ] Tambah saklar `Layanan Persewaan Kendaraan` (`rental_enabled`) di `AdminWilayahPage.jsx` Tab Koperasi (khusus Super Admin) & pastikan `updateAdminVillage` meneruskannya.
- [ ] Buat `src/admin/AdminVehiclesPage.jsx` & `src/admin/VehicleFormSheet.jsx` (`/admin/armada`): daftar unit (foto WebP opsional / ikon bawaan), status unit (`Tersedia` / `Servis` / `Nonaktif`), tombol cepat **Buat 4 Armada Standar KDKMP**, konfigurasi paket tarif (`Per Rit`, `6 Jam`, `12 Jam`, `24 Jam`) terpisah **Tarif Unit** & **Jasa Sopir**, opsi BBM lokal pada `Per Rit`, dan penguncian `Wajib Sopir` pada Truk 6 Ban.
- [ ] Buat `src/admin/AdminRentalSettingsPage.jsx` (`/admin/sewa/pengaturan`): Nomor WA khusus persewaan (opsional), jam operasional sewa, jeda buffer (menit), ketentuan & syarat sewa, serta link & QR halaman `/sewa`.
- [ ] Daftarkan `/admin/armada` & `/admin/sewa/pengaturan` di `AdminApp.jsx` & `AdminLayout.jsx` (`RentalAccessGuard`, Super Admin read-only di `/admin/armada`).
- [ ] Tambah test SSR/komponen di `src/admin/rentalAdmin.test.jsx`; `eslint` file tersentuh, test terkait, `build`, & audit R1–R4 + cek kelas 360/768/1280 lulus.

### F3-04 · Banner `/{kec}/{desa}` & Halaman Pemesanan Publik `/{kec}/{desa}/sewa`
- [ ] Tambah `buildRentalBookingMessage` di `src/lib/whatsapp.js` + test di `src/lib/whatsapp.test.js`.
- [ ] Buat `src/features/rental/RentalBanner.jsx` (tampil hanya saat `rental_enabled && active_vehicle_count > 0`, patuh R1–R4, tombol `min-h-11` menuju `/{kec}/{desa}/sewa`) dan sisipkan di `src/pages/VillageCatalogPage.jsx` tepat di bawah `<StoreHeader />`.
- [ ] Buat `src/features/rental/VehicleCard.jsx`, `VehicleBookingSheet.jsx`, `index.js`, & `src/pages/VillageRentalPage.jsx` (lazy-loaded di `src/App.jsx` pada `/:kecamatan/:desa/sewa`): tampilan status nonaktif yang aman, kartu armada, cek jadwal terisi real-time (bebas PII), validasi NIK 16 digit, tujuan & muatan, estimasi unit + sopir (`<Money>`), `preOpenWhatsAppTab` + `WaBlockedSheet`.
- [ ] Tambah dukungan prerender OG route `/sidayu/{desa}/sewa.html` (khusus kecamatan `sidayu`) di `src/lib/wilayahMeta.js` & `scripts/prerenderWilayahHtml.js`.
- [ ] Buat `src/features/rental/rental.test.jsx` + perbarui `src/lib/wilayahMeta.test.js`; `eslint` file tersentuh, test terkait, `build` (cek bundle awal publik `<= 200 KB` gzip), & audit R1–R4 lulus.

### F3-05 · Admin Operasional Sewa, Agenda, Laporan CSV, & QA Menyeluruh
- [ ] Migrasi `0027_rental_reports_rpc.sql` (+ `supabase/README.md`): RPC `get_rental_report(p_village, p_from, p_to)` (`can_access_rental` atau `is_super_admin` dengan rekap lintas 16 desa Kec. Sidayu).
- [ ] Buat `src/admin/AdminRentalsPage.jsx`, `RentalBookingFormSheet.jsx` (catat manual + prefill NIK `village_customers` + mode **Blokir Jadwal Internal**), & `RentalBookingDetailSheet.jsx` (aksi status `Setujui`, `Serahkan Unit` + KM/BBM keluar, `Selesaikan` + KM/BBM masuk + overtime/pelunasan, `Batalkan`, & `Kirim WA`).
- [ ] Buat `src/lib/rentalReportCsv.js` & `src/admin/AdminRentalReportsPage.jsx` (`/admin/sewa/laporan`): ringkasan pesanan selesai, pendapatan unit vs jasa sopir vs denda, piutang belum lunas, rekap per unit armada, & Unduh CSV UTF-8 BOM + `@media print`.
- [ ] Daftarkan `/admin/sewa` & `/admin/sewa/laporan` di `AdminApp.jsx` & `AdminLayout.jsx`.
- [ ] Tambah test laporan/operasional di `src/admin/rentalAdmin.test.jsx`; jalankan QA E3 menyeluruh (`npm run build`, `npm run test`, audit R1–R4, cek bundle `dist/`, cek kelas responsif 360/768/1024/1280).

---

## Log Handoff

> Catat setiap sesi selesai secara ringkas (maks. ~15 baris/sesi) agar chat sesi berikutnya tetap hemat token.

### Persiapan Fase 3 · 2026-12-18
- Dokumen perencanaan disepakati: [KONSEP_FASE3_PERSEWAAN_KENDARAAN.md](KONSEP_FASE3_PERSEWAAN_KENDARAAN.md), [PROMPTS_FASE3.md](PROMPTS_FASE3.md), dan [PROGRESS_FASE3.md](PROGRESS_FASE3.md).
- Baseline dari akhir Fase 2 (`2026-12-18`): `18/19` file test (`253/254` test) lulus; terdapat `1` error pra-ada di luar scope pada `src/admin/AdminLoginPage.jsx:75` (`handleForgotClick` akibat perubahan lokal komentar tombol `Lupa kata sandi`) beserta `1` test terkait di `src/admin/admin.test.jsx:188`. Migrasi `0022`–`0024` berstatus menunggu eksekusi SQL live.
- Siap memulai sesi `F3-01` di chat baru.

---

## Log Bug Fase 3

| Tanggal | Route | Gejala | Akar masalah | Status |
|---|---|---|---|---|
| — | — | Belum ada entri | — | — |
