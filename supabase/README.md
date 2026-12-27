# Panduan Database Supabase: Katalog Online KDKMP Gresik

## 1. Variabel Environment (`.env`)

Buat file `.env` di root proyek:

```env
VITE_SUPABASE_URL=https://<project-ref>.supabase.co
VITE_SUPABASE_ANON_KEY=<anon-public-key>
```

Nilai `VITE_SUPABASE_URL` dan `VITE_SUPABASE_ANON_KEY` diambil dari **Supabase Dashboard → Project Settings → API**.

---

## 2. Urutan Migrasi

Jalankan file migrasi secara berurutan di **Supabase Dashboard → SQL Editor** (atau melalui `psql`):

1. [`migrations/0001_schema.sql`](migrations/0001_schema.sql) — Tabel `subdistricts`, `villages`, `categories`, `products`, `admins`, constraint `CHECK`/`UNIQUE`, trigger `updated_at`, dan index.
2. [`migrations/0002_rls.sql`](migrations/0002_rls.sql) — Helper `is_super_admin()`, `is_village_admin(vid)`, trigger proteksi kolom identitas koperasi, dan kebijakan RLS seluruh tabel.
3. [`migrations/0003_api.sql`](migrations/0003_api.sql) — View `v_village_directory` (`security_invoker`), RPC `get_village_catalog(p_kecamatan, p_desa)`, `assign_village_admin(p_email, p_village)`, `revoke_village_admin(p_user)`, dan `list_village_admins()`.
4. [`migrations/0004_storage.sql`](migrations/0004_storage.sql) — Bucket publik `product-images` (maks. 100 KB, `image/webp`, `image/jpeg`, `image/png`) beserta kebijakan RLS folder `{village_id}/{filename}`.
5. [`migrations/0005_master_categories_and_units.sql`](migrations/0005_master_categories_and_units.sql) — Master Kategori Global (`village_id NULL`, unik case-insensitive) dan Master Satuan Produk (`product_units`).
6. [`migrations/0006_super_admin_products_read_only.sql`](migrations/0006_super_admin_products_read_only.sql) — Kebijakan RLS Super Admin untuk meninjau produk (`SELECT`) tanpa batasan tenant.
7. [`migrations/0007_super_admin_passwords_and_manager.sql`](migrations/0007_super_admin_passwords_and_manager.sql) — RPC `super_admin_reset_user_password` dan update `assign_village_admin` dengan pembuatan akun otomatis (`auto_create`).
8. [`migrations/0008_order_logs.sql`](migrations/0008_order_logs.sql) — Tabel analitik checkout WhatsApp `order_logs` (tanpa data pribadi), RLS anon INSERT & SELECT khusus admin, serta RPC `get_village_stats(p_village, p_days)`.
9. [`migrations/0009_fix_products_rls_global_categories.sql`](migrations/0009_fix_products_rls_global_categories.sql) — Perbaikan RLS Policy `products_all_village_admin` agar produk dapat menggunakan Master Kategori Global tanpa terbentur `c.village_id`.
10. [`migrations/0010_orders_crud.sql`](migrations/0010_orders_crud.sql) — Tabel `orders` dan RLS Policy untuk fitur CRUD Transaksi (Super Admin & Admin Manager).
11. [`migrations/0011_products_barcode.sql`](migrations/0011_products_barcode.sql) — Menambahkan kolom `barcode`, index `idx_products_barcode`, dan pembaruan RPC `get_village_catalog` dengan field `barcode`.
12. [`migrations/0012_fix_orders_rls_and_locks.sql`](migrations/0012_fix_orders_rls_and_locks.sql) — Memperketat RLS `orders_update_admin` dan `orders_delete_admin` hanya untuk `is_village_admin(village_id)` (Super Admin read-only) serta trigger `BEFORE UPDATE OR DELETE` pengunci status `completed`/`cancelled`.
13. [`migrations/0013_operational_inventory_foundation.sql`](migrations/0013_operational_inventory_foundation.sql) — Kolom operasional koperasi (`is_temp_closed`, `temp_close_note`, `delivery_fee`), stok numerik & HPP produk (`stock_qty`, `min_stock`, `cost_price`, `track_stock`) dengan backfill aman, trigger sinkronisasi `stock_status`, tabel `stock_movements` (RLS read-only admin), pembaruan `v_village_directory` & `get_village_catalog` (tanpa ekspos `cost_price`), serta RPC `adjust_product_stock` & `get_product_stock_movements`.
14. [`migrations/0014_pos_shifts_and_atomic_orders.sql`](migrations/0014_pos_shifts_and_atomic_orders.sql) — Tabel `cash_shifts` & `cash_drawer_logs` (RLS admin KDKMP baca/tulis, Super Admin baca-saja), kolom POS & jejak stok pada `orders` (`channel`, `shift_id`, `subtotal`, `discount_amount`, `delivery_fee`, `cash_tendered`, `change_amount`, `payment_status`, `cost_total`, `stock_deducted`), trigger pengaman status/stok order, serta RPC atomik `open_cash_shift`, `close_cash_shift`, `add_cash_drawer_log`, `create_pos_order`, dan `transition_order_status`.
15. [`migrations/0015_suppliers_and_purchase_orders.sql`](migrations/0015_suppliers_and_purchase_orders.sql) — Tabel `suppliers`, `purchase_orders`, & `purchase_order_items` (RLS admin KDKMP baca/tulis, Super Admin baca-saja), trigger pengaman mutasi PO & item, generator `po_number`, serta RPC atomik `receive_purchase_order` (termasuk backdate & HPP Moving Average), `create_direct_purchase`, `return_purchase_order_items`, dan `record_po_payment`.
16. [`migrations/0016_stock_opname.sql`](migrations/0016_stock_opname.sql) — Tabel `stock_opnames` & `stock_opname_items` (RLS `village_admin` kelola sesi `'draft'`, sesi `'finalized'` terkunci permanen via RLS & trigger, `super_admin` baca-saja), generator `opname_number`, serta RPC atomik `create_stock_opname_session`, `save_opname_counts`, dan `finalize_stock_opname` (menyesuaikan `products.stock_qty = physical_qty`, mencatat `stock_movements` tipe `'opname'`, dan mengunci status `'finalized'`).
17. [`migrations/0017_operational_reports_rpc.sql`](migrations/0017_operational_reports_rpc.sql) — Index pendukung laporan & RPC agregasi server-side `get_operational_report(p_village, p_from, p_to, p_section)` khusus `authenticated` (`sales`, `profit`, `inventory`, `purchasing`, `opname_and_shifts`), termasuk rekap per KDKMP & per Kecamatan untuk `super_admin` saat `p_village IS NULL`.
18. [`migrations/0018_master_products.sql`](migrations/0018_master_products.sql) — Tabel `master_products` (khusus `super_admin` tambah & ubah), kolom `products.master_product_id`, trigger sinkronisasi otomatis ke produk tertaut, trigger proteksi agar `village_admin` tidak dapat mengedit data produk master, serta RPC atomik `adopt_master_product` (+ catat stok awal di `stock_movements`).
19. [`migrations/0019_fix_cascade_delete_guards.sql`](migrations/0019_fix_cascade_delete_guards.sql) — Perbaikan trigger `guard_stock_opname_mutations` / `guard_stock_opname_item_mutations` dan `guard_purchase_order_mutations` / `guard_purchase_order_item_mutations` agar `ON DELETE CASCADE` tidak memicu error `P0002`, serta penambahan RPC atomik `delete_stock_opname_session(p_opname_id UUID)` dan `delete_purchase_order(p_po_id UUID)`.
20. [`migrations/0020_fix_assign_village_admin_auth.sql`](migrations/0020_fix_assign_village_admin_auth.sql) — Backfill kolom token teks `NULL` di `auth.users` dan identitas email di `auth.identities`, serta pembaruan RPC `assign_village_admin` agar pembuatan akun otomatis kompatibel dengan skema GoTrue saat `signInWithPassword`.
21. [`migrations/0021_simplify_po_and_reports.sql`](migrations/0021_simplify_po_and_reports.sql) — Penyederhanaan operasional sesuai realcase: RPC atomik `create_po_note` dan `approve_po_note` (2 status: Menunggu POS Asli → Disetujui POS Asli / tambah `stock_qty` tanpa ubah HPP), serta pembaruan `get_operational_report` menjadi 2 bagian (`sales` khusus transaksi aplikasi non-POS kasir & `inventory` dengan daftar `manual_adjustments`).
22. [`migrations/0022_product_purchase_limits.sql`](migrations/0022_product_purchase_limits.sql) — Pembatasan pembelian produk per KDKMP desa (`purchase_limit_*` pada `products`, tabel `village_customers` NIK/KK per desa, `customer_nik`/`customer_kk` pada `orders`), pembaruan `get_village_catalog` & `adopt_master_product`, serta RPC `check_public_purchase_limit`, `submit_public_order`, `check_admin_purchase_limit`, dan `save_admin_order_with_limits` (harian WIB & rolling 7 hari).
23. [`migrations/0023_product_pack_units.sql`](migrations/0023_product_pack_units.sql) — Dukungan multi-satuan jual (eceran + karton/`ctn`) dalam 1 stok dasar (`pack_unit` & `pack_qty` pada `master_products` & `products`, seed satuan `karton`/`ctn`), proteksi produk subsidi KTP/KK khusus eceran, konversi `base_qty` pada transaksi (`transition_order_status` & `_evaluate_purchase_limits`) serta Catatan PO (`create_po_note` & `approve_po_note`).
24. [`migrations/0024_product_retail_only.sql`](migrations/0024_product_retail_only.sql) — Opsi per KDKMP `products.retail_only` (`DEFAULT true`) saat adopsi maupun edit produk dari Master yang memiliki satuan kemasan (`pack_unit`/`pack_qty`): saat `true`, hanya dijual eceran (`unit`); saat `false`, dapat dijual eceran dan non-eceran dengan stok dasar (`stock_qty`) yang sama.
25. [`migrations/0025_operating_hours_per_day.sql`](migrations/0025_operating_hours_per_day.sql) — Kolom `villages.operating_hours` (`JSONB` jadwal buka/tutup per hari Senin–Minggu) + backfill dari `opening_hour`/`closing_hour`, fungsi `is_village_open_now()`, pembaruan `v_village_directory` & `get_village_catalog`, serta blokir checkout publik di `submit_public_order` dan trigger `orders` saat koperasi tutup.
26. [`migrations/0026_delivery_and_payment_options.sql`](migrations/0026_delivery_and_payment_options.sql) — Kolom `villages.delivery_enabled` (`DEFAULT true`) & `villages.payment_methods` (`JSONB` default `["Cash"]`), pembaruan `v_village_directory` & `get_village_catalog`, serta validasi pengiriman & pilihan pembayaran di `submit_public_order` dan trigger `orders`.
27. [`migrations/0027_public_catalog_cache_and_indexes.sql`](migrations/0027_public_catalog_cache_and_indexes.sql) — Indeks komposit urutan produk katalog (`idx_products_village_sort_name`), indeks parsial wilayah aktif (`idx_villages_active_subdistrict_slug`, `idx_subdistricts_active_sort`), dan RPC ringan `get_village_live_status(p_kecamatan, p_desa)` (`STABLE`, `SECURITY INVOKER`).
28. [`migrations/0028_order_channel_and_wa_stats.sql`](migrations/0028_order_channel_and_wa_stats.sql) — Perluasan nilai `orders.channel` (`'catalog_wa'`, `'kopdes'`, `'pos'`), pengamanan trigger `guard_public_order_store_open()` agar checkout publik selalu `'catalog_wa'`, `save_admin_order_with_limits` menandai transaksi baru admin `'kopdes'`, serta pembaruan `get_village_stats` agar Statistik Checkout WA membaca tabel `orders` (`channel = 'catalog_wa'` dan `status <> 'cancelled'`).
29. [`migrations/0029_product_purchase_limit_require_kk.sql`](migrations/0029_product_purchase_limit_require_kk.sql) — Kolom `products.purchase_limit_require_kk` (`DEFAULT false`, backfill produk `purchase_limit_identity = 'kk'`) agar produk berbatas per KTP dapat mewajibkan input No. KK jika KTP belum memiliki data KK tanpa mengubah hitungan kuota per KTP, serta pembaruan `protect_master_product_fields`, `adopt_master_product`, `adjust_product_stock`, `get_village_catalog`, dan `_evaluate_purchase_limits`.
30. [`migrations/0030_editable_completed_orders_and_defaults.sql`](migrations/0030_editable_completed_orders_and_defaults.sql) — Mengizinkan edit metadata transaksi berstatus `completed` (NIK, KK, tanggal pembelian `created_at`, nama, kontak, pengiriman, pembayaran, catatan) sambil tetap mengunci status/items/nominal & `DELETE`/`cancelled`, menjadikan nama pembeli opsional (default `'Pelanggan Umum'`), default pengiriman admin `'Ambil di Koperasi'`, serta menambah `p_reference_date`/`p_created_at` pada `_evaluate_purchase_limits`, `check_admin_purchase_limit`, dan `save_admin_order_with_limits`.
31. [`migrations/0031_report_exports_and_inventory_csv.sql`](migrations/0031_report_exports_and_inventory_csv.sql) — RPC on-demand `get_sales_export_data` (daftar transaksi `completed` non-POS & peta kategori item dalam rentang tanggal WIB) serta `get_inventory_export_data` (ekspor utuh `all_products`, `low_stock`, `stock_movements`, & `manual_adjustments` tanpa `LIMIT 100/200` dan tanpa `cost_price`).

