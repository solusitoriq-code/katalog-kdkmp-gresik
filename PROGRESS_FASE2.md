# PROGRESS FASE 2: Operasional KDKMP Gresik

Aturan: [AGENTS.md](AGENTS.md) · Prompt Fase 2: [PROMPTS_FASE2.md](PROMPTS_FASE2.md) · Histori Fase 1: [PROGRESS.md](PROGRESS.md)

Status: `TODO` · `WIP` · `DONE` · `BLOCKED` · `SKIP`

## Keputusan Desain Terkunci (`PROMPTS_FASE2.md §A`)

- **Stok saat jual**: Blokir jika `stock_qty < qty` (kecuali `track_stock = false` atau `stock_status = 'pre-order'`).
- **HPP PO**: Moving Average saat terima barang PO.
- **Shift kasir**: Opsional (transaksi POS tetap jalan tanpa wajib buka shift; tertaut otomatis bila ada shift `'open'`).
- **Harga & bayar POS**: 1 harga jual + diskon per item/nota, pembayaran `Tunai` dan `Transfer / QRIS`.

## Ringkasan Sesi Fase 2

| ID | Fokus | Bobot | Migrasi | Status | Tanggal selesai |
|---|---|---|---|---|---|
| `F2-01` | Bug Fix & Stabilisasi Fase 1 | Sedang | `0012` | DONE | 2026-11-15 |
| `F2-02` | Fondasi DB Operasional (Toko, Stok, HPP, Ledger) | Berat | `0013` | DONE | 2026-11-15 |
| `F2-03` | UI Kondisi Koperasi & Manajemen Stok Produk | Berat | — | DONE | 2026-11-15 |
| `F2-04` | POS Kasir Koperasi, Shift Kasir & Struk Thermal | Berat | `0014` | DONE | 2026-11-15 |
| `F2-05` | Supplier & Purchase Order (PO / Terima Barang) | Berat | `0015` | DONE | 2026-11-15 |
| `F2-06` | Stock Opname | Sedang | `0016` | DONE | 2026-11-15 |
| `F2-07` | Laporan Terpadu, Ringkasan & QA Menyeluruh | Berat | `0017` | DONE | 2026-11-15 |

## Gerbang Aturan Fase 2 (cek di setiap sesi)

- [x] R1 Zero fluff: tanpa sapaan/tagline/kutipan/sub-teks di bawah judul; istilah "KDKMP"/"Koperasi" (0 kata "BUMDes"/"Toko" pada teks UI).
- [x] R2 Plus Jakarta Sans + `tabular-nums` di semua angka via `<Money>`/`<Num>`/`<DateText>`.
- [x] R3 Dicek di 360 / 768 / 1280 px, target sentuh mobile ≥ 44 px.
- [x] R4 Grep gradient = 0, hanya primary `#d7262f` & background `#ffffff`, hex hanya di `src/index.css`.
- [x] Keamanan & Free Tier: `cost_price` tidak bocor ke publik, mutasi stok via RPC atomik, ekspor/print client-side.

---

## Checklist per Sesi

### F2-01 · Bug Fix & Stabilisasi Fase 1
- [x] Perbaiki prop `currentPage` di `AdminProductsPage`, `AdminCategoriesPage`, `AdminUnitsPage`, serta `totalItems`/`pageSize` di `AdminOrdersPage`
- [x] Dukung `villageId = null` (Master Kategori Global `0009`) di `createAdminCategory` & `reorderAdminCategories` (`api.js` & `demoData.js`)
- [x] Sertakan `barcode` pada `.select(...)` di `updateAdminProduct` (`api.js`)
- [x] Hilangkan duplikasi insert `order_logs` saat checkout WA publik (`CheckoutSheet.jsx` / `api.js`)
- [x] Selaraskan `AdminOrderFormPage.jsx` (`'Ambil di Koperasi'`, `itemsCount` = total qty unit, hapus clamp 100 pada `orders`)
- [x] Migrasi `0012_fix_orders_rls_and_locks.sql` (+ `supabase/README.md`): RLS write `orders` hanya `village_admin` + trigger kunci status terminal
- [x] Tambah unit test regresi di `admin.test.jsx` & `checkout.test.jsx`
- [x] `build`, `lint`, `test`, audit R4 lulus

### F2-02 · Fondasi DB Operasional
- [x] Migrasi `0013_operational_inventory_foundation.sql` (+ `supabase/README.md`)
- [x] Kolom baru `villages` (`is_temp_closed`, `temp_close_note`, `delivery_fee`) & `products` (`stock_qty`, `min_stock`, `cost_price`, `track_stock`) + backfill aman
- [x] Trigger sinkronisasi `stock_status` & tabel `stock_movements` + RLS read-only admin
- [x] Update `get_village_catalog` (tanpa `cost_price`) + RPC `adjust_product_stock` & `get_product_stock_movements`
- [x] `src/lib/inventory.js` + `inventory.test.js` + update `api.js` & `demoData.js`
- [x] `build`, `lint`, `test` lulus

### F2-03 · UI Kondisi Koperasi & Manajemen Stok
- [x] `storeHours.js`: dukung tutup sementara + unit test
- [x] `AdminSettingsPage.jsx` & `StoreHeader.jsx`: kontrol Tutup Sementara & Tarif Ongkir Dasar
- [x] `checkoutUtils.js`, `CartContext.jsx`, `CheckoutSheet.jsx`, `whatsapp.js`: ongkir otomatis & batas qty sesuai `stock_qty`
- [x] `ProductFormSheet.jsx`, `AdminProductsPage.jsx`, `StockCardSheet.jsx`: input HPP, stok, min_stock, filter stok menipis, & Kartu Stok
- [x] `build`, `lint`, `test`, audit R1–R4, cek 360/768/1280 lulus

### F2-04 · POS Kasir, Shift & Struk Thermal
- [x] Migrasi `0014_pos_shifts_and_atomic_orders.sql` (`cash_shifts`, `cash_drawer_logs`, kolom POS + `stock_deducted` di `orders`, RPC `create_pos_order`, `transition_order_status` mulai `'processing'`/`'completed'`, RPC shift)
- [x] `AdminLayout.jsx` & `AdminApp.jsx`: `/admin/pos` + mobile bottom nav `Lainnya` (≥ 44 px)
- [x] `AdminPosPage.jsx`, `PosReceiptModal.jsx`, `CashShiftSheet.jsx`, update `AdminOrdersPage.jsx` & `AdminOrderFormPage.jsx`
- [x] Update `api.js`, `demoData.js`, & unit test di `admin.test.jsx`
- [x] `build`, `lint`, `test`, audit R1–R4, cek kelas responsif 360/768/1280 lulus (visual browser live tidak tersedia di CLI)

### F2-05 · Supplier & Purchase Order
- [x] Migrasi `0015_suppliers_and_purchase_orders.sql` (`suppliers`, `purchase_orders` dengan `purchase_date`, `purchase_order_items`, RPC terima barang + pembelian langsung tunai + moving average HPP, retur, & bayar)
- [x] `AdminPurchaseOrdersPage.jsx`, `PurchaseOrderFormPage.jsx` (PO Bertahap & Pembelian Langsung + Tanggal Nota), `PoReceiveSheet.jsx`, `SuppliersSheet.jsx`
- [x] Daftarkan rute `/admin/pembelian/*` di `AdminApp.jsx` & `AdminLayout.jsx` + pintasan `Catat Pembelian` di `StockCardSheet.jsx` / `AdminProductsPage.jsx`
- [x] Update `api.js`, `demoData.js`, & unit test di `inventory.test.js` & `admin.test.jsx`
- [x] `build`, `lint`, `test`, audit R1–R4 lulus; cek kelas responsif 360/768/1280 & SSR lulus (live DB/browser belum tersedia di CLI)

