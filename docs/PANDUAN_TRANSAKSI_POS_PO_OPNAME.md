# Panduan Operasional: Transaksi, Kasir (POS), Pembelian (PO), dan Stock Opname

Dokumen ini menjelaskan fungsi, alur kerja sistem (frontend, RPC database, mutasi stok, dan HPP), serta cara penggunaan empat menu operasional utama di portal admin **Katalog Online KDKMP Gresik**.

---

## 1. Gambaran Umum & Keterkaitan Antar Menu

Keempat menu operasional ini saling terhubung melalui buku besar pergerakan stok (`public.stock_movements`), nilai HPP (`products.cost_price`), status ketersediaan katalog (`products.stock_status`), dan rekap di menu **Laporan** (`/admin/laporan`).

```mermaid
flowchart LR
  Catalog["Katalog Publik (Checkout WA)"] -->|"Status awal: pending (belum potong stok)"| Transaksi["Menu Transaksi (/admin/transaksi)"]
  POS["Menu Kasir POS (/admin/pos)"] -->|"RPC create_pos_order (status: completed, lunas)"| Transaksi
  POS -->|"Tautan opsional"| Shift["Shift Kasir & Laci Kas"]
  Transaksi -->|"Diproses / Selesai -> potong stok (sale_pos); Batal -> pulih (sale_cancel)"| Stok["Stok Produk & Kartu Stok"]
  PO["Menu Pembelian PO (/admin/pembelian)"] -->|"Terima PO / Beli Langsung -> tambah stok (po_receive) & Moving Avg HPP"| Stok
  PO -->|"Retur Supplier -> kurangi stok (po_return) & tagihan"| Stok
  Opname["Menu Stock Opname (/admin/stock-opname)"] -->|"Finalisasi -> samakan stok fisik (opname) & kunci permanen"| Stok
  Transaksi --> Laporan["Menu Laporan (/admin/laporan)"]
  Shift --> Laporan
  PO --> Laporan
  Opname --> Laporan
  Stok --> Laporan
```

### Hak Akses & Navigasi

| Peran | Akses Menu | Catatan Perilaku |
|---|---|---|
| **Manager KDKMP** (`village_admin`) | Baca & tulis penuh (terisolasi pada 1 KDKMP miliknya) | Dapat mengakses **Kasir (POS)**, **Transaksi**, **Pembelian (PO)**, dan **Stock Opname**. |
| **Super Admin** (`super_admin`) | Hanya baca (*read-only*) | Tidak memiliki akses **Kasir (POS)**, tambah/edit Transaksi, atau tambah Pembelian (diblokir `VillageAdminGuard`). Dapat memantau daftar & rincian Transaksi, PO, dan Stock Opname lintas KDKMP atau per KDKMP melalui filter. |

**Lokasi Menu di Portal Admin (`AdminLayout`):**
- **Desktop / Tablet (`>= 768 px`)**: Semua menu tampil di sidebar kiri (`Kasir (POS)`, `Transaksi`, `Pembelian (PO)`, `Stock Opname`).
- **Mobile (`< 768 px`)**: Bottom navigation menampilkan `Ringkasan`, `Kasir`, `Transaksi`, `Produk`, dan tombol `Lainnya` (membuka drawer berisi `Pembelian (PO)`, `Stock Opname`, `Laporan`, `Kategori`, `Pengaturan`).
- **Pintasan di Menu Produk (`/admin/produk`)**: Tersedia tombol **Stock Opname** dan **Catat Pembelian** di header halaman, serta tombol **Catat Pembelian** di dalam drawer **Kartu Stok** (`StockCardSheet`) untuk langsung mengisi pembelian produk tersebut (`/admin/pembelian/tambah?product=<id>`).

### Sinkronisasi Otomatis Status Stok Produk

Untuk setiap produk dengan **`track_stock = true`** dan `stock_status <> 'pre-order'`, trigger database `trg_products_sync_stock_status` otomatis menjaga status katalog publik dan POS:
- Jika `stock_qty <= 0`, `stock_status` otomatis berubah menjadi **`habis`** (`Habis`).
- Jika `stock_status = 'habis'` dan `stock_qty` bertambah menjadi `> 0` (misal karena penerimaan PO, pembatalan transaksi, atau hasil opname naik), `stock_status` otomatis kembali ke **`ready`** (`Tersedia`).
- Jika `track_stock = false` atau `stock_status = 'pre-order'`, jumlah stok tidak membatasi penjualan di katalog publik maupun POS.

---

## 2. Menu Transaksi (`/admin/transaksi`)

File terkait: `src/admin/AdminOrdersPage.jsx`, `src/admin/AdminOrderFormPage.jsx`, `src/admin/adminOrderUtils.js`, `src/admin/PosReceiptModal.jsx`, `supabase/migrations/0010_orders_crud.sql`, `0012_fix_orders_rls_and_locks.sql`, `0014_pos_shifts_and_atomic_orders.sql`.