---

## 3. Cara Seed Wilayah & Data Demo Pilot

### Opsi A: Seed Wilayah + Demo Pilot Sekaligus (Disarankan untuk Pengembangan/Pilot)

Jalankan [`seed.sql`](seed.sql) di **SQL Editor**. File ini bersifat idempoten dan mencakup:
- 18 kecamatan & 356 desa/kelurahan Kabupaten Gresik (kode Kemendagri `35.25`), dengan **Kec. Sidayu (`35.25.09`)** aktif.
- Aktivasi **KDKMP Desa Golokan** (`35.25.09.2008`, route `/sidayu/golokan`) beserta 4 kategori & 10 produk sembako.
- Aktivasi **KDKMP Desa Sukorejo** (`35.25.09.2001`, route `/sidayu/sukorejo`, jam operasional `16.00–01.00` lintas tengah malam) beserta 4 kategori & 10 produk sembako.
- Aktivasi 1 koperasi di kecamatan nonaktif (**KDKMP Desa Sukorejo**, Kec. Bungah `35.25.12.2016`) untuk verifikasi isolasi RLS & slug kembar.

### Opsi B: Hanya Seed Master Wilayah Gresik (Produksi Bersih)

Jika hanya ingin mengisi master 18 kecamatan & 356 desa/kelurahan tanpa produk demo, jalankan [`seed_wilayah_gresik.sql`](seed_wilayah_gresik.sql).