### F2-06 · Stock Opname
- [x] Migrasi `0016_stock_opname.sql` (`stock_opnames`, `stock_opname_items`, RPC buat/simpan/finalisasi & kunci permanen)
- [x] `AdminStockOpnamePage.jsx` & `StockOpnameWorkPage.jsx` (`/admin/stock-opname/*`)
- [x] Daftarkan rute & menu + pintasan `Stock Opname` di `AdminProductsPage.jsx`, update `api.js`, `demoData.js`, & unit test di `admin.test.jsx`
- [x] `build`, `lint`, `test`, audit R1–R4, cek 360/768/1280 lulus

### F2-07 · Laporan Terpadu & QA Menyeluruh
- [x] Migrasi `0017_operational_reports_rpc.sql` (RPC agregasi `get_operational_report`)
- [x] `src/lib/exportCsv.js` (+ `exportCsv.test.js`) & `src/admin/AdminReportsPage.jsx` (`/admin/laporan`)
- [x] Update `AdminSummaryPage.jsx` (pisahkan Checkout WA vs Penjualan Selesai + Stok Menipis)
- [x] QA E3 = 0 temuan, budget bundle publik ≤ 200 KB gzip, cek 360/768/1024/1280, `build`, `lint`, `test` lulus

---

## Log Handoff

> Catat setiap sesi selesai dengan format ringkas (maks. ~15 baris/sesi) agar konteks chat berikutnya tetap hemat.

### Persiapan Fase 2 · 2026-11-15
- Dokumen perencanaan Fase 2 disepakati: `PROMPTS_FASE2.md` dan `PROGRESS_FASE2.md` dibuat terpisah dari histori Fase 1.
- Baseline sebelum `F2-01`: `npm run test` lulus 13 file / 120 test. Siap memulai `F2-01` di chat baru.

### F2-01 · 2026-11-15
- Prop `Pagination` diperbaiki ke `currentPage={safePage}` di `AdminProductsPage` (normal + quick price), `AdminCategoriesPage`, `AdminUnitsPage`, dan ditambah `totalItems`/`pageSize` di `AdminOrdersPage`.
- Master Kategori Global (`village_id = NULL` selaras migrasi `0009`): `createAdminCategory`, `updateAdminCategory`, `reorderAdminCategories`, `moveAdminCategory`, `deleteAdminCategory` di `api.js`, `demoData.js`, & `AdminCategoriesPage.jsx` kini mendukung `villageId = null` untuk Super Admin dan reorder berdasar `id` tanpa filter `.eq('village_id', vid)`.
- `updateAdminProduct` di `api.js` menyertakan `barcode` dan `villages(id, name, business_name)` pada `.select(...)` agar field `barcode` tidak hilang pasca-edit.
- Checkout WA (`checkoutSubmit.js` / `CheckoutSheet.jsx` & `createOrder` di `api.js`): panggilan ganda `recordOrderLog` dihapus dari `createOrder`; `orderlog-demo-*` dipisahkan dari seed backfill demo agar 1 checkout publik menulis 1 baris `order_logs` + 1 baris `orders`.
- `AdminOrderFormPage.jsx` memakai nilai `'Ambil di Koperasi'` + `computeOrderItemsCount` (`sum(qty)` di `adminOrderUtils.js`), clamp 100 dihapus dari `createOrder`/`createDemoOrder` untuk `orders`, serta `0012_fix_orders_rls_and_locks.sql` (+ paritas di `demoData.js` & `supabase/README.md`) membatasi mutasi `orders` ke `is_village_admin(village_id)` dan mengunci status `completed`/`cancelled`.

### F2-02 · 2026-11-15
- `supabase/migrations/0013_operational_inventory_foundation.sql` (+ `supabase/README.md`): tambah kolom `villages` (`is_temp_closed`, `temp_close_note`, `delivery_fee`) dan `products` (`stock_qty`, `min_stock`, `cost_price`, `track_stock`) dengan backfill aman `track_stock = false` untuk produk eksisting `'ready'`/`'pre-order'`.
- Trigger `trg_products_sync_stock_status` menyinkronkan `stock_status` (`'ready'`/`'habis'`) untuk produk `track_stock = true` selain `'pre-order'`. Tabel buku besar `stock_movements` + index `(village_id, product_id, created_at DESC)` dibuat dengan RLS `SELECT` terbatas (`is_village_admin(village_id) OR is_super_admin()`) tanpa policy write klien.
- `v_village_directory` & `get_village_catalog` menampilkan `is_temp_closed`, `temp_close_note`, `delivery_fee` (koperasi) serta `stock_qty`, `track_stock` (produk) tanpa mengekspos `cost_price`; RPC `adjust_product_stock` (`FOR UPDATE` + `manual_adjust`) & `get_product_stock_movements` ditambahkan.
- `src/lib/inventory.js` menambahkan `computeDeliveryFee`, `computeMarginPercent`, `computeMovingAverageCost`, `isLowStock`, `getAvailableStockLimit`.
- `src/lib/demoData.js` & `src/lib/api.js` mendukung kolom baru, `adjustProductStock`, `getProductStockMovements`, dan proyeksi katalog publik bebas `cost_price`; `src/lib/inventory.test.js` (18 test) & `src/lib/dataLayer.test.js` (7 test) ditambahkan; `build`, `lint`, `test` (14 file / 146 test), dan cek R4 lulus (migrasi SQL baru diverifikasi statis, belum dijalankan ke instance Supabase live).