### A. Fungsi Menu
Menu **Transaksi** merupakan pusat pengelolaan seluruh pesanan penjualan KDKMP dari dua kanal (`channel`):
1. **`catalog_wa` (badge `WA`)**:
   - Masuk otomatis saat pembeli di katalog publik menekan tombol checkout WhatsApp (`CheckoutSheet` → `submitCheckoutOrder` → `createOrder`), atau saat manager mencatat pesanan manual melalui `/admin/transaksi/tambah`.
   - Status awal pesanan dari katalog WA maupun form tambah manual adalah **`pending`** (`Menunggu`) dengan `stock_deducted = false`.
2. **`pos` (badge `POS`)**:
   - Masuk otomatis dari transaksi **Kasir (POS)** (`/admin/pos`) dengan status awal **`completed`** (`Selesai`), `payment_status = 'paid'`, dan `stock_deducted = true`.

> **Catatan Sinkronisasi:** Jika tabel `orders` masih kosong dan belum ada filter pencarian/status aktif, sistem melakukan *backfill* otomatis dari riwayat `order_logs` lama dengan nomor `ORD-YYYYMMDD-XXXX` dan nama pemesan `Pelanggan WA`.

### B. Alur Status & Dampaknya ke Stok

Setiap perubahan status transaksi dijalankan secara atomik melalui RPC `transition_order_status` (dijaga trigger `guard_order_stock_transition` dan `prevent_terminal_order_mutation`):

```mermaid
flowchart LR
  Pending["Menunggu (pending) - stok belum dipotong"] -->|"Proses"| Processing["Diproses (processing) - stok dipotong (sale_pos)"]
  Pending -->|"Selesai langsung"| Completed["Selesai (completed) - stok dipotong, lunas, terkunci"]
  Pending -->|"Batalkan"| Cancelled["Dibatalkan (cancelled) - tanpa mutasi stok, terkunci"]
  Processing -->|"Selesai"| Completed
  Processing -->|"Batalkan"| CancelledRestore["Dibatalkan (cancelled) - stok dipulihkan (sale_cancel), terkunci"]
```

Aturan penting pada alur status:
1. **Potong Stok (`stock_deducted = false` → `true`)**:
   - Terjadi saat status berubah ke **`processing`** (`Diproses`) atau langsung ke **`completed`** (`Selesai`).
   - Database mengunci baris produk (`FOR UPDATE`). Untuk produk dengan `track_stock = true` dan `stock_status <> 'pre-order'`, jika `stock_qty < qty`, perubahan status ditolak dengan pesan error stok tidak mencukupi.
   - Jika cukup, `stock_qty` dikurangi, `stock_movements` dicatat sebagai **`sale_pos`**, dan `cost_total` dihitung dari snapshot `cost_price` saat itu bila belum terisi.
2. **Pulihkan Stok saat Dibatalkan (`stock_deducted = true` → `false`)**:
   - Jika transaksi berstatus `processing` dibatalkan (`cancelled`), database mengembalikan `stock_qty` persis sejumlah mutasi `sale_pos` sebelumnya dan mencatat entri **`sale_cancel`** di `stock_movements`.
3. **Kunci Daftar Item & Status Terminal**:
   - Setelah stok dipotong (`stock_deducted = true`), daftar item pada form edit (`/admin/transaksi/:orderId/edit`) dikunci dan tidak bisa diubah.
   - Status **`completed`** (`Selesai`) dan **`cancelled`** (`Dibatalkan`) bersifat **terminal (terkunci permanen)**: tidak bisa diubah statusnya, tidak bisa diedit, dan tidak bisa dihapus.

### C. Cara Pakai

#### 1. Memantau, Memfilter, dan Melihat Detail Transaksi
1. Buka menu **Transaksi** (`/admin/transaksi`).
2. Gunakan tab status di bagian atas: **Semua**, **Menunggu**, **Diproses**, **Selesai**, atau **Dibatalkan**.
3. Gunakan kotak pencarian untuk mencari **nama pemesan**, **nomor transaksi** (`ORD-...` / `POS-...`), atau **nomor WhatsApp**. *(Super Admin juga dapat memfilter per Koperasi).*
4. Klik **Detail** pada baris/kartu transaksi untuk membuka drawer rincian:
   - Melihat kanal (`POS` / `WA`), waktu pemesanan, data pemesan, metode kirim/bayar, rincian item, diskon, ongkir, total bayar, serta tunai/kembalian (jika pembayaran tunai POS).
   - Klik **Chat** di sebelah nomor WhatsApp pelanggan untuk membuka chat `wa.me` langsung.
   - Klik **Struk** / **Cetak Struk** untuk membuka pratinjau struk thermal (`58mm`/`80mm`) atau mengirim struk via WhatsApp.