---

## 4. Membuat Super Admin Pertama

1. Buka **Supabase Dashboard → Authentication → Users → Add user → Create new user**.
2. Masukkan email (mis. `superadmin@kdkmp-gresik.id`) dan kata sandi, centang **Auto Confirm User**, lalu klik **Create user**.
3. Jalankan SQL berikut di **SQL Editor**:

```sql
INSERT INTO public.admins (user_id, role, village_id)
SELECT id, 'super_admin', NULL
FROM auth.users
WHERE lower(email) = lower('superadmin@kdkmp-gresik.id')
ON CONFLICT (user_id) DO UPDATE
  SET role = 'super_admin',
      village_id = NULL;
```

---

## 5. Membuat Manager KDKMP Desa Golokan (`1 Manager = 1 KDKMP`)

1. Buka **Supabase Dashboard → Authentication → Users → Invite user** (atau **Create new user**).
2. Masukkan email manager (mis. `golokan@kdkmp-gresik.id`).
3. Tetapkan sebagai manager **KDKMP Desa Golokan (`35.25.09.2008`)**:

### Melalui Panel Super Admin (atau RPC saat login sebagai Super Admin)

```sql
SELECT public.assign_village_admin(
  'golokan@kdkmp-gresik.id',
  (SELECT id FROM public.villages WHERE code = '35.25.09.2008')
);
```

### Melalui SQL Editor (sebagai `postgres`)

```sql
INSERT INTO public.admins (user_id, role, village_id)
SELECT
  u.id,
  'village_admin',
  v.id
FROM auth.users u
CROSS JOIN public.villages v
WHERE lower(u.email) = lower('golokan@kdkmp-gresik.id')
  AND v.code = '35.25.09.2008';
```

### Mencabut Akses Manager KDKMP

```sql
SELECT public.revoke_village_admin(
  (SELECT id FROM auth.users WHERE lower(email) = lower('golokan@kdkmp-gresik.id'))
);
```

