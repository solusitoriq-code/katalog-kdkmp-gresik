# Prompt Pengembangan Fase 2: Operasional KDKMP Gresik

Aturan global, token desain, konvensi, protokol sesi: [AGENTS.md](AGENTS.md) (otomatis terbaca). Status Fase 2: [PROGRESS_FASE2.md](PROGRESS_FASE2.md). Histori Fase 1 (`S01`–`S14c`): [PROGRESS.md](PROGRESS.md) & [PROMPTS_PENGEMBANGAN.md](PROMPTS_PENGEMBANGAN.md).

> **Optimasi Token Antigravity**: Setiap sesi `F2-*` dikerjakan di **chat baru**, hanya membaca `PROGRESS_FASE2.md` (bukan `PROGRESS.md` Fase 1), 1 blok prompt sesi terkait, dan file target sesi.

---

## A. Keputusan Desain Terkunci (Fase 2)

| # | Topik | Keputusan Terkunci | Dampak Teknis |
|---|---|---|---|
| 1 | **Kebijakan stok saat jual** | **Opsi A**: Blokir penjualan jika `stock_qty < qty` | Dikecualikan hanya untuk produk `track_stock = false` atau `stock_status = 'pre-order'`. Ditegakkan di UI POS, keranjang publik, dan RPC PostgreSQL (`FOR UPDATE`). |
| 2 | **Metode hitung HPP (`cost_price`)** | **Opsi A**: **Moving Average** saat terima barang PO | `ROUND(((stok_lama * hpp_lama) + (qty_masuk * harga_beli_baru)) / NULLIF(stok_lama + qty_masuk, 0))::INTEGER`. Jika `stok_lama <= 0`, `cost_price = harga_beli_baru`. |
| 3 | **Kewajiban shift kasir (`cash_shifts`)** | **Opsi A**: Shift bersifat **opsional** | Kasir dapat langsung transaksi POS tanpa wajib buka shift. Jika ada shift berstatus `'open'` pada `village_id`, transaksi POS otomatis tertaut ke `shift_id` tersebut. |
| 4 | **Harga & pembayaran POS** | **1 harga jual + diskon item/nota** · `Tunai` & `Transfer / QRIS` | Belum ada harga khusus anggota/grosir maupun piutang/tempo di Fase 2. Tetap dukung harga coret (`original_price`) di katalog. |
| 5 | **Pemisahan progress & prompt** | File baru `PROGRESS_FASE2.md` & `PROMPTS_FASE2.md` | Menghemat konteks chat karena tidak memuat 876 baris histori Fase 1. |
| 6 | **Keamanan & Supabase Free Tier** | Zero exposure `cost_price` + RPC atomik + agregasi server-side | RPC publik `get_village_catalog` tidak boleh mengembalikan `cost_price`. Semua mutasi stok dicatat via RPC ke `stock_movements`. Ekspor CSV & struk/laporan `@media print` diproses murni di browser tanpa library PDF/chart baru. |
| 7 | **Kepatuhan `AGENTS.md` (R1–R4)** | Berlaku penuh di seluruh UI baru | R1 zero fluff & istilah `KDKMP`/`Koperasi`/`Desa`/`Kelurahan` (0 `"BUMDes"`/`"Toko"` di teks UI); R2 `<Money>`/`<Num>`/`<DateText>` WIB; R3 mobile-first 360/768/1280 target sentuh `≥ 44 px`; R4 merah `#d7262f` + putih `#ffffff`, 0 gradient, 0 hex di luar `src/index.css`. |
| 8 | **Waktu potong stok order WA** | Potong di `processing` / `completed` (dengan flag `stock_deducted`) | Klik checkout WA awal (`pending`) tidak memotong stok. `transition_order_status` memotong stok (`sale_pos`) saat status masuk `'processing'` atau `'completed'` (jika `stock_deducted = false`), serta memulihkan (`sale_cancel`) saat masuk `'cancelled'`. |
| 9 | **Tanggal beli & PO langsung** | `purchase_date` dapat *backdate* + mode **Pembelian Langsung (Tunai)** | `StockCardSheet` khusus audit & koreksi non-pembelian. Pencatatan tanggal nota & harga beli (`unit_cost`) hanya melalui modul PO/Pembelian (`F2-05`), termasuk mode tunai 1-langkah (`received` + `paid`). |