#### 2. Memproses, Menyelesaikan, atau Membatalkan Pesanan
- **Dari daftar transaksi** (atau dari dalam drawer **Detail**):
  - Pesanan **Menunggu**: klik **Proses** (`Tandai Diproses`) saat barang mulai disiapkan (stok langsung terpotong), atau buka **Detail** lalu pilih **Tandai Selesai** jika sudah langsung diserahkan & dibayar.
  - Pesanan **Diproses**: klik **Selesai** (`Tandai Selesai`) setelah pembayaran/penyerahan beres (otomatis menandai `paid` dan masuk ke hitungan penjualan di Laporan).
  - Klik **Batalkan** (`Batalkan Pesanan`) bila pesanan batal. Jika sebelumnya sudah `Diproses`, stok otomatis kembali.

#### 3. Menambah Transaksi Manual (`/admin/transaksi/tambah`) *(Khusus Manager)*
1. Klik **Tambah Transaksi**.
2. Pada kotak **Pilih Produk Koperasi**:
   - Ketik nama produk, barcode, atau kategori lalu pilih dari daftar saran (atau tekan **Enter** untuk tambah cepat bila barcode/nama cocok persis atau hasil tunggal).
   - Atau klik **Scan Barcode** untuk memindai lewat kamera/input manual (`BarcodeScannerModal`).
3. Sesuaikan jumlah (`+` / `-`) atau hapus item di **Daftar Item** (pada layar mobile tersedia ringkasan mengambang di bawah dengan tombol **Lihat Item** dan **Isi Data**).
4. Isi **Data Pemesan & Pengiriman**:
   - **Nama Pemesan** (wajib).
   - **No. WhatsApp** (opsional).
   - **Pengiriman**: pilih `Diantar` (isi **Alamat Pengiriman**) atau `Ambil di Koperasi`.
   - **Pembayaran**: pilih `COD (Bayar di Tempat)`, `Tunai`, atau `Transfer / QRIS`.
   - **Catatan Tambahan** (opsional).
5. Klik **Simpan Transaksi**. Transaksi tersimpan dengan status awal **Menunggu** (`pending`).

#### 4. Mengedit atau Menghapus Transaksi *(Khusus Manager, Status Non-Terminal)*
- **Edit**: Klik **Edit** pada daftar atau drawer Detail (hanya muncul untuk status `Menunggu` atau `Diproses`). Anda dapat mengubah data pemesan, metode pengiriman/pembayaran, catatan, dan status transaksi; daftar item hanya bisa diubah jika status masih `Menunggu` (`stock_deducted = false`).
- **Hapus**: Buka **Detail** → klik **Hapus** → konfirmasi **Ya, Hapus** (hanya untuk status `Menunggu` atau `Diproses`).

---

## 3. Menu Kasir (POS) (`/admin/pos`)

File terkait: `src/admin/AdminPosPage.jsx`, `src/admin/CashShiftSheet.jsx`, `src/admin/PosReceiptModal.jsx`, `src/admin/posUtils.js`, `src/admin/BarcodeScannerModal.jsx`, `supabase/migrations/0014_pos_shifts_and_atomic_orders.sql`.

### A. Fungsi Menu
Menu **Kasir (POS)** disediakan khusus untuk **Manager KDKMP** (`VillageAdminGuard`) guna melayani transaksi penjualan langsung di konter koperasi dengan cepat, termasuk dukungan barcode scanner, diskon item/nota, pembayaran tunai/non-tunai, antrean ditahan (*hold order*), pencatatan shift & laci kas opsional, serta cetak struk thermal `58mm`/`80mm`.

### B. Alur Kerja POS & Shift Kasir

```mermaid
flowchart TD
  Buka["Buka Shift Kasir (Opsional)"] --> Input["Pilih Produk / Scan Barcode ke Keranjang"]
  Input --> CekStok{"Cek Batas Stok"}
  CekStok -->|"track_stock=true & bukan pre-order"| ValidasiQty["Maksimal sesuai stock_qty"]
  CekStok -->|"Habis"| Diblokir["Produk nonaktif (Habis)"]
  ValidasiQty --> Aksi{"Aksi Kasir"}
  Aksi -->|"Tahan"| Hold["Simpan ke localStorage (maks. 15 antrean)"]
  Aksi -->|"Bayar & Selesai"| RPC["RPC create_pos_order (Atomik)"]
  RPC --> DetailRPC["1. Tautkan shift open jika ada - 2. Kunci & validasi stok - 3. Potong stock_qty & catat sale_pos - 4. Snapshot harga & HPP - 5. Buat order POS completed & paid"]
  DetailRPC --> Struk["Buka Modal Struk (Print 58mm/80mm atau Kirim WA)"]
```