### F2-03 · 2026-11-15
- `src/lib/storeHours.js`, `src/admin/AdminSettingsPage.jsx`, `src/features/catalog/StoreHeader.jsx`, & `src/features/directory/VillageCard.jsx`: mendukung `is_temp_closed` (`Tutup Sementara`), catatan tutup sementara (`temp_close_note` maks 120 karakter, 1 baris di header), dan tarif ongkir dasar (`delivery_fee`).
- `src/features/checkout/checkoutUtils.js` (`computeOrderPricing`), `src/features/checkout/CheckoutSheet.jsx`, `src/features/checkout/checkoutSubmit.js`, & `src/lib/whatsapp.js` (`buildOrderMessage`): ongkir otomatis (`Ambil di Koperasi` atau `itemsTotal >= free_delivery_min` -> gratis), rincian Subtotal/Ongkir/Total Akhir `<Money>` di ringkasan & struk WA, serta notifikasi 1 baris Tutup Sementara saat checkout.
- `src/features/cart/cartUtils.js`, `src/features/cart/QtyStepper.jsx`, `src/features/cart/CartContext.jsx`, `src/features/cart/CartContent.jsx`, & `src/features/catalog/ProductCard.jsx`: batas penambahan qty keranjang & revalidasi sesuai `stock_qty` ketika `track_stock = true && stock_status <> 'pre-order'` (Keputusan #1 Opsi A).
- `src/admin/ProductFormSheet.jsx`, `src/admin/AdminProductsPage.jsx`, & `src/admin/StockCardSheet.jsx`: input `cost_price` (HPP) + pratinjau Margin Laba (`<Money>` & `<Num>`), saklar `track_stock`, `stock_qty`, `min_stock`, filter **Stok Menipis**, badge qty `<Num>`, serta drawer **Kartu Stok** (riwayat `stock_movements` & koreksi non-pembelian via `adjustProductStock`).
- Penyelarasan lanjutan `F2-04`–`F2-06` di `PROMPTS_FASE2.md`: order WA memotong stok sejak `processing`/`completed` (`stock_deducted`); `F2-05` ditambah `purchase_date` + mode Pembelian Langsung (Tunai) + pintasan dari Kartu Stok/Produk; `F2-06` ditambah pintasan `Stock Opname` di `/admin/produk`.
- Unit test ditambahkan pada `storeHours.test.js`, `whatsapp.test.js`, `checkout.test.jsx`, dan `admin.test.jsx`; `test` (14 file / 157 test), `lint`, `build`, & audit R1–R4 lulus. Catatan di luar scope: (1) `getVillageCatalog` di `src/lib/api.js` hanya membaca opsi `demo` (belum alias `isDemo` seperti helper admin); (2) cek visual live browser pada 360/768/1280 px tidak dapat tersambung karena Chrome remote debugging port tidak aktif — kesesuaian kelas responsif & target sentuh `min-h-11` diverifikasi statis pada kode.

### F2-04 · 2026-11-15
- `supabase/migrations/0014_pos_shifts_and_atomic_orders.sql` (+ `supabase/README.md`): tabel `cash_shifts` (indeks unik parsial 1 shift `'open'` per KDKMP) & `cash_drawer_logs` (RLS admin KDKMP baca/tulis, Super Admin baca-saja), kolom baru `orders` (`channel`, `shift_id`, `subtotal`, `discount_amount`, `delivery_fee`, `cash_tendered`, `change_amount`, `payment_status`, `cost_total`, `stock_deducted`), trigger `guard_order_stock_transition`, serta RPC atomik `open_cash_shift`, `add_cash_drawer_log`, `close_cash_shift`, `create_pos_order`, dan `transition_order_status` (potong stok `sale_pos` pada `'processing'`/`'completed'` saat `stock_deducted = false`, pulihkan `sale_cancel` saat dibatalkan).
- `src/admin/posUtils.js`, `src/lib/demoData.js`, & `src/lib/api.js`: paritas demo penuh + integrasi `supabase.rpc` untuk transaksi POS atomik, validasi stok/uang tunai, tautan shift opsional, snapshot `cost_price`, kalkulasi rekonsiliasi kas laci, dan antrean ditahan (`localStorage`).
- `src/admin/AdminLayout.jsx` & `src/admin/AdminApp.jsx`: daftarkan rute `/admin/pos` (`VillageAdminGuard`), tata ulang mobile bottom nav menjadi 5 item (termasuk tombol + drawer `Lainnya` berisi `Kategori`, `Pengaturan`, serta slot `Segera` untuk `Pembelian (PO)`, `Stock Opname`, `Laporan` dengan target sentuh `min-h-11`), dan tampilkan semua menu di sidebar `md:`/`lg:`.
- `src/admin/AdminPosPage.jsx`, `src/components/ui/Sheet.jsx`, `src/admin/PosReceiptModal.jsx`, `src/admin/CashShiftSheet.jsx`, `src/index.css`, `src/admin/AdminOrdersPage.jsx`, & `src/admin/AdminOrderFormPage.jsx`: kasir barcode USB (`Enter`, auto-focus khusus desktop) + kamera `BarcodeScannerModal`, filter `<Select>` kategori + 1 baris strip `overflow-x-auto` (`Semua`, `Unggulan`, `Sembunyikan Habis`), pemisahan `Produk Unggulan` & `Produk Lainnya` bebas duplikasi dengan batas render awal `24` item (`Tampilkan lebih banyak`), perbaikan `EmptyState` (`message`), ref-counter `Sheet.jsx` agar scroll `body` aman, diskon per item & nota, Hold Order `localStorage`, keranjang POS dalam `Sheet` pada mobile `< lg` (`Buka Keranjang`) tanpa nested scroll mobile, bayar Tunai (tombol cepat + kembalian `<Money>`) / QRIS, struk thermal `@media print` `58mm`/`80mm` + kirim WA, kelola shift/laci opsional, serta transisi status transaksi terhubung ke `transitionOrderStatus` + cetak struk dari daftar transaksi.
- `src/admin/admin.test.jsx`: tambah 5 test suite F2-04 (`posUtils`, `createPosOrder`, `transitionOrderStatus` + shift rekonsiliasi, mock `supabase.rpc`, & render POS/dropdown kategori/mobile Cart Sheet/paginasi 24 item/Struk/Shift/Layout); `test` (14 file / 162 test), `lint`, `build`, dan audit R1–R4 lulus. Catatan: migrasi `0014` belum dijalankan ke instance Supabase live, dan pengecekan 360/768/1280 px diverifikasi via inspeksi kelas & unit test DOM karena browser/`playwright` tidak terpasang di lingkungan CLI.

### F2-05 · 2026-11-15
- `supabase/migrations/0015_suppliers_and_purchase_orders.sql` (+ `supabase/README.md`): tabel `suppliers` (termasuk kolom boolean `is_po_agrinas DEFAULT false`), `purchase_orders` (`purchase_date`, `supplier_id` nullable, status `'draft'|'ordered'|'partial'|'received'|'cancelled'`, `payment_status`, constraint & trigger `guard_purchase_order_mutations` / `guard_purchase_order_item_mutations`), dan `purchase_order_items` (`qty_returned`), RLS baca/tulis admin KDKMP & baca-saja Super Admin, serta RPC atomik `receive_purchase_order` (anti over-receive, dukung backdate `p_purchase_date`, Moving Average HPP, ledger `po_receive`), `create_direct_purchase` (1-langkah `received` + `paid`), `return_purchase_order_items` (`po_return`), dan `record_po_payment`.
- `src/lib/inventory.js`, `src/lib/whatsapp.js`, `src/lib/demoData.js`, & `src/lib/api.js`: helper tanggal Jakarta (`getJakartaTodayDateString`), `computePoDueDate`, `computePoPaymentStatus`, `getPoDueStatus`, formatter pesan WA PO `buildPoMessage`, paritas demo lengkap + caller CRUD & `supabase.rpc` (termasuk normalisasi `is_po_agrinas` / alias `isPOAgrinas`) dengan invalidasi cache katalog & admin.
- `src/admin/AdminPurchaseOrdersPage.jsx`, `src/admin/PurchaseOrderFormPage.jsx`, `src/admin/PoReceiveSheet.jsx`, `src/admin/SuppliersSheet.jsx`, `src/admin/AdminLayout.jsx`, `src/admin/AdminApp.jsx`, `src/admin/StockCardSheet.jsx`, & `src/admin/AdminProductsPage.jsx`: daftar PO + filter status/supplier/KDKMP + badge `PO Agrinas` / `Supplier Lain` + badge jatuh tempo hutang (Super Admin baca-saja), form mode `PO Bertahap` vs `Pembelian Langsung (Tunai)` + `Tanggal Nota / Pembelian` + tambah supplier cepat + scanner barcode/produk + WA supplier, drawer terima barang bertahap (pratinjau Moving Avg `<Money>`), bayar hutang & retur supplier, CRUD supplier dengan filter asal supplier & komponen slide switch `PO Agrinas` (`SlideSwitch`), serta pintasan `Catat Pembelian` dari Produk & Kartu Stok.
- Unit test & SSR ditambahkan di `src/lib/inventory.test.js` (22 test), `src/lib/dataLayer.test.js` (9 test termasuk mock RPC & `is_po_agrinas` F2-05), dan `src/admin/admin.test.jsx` (72 test total, termasuk 4 test F2-05); `npm run test` (14 file / 172 test), `npm run lint`, `npm run build`, serta audit statis R1–R4 lulus. Catatan verifikasi: migrasi `0015` belum dijalankan ke instance Supabase live, dan tata letak 360/768/1280 px diverifikasi melalui kelas Tailwind responsif & SSR (tanpa live browser/Playwright di CLI).

### F2-06 · 2026-11-15
- `supabase/migrations/0016_stock_opname.sql` (+ `supabase/README.md`): tabel `stock_opnames` (`opname_number UNIQUE`, `scope_type` `'all'|'category'|'low_stock'|'selected'`, `status` `'draft'|'finalized'|'cancelled'`, ringkasan selisih `total_items`/`total_diff_qty`/`total_diff_value`) & `stock_opname_items` (`system_qty`, `physical_qty`, `diff_qty`, `unit_cost`, `diff_value`, `reason` `'none'|'rusak'|'kedaluwarsa'|'susut'|'hilang'|'salah_input'|'lainnya'`), RLS + trigger `guard_stock_opname_mutations` / `guard_stock_opname_item_mutations` pengunci sesi `finalized`/`cancelled` permanen serta baca-saja Super Admin, dan RPC atomik `create_stock_opname_session`, `save_opname_counts`, `finalize_stock_opname` (`products.stock_qty = physical_qty`, catat `stock_movements` tipe `'opname'`, kunci `'finalized'`).
- `src/lib/demoData.js` & `src/lib/api.js`: paritas demo penuh (`createDemoStockOpnameSession`, `saveDemoOpnameCounts`, `finalizeDemoStockOpname`, `cancelDemoStockOpnameSession`, `deleteDemoStockOpnameSession`, `resetDemoStockOpnames`) + normalisasi & caller `supabase.rpc` dengan invalidasi cache katalog & admin.
- `src/admin/AdminStockOpnamePage.jsx`, `src/admin/StockOpnameWorkPage.jsx`, `src/admin/AdminApp.jsx`, `src/admin/AdminLayout.jsx`, & `src/admin/AdminProductsPage.jsx`: rute `/admin/stock-opname` & `/admin/stock-opname/:opnameId`, aktivasi menu sidebar + drawer mobile (`Stock Opname` aktif tanpa menggeser batas 5 item bottom nav) serta baca-saja Super Admin, pintasan `Stock Opname` di header `AdminProductsPage`, modal buat sesi dengan 4 cakupan (`Semua Produk`, `Per Kategori`, `Stok Menipis`, `Pilih Manual`), serta layar hitung fisik mobile-first (360 px) dengan scan barcode USB/kamera langsung sorot + fokus input item, tombol cepat `Sesuai` & `Samakan Sisa = Sistem`, badge selisih (`ok`/`primary`) + nilai `<Money>`, alasan selisih wajib saat `diff_qty !== 0`, dan konfirmasi penguncian **Selesaikan Opname**.
- `src/admin/admin.test.jsx`: tambah 5 test suite F2-06 (4 cakupan sesi, hitung selisih + validasi + penyesuaian stok & ledger `opname` + kunci permanen `finalized`, isolasi tenant & Super Admin read-only, mock `supabase.rpc`, serta SSR `/admin/stock-opname/*` & pintasan produk); `npm run lint` (0 error, 0 warning), `npm run build`, `npm run test` (14 file / 177 test), serta audit R1–R4 lulus. Catatan verifikasi: migrasi `0016` diverifikasi statis (belum dijalankan pada instance Supabase live) dan responsivitas 360/768/1280 px diverifikasi lewat kelas Tailwind & unit test DOM/SSR tanpa live browser di CLI.

### F2-07 · 2026-11-15
- `supabase/migrations/0017_operational_reports_rpc.sql` & `supabase/README.md`: tambah RPC agregasi `get_operational_report(p_village, p_from, p_to, p_section)` (`sales`, `profit`, `inventory`, `purchasing`, `opname_and_shifts`, RBAC `is_village_admin`/`is_super_admin`, `p_village IS NULL` khusus `super_admin` dengan rekap per KDKMP & kecamatan) beserta 4 indeks penunjang.
- `src/lib/exportCsv.js`, `src/lib/exportCsv.test.js`, `src/lib/reportCsv.js`, `src/lib/inventory.js` (`shiftIsoDate`), `src/lib/demoData.js`, `src/lib/api.js`: tambah ekspor CSV UTF-8 BOM murni browser, spesifikasi CSV 5 tab laporan, paritas agregasi & RBAC `getOperationalReport` (demo & RPC live).
- `src/admin/AdminReportsPage.jsx`, `src/admin/AdminApp.jsx`, `src/admin/AdminLayout.jsx`, `src/index.css`: tambah `/admin/laporan` (5 tab, preset rentang + custom, filter KDKMP read-only Super Admin, Unduh CSV, `@media print` `#admin-report-printable`); aktifkan menu Laporan untuk Manager & Super Admin.
- `src/admin/AdminSummaryPage.jsx` & `src/admin/AdminPurchaseOrdersPage.jsx`: pisahkan metrik **Penjualan Selesai** (`orders`) vs **Statistik Checkout WA** (`order_logs`) + kartu **Stok Menipis** mengarah ke `/admin/laporan?tab=inventory`; perbaiki prop `Pagination` (`currentPage`) di `/admin/pembelian`.
- `src/admin/admin.test.jsx`: tambah suite unit/SSR `F2-07` (RBAC, paritas 5 section, CSV, SSR `/admin/laporan`, `AdminSummaryPage`, & paginasi PO).
- Verifikasi & QA E3: `npm run lint` (0 error, 0 warning), `npm run build`, `npm run test` (15 file / 187 test lulus), audit E3 = 0 temuan (`gradient`=0, hex di luar `src/index.css`=0, `"Toko"`/`"BUMDes"`=0, semua angka pakai `<Money>`/`<Num>`/`<DateText>`), entry bundle publik `index-*.js` + `index-*.css` < 100 kB gzip (≤ 200 kB; catatan observasi: shared chunk `recentVillages-*.js` membawa `api.js` + `demoData.js` + SDK Supabase ~105.8 kB gzip). Catatan keterbatasan CLI: `0017` diverifikasi statis tanpa instance Supabase live; viewport 360/768/1024/1280 & `@media print` diverifikasi via kelas responsif Tailwind, CSS, dan SSR tanpa live browser.

### Master Produk Pusat · 2026-12-01
- `supabase/migrations/0018_master_products.sql` & `supabase/README.md`: tambah tabel `public.master_products` (9 field master: `name`, `image_url`, `category_id`, `unit`, `barcode`, `description`, `price`, `original_price`, `cost_price`, plus `is_active` & `sort_order`; RLS `SELECT` admin terautentikasi & `INSERT`/`UPDATE` khusus `is_super_admin()` tanpa delete), kolom `products.master_product_id` (`ON DELETE SET NULL`) + partial unique index `(village_id, master_product_id)`, trigger `sync_master_product_to_products()` & `protect_master_product_fields()` (mengizinkan GUC internal `app.via_master_sync`, `app.via_master_adopt`, & `app.via_po_rpc` agar Moving Average PO tetap berjalan), RPC `adopt_master_product(...)` beserta pencatatan `stock_movements` stok awal, serta pembaruan `get_village_catalog` (menyertakan `master_product_id`, tetap menyembunyikan `cost_price`/`min_stock`).
- `src/lib/image.js`, `src/lib/demoData.js`, `src/lib/api.js`: tambah folder Storage `master/{uuid}.webp` (`MASTER_IMAGE_FOLDER`, `buildMasterProductImagePath`, `isMasterStorageObjectPath`), perlindungan `deleteProductImage` agar penghapusan produk KDKMP tidak menghapus foto `master/`, state demo `INITIAL_DEMO_MASTER_PRODUCTS` + propagasi ke produk terhubung, API `getMasterProducts`, `createMasterProduct`, `updateMasterProduct`, `adoptMasterProduct`, serta penguncian `MASTER_LOCKED_PRODUCT_FIELDS` di `updateAdminProduct` & `batchUpdateAdminProductPrices` (keputusan: di mode live `updateAdminProduct` hanya pre-select saat `image_url` berubah untuk menghemat round-trip Free Tier; proteksi field lainnya dijaga atomik oleh trigger DB).
- `src/admin/adminProductUtils.js`, `src/admin/MasterProductFormSheet.jsx`, `src/admin/MasterProductPickerSheet.jsx`, `src/admin/ProductFormSheet.jsx`, `src/admin/AdminProductsPage.jsx`, `src/admin/AdminApp.jsx`: tab `Produk KDKMP` (default read-only) & `Master Produk` untuk Super Admin (`Tambah Master Produk`, `Ubah`, `Aktifkan`/`Nonaktifkan`), tombol `Pakai Produk Master` 2 langkah + stok awal untuk admin KDKMP, lencana `Master`, penguncian 9 field master + baris Ubah Harga Cepat pada produk terkait, dan saran adopsi master saat tambah produk baru.
- `src/lib/dataLayer.test.js` & `src/admin/admin.test.jsx`: tambah suite unit/integrasi/SSR Master Produk & adopsi KDKMP.
- Verifikasi: `npm run lint` (0 error/warning), `npm run build` (0 error/warning; `index-CBw_nbai.js` `89.83 kB` gzip + `index-CccJZSf8.css` `9.58 kB` gzip; `AdminApp-Dug8okwn.js` `97.49 kB` gzip; `recentVillages-BFDQfQfV.js` `109.00 kB` gzip), `npm run test` (15 file / 190 test lulus), audit statis R1/R3/R4 bersih (`gradient`=0, `"Toko"`/`"BUMDes"`=0). Keterbatasan CLI: `0018_master_products.sql` diverifikasi statis (belum dieksekusi di Supabase live) dan viewport/interaksi browser tidak diuji di browser live.

### Logo KDKMP Dinamis Per Wilayah · 2026-12-02
- `src/lib/cooperativeLogo.js`, `src/lib/cooperativeLogo.test.js`, & `src/components/CooperativeLogo.jsx`: tambah komponen `<CooperativeLogo>` (Opsi B zero-egress) yang memadukan `/logo-kdkmp.jpg` dengan label resmi wilayah (`Desa ...` / `Kelurahan ...`, *auto-wrap* seimbang hingga 2 baris untuk nama panjang) serta generator PNG `<canvas>` (`800×607 px`) untuk unduhan admin.
- `src/features/catalog/StoreHeader.jsx`, `src/features/directory/VillageCard.jsx`, & `src/admin/AdminSettingsPage.jsx`: ganti render `logo_url` kustom dan inisial direktori menjadi `<CooperativeLogo>` (mengabaikan `logo_url` lama sepenuhnya), serta ubah kartu logo di `/admin/pengaturan` menjadi mode B1 baca-saja `Logo Koperasi` (`Logo standar KDKMP` + tombol `Unduh Logo (PNG)`) tanpa input unggah/URL logo.
- `src/features/directory/directory.test.jsx`, `src/features/catalog/catalog.test.jsx`, & `src/admin/admin.test.jsx`: perbarui dan tambah test SSR/unit untuk `<CooperativeLogo>`, `/admin/pengaturan`, dan pengabaian `logo_url` kustom lama.
- Verifikasi: `npm run lint` (0 error/warning), `npm run build` (`index-BSOnIbmx.js` `89.84 kB` gzip, `index-BkMoeULp.css` `9.86 kB` gzip, `AdminApp-DI1-1qjS.js` `96.82 kB` gzip), `npm run test` (16 file / 194 test lulus), serta audit R4 (`gradient` di kode produksi=0, hex di luar `src/index.css`=0, `"BUMDes"`/`"Toko"` UI=0). Keterbatasan CLI: koneksi Chrome DevTools remote debugging tidak aktif sehingga inspeksi live browser 360/768/1280 px belum dijalankan (kesesuaian layout & target sentuh `min-h-11` diverifikasi statis pada kode & SSR).

### Penanganan Foto Produk Anti-429 · 2026-12-02
- `src/lib/image.js` & `src/components/ProductImage.jsx`: tambah `isGoogleDriveImageUrl` dan `resolveProductImageSources` (`=w600` + fallback endpoint thumbnail `drive.google.com/thumbnail?id=...&sz=w600`) serta komponen `<ProductImage>` dengan `referrerPolicy="no-referrer"`, state pemulihan error berbasis URL, dan fallback ikon `<Package />`.
- `src/admin/ProductFormSheet.jsx` & `src/admin/MasterProductFormSheet.jsx`: hapus input `URL Foto (Alternatif)` agar semua foto baru/edit diunggah terkompres WebP (`≤ 800 px`, `≤ 100 KB`) ke Supabase Storage `product-images`; tampilkan error unggah `errors.image_url` serta peringatan singkat jika produk lama masih memakai link Google Drive.
- `src/features/catalog/ProductCard.jsx`, `src/admin/AdminProductsPage.jsx`, `src/admin/MasterProductPickerSheet.jsx`, & `src/admin/AdminOrderFormPage.jsx`: seragamkan render foto produk lewat `<ProductImage>`.
- `src/lib/dataLayer.test.js`, `src/features/catalog/catalog.test.jsx`, & `src/admin/admin.test.jsx`: perbarui test form produk/master, tambah test `resolveProductImageSources`, `referrerPolicy="no-referrer"`, dan peringatan link Google Drive lama; `npm run lint`, `npm run build` (`index-CrTCc54B.js` `89.83 kB` gzip, `AdminApp-8IM9WgfY.js` `96.72 kB` gzip), `npm run test` (16 file / 194 test), dan audit R4 lulus.

### Prerender Statis Meta Open Graph Per Wilayah · 2026-12-02
- `src/lib/wilayahMeta.js` & `scripts/prerenderWilayahHtml.js`: tambah builder metadata wilayah (`buildRootMeta`, `buildSubdistrictMeta`, `buildVillageMeta`, `buildWilayahRouteMetas`, `applyRouteMetaToHtml`) dengan escape HTML penuh, validasi `RESERVED_SLUGS` + slug aman, resolusi `VITE_SITE_URL`/`CF_PAGES_URL` (fallback `https://kdkmpgresik.my.id`), serta generator file HTML statis `dist/{kecamatan}.html` dan `dist/{kecamatan}/{desa}.html` (opsi 1 SPA murni tanpa Cloudflare Pages Functions).
- `vite.config.js`, `index.html`, `.env.example`, & `README.md`: pasang plugin Vite `createWilayahPrerenderPlugin` (`apply: 'build'`) yang memperkaya `dist/index.html` dan menghasilkan 374 file HTML rute wilayah dari `supabase/data/gresik-wilayah.json` (`18` kecamatan + `356` desa/kelurahan; total `390` file di `dist/`, tanpa `404.html` maupun `_redirects`).
- `src/lib/wilayahMeta.test.js`: tambah 6 unit/integrasi test (resolusi URL, slug terlarang, desa/kelurahan, escape apostrof, inject/deduplikasi tag `og:*`/`twitter:*`, dan prerender ke disk); `npm run lint` (0 error/warning), `npm run build` (`index-C64I16pH.js` `89.83 kB` gzip, `index-BiuBaRmM.css` `9.87 kB` gzip), `npm run test` (17 file / 200 test), dan audit R4 lulus.

### Optimasi Free Tier Sesi OPT-01 · 2026-12-02
- `supabase/migrations/0019_fix_cascade_delete_guards.sql` & `supabase/README.md`: perbaikan trigger `guard_stock_opname_*` & `guard_purchase_order_*` agar cascade `DELETE` tidak memicu `P0002`, serta RPC atomik `delete_stock_opname_session(UUID)` dan `delete_purchase_order(UUID)`.
- `src/lib/api.js` & `src/admin/AuthContext.jsx`: `deleteStockOpnameSession` memakai RPC `delete_stock_opname_session`; `getAdminProfile` memakai cache TTL + *in-flight deduplication* (invalidasi pada auth/profil/wilayah); `getAdminStockOpnames` menghapus join bersarang `stock_opname_items`; `AuthContext` menduplikasi-nol panggilan `getAdminProfile` saat mount (`INITIAL_SESSION`) dan `TOKEN_REFRESHED`.
- `src/lib/dataLayer.test.js` & `src/admin/admin.test.jsx`: tambah unit test cache/dedup `getAdminProfile`, query ringan `getAdminStockOpnames`, RPC `delete_stock_opname_session`, & `AuthContext`; `npm run lint`, `npm test` (17 file / 203 test), `npm run build`, dan audit R4 lulus (`0019` belum dieksekusi di Supabase live).

### Optimasi Free Tier Sesi OPT-02 · 2026-12-02
- `src/lib/demoConstants.js`, `src/lib/publicApi.js`, `src/lib/api.js`, & `src/lib/demoData.js`: pisahkan konstanta ringan (`SUPER_ADMIN_USER_ID`, `ORDER_STATUSES`, `DEMO_SESSION_KEY`, `readDemoSession`), buat `publicApi.js` bebas kode admin/`image.js` dengan re-export kompatibel di `api.js`, dan ubah seluruh pemuatan `demoData.js` menjadi dynamic import (`await import('./demoData')`) saat `isDemoActive()` `true`.
- `src/pages/HomePage.jsx`, `src/pages/SubdistrictPage.jsx`, `src/pages/VillageCatalogPage.jsx`, `src/features/checkout/checkoutSubmit.js`, & test (`dataLayer.test.js`, `checkout.test.jsx`, `admin.test.jsx`): arahkan impor publik ke `publicApi.js`, pindahkan helper test `resetDemo*`/`getDemoStorageObject` ke `demoData.js`, dan tambah test `OPT-02`.
- Bundle & verifikasi: chunk bersama `storeHours-*.js` turun `111,44 kB` → `61,95 kB` gzip (`-49,49 kB` / `-44,4%`), `index-*.js` `89,84` → `89,88 kB` gzip, `AdminApp-*.js` `97,16` → `116,06 kB` gzip, `demoData-*.js` terpisah ke lazy chunk `28,87 kB` gzip (`0` fixture demoData di chunk publik/`AdminApp`); `npm run lint`, `npm test` (`17` file / `205` test), `npm run build`, dan audit R4 lulus.

### Optimasi Free Tier Sesi OPT-03 · 2026-12-02
- `public/_headers` & `public/robots.txt`: tambah `Cache-Control: public, max-age=86400, stale-while-revalidate=604800` untuk `/logo-kdkmp.jpg`, `/manifest.json`, `/robots.txt`, dan `/sitemap.xml` (mempertahankan `/assets/*` `immutable`, tanpa `404.html`/`_redirects`), serta tambah `Sitemap: https://kdkmpgresik.my.id/sitemap.xml`.
- `src/pages/VillageCatalogPage.jsx` & `src/App.jsx`: lazy-load `CheckoutSheet` (`Suspense` saat dibuka + prefetch saat keranjang dibuka), pertahankan `CartSheet` agar tidak membentuk chunk mikro baru, dan ubah `NotFoundPage` di `App.jsx` menjadi static import (chunk `NotFoundPage` `0,40 kB` terhapus; `VillageCatalogPage` turun `10,02` → `8,23 kB` gzip; `CheckoutSheet` `2,99 kB` + `checkoutUtils` `1,00 kB` gzip menjadi lazy).
- `src/lib/wilayahMeta.js`, `scripts/prerenderWilayahHtml.js`, & `src/lib/wilayahMeta.test.js`: tambah `escapeXml`, `buildSitemapXml`, dan `writeSitemapFile` untuk mencetak `dist/sitemap.xml` (`375` `<loc>`) saat build beserta 2 unit/integrasi test; `npm run lint`, `npm test` (`17` file / `207` test), `npm run build`, audit R4, serta cek `dist/_headers` & `dist/sitemap.xml` lulus.

### Optimasi UI/UX Katalog Publik (`/:kecamatan/:desa`) · 2026-12-02
- `src/index.css`, `src/components/PublicLayout.jsx`, `src/components/CooperativeLogo.jsx`, & `src/features/catalog/StoreHeader.jsx`: reset tombol clear native `<input type="search">` + utilitas `.no-scrollbar`; hilangkan sticky header ganda `PublicLayout` di rute katalog mobile (`md:sticky md:top-0`) sehingga hanya `CatalogToolbar` yang menempel di `top-0`; ubah `StoreHeader` mobile menjadi baris horizontal kompak (`w-20` emblem + `line-clamp-2` `text-base md:text-xl` + metadata & `delivery_note` `truncate`).
- `src/features/catalog/productUtils.js`, `src/features/catalog/CatalogToolbar.jsx`, & `src/features/catalog/CatalogSkeleton.jsx`: perlebar input search mobile (`flex-1`, `text-base md:text-sm` anti auto-zoom iOS, `enterKeyHint="search"`) dengan tombol sort kompak `w-11` (`ArrowUpDown` + overlay `<Select>`); tambah `Sheet` pemilih `Kategori` (`>= 4` kategori) dengan pencarian (`> 8` kategori) + auto-scroll chip aktif tanpa gradient (R4); tambah `lg:max-h-[calc(100dvh-6rem)]` + `overflow-y-auto` + cari kategori (`> 10` kategori) pada `CategorySidebar`.
- `src/features/catalog/ProductCard.jsx`, `src/features/catalog/ProductDetailSheet.jsx`, `src/features/catalog/FeaturedSection.jsx`, `src/features/catalog/index.js`, & `src/pages/VillageCatalogPage.jsx`: tambah modal/drawer `ProductDetailSheet` (`deskripsi`, status & sisa stok, harga/diskon, `QtyStepper`), indikator batas stok (`Maks. stok tersedia` / `Sisa <Num>`), pemisah `border-b border-border/60` pada foto kartu, normalisasi `?kat=` ke slug kategori, sembunyikan `Unggulan` saat filter/cari/urut non-default aktif + ringkasan hasil & tombol `Reset`, render bertahap (`24` item awal + `Tampilkan lebih banyak`), target sentuh breadcrumb `min-h-11`, serta `pb-24` dinamis hanya saat keranjang terisi.
- `src/features/catalog/catalog.test.jsx`: perbarui & tambah unit/SSR test untuk seluruh optimasi katalog; `npm run lint` (`0` error/warning), `npm run test` (`17` file / `209` test lulus), `npm run build` (`index-BSXDrHyt.js` `80,97 kB` gzip, `index-BZR4dtdz.css` `10,07 kB` gzip, `VillageCatalogPage-CLq76rUU.js` `10,18 kB` gzip), dan audit R1–R4 bersih (`HEX=0`, `BADWORDS=0`, `gradient=0` di kode produksi). Keterbatasan CLI: inspeksi visual live Chrome DevTools belum berjalan karena remote debugging Chrome tidak aktif.

### Generator Poster Promo IG/WA Client-Side (`/admin/promosi`) · 2026-12-02
- `src/lib/catalogShare.js` & `src/admin/AdminSettingsPage.jsx`: ekstrak helper bersama `buildVillageCatalogUrl`, `generateCatalogQrDataUrl` (dynamic import `qrcode`), dan `formatDisplayWhatsapp` dengan re-export kompatibel di `AdminSettingsPage.jsx`.
- `src/lib/promoPoster.js` & `src/lib/promoPoster.test.js`: bangun engine Canvas 2D bebas DB/Storage & tanpa gradient untuk 3 ukuran (`Feed IG 4:5` `1080×1350`, `Persegi 1:1` `1080×1080`, `Story / WA 9:16` `1080×1920`), 3 gaya visual (`Sorotan Merah`, `Katalog Bersih`, `Kupon Hemat`), 1–4 produk adaptif, badge diskon/hemat, logo dinamis wilayah via `drawCooperativeLogoToCanvas`, QR katalog opsional, loader foto CORS-safe + fallback foto lokal, generator caption, dan ekspor PNG/JPG client-side.
- `src/admin/AdminPromoPage.jsx`, `src/admin/AdminApp.jsx`, `src/admin/AdminLayout.jsx`, & `src/admin/AdminProductsPage.jsx`: tambah rute `/admin/promosi` (Manager & Super Admin dengan pemilih KDKMP), menu `Poster Promo` di sidebar + drawer `Lainnya` (bottom nav mobile tetap 5 item), serta pintasan `Poster Promo` & tombol cepat per produk (`?productId=...`) di halaman Produk.
- `src/admin/admin.test.jsx`: tambah test SSR/integrasi `/admin/promosi` dan pintasan halaman Produk; `npm run lint` (0 error/warning), `npm run test` (18 file / 218 test lulus), `npm run build` (`index-BaHZn5b5.js` `81,00 kB` gzip, `index-DfTd7QhN.css` `10,17 kB` gzip, `AdminApp-1tPiacD5.js` `119,64 kB` gzip), serta audit statis R1–R4 lulus (`gradient`=0, hex di luar `src/index.css`=0, `"BUMDes"`/`"Toko"`=0). Keterbatasan CLI: rendering visual PNG/JPG pada browser live belum diinspeksi langsung.

### Perbaikan Auth Manager Baru (`assign_village_admin`) · 2026-12-02
- `supabase/migrations/0020_fix_assign_village_admin_auth.sql` & `supabase/README.md`: backfill 8 kolom token teks yang `NULL` menjadi `''` di `auth.users` (`confirmation_token`, `recovery_token`, `email_change`, `email_change_token_new`, `email_change_token_current`, `phone_change`, `phone_change_token`, `reauthentication_token`), backfill baris `auth.identities` (`provider = 'email'`) yang belum ada, serta memperbarui RPC `assign_village_admin` agar pembuatan akun otomatis mengisi token `''` dan menyisipkan baris `auth.identities`. Catatan: file migrasi diverifikasi statis (perlu dijalankan di Supabase SQL Editor pada database live).

### Tombol Login di Toolbar Publik (`PublicLayout.jsx`) · 2026-12-07
- `src/components/PublicLayout.jsx` & `src/features/catalog/catalog.test.jsx`: tambah tautan tombol `Masuk` (`/admin/login`, ikon `LogIn`, target sentuh mobile `min-h-11`, `shrink-0`, `min-w-0` + `truncate` pada judul) di header toolbar publik serta tambah asersi SSR untuk `/` dan `/:kecamatan/:desa`.
- Verifikasi: `catalog.test.jsx` lulus (6/6), audit R1/R4 bersih (`gradient`=0). Catatan temuan di luar scope: perubahan lokal pada `src/admin/AdminLoginPage.jsx` (mengomentari tombol `Lupa kata sandi`) menyebabkan `npm run lint` gagal 1 error (`no-unused-vars` `handleForgotClick`) dan 1/218 test gagal di `src/admin/admin.test.jsx` (`217` lulus); `npm run build` berjalan terpisah, serta pengecekan visual browser live 360/768/1280 px tidak berjalan karena Chrome remote debugging tidak aktif.

### Penyederhanaan Operasional Realcase (`0021`: Catatan PO, Hapus POS/Opname, Edit Stok Manual & Laporan 2 Tab) · 2026-12-07
- **Keputusan desain**:
  - **Catatan PO (`/admin/pembelian/*`)**: disederhanakan menjadi pencatatan `Tanggal PO`, `PO dari siapa` (`suppliers` + `PO Agrinas`), `Item` (wajib terikat ke `products.id`) + `Jumlah`, dan `Catatan` (tanpa harga beli/Moving Average HPP, hutang/jatuh tempo, parsial, retur, maupun Kirim WA supplier). Menggunakan 2 status UI: `Menunggu POS Asli` (`draft`/legacy `ordered`/`partial` saat filter `pending_pos`, tidak mengubah `stock_qty`) → `Disetujui POS Asli` (`received`, atomik menambah `products.stock_qty` tanpa menyentuh `cost_price`, via tombol 1 klik atau switch *Sudah disetujui / stok masuk di POS asli* saat buat).
  - **Hapus Kasir POS & Stock Opname**: menghapus `/admin/pos`, Shift Kasir, Stock Opname (`/admin/stock-opname*`), serta `PosReceiptModal` / tombol Cetak Struk (`AdminOrdersPage.jsx` & `#pos-receipt-printable` di `src/index.css`). Transaksi aplikasi tetap berjalan penuh di `/admin/transaksi/*`.
  - **Edit Harga & Stok Produk**: edit harga jual dan stok dilakukan langsung di halaman Produk (`ProductFormSheet.jsx` & `StockCardSheet.jsx`); perubahan `stock_qty` di form edit produk menampilkan input `Catatan Perubahan Stok` + tombol cepat `Penjualan di tempat / POS asli` & `Koreksi hitung fisik` untuk mencatat `manual_adjust` di `stock_movements`. Harga jual dan field master pada produk adopsi Master tetap dikunci oleh Super Admin (`0018`).
  - **Laporan (`/admin/laporan`)**: dipangkas menjadi 2 tab (`Penjualan` dan `Persediaan`); tab `Penjualan` hanya menghitung order selesai non-POS (`orders.status = 'completed' AND channel <> 'pos'`) tanpa pemecahan kanal POS/WA; tab `Persediaan` menghapus valuasi/HPP dan menambahkan tabel + CSV `Catatan Edit Stok Manual (POS Asli / Koreksi)`.
- `supabase/migrations/0021_simplify_po_and_reports.sql` & `supabase/README.md`: tambah RPC atomik `create_po_note` dan `approve_po_note` (menambah `products.stock_qty` + mencatat `stock_movements` `po_receive` tanpa mengubah `cost_price`) serta perbarui `get_operational_report` ke 2 bagian (`sales` `channel <> 'pos'` dan `inventory` dengan `manual_adjustments`). Migrasi diverifikasi statis (belum dijalankan di Supabase SQL Editor live).
- `src/lib/demoData.js`, `src/lib/api.js`, `src/lib/reportCsv.js`, `src/lib/whatsapp.js`: sinkronisasi mode demo & live API (`createPoNote`, `approvePoNote`, filter `pending_pos`, laporan 2 tab + CSV `manual_adjustments`), hapus `buildPoMessage` serta API/state POS, shift kasir, & stock opname.
- `src/admin/*`: hapus `AdminPosPage.jsx`, `CashShiftSheet.jsx`, `PosReceiptModal.jsx`, `posUtils.js`, `AdminStockOpnamePage.jsx`, `StockOpnameWorkPage.jsx`, `PoReceiveSheet.jsx`; perbarui `AdminApp.jsx`, `AdminLayout.jsx`, `AdminOrdersPage.jsx`, `AdminProductsPage.jsx`, `ProductFormSheet.jsx`, `StockCardSheet.jsx`, `AdminPurchaseOrdersPage.jsx`, `PurchaseOrderFormPage.jsx`, `AdminReportsPage.jsx`, `AdminSummaryPage.jsx`.
- `src/lib/dataLayer.test.js` & `src/admin/admin.test.jsx`: perbarui test API, CSV, SSR, dan alur `Catatan PO` / Master lock / laporan 2 tab.
- Verifikasi: `npm run build` lulus (`AdminApp-mnlzZcWG.js` `91,00 kB` gzip, `demoData-BQV4aWiZ.js` `21,24 kB` gzip, `index-CcDPp4bk.js` `81,30 kB` gzip, `index-BvUln76q.css` `9,90 kB` gzip; 374 HTML wilayah + `sitemap.xml`), `npm run test` (`17/18` file, `208/209` test lulus — 1 gagal di luar scope pada `S08` `/admin/login` karena komentar lokal `Lupa kata sandi` di `AdminLoginPage.jsx`), `npm run lint` (`0` error/warning pada seluruh file yang diubah/dibuat; 1 error pra-ada di luar scope pada `AdminLoginPage.jsx:75` `handleForgotClick`), serta audit statis R1–R4 bersih (`gradient`=0, hex di luar `index.css`/`promoPoster.js`=0, `"Toko"`/`"BUMDes"`=0). Keterbatasan CLI: `0021_simplify_po_and_reports.sql` belum dieksekusi di Supabase live dan pengecekan visual browser 360/768/1280 px tidak dijalankan (layout responsif & `min-h-11` diverifikasi statis).

### Perbaikan Skala Logo KDKMP & Nama Desa di Pratinjau Poster · 2026-12-08
- `src/lib/cooperativeLogo.js`: tambah konstanta `COOPERATIVE_LOGO_ARTWORK_CROP` (memangkas margin kosong di sekeliling `/logo-kdkmp.jpg`) dan helper `drawCompactCooperativeLogoToCanvas` yang merender ikon KOPDES lebih penuh disertai nama desa/kelurahan 1–2 baris langsung pada resolusi kanvas target (menggantikan downscale `800×607` berteks `30px` pada poster).
- `src/lib/promoPoster.js`: perbesar kotak logo footer (`logoH` hingga `176 px`, proporsi `1.22`), perbarui header mini-logo `white-editorial` dan tinggi judul footer (`startSize` hingga `34 px`), serta gunakan `drawCompactCooperativeLogoToCanvas` langsung pada konteks poster agar ikon & nama desa terbaca tajam di semua ukuran/gaya.
- `src/lib/cooperativeLogo.test.js` & `src/lib/promoPoster.test.js`: tambah asersi crop artwork dan ukuran font nama desa (`>= 20 px` pada poster `1080×1350`); `npm run build` (`AdminApp-NNyzWR5x.js` `91,02 kB` gzip), `npx eslint` pada file tersentuh (`0` error), `npx vitest run src/lib/cooperativeLogo.test.js src/lib/promoPoster.test.js` (`12/12` lulus), `npm run test` (`17/18` file, `209/210` test lulus — 1 gagal pra-ada di luar scope pada `S08` `AdminLoginPage.jsx`), dan audit R4 (`0` gradient produksi) lulus. Keterbatasan CLI: tampilan UI live `/admin/promosi` belum dicek langsung di browser (rendering PNG hasil crop & teks diverifikasi via skrip kanvas `System.Drawing`).

---

## Log Bug Fase 2

| Tanggal | Route | Gejala | Akar masalah | Status |
|---|---|---|---|---|
| 2026-11-15 | `/admin/produk`, `/admin/kategori`, `/admin/satuan`, `/admin/transaksi` | Indikator halaman aktif & tombol prev/next tidak sesuai halaman aktif | 3 halaman mengirim prop `page` padahal `Pagination.jsx` memakai `currentPage`; `AdminOrdersPage` tidak mengirim `totalItems`/`pageSize` | DONE (`F2-01`) |
| 2026-11-15 | `/admin/kategori` | Super Admin gagal membuat & mengurutkan kategori global | `createAdminCategory` & `reorderAdminCategories` di `api.js` menolak `villageId = null` & memfilter `.eq('village_id', vid)` (tidak cocok dengan `NULL` pada migrasi `0009`) | DONE (`F2-01`) |
| 2026-11-15 | `/admin/produk` | Nilai `barcode` berubah `null` di UI setelah edit produk | `updateAdminProduct` di `api.js` tidak menyertakan `barcode` di `.select(...)` | DONE (`F2-01`) |
| 2026-11-15 | Checkout WA publik | 1 checkout publik menulis 2 entri `order_logs` | `CheckoutSheet.jsx` dan `createOrder` di `api.js` sama-sama memanggil `recordOrderLog` | DONE (`F2-01`) |
| 2026-11-15 | `/admin/transaksi/*` & DB `orders` | Nilai `'Ambil Sendiri'` vs `'Ambil di Koperasi'`, `itemsCount` = baris bukan qty, RLS `orders` mengizinkan mutasi `super_admin` & status terminal | `AdminOrderFormPage.jsx` & `0010_orders_crud.sql` belum selaras dengan aturan UI | DONE (`F2-01`) |
| 2026-11-15 | `/admin/pembelian` | Temuan di luar scope `F2-06`: paginasi daftar PO belum menandai halaman aktif dengan benar | `AdminPurchaseOrdersPage.jsx` mengirim prop `page` padahal `Pagination.jsx` memakai `currentPage` | DONE (`F2-07`) |
| 2026-12-02 | `/admin/login` (manager baru dari `/admin/wilayah?tab=admin`) | Login gagal HTTP 500 `{"code":"unexpected_failure","message":"Database error querying schema"}` | `assign_village_admin` di `0007` menyisipkan user langsung ke `auth.users` dengan kolom token bernilai `NULL` dan tanpa baris `auth.identities` | DONE (`0020`, menunggu eksekusi SQL live) |
| 2026-12-08 | `/admin/promosi` (`Pratinjau Poster`) | Ikon KOPDES dan nama desa di dalam logo terlalu kecil/kabur | `promoPoster.js` merender kanvas `800×607` ber-margin putih lebar + teks `30px` lalu mengecilkan raster ke kotak `145×110` (`~5,4px` teks) | DONE |