---

## B. Pembagian Sesi & Dependensi

1. **Dependensi linear**: `F2-01` → `F2-02` → (`F2-03`, `F2-05`, `F2-06` dapat berurutan; `F2-04` butuh `F2-02` & `F2-03`) → `F2-07`.
2. **1 sesi = 1 vertical slice terverifikasi** (±5–9 file, lulus `build`, `lint`, `test`, audit R4, cek 360/768/1280).

| ID | Fokus | Bobot | Migrasi | Butuh |
|---|---|---|---|---|
| `F2-01` | Bug Fix & Stabilisasi Fase 1 | Sedang | `0012` | — |
| `F2-02` | Fondasi DB Operasional (Toko, Stok, HPP, Ledger) | Berat | `0013` | `F2-01` |
| `F2-03` | UI Kondisi Koperasi & Manajemen Stok Produk | Berat | — | `F2-02` |
| `F2-04` | POS Kasir Koperasi, Shift Kasir & Struk Thermal | Berat | `0014` | `F2-02`, `F2-03` |
| `F2-05` | Supplier & Purchase Order (PO / Terima Barang) | Berat | `0015` | `F2-02` |
| `F2-06` | Stock Opname | Sedang | `0016` | `F2-02` |
| `F2-07` | Laporan Terpadu, Ringkasan & QA Menyeluruh | Berat | `0017` | `F2-01`..`F2-06` |

---

## C. Prompt per Sesi

> Buka chat baru → salin 1 blok → kirim. Jangan muat `PROGRESS.md` Fase 1 kecuali diminta.

### F2-01 · Bug Fix & Stabilisasi Fase 1 · Sedang

````text
Sesi F2-01 · Bug Fix & Stabilisasi Fase 1.
Baca: PROGRESS_FASE2.md.