#### Aturan Utama di Belakang Layar
- **Shift Kasir Opsional**: Kasir tetap bisa melayani pembayaran meskipun belum membuka shift. Jika ada shift berstatus `open` untuk KDKMP tersebut (maksimal 1 shift aktif dalam satu waktu), setiap transaksi POS otomatis tertaut ke `shift_id` tersebut.
- **Rumus Perhitungan Keranjang POS (`posUtils.js`)**:
  - `Subtotal Kotor` = jumlah `(qty × harga jual)` seluruh item
  - `Total Diskon` = jumlah `diskon item` + `diskon nota` *(diskon item dibatasi maksimal subtotal item; diskon nota dibatasi maksimal sisa setelah diskon item)*
  - `Ongkir` = otomatis dihitung dari tarif ongkir dasar & batas gratis ongkir KDKMP saat memilih **Diantar** (tetap dapat disesuaikan manual), atau `Rp 0` jika **Ambil di Koperasi**.
  - `Total Bayar` = `max(0, Subtotal Kotor - Total Diskon) + Ongkir`
- **Rekonsiliasi Shift Kasir (`close_cash_shift`)**:
  - `Kas Sistem Laci (expected_cash)` = `Modal Awal (opening_cash)` + `Penjualan Tunai Lunas Selama Shift` + `Total Kas Masuk (in)` − `Total Kas Keluar (out)`.
  - Transaksi `Transfer / QRIS` tetap dicatat di ringkasan penjualan non-tunai (`nonCashSales`) dan tidak menambah uang tunai laci.
  - `Selisih (diff_cash)` = `Uang Fisik di Laci (actual_cash)` − `Kas Sistem Laci (expected_cash)`.

### C. Cara Pakai

#### 1. Mengelola Shift Kasir & Laci Kas (Opsional)
1. Buka **Kasir (POS)** (`/admin/pos`) dan klik tombol **Shift Kasir** di kanan atas.
2. **Buka Shift**: Jika status masih `Nonaktif`, isi **Modal Awal Laci (Rp)** (misal uang kembalian awal) dan **Catatan Shift (Opsional)**, lalu klik **Buka Shift**.
3. **Mutasi Laci Selama Shift**: Buka **Shift Kasir** → tab **Kas Masuk / Keluar** → pilih **Kas Masuk** atau **Kas Keluar**, isi **Nominal (Rp)**, pilih **Keperluan** (`Tambah Modal / Kembalian`, `Biaya Operasional`, `Setor Kas Koperasi`, atau `Lainnya`), isi catatan opsional, lalu klik **Catat Mutasi Kas**.
4. **Tutup Shift**: Buka **Shift Kasir** → tab **Tutup Shift** → hitung uang tunai fisik di laci, masukkan ke **Uang Fisik di Laci (Rp)**, periksa badge **Selisih** (`Pas` / `Lebih` / `Kurang`), isi catatan bila perlu, lalu klik **Tutup Shift Kasir**. Riwayat 5 shift terakhir tampil di bagian bawah sheet.

#### 2. Melayani Transaksi Penjualan di POS
1. **Memasukkan Produk ke Keranjang**:
   - **Barcode Scanner USB/Bluetooth (Desktop)**: Pada layar desktop, kursor otomatis fokus di kolom *Cari produk atau scan barcode (Enter)...*. Saat scanner memindai barcode dan mengirim `Enter`, produk langsung masuk ke keranjang.
   - **Kamera HP**: Klik tombol **Scan** di sebelah kotak pencarian untuk memindai barcode lewat kamera atau mengetik kode manual.
   - **Cari / Klik Ubin Produk**: Gunakan pencarian teks, filter strip (**Semua**, **Unggulan**, **Sembunyikan Habis**), atau dropdown **Semua Kategori**. Klik ubin produk untuk menambah 1 qty *(daftar menampilkan 24 produk awal; klik **Tampilkan lebih banyak** bila katalog besar)*.
2. **Mengatur Keranjang & Diskon**:
   - Pada desktop, keranjang tampil di panel kanan; pada mobile/tablet (`< 1024 px`), klik **Buka Keranjang** pada bar bawah.
   - Gunakan `+` / `-` untuk ubah qty (otomatis dibatasi `stock_qty` jika stok dipantau) atau ikon tempat sampah untuk menghapus item.
   - Isi **Diskon Item (Rp)** pada item tertentu atau **Diskon Nota (Rp)** untuk potongan keseluruhan nota.
3. **Data Pelanggan & Pengiriman (Opsional)**:
   - Klik **Pelanggan / Pengiriman (Opsional)** untuk mengisi nama pelanggan (default tercatat sebagai `Pelanggan Umum`), No. WhatsApp untuk pengiriman struk, catatan, atau mengubah pengiriman dari `Ambil di Koperasi` ke `Diantar` (muncul kolom alamat dan **Ongkir (Rp)**).
4. **Menahan Antrean Pembeli (Hold Order)**:
   - Jika pembeli masih mengambil barang lain, klik **Tahan** di bawah ringkasan bayar. Keranjang disimpan ke `localStorage` browser perangkat tersebut (maks. 15 antrean).
   - Untuk melanjutkannya nanti, klik tombol **Ditahan (N)** di kanan atas → klik **Muat** pada antrean terkait.
5. **Menyelesaikan Pembayaran**:
   - Pilih metode **Tunai** atau **Transfer / QRIS**.
   - Jika **Tunai**, ketik **Uang Diterima (Rp)** atau klik tombol saran nominal cepat (**Uang Pas** atau pecahan terdekat). Sistem menampilkan **Kembalian** (hijau) atau **Kurang Bayar** (merah).
   - Klik **Bayar & Selesai**.
6. **Cetak atau Kirim Struk**:
   - Setelah berhasil, modal **Struk Transaksi** langsung muncul.
   - Pilih lebar kertas **`58mm`** atau **`80mm`** lalu klik **Cetak Struk** untuk mencetak via printer thermal/dialog cetak browser (`@media print`).
   - Atau masukkan **No. WhatsApp Pelanggan** dan klik **Kirim ke WA** untuk mengirim salinan struk via WhatsApp.

---

## 4. Menu Pembelian (PO) (`/admin/pembelian`)

File terkait: `src/admin/AdminPurchaseOrdersPage.jsx`, `src/admin/PurchaseOrderFormPage.jsx`, `src/admin/PoReceiveSheet.jsx`, `src/admin/SuppliersSheet.jsx`, `src/lib/inventory.js`, `src/lib/whatsapp.js`, `supabase/migrations/0015_suppliers_and_purchase_orders.sql`.

### A. Fungsi Menu
Menu **Pembelian & PO** mengelola pengadaan barang masuk koperasi, mulai dari master data supplier, pembuatan Purchase Order (PO Bertahap) maupun Pembelian Langsung (Tunai), penerimaan barang bertahap dengan pembaruan HPP Moving Average, pencatatan pembayaran hutang & jatuh tempo supplier, hingga retur barang ke supplier.

### B. Alur Kerja Pembelian, HPP Moving Average, Pembayaran & Retur

```mermaid
flowchart TD
  Form["Catat Pembelian (/admin/pembelian/tambah)"] --> Mode{"Pilih Mode"}
  Mode -->|"PO Bertahap"| DraftOrOrd["Simpan Draft (draft) atau Pesan ke Supplier (ordered)"]
  DraftOrOrd -->|"Terima Sebagian (receive_purchase_order)"| Partial["Parsial (partial) - stok naik, HPP Moving Avg, catat po_receive"]
  DraftOrOrd -->|"Terima Semua (receive_purchase_order)"| Received["Diterima (received) - stok naik, HPP Moving Avg, catat po_receive"]
  Partial -->|"Terima Sisa"| Received
  Mode -->|"Pembelian Langsung (Tunai)"| Direct["RPC create_direct_purchase -> langsung Diterima (received) & Lunas (paid)"]
  Partial -->|"Bayar Hutang"| Pay["RPC record_po_payment -> Sebagian / Lunas"]
  Received -->|"Bayar Hutang"| Pay
  Partial -->|"Retur Barang"| Return["RPC return_purchase_order_items -> stok turun (po_return) & potong tagihan"]
  Received -->|"Retur Barang"| Return
```

#### Aturan Penting pada Pembelian & PO
1. **Penanda Asal Supplier (`PO Agrinas` vs `Supplier Lain`)**:
   - Setiap supplier memiliki atribut `is_po_agrinas` yang bisa disetel via switch **PO Agrinas** untuk memisahkan pengadaan dari PO Agrinas dan supplier lainnya di daftar PO, daftar supplier, dan Laporan Pembelian.
2. **Status PO & Status Pembayaran**:
   - **Status PO**: `Draft` (`draft`), `Dipesan` (`ordered`), `Parsial` (`partial`), `Diterima` (`received`), `Dibatalkan` (`cancelled`).
   - **Status Pembayaran**: `Belum Lunas` (`unpaid`), `Sebagian` (`partial`), `Lunas` (`paid`).
   - **Indikator Jatuh Tempo (`getPoDueStatus`)**: `Terlambat X hari`, `Jatuh Tempo Hari Ini`, `Jatuh Tempo X hari` (≤ 3 hari), `Tempo X hari`, atau `Lunas`.
3. **Rumus HPP Moving Average (`receive_purchase_order` & `create_direct_purchase`)**:
   - Jika stok sebelum penerimaan (`stock_qty`) ≤ 0, maka `HPP Baru = Harga Beli Masuk`.
   - Jika stok sebelum penerimaan > 0, maka:
     `HPP Baru = round(((Stok Lama × HPP Lama) + (Qty Masuk × Harga Beli Masuk)) / (Stok Lama + Qty Masuk))`
   - `products.stock_qty` dan `products.cost_price` diperbarui otomatis, dan `stock_movements` dicatat sebagai **`po_receive`**.