Perbaiki seluruh temuan bug Fase 1:
1. Paginasi UI (Pagination.jsx menerima prop currentPage, bukan page):
   - src/admin/AdminProductsPage.jsx (#L618-L624 & #L1011-L1017), src/admin/AdminCategoriesPage.jsx (#L516-L522), src/admin/AdminUnitsPage.jsx (#L398-L404): ganti `page={safePage}` menjadi `currentPage={safePage}`.
   - src/admin/AdminOrdersPage.jsx (#L880-L884): lengkapi prop `totalItems` dan `pageSize`.
2. Master Kategori Global (selaras migrasi 0009, village_id = NULL):
   - src/lib/api.js (`createAdminCategory` #L790-L795, `reorderAdminCategories` #L982-L990 & #L1034-L1041) dan src/lib/demoData.js: izinkan `villageId = null` untuk super_admin dan simpan kategori baru secara global; saat reorder hapus filter `.eq('village_id', vid)` dan lakukan update berdasarkan `id`.
3. Barcode hilang setelah edit produk:
   - src/lib/api.js (`updateAdminProduct` #L1636-L1640): tambahkan kolom `barcode` (dan relasi `villages` bila diperlukan `normalizeProductRow`) pada `.select(...)`.
4. Duplikasi order_logs saat checkout WA publik:
   - src/features/checkout/CheckoutSheet.jsx (#L211-L258) & src/lib/api.js (`createOrder` #L3043-L3058): pastikan 1 checkout WA publik hanya menulis 1 baris `order_logs` (hilangkan panggilan ganda).
5. Konsistensi AdminOrderFormPage & RLS orders:
   - src/admin/AdminOrderFormPage.jsx: ubah nilai opsi `'Ambil Sendiri'` (#L887-L888) menjadi `'Ambil di Koperasi'`; hitung `itemsCount` sebagai total qty unit (`sum(qty)`), dan jangan potong diam-diam `itemsCount` > 100 pada `orders` di `api.js` (#L3035).
   - Buat `supabase/migrations/0012_fix_orders_rls_and_locks.sql` (+ update `supabase/README.md`): perketat policy `orders_update_admin` dan `orders_delete_admin` hanya untuk `is_village_admin(village_id)` (Super Admin read-only di DB), serta tambah trigger `BEFORE UPDATE OR DELETE` yang menolak perubahan bila `OLD.status IN ('completed', 'cancelled')`.
6. Tambah unit/integration test regresi di `src/admin/admin.test.jsx` dan `src/features/checkout/checkout.test.jsx`.

Verifikasi: npm run build, npm run lint, npm run test, grep gradient R4 = 0, update PROGRESS_FASE2.md.
DoD: seluruh bug teratasi tanpa regresi pada test Fase 1.
````

### F2-02 · Fondasi DB Operasional (Toko, Stok, HPP, Ledger) · Berat

````text
Sesi F2-02 · Fondasi DB Operasional (Kondisi Koperasi, Stok Numerik, HPP, Buku Besar Stok).
Baca: PROGRESS_FASE2.md, PROMPTS_FASE2.md §A (keputusan #1, #2, #6).

Tugas:
1. Buat `supabase/migrations/0013_operational_inventory_foundation.sql` (+ update `supabase/README.md`):
   - Alter `public.villages`: `is_temp_closed BOOLEAN NOT NULL DEFAULT false`, `temp_close_note VARCHAR(120)`, `delivery_fee INTEGER NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0)`.
   - Alter `public.products`: `stock_qty INTEGER NOT NULL DEFAULT 0 CHECK (stock_qty >= 0)`, `min_stock INTEGER NOT NULL DEFAULT 5 CHECK (min_stock >= 0)`, `cost_price INTEGER NOT NULL DEFAULT 0 CHECK (cost_price >= 0)`, `track_stock BOOLEAN NOT NULL DEFAULT true`.
     *Backfill aman*: produk eksisting yang sudah `stock_status = 'ready'` atau `'pre-order'` diberi `track_stock = false` agar katalog live tidak tiba-tiba berubah `'habis'` sebelum admin mengaktifkan kontrol stok / mengisi stok awal.
   - Trigger `trg_products_sync_stock_status`: jika `track_stock = true` dan `stock_status <> 'pre-order'`, `stock_qty <= 0` otomatis set `stock_status = 'habis'`, dan `stock_qty > 0` dari `'habis'` kembali ke `'ready'`.
   - Tabel `public.stock_movements`: `id UUID PK`, `village_id UUID NOT NULL`, `product_id UUID NOT NULL`, `movement_type VARCHAR(30) CHECK IN ('sale_pos','sale_cancel','po_receive','po_return','opname','manual_adjust')`, `qty_before INTEGER NOT NULL`, `qty_delta INTEGER NOT NULL`, `qty_after INTEGER NOT NULL`, `unit_cost INTEGER NOT NULL DEFAULT 0`, `ref_table VARCHAR(30)`, `ref_id UUID`, `note TEXT`, `created_by UUID`, `created_at TIMESTAMPTZ NOT NULL DEFAULT now()`. Index `(village_id, product_id, created_at DESC)`.
   - RLS `stock_movements`: `SELECT` hanya `is_village_admin(village_id) OR is_super_admin()`. Tanpa policy `INSERT/UPDATE/DELETE` langsung bagi klien.
   - Update `get_village_catalog` & `v_village_directory`: tambah `is_temp_closed`, `temp_close_note`, `delivery_fee` pada data koperasi, serta `stock_qty`, `track_stock` pada produk publik. DILARANG mengekspos `cost_price`.
   - RPC `adjust_product_stock(p_product_id UUID, p_new_qty INTEGER, p_note TEXT)` (hanya `is_village_admin`, mengunci baris `FOR UPDATE`, update `stock_qty`, dan insert `stock_movements` tipe `'manual_adjust'`) + `get_product_stock_movements(p_product_id UUID, p_limit INTEGER)`.
2. Buat `src/lib/inventory.js`: helper murni `computeDeliveryFee`, `computeMarginPercent`, `computeMovingAverageCost`, `isLowStock`, `getAvailableStockLimit`.
3. Update `src/lib/demoData.js` dan `src/lib/api.js` (field baru + fungsi `adjustProductStock`, `getProductStockMovements`).
4. Buat `src/lib/inventory.test.js` dan perbarui test di `src/lib/dataLayer.test.js`.

Verifikasi: npm run build, npm run lint, npm run test, update PROGRESS_FASE2.md.
DoD: SQL idempoten tanpa regresi katalog publik, helper & test lulus.
````

### F2-03 · UI Kondisi Koperasi & Manajemen Stok Produk · Berat

````text
Sesi F2-03 · Kondisi Koperasi & Manajemen Stok Produk di UI.
Baca: PROGRESS_FASE2.md, PROMPTS_FASE2.md §A (#1, #6, #7).

Tugas:
1. Jam operasional & tutup sementara:
   - `src/lib/storeHours.js`: perluas `getStoreStatus(opening, closing, now, { isTempClosed, tempCloseNote })` → saat `isTempClosed = true`, kembalikan `isOpen: false`, `label: 'Tutup Sementara'`, `tempCloseNote`.
   - `src/admin/AdminSettingsPage.jsx`: tambah saklar "Tutup Sementara", input catatan singkat (maks 120 char), dan input "Tarif Ongkir Dasar" (`delivery_fee`, integer Rp).
   - `src/features/catalog/StoreHeader.jsx`: tampilkan catatan tutup sementara ringkas (1 baris, sesuai R1) dan info tarif ongkir.
2. Ongkir otomatis & validasi stok publik:
   - `src/features/checkout/checkoutUtils.js` (`computeOrderPricing`): gratis ongkir jika `'Ambil di Koperasi'` atau `(free_delivery_min > 0 && itemsTotal >= free_delivery_min)`, selain itu tambah `delivery_fee`.
   - `src/features/cart/CartContext.jsx` & `src/features/checkout/CheckoutSheet.jsx`: batasi penambahan qty keranjang agar tidak melebihi `stock_qty` ketika `track_stock = true && stock_status <> 'pre-order'` (Opsi A), tampilkan baris Ongkir & Total Akhir `<Money>`, tampilkan notifikasi 1 baris bila koperasi sedang Tutup Sementara.
   - `src/lib/whatsapp.js` (`buildOrderMessage`): sertakan baris Ongkir & Total Akhir di struk WA bila ada ongkir.
3. Stok, HPP & Kartu Stok Produk Admin:
   - `src/admin/ProductFormSheet.jsx`: tambah toggle "Pantau Jumlah Stok (`track_stock`)", input `stock_qty`, `min_stock`, dan `cost_price` (Harga Beli / HPP) + pratinjau margin laba (`<Money>` & `<Num>`).
   - `src/admin/AdminProductsPage.jsx` & buat `src/admin/StockCardSheet.jsx`: tambah filter **"Stok Menipis"** (`track_stock && stock_qty <= min_stock`), tampilkan badge qty stok `<Num>` pada kartu mobile & tabel desktop, dan drawer **Kartu Stok** (riwayat `stock_movements` + tombol koreksi stok cepat via `adjustProductStock`).
4. Tambah unit test di `storeHours.test.js`, `checkout.test.jsx`, `whatsapp.test.js`, dan `admin.test.jsx`.

Verifikasi: npm run build, npm run lint, npm run test, audit R1–R4 (0 gradient, 0 kata "Toko"/"BUMDes" di UI), cek viewport 360/768/1280, update PROGRESS_FASE2.md.
DoD: tutup darurat, ongkir checkout, validasi stok publik, dan Kartu Stok admin berfungsi penuh.
````

### F2-04 · POS Kasir Koperasi, Shift Kasir & Struk Thermal · Berat

````text
Sesi F2-04 · POS Kasir Koperasi, Shift Kasir & Struk Thermal.
Baca: PROGRESS_FASE2.md, PROMPTS_FASE2.md §A (#1, #3, #4, #6, #7).

Tugas:
1. Buat `supabase/migrations/0014_pos_shifts_and_atomic_orders.sql` (+ update `supabase/README.md`):
   - Tabel `public.cash_shifts` (`id`, `village_id`, `opened_by`, `opened_at`, `opening_cash`, `closed_by`, `closed_at`, `expected_cash`, `actual_cash`, `diff_cash`, `status IN ('open','closed')`, `note`) dan `public.cash_drawer_logs` (`id`, `shift_id`, `village_id`, `type IN ('in','out')`, `amount > 0`, `category`, `note`, `created_by`, `created_at`). RLS: `is_village_admin(village_id)` baca/tulis; `is_super_admin()` baca-saja.
   - Alter `public.orders`: `channel VARCHAR(20) NOT NULL DEFAULT 'catalog_wa' CHECK (channel IN ('catalog_wa','pos'))`, `shift_id UUID NULL REFERENCES cash_shifts(id)`, `subtotal INTEGER NOT NULL DEFAULT 0`, `discount_amount INTEGER NOT NULL DEFAULT 0 CHECK (discount_amount >= 0)`, `delivery_fee INTEGER NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0)`, `cash_tendered INTEGER NULL CHECK (cash_tendered IS NULL OR cash_tendered >= 0)`, `change_amount INTEGER NOT NULL DEFAULT 0 CHECK (change_amount >= 0)`, `payment_status VARCHAR(20) NOT NULL DEFAULT 'unpaid' CHECK (payment_status IN ('unpaid','paid'))`, `cost_total INTEGER NOT NULL DEFAULT 0 CHECK (cost_total >= 0)`, `stock_deducted BOOLEAN NOT NULL DEFAULT false`.
   - RPC atomik:
     * `create_pos_order(p_village_id, p_items, p_discount_amount, p_delivery_fee, p_customer, p_payment_method, p_cash_tendered, p_status, p_note)`: hanya `is_village_admin`; otomatis kaitkan ke shift `'open'` jika ada (Opsi A opsional); validasi stok (`track_stock && stock_status <> 'pre-order'` → tolak jika `stock_qty < qty`); kunci `FOR UPDATE`, potong stok & catat `stock_movements` (`sale_pos`) + set `stock_deducted = true`, simpan snapshot `cost_price` di item & `cost_total`.
     * `transition_order_status(p_order_id, p_next_status)`: potong stok (`sale_pos`) & set `stock_deducted = true` saat order masuk `'processing'` atau `'completed'` dan `stock_deducted = false` (order `'pending'` dari WA belum memotong stok); pulihkan stok + catat `sale_cancel` & set `stock_deducted = false` bila `p_next_status = 'cancelled'` dan `stock_deducted = true`; kunci status terminal.
     * `open_cash_shift`, `close_cash_shift`, `add_cash_drawer_log`.
2. Update `src/lib/api.js` & `src/lib/demoData.js`.
3. Update `src/admin/AdminLayout.jsx` & `src/admin/AdminApp.jsx`:
   - Tambah route `/admin/pos` (`VillageAdminGuard`).
   - Tata ulang mobile bottom nav (maks 5 item termasuk drawer **"Lainnya"** untuk akses `Pembelian (PO)`, `Stock Opname`, `Laporan`, `Kategori`, `Pengaturan` dengan target sentuh ≥ 44 px) sambil menampilkan semua menu di sidebar `lg:`.
4. Buat UI POS (`src/admin/AdminPosPage.jsx`, `src/admin/PosReceiptModal.jsx`, `src/admin/CashShiftSheet.jsx`) dan selaraskan `AdminOrdersPage.jsx` & `AdminOrderFormPage.jsx` agar perubahan status memanggil `transition_order_status`:
   - Kasir `/admin/pos`: auto-focus input cari/barcode USB (`Enter` tambah langsung), tombol kamera `BarcodeScannerModal`, daftar cepat produk unggulan, keranjang POS dengan diskon per item & diskon nota, simpan sementara *Hold Order* di `localStorage`, metode bayar `Tunai` (tombol nominal cepat + kembalian `<Money>`) dan `Transfer / QRIS`.
   - `PosReceiptModal.jsx`: struk `58mm`/`80mm` siap cetak `@media print` CSS murni + tombol kirim ringkasan struk ke WA pelanggan.
   - `CashShiftSheet.jsx`: buka shift (modal awal), catat kas masuk/keluar laci, tutup shift (hitung selisih sistem vs fisik).
5. Tambah unit test di `src/admin/admin.test.jsx`.

Verifikasi: npm run build, npm run lint, npm run test, audit R1–R4 = 0 temuan, cek 360/768/1280, update PROGRESS_FASE2.md.
DoD: POS potong stok atomik, tolak stok kurang, kembalian akurat, cetak struk & shift opsional jalan.
````

### F2-05 · Supplier & Purchase Order (PO / Terima Barang) · Berat

````text
Sesi F2-05 · Supplier & Purchase Order (PO) + Moving Average HPP.
Baca: PROGRESS_FASE2.md, PROMPTS_FASE2.md §A (#2, #6, #7).

Tugas:
1. Buat `supabase/migrations/0015_suppliers_and_purchase_orders.sql` (+ update `supabase/README.md`):
   - Tabel `public.suppliers` (`id`, `village_id`, `name`, `phone`, `address`, `payment_term_days`, `note`, `is_active`, `created_at`, `updated_at`).
   - Tabel `public.purchase_orders` (`id`, `po_number UNIQUE`, `village_id`, `supplier_id` nullable untuk pembelian tunai langsung, `purchase_date DATE NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Jakarta')::date`, `status CHECK IN ('draft','ordered','partial','received','cancelled')`, `payment_status CHECK IN ('unpaid','partial','paid')`, `due_date`, `total_amount`, `paid_amount`, `note`, `created_by`, `ordered_at`, `received_at`, `created_at`, `updated_at`) & `public.purchase_order_items` (`id`, `po_id`, `product_id`, `qty_ordered > 0`, `qty_received >= 0`, `unit_cost >= 0`, `subtotal`).
   - RLS: `is_village_admin(village_id)` baca/tulis miliknya; `is_super_admin()` baca-saja.
   - RPC atomik:
     * `receive_purchase_order(p_po_id UUID, p_items JSONB, p_purchase_date DATE, p_note TEXT)`: validasi tidak over-receive (`qty_received + qty_now <= qty_ordered`); dukung `p_purchase_date` (dapat *backdate*); tambah `products.stock_qty`; update `products.cost_price` memakai **Moving Average** (`ROUND(((old_qty * old_cost) + (qty_now * unit_cost)) / NULLIF(old_qty + qty_now, 0))::INTEGER`, bila `old_qty <= 0` langsung `unit_cost`); catat `stock_movements` (`po_receive`); update status PO (`partial`/`received`).
     * `create_direct_purchase(p_village_id, p_supplier_id, p_purchase_date, p_items, p_note)` (atau opsi mode langsung pada create + receive): mode **Pembelian Langsung (Tunai)** 1-langkah yang membuat PO berstatus `received` + `paid`, memutakhirkan stok + HPP Moving Average + `po_receive`.
     * `return_purchase_order_items(p_po_id UUID, p_items JSONB, p_reason TEXT)`: potong `stock_qty` & kurangi tagihan, catat `stock_movements` (`po_return`).
     * `record_po_payment(p_po_id UUID, p_amount INTEGER, p_note TEXT)`: update `paid_amount` & `payment_status`.
2. Update `src/lib/api.js` & `src/lib/demoData.js`.
3. Buat halaman & komponen (`/admin/pembelian`, `/admin/pembelian/tambah`, `/admin/pembelian/:poId`):
   - `src/admin/AdminPurchaseOrdersPage.jsx` (tab status PO, filter supplier, badge jatuh tempo hutang, Super Admin read-only).
   - `src/admin/PurchaseOrderFormPage.jsx` (toggle mode **PO Bertahap** vs **Pembelian Langsung (Tunai)**, input `Tanggal Nota / Pembelian`, pilih/tambah supplier cepat, cari/scan produk, qty & harga beli satuan, simpan Draft / Pesan + kirim WA ke supplier / langsung Terima & Lunas).
   - `src/admin/PoReceiveSheet.jsx` (terima barang bertahap/penuh beserta tanggal terima/nota, pelunasan hutang, dan form retur supplier) + `src/admin/SuppliersSheet.jsx` (CRUD supplier).
4. Update rute di `AdminApp.jsx` & menu di `AdminLayout.jsx`, serta tambah tombol pintas `Catat Pembelian` di `StockCardSheet.jsx` / `AdminProductsPage.jsx`.
5. Tambah test di `src/lib/inventory.test.js` dan `src/admin/admin.test.jsx`.

Verifikasi: npm run build, npm run lint, npm run test, audit R1–R4 = 0 temuan, cek 360/768/1280, update PROGRESS_FASE2.md.
DoD: terima PO parsial/penuh menaikkan stock_qty, menghitung moving average HPP akurat, dan hutang tercatat.
````

### F2-06 · Stock Opname · Sedang

````text
Sesi F2-06 · Stock Opname.
Baca: PROGRESS_FASE2.md, PROMPTS_FASE2.md §A (#6, #7).

Tugas:
1. Buat `supabase/migrations/0016_stock_opname.sql` (+ update `supabase/README.md`):
   - Tabel `public.stock_opnames` (`id`, `opname_number UNIQUE`, `village_id`, `scope_type CHECK IN ('all','category','low_stock','selected')`, `category_id NULL`, `status CHECK IN ('draft','finalized','cancelled')`, `total_items`, `total_diff_qty`, `total_diff_value`, `note`, `created_by`, `finalized_by`, `finalized_at`, `created_at`, `updated_at`) & `public.stock_opname_items` (`id`, `opname_id`, `product_id`, `system_qty`, `physical_qty`, `diff_qty`, `unit_cost`, `diff_value`, `reason CHECK IN ('none','rusak','kedaluwarsa','susut','hilang','salah_input','lainnya')`, `note`).
   - RLS: `is_village_admin(village_id)` kelola sesi `'draft'` (sesi `'finalized'` terkunci permanen via RLS/trigger); `is_super_admin()` baca-saja.
   - RPC atomik `create_stock_opname_session(p_village_id, p_scope_type, p_category_id, p_product_ids, p_note)`, `save_opname_counts(p_opname_id, p_items)`, dan `finalize_stock_opname(p_opname_id)`: menyesuaikan `products.stock_qty = physical_qty`, mencatat `stock_movements` tipe `'opname'`, dan mengunci status `'finalized'`.
2. Update `src/lib/api.js` & `src/lib/demoData.js`.
3. Buat halaman `/admin/stock-opname` (`src/admin/AdminStockOpnamePage.jsx`) & `/admin/stock-opname/:opnameId` (`src/admin/StockOpnameWorkPage.jsx`), daftarkan rute di `AdminApp.jsx`, menu di `AdminLayout.jsx`, serta tombol pintas `Stock Opname` di header `AdminProductsPage.jsx`:
   - Buat sesi opname berdasarkan cakupan (`Semua Produk`, `Per Kategori`, `Stok Menipis`, `Pilih Manual`).
   - Layar hitung fisik mobile-first (360 px): scan barcode / cari produk langsung sorot item, input qty fisik cepat, indikator selisih (`+` `ok` / `-` `primary`) dan nilai selisih `<Money>`, wajib pilih alasan jika `diff_qty !== 0`, dan konfirmasi **Selesaikan Opname**.
4. Tambah unit test di `src/admin/admin.test.jsx`.

Verifikasi: npm run build, npm run lint, npm run test, audit R1–R4 = 0 temuan, cek 360/768/1280, update PROGRESS_FASE2.md.
DoD: opname menghitung selisih akurat, mengunci sesi finalized, dan memutakhirkan stok + kartu stok.
````

### F2-07 · Laporan Terpadu, Pembaruan Ringkasan & QA Menyeluruh · Berat

````text
Sesi F2-07 · Laporan Terpadu, Pembaruan Ringkasan & QA Menyeluruh.
Baca: PROGRESS_FASE2.md, PROMPTS_FASE2.md §A (#6, #7).

Tugas:
1. Buat `supabase/migrations/0017_operational_reports_rpc.sql` (+ update `supabase/README.md`):
   - RPC `get_operational_report(p_village UUID, p_from DATE, p_to DATE, p_section TEXT)` (hanya `authenticated`, cek `is_village_admin(p_village)` atau `is_super_admin()`; `p_village IS NULL` hanya boleh untuk `super_admin` guna rekap per KDKMP & per Kecamatan):
     * `sales`: penjualan riil berbasis `orders.status = 'completed'` (omzet bersih, ongkir, diskon, jumlah nota, rata-rata, breakdown channel `pos` vs `catalog_wa`, metode bayar & kirim, grafik harian `Asia/Jakarta`).
     * `profit`: omzet produk (`total - delivery_fee`), total HPP (`cost_total`), laba kotor, margin `%`, Top 10 produk terlaris & daftar *slow-moving* (0 penjualan pada rentang tanggal).
     * `inventory`: total SKU, total unit fisik, valuasi persediaan (`SUM(stock_qty * cost_price)`), stok menipis (`track_stock && stock_qty <= min_stock`), ringkasan mutasi `stock_movements`.
     * `purchasing`: total belanja PO diterima, rekap per supplier, daftar hutang PO belum lunas & jatuh tempo.
     * `opname_and_shifts`: rekap susut/surplus stock opname `'finalized'` & selisih tutup shift kasir.
2. Buat `src/lib/exportCsv.js` (+ `src/lib/exportCsv.test.js`): ekspor CSV UTF-8 BOM murni browser tanpa library eksternal.
3. Update `src/lib/api.js` & `src/lib/demoData.js` untuk `getOperationalReport`.
4. Buat `src/admin/AdminReportsPage.jsx` (`/admin/laporan`, daftarkan di `AdminApp.jsx` & `AdminLayout.jsx` untuk Manager & Super Admin read-only):
   - Tab `Penjualan`, `Laba Kotor`, `Persediaan`, `Pembelian`, `Opname & Kasir`, preset rentang tanggal + custom, filter KDKMP untuk Super Admin, tombol **Unduh CSV** dan **Cetak Laporan (`@media print`)**.
5. Update `src/admin/AdminSummaryPage.jsx`: pisahkan jelas metrik **Statistik Checkout WA** (`order_logs`) vs **Penjualan Selesai** (`orders`) + kartu ringkasan **Stok Menipis** dengan link ke `/admin/laporan`.
6. QA Menyeluruh Fase 2:
   - Jalankan audit E3 (`R1`–`R4`: 0 gradient, 0 hex di luar `src/index.css`, 0 `"Toko"`/`"BUMDes"` di teks UI, `<Money>`/`<Num>`/`<DateText>` di semua angka).
   - Verifikasi viewport `360/768/1024/1280` di semua halaman `/admin` dan ukuran bundle `dist/` (chunk awal publik tetap ≤ 200 KB gzip).
   - Jalankan `npm run build`, `npm run lint`, `npm run test`.

Verifikasi & DoD: semua laporan akurat berbasis RPC agregasi, CSV & print berfungsi, QA E3 = 0 temuan, PROGRESS_FASE2.md diperbarui ke DONE.
````

---

## D. Template Pendukung Fase 2

### F2-E1 · Lanjutan Sesi

````text
Lanjutkan sesi {F2-XX}.
Baca: PROGRESS_FASE2.md bagian {F2-XX} (checklist & handoff terakhir), PROMPTS_FASE2.md §C prompt {F2-XX}.
Kerjakan hanya item {F2-XX} yang belum tercentang.
````

### F2-E2 · Perbaikan Bug Fase 2

````text
Perbaikan bug Fase 2.
Gejala: {singkat}. Route: {route}. Viewport: {360/768/1280}. Reproduksi: {1..n}.
Baca: PROGRESS_FASE2.md, {file terkait}.
Perbaiki akar masalah secara minimal, tambah test regresi. Catat di Log Bug PROGRESS_FASE2.md.
````

### F2-E3 · Audit R1–R4

````text
Audit kepatuhan AGENTS.md §2 di src/:
- R4 gradient: Get-ChildItem src -Recurse -Include *.jsx,*.js,*.css | Select-String -Pattern 'gradient|bg-linear|bg-radial|bg-conic|\bfrom-\w|\bvia-\w'
- R4 hex literal: Get-ChildItem src -Recurse -Include *.jsx,*.js | Select-String -Pattern '#[0-9a-fA-F]{3,6}\b'
- R2 formatter langsung: Get-ChildItem src -Recurse -Include *.jsx | Select-String -Pattern 'formatRupiah\(|formatDate\(|formatPercent\(|toLocaleString'
- R1 teks terlarang ("BUMDes"/"Toko") & sub-teks fluff.
- R3 base mobile-first & viewport 360/768/1280.
````