4. **Tanggal Nota / Backdate**:
   - Manager dapat memilih **Tanggal Nota / Pembelian** (termasuk tanggal mundur/*backdate*) baik saat membuat PO/Pembelian Langsung maupun saat mencatat penerimaan barang di `PoReceiveSheet`.
5. **Anti Over-Receive & Aturan Retur**:
   - Penerimaan barang dibatasi tidak boleh melebihi sisa pesanan (`qty_received + qty_now <= qty_ordered`). Jika harga beli aktual saat datang berbeda dari estimasi PO awal, sistem menyesuaikan nilai item dan total tagihan PO.
   - **Retur Supplier** (`return_purchase_order_items`) hanya berlaku pada PO berstatus `partial` atau `received`. Jumlah retur per item tidak boleh melebihi nilai terkecil antara sisa yang sudah diterima (`qty_received - qty_returned`) dan stok produk saat ini (`products.stock_qty`). Retur mencatat mutasi **`po_return`** dan otomatis mengurangi tagihan PO.
6. **Pembatalan & Penghapusan PO**:
   - Hanya PO berstatus `draft` atau `ordered` (belum ada barang diterima) yang dapat diubah itemnya atau dibatalkan (`cancelled`).
   - Hanya PO berstatus `draft` atau `cancelled` yang belum memiliki pembayaran (`paid_amount = 0`) dan belum pernah menerima barang yang dapat dihapus permanen.

### C. Cara Pakai

#### 1. Mengelola Data Supplier
1. Buka **Pembelian (PO)** (`/admin/pembelian`) → klik **Data Supplier**.
2. Klik **Tambah Supplier** (atau klik tombol **+ Supplier** langsung dari formulir pembelian).
3. Isi **Nama Supplier** *(wajib)*, **No. WhatsApp**, **Tempo (hari)** (`0` untuk tunai; menentukan tanggal jatuh tempo PO otomatis), **Alamat**, **Catatan**, serta aktifkan switch **PO Agrinas** jika pemasok berasal dari PO Agrinas. Klik **Simpan**.
4. Pada daftar supplier, Anda dapat memfilter **Semua** / **PO Agrinas** / **Supplier Lain**, mengubah status switch **PO Agrinas** secara langsung, mengubah data, atau menghapus supplier.

#### 2. Mencatat PO Bertahap atau Pembelian Langsung (`/admin/pembelian/tambah`)
1. Klik **Catat Pembelian** (dari halaman Pembelian, halaman Produk, atau tombol di Kartu Stok produk).
2. Pilih mode pencatatan di bagian atas:
   - **PO Bertahap**: untuk pemesanan ke supplier terlebih dahulu (pembayaran dan penerimaan barang dapat bertahap).
   - **Pembelian Langsung (Tunai)**: untuk belanja tunai yang barangnya langsung masuk rak saat itu juga (1 langkah langsung berstatus **Diterima** & **Lunas**).
3. Pilih **Supplier** *(pada mode Pembelian Langsung boleh memilih `Tanpa Supplier (Pembelian Tunai)`)*, tentukan **Tanggal Nota / Pembelian**, **Jatuh Tempo** *(khusus PO Bertahap)*, dan **Catatan** (misal nomor faktur).
4. Tambahkan produk dengan mengetik nama/barcode atau klik **Scan Barcode**, lalu isi **Jumlah** dan **Harga Beli (Rp)** per item. Tabel otomatis menampilkan **Est. HPP Baru** (Moving Average) dan **Subtotal**.
5. Simpan transaksi:
   - Pada **PO Bertahap**: klik **Simpan Draft** (jika belum dikirim ke supplier) atau **Pesan ke Supplier** (`ordered`). Setelah PO terbentuk, di halaman detail `/admin/pembelian/:poId` tersedia tombol **Kirim WA Supplier** (bila nomor WA supplier valid) untuk mengirim daftar pesanan PO via WhatsApp.
   - Pada **Pembelian Langsung**: klik **Terima & Lunas Sekarang**.

#### 3. Menerima Barang, Membayar Hutang, dan Retur Supplier
- Dari daftar PO (`/admin/pembelian`), klik **Terima** atau **Bayar** pada kartu/baris PO, atau buka halaman detail PO (`/admin/pembelian/:poId`) lalu klik **Terima Barang**, **Bayar Hutang**, atau **Retur Supplier**.
- **Tab Terima Barang**:
  1. Verifikasi **Tanggal Nota / Terima** dan isi **Catatan Penerimaan** (opsional, mis. nomor surat jalan).
  2. Isi **Qty Terima** (dapat sebagian atau penuh) dan sesuaikan **Harga Beli (Rp)** jika berbeda dari rencana PO. Perbandingan **HPP Lama** → **HPP Baru** tampil langsung per item.
  3. Klik **Simpan Penerimaan**.
- **Tab Bayar Hutang**:
  1. Isi **Nominal Bayar (Rp)** (atau klik **Lunasi Semua** untuk mengisi sisa tagihan penuh).
  2. Isi **Catatan Pembayaran** (misal: *Transfer BCA / Tunai kasir*) lalu klik **Catat Pembayaran**.
- **Tab Retur Supplier**:
  1. Isi **Qty Retur** pada item terkait (tidak melebihi batas **Maks** yang ditampilkan).
  2. Periksa **Total Pengurangan Tagihan**, isi **Alasan Retur** (misal: *Barang rusak / kadaluarsa*), lalu klik **Simpan Retur**.

---

## 5. Menu Stock Opname (`/admin/stock-opname`)

File terkait: `src/admin/AdminStockOpnamePage.jsx`, `src/admin/StockOpnameWorkPage.jsx`, `supabase/migrations/0016_stock_opname.sql`.

### A. Fungsi Menu
Menu **Stock Opname** digunakan untuk mencocokkan stok sistem (`products.stock_qty`) dengan jumlah barang fisik yang benar-benar ada di rak/gudang KDKMP, menghitung nilai selisih berdasarkan HPP (`unit_cost`), mendokumentasikan alasan selisih, serta menyesuaikan stok sistem secara resmi dan terkunci permanen.

### B. Alur Kerja Stock Opname

```mermaid
flowchart LR
  Buat["1. Buat Sesi Opname (create_stock_opname_session) - snapshot system_qty & unit_cost (draft)"] --> Hitung["2. Hitung Fisik & Simpan Draft (save_opname_counts) - isi physical_qty & alasan wajib bila selisih != 0"]
  Hitung -->|"Batalkan Sesi"| Batal["Dibatalkan (cancelled) - stok tidak berubah, terkunci"]
  Hitung -->|"Selesaikan Opname"| Final["3. Finalisasi (finalize_stock_opname) - samakan stock_qty = physical_qty, catat opname, status finalized & terkunci"]
```

#### Aturan Utama di Belakang Layar
1. **Empat Pilihan Cakupan Produk (`scope_type`)**:
   - **Semua Produk** (`all`): memasukkan seluruh produk KDKMP.
   - **Per Kategori** (`category`): memasukkan produk dalam satu kategori terpilih.
   - **Stok Menipis** (`low_stock`): memasukkan produk dengan `track_stock = true` dan `stock_qty <= min_stock`.
   - **Pilih Manual** (`selected`): memasukkan produk yang dicentang secara manual.
2. **Snapshot Saat Sesi Dibuat**:
   - Nomor sesi dibuat otomatis (`OPN-YYYYMMDD-XXXXXX`) dengan status **`draft`**.
   - Sistem menyalin `system_qty` dan `unit_cost` (`cost_price`) masing-masing produk ke `stock_opname_items` sebagai patokan perhitungan selisih sesi tersebut.
3. **Perhitungan Selisih & Wajib Alasan**:
   - `Selisih Qty (diff_qty)` = `physical_qty - system_qty`
   - `Nilai Selisih (diff_value)` = `diff_qty * unit_cost`
   - Jika `diff_qty !== 0`, petugas **wajib** memilih salah satu alasan selisih:
     - `rusak` (**Rusak**)
     - `kedaluwarsa` (**Kedaluwarsa**)
     - `susut` (**Susut / Menguap**)
     - `hilang` (**Hilang**)
     - `salah_input` (**Salah Input Awal**)
     - `lainnya` (**Lainnya**)
   - Jika `diff_qty === 0`, alasan otomatis kembali ke `none`.
4. **Finalisasi & Kunci Permanen (`finalize_stock_opname`)**:
   - Finalisasi hanya bisa dilakukan jika **seluruh item** sudah diisi angka fisiknya (`physical_qty IS NOT NULL`) dan **seluruh item berselisih** sudah memiliki alasan.
   - Saat finalisasi dijalankan:
     - Setiap item dengan `qty_after - qty_before !== 0` memperbarui `products.stock_qty = physical_qty` (dan otomatis menyinkronkan `stock_status` melalui trigger `0013`) serta mencatat mutasi **`opname`** ke `stock_movements`.
     - Sesi berubah menjadi **`finalized`** (`Selesai`) dan **terkunci permanen** (`guard_stock_opname_mutations` & `guard_stock_opname_item_mutations`): tidak dapat diubah ataupun dihapus lagi.
   - Sesi yang masih **`draft`** dapat dibatalkan (`Batalkan Sesi` di halaman kerja) atau dihapus dari daftar sesi.

### C. Cara Pakai

#### 1. Membuat Sesi Stock Opname Baru
1. Buka menu **Stock Opname** (`/admin/stock-opname`) atau klik pintasan **Stock Opname** di menu **Produk**.
2. Klik **Buat Sesi Opname**.
3. Pilih **Cakupan Produk**: *Semua Produk*, *Per Kategori* (pilih kategorinya), *Stok Menipis*, atau *Pilih Manual* (cari dan centang produk; tersedia tombol **Pilih Semua Tampak** dan **Kosongkan**).
4. Periksa jumlah produk yang akan masuk sesi pada kotak pratinjau, isi **Catatan Sesi (Opsional)**, lalu klik **Mulai Opname**.

#### 2. Menghitung Stok Fisik (`/admin/stock-opname/:opnameId`)
1. Gunakan kolom **Scan barcode atau cari produk...** (mendukung barcode scanner USB + `Enter`), tombol **Scan Barcode** (kamera/manual), atau filter tab **Semua**, **Belum Dihitung**, **Ada Selisih**, dan **Sesuai**.
2. Saat barcode cocok dengan item dalam sesi, kartu produk otomatis tersorot, layar menggulir ke kartu tersebut, dan kotak input angka langsung fokus untuk diisi.
3. Masukkan jumlah fisik barang di rak dengan mengetik angka, memakai tombol `-` / `+`, atau klik **Sesuai** jika jumlah fisik sama persis dengan angka **Sistem**.
4. Jika ada sisa item yang belum dihitung dan semuanya sesuai sistem, klik **Samakan Sisa = Sistem (N)** untuk mengisi semua yang masih kosong sekaligus.
5. Untuk setiap item yang menampilkan selisih (`+` hijau atau `-` merah), pilih **Alasan Selisih** *(wajib)* dan isi **Catatan Item (Opsional)** bila diperlukan.
6. Klik **Simpan Draft** di bar bawah kapan saja untuk menyimpan progres sementara tanpa mengubah stok produk.

#### 3. Menyelesaikan / Finalisasi Opname
1. Klik **Selesaikan Opname** di bar bawah.
2. Periksa ringkasan di modal **Selesaikan Stock Opname** (`Total Produk`, `Item Berubah Stok`, `Selisih Qty Bersih`, `Nilai Selisih`).
   - Jika masih ada item belum dihitung, Anda dapat langsung klik **Isi Sisa Sesuai Sistem** di dalam modal, atau tutup untuk menghitung manual.
   - Jika ada item berselisih yang belum memilih alasan, klik **Tampilkan Item Berselisih** agar langsung tersaring.
3. Setelah semua valid, klik **Konfirmasi Selesaikan** (sistem otomatis menyimpan hitungan terbaru lalu memfinalisasi sesi). Stok produk langsung diperbarui dan sesi terkunci permanen (`Selesai`).

---

## 6. Matriks Ringkas Dampak ke Stok, HPP, & Laporan

| Aksi / Menu | Dampak ke `products.stock_qty` | Tipe di `stock_movements` | Dampak ke `cost_price` (HPP) | Tercatat di Menu Laporan (`/admin/laporan`) |
|---|---|---|---|---|
| **Checkout WA Publik / Tambah Transaksi Manual** (`pending`) | Belum berubah | — | — | Statistik Checkout WA di Ringkasan (bukan Penjualan Selesai) |
| **Transaksi: Proses / Selesai** (`processing` / `completed`) | Berkurang sejumlah qty *(jika `track_stock=true` & bukan `pre-order`)* | `sale_pos` | Tidak mengubah HPP master (HPP disnapshot ke `orders.cost_total`) | Saat `completed`: masuk tab **Penjualan** & **Laba Kotor** |
| **Transaksi: Batalkan** (dari `processing`) | Bertambah kembali sejumlah yang pernah dipotong | `sale_cancel` | Tidak berubah | Tidak masuk hitungan penjualan selesai |
| **Kasir (POS): Bayar & Selesai** | Langsung berkurang *(jika `track_stock=true` & bukan `pre-order`)* | `sale_pos` | Tidak mengubah HPP master (snapshot ke `orders.cost_total`) | Masuk tab **Penjualan**, **Laba Kotor**, & **Opname & Kasir** (bila bertaut ke shift) |
| **Kasir (POS): Tutup Shift** | Tidak berubah | — | — | Masuk tab **Opname & Kasir** (rekonsiliasi kas & selisih) |
| **Pembelian: PO Draft / Dipesan** | Belum berubah | — | — | Belum masuk belanja diterima |
| **Pembelian: Terima Barang PO / Beli Langsung** | Bertambah sejumlah qty diterima | `po_receive` | Diperbarui dengan **Moving Average** | Masuk tab **Pembelian** (total belanja, supplier, & sisa hutang) |
| **Pembelian: Retur Supplier** | Berkurang sejumlah qty diretur | `po_return` | Tidak mengubah HPP master | Mengurangi total tagihan & nilai belanja PO terkait |
| **Stock Opname: Simpan Draft** | Belum berubah | — | — | Belum masuk rekap opname final |
| **Stock Opname: Selesaikan (Finalisasi)** | Disamakan persis ke `physical_qty` *(bila ada selisih)* | `opname` | Tidak mengubah HPP master (nilai selisih pakai snapshot `unit_cost`) | Masuk tab **Opname & Kasir** (selisih & rekap per alasan) dan tab **Persediaan** |
