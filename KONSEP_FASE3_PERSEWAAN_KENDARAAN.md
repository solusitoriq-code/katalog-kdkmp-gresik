# Konsep & Analisa Fase 3: Persewaan Kendaraan KDKMP (16 Desa Kec. Sidayu)

Dokumen analisa untuk pengembangan **Fase 3 (Unit Usaha Persewaan Kendaraan)** pada platform **Katalog Online KDKMP Gresik**, khusus melayani **16 KDKMP desa di Kecamatan Sidayu** dengan tetap selaras terhadap aturan arsitektur [AGENTS.md](AGENTS.md) dan batas **Free Tier Supabase & Cloudflare Pages**.

---

## 1. Ringkasan Tujuan, Cakupan Wilayah, & Armada Standar

### A. Cakupan Wilayah Fase 3
- **Fokus Operasional**: **16 desa di Kecamatan Sidayu** (dari total 21 desa di Kec. Sidayu dalam master Kemendagri `35.25`).
- **Mekanisme Aktivasi**: Layanan persewaan dikontrol oleh flag `rental_enabled` (`DEFAULT false`). Hanya 16 desa yang diaktifkan yang menampilkan banner & halaman pemesanan kendaraan; 5 desa lain di Sidayu maupun kecamatan lain tetap berjalan normal sebagai katalog gerai saja (dan tetap dapat diaktifkan sewaktu-waktu tanpa ubah skema jika kelak menyusul).
- **Total Armada Awal**: **16 desa × 4 unit = 64 unit kendaraan** (32 Tosa/Kaisar, 16 Pikap 4x4 Mahindra, 16 Truk 6 Ban Mitsubishi).

### B. Armada Standar per KDKMP Desa

Setiap KDKMP desa peserta memiliki komposisi awal standar **4 unit kendaraan**:

| No | Unit Armada | Kategori | Kapasitas Umum | Karakteristik Pakai di Kec. Sidayu |
|---:|---|---|---:|---|
| 1 | **Motor Roda 3 Tosa / Kaisar** (Unit #1) | `motor_3_roda` | ± 300–500 kg | Angkut panen sawah/tambak, galon/LPG, pakan ternak/ikan, material kecil, ke Pasar Sidayu |
| 2 | **Motor Roda 3 Tosa / Kaisar** (Unit #2) | `motor_3_roda` | ± 300–500 kg | Sama seperti Unit #1 (bisa jalan bersamaan untuk 2 penyewa berbeda) |
| 3 | **Pikap 4x4 Mahindra** | `pikap_4x4` | ± 1–1,2 ton | Medan tanggul tambak, jalan sawah/desa, logistik UMKM ke Bungah/Dukun/Ujungpangkah/Manyar |
| 4 | **Truk 6 Ban Mitsubishi (Dipo)** | `truk_6_ban` | ± 4–8 ton | Angkut gabah/pupuk/pakan partai besar, material bangunan, angkutan ke Pasar Gresik/Surabaya/Lamongan |

> **Prinsip utama Fase 3**: Tetap **tidak ribet bagi pengurus desa**, anti bentrok jadwal (*double booking*), tetap terhubung ke **WhatsApp** sebagai jalur konfirmasi akhir, serta dapat diatur tarif & statusnya oleh masing-masing KDKMP.

---

## 2. Analisa Bisnis: Dasar Tarif, Rekomendasi Harga, & Durasi Rental

### A. Jasa Penyewaan Kendaraan Dihitung Berdasarkan Apa?

Untuk kendaraan niaga/angkutan desa (berbeda dengan rental mobil pribadi perkotaan), tarif paling adil dan mudah dipahami warga ditentukan oleh **4 faktor utama**:

1. **Jenis Kendaraan & Kapasitas Muatan**
   Tosa, Pikap 4x4, dan Truk 6 Ban memiliki biaya perawatan, konsumsi BBM, dan risiko berbeda sehingga tidak bisa disamaratakan.
2. **Paket Durasi / Skema Pemakaian**
   Di desa, kebutuhan warga terbagi jelas antara angkut cepat sekali jalan dan pemakaian seharian:
   - **Per Rit (1× Jalan / Sekali Angkut)** → Sangat krusial untuk warga yang hanya perlu mengangkut 1 muatan pupuk/gabah/pasir (±2–3 jam selesai), sehingga tidak keberatan harus membayar sewa harian.
   - **Setengah Hari (6 Jam)** → Blok Pagi (`07.00–13.00` WIB) atau Siang (`13.00–19.00` WIB). Efisien karena 1 unit dapat melayani 2 penyewa dalam satu hari.
   - **Harian Kerja (12 Jam, mis. `07.00–19.00` WIB)** → **Skema utama yang paling disarankan**. Kendaraan kembali sebelum malam, pengawasan mudah, dan sopir tidak lembur.
   - **Harian Penuh (24 Jam / Multi-hari)** → Untuk kebutuhan proyek/panen beberapa hari berturut-turut (kelipatan 24 jam). **Disarankan hanya untuk Tosa dan opsional 4x4**, tidak disarankan untuk Truk 6 ban kecuali kesepakatan khusus dengan sopir.
3. **Skema Sopir (Lepas Kunci vs Dengan Sopir KDKMP)**
   - **Tosa / Kaisar**: Boleh **Lepas Kunci** (warga bawa sendiri, wajib punya SIM C & NIK terverifikasi) atau **Dengan Petugas/Sopir**.
   - **4x4 Mahindra**: **Disarankan Dengan Sopir KDKMP** sebagai setelan awal (opsi lepas kunci tetap dapat dibuka oleh admin desa per unit jika penyewanya terpercaya/internal).
   - **Truk 6 Ban Mitsubishi**: **Wajib Dengan Sopir KDKMP** (memerlukan SIM B1, keahlian muatan berat & rem angin — opsi lepas kunci dikunci nonaktif di sistem).
   - **Pemisahan Tarif Unit dan Jasa Sopir**: Pada biaya sewa, **Tarif Unit** (masuk kas KDKMP) dan **Jasa Sopir** (hak sopir) dipisahkan secara jelas. Jika penyewa memilih lepas kunci (Tosa), jasa sopir otomatis `Rp 0`.
4. **Kebijakan BBM, Tol, Parkir, & Bongkar Muat**
   - **Rekomendasi paling aman**: **Belum Termasuk BBM (*Exclude BBM*)** serta tol, parkir, dan tenaga bongkar muat ditanggung penyewa.
   - **Alasan**: Rute dari Kecamatan Sidayu sangat bervariasi (mis. dalam Desa Golokan, ke Pasar Sidayu, ke Bungah/Ujungpangkah/Dukun, hingga ke Manyar/Pasar Gresik/Surabaya/Lamongan). Jika tarif harian dibuat "include BBM", KDKMP berisiko merugi pada rute jauh atau kemahalan pada rute dekat.
   - **Pengecualian praktis**: Khusus paket **Per Rit Dalam Desa** (radius dekat), KDKMP bisa mencentang opsi *"Termasuk BBM lokal"* bila tarifnya sudah memperhitungkan bensin/solar.

### B. Mengapa Model "Tarif Dasar Web + Konfirmasi Tujuan via WhatsApp" Paling Cocok?

Menghitung tarif otomatis per kilometer (Google Maps API) berbayar dan sering meleset untuk jalan sawah/tambak. Oleh karena itu, alur paling praktis adalah:
1. Web menampilkan **Tarif Dasar Jelas** per paket durasi + estimasi jasa sopir.
2. Penyewa mengisi **Tujuan / Lokasi Muat-Bongkar** dan **Jenis Muatan**.
3. Pesanan masuk ke **WhatsApp Petugas Sewa** untuk konfirmasi ketersediaan rute, kesepakatan solar/tambahan luar kota (jika ada), dan pembayaran DP/lunas.

### C. Rekomendasi Rentang Harga & Paket Sewa (Kecamatan Sidayu & Sekitarnya)

> Nilai di bawah adalah **patokan awal yang realistis** untuk wilayah Kecamatan Sidayu dan sekitarnya. Masing-masing dari **16 KDKMP desa** tetap bebas mengubah angka serta mengaktifkan/menonaktifkan paket mana saja di halaman Admin Armada sesuai karakter wilayahnya (area tambak pesisir, sawah, maupun dekat pasar).

| Armada | Paket Durasi yang Disarankan | Rekomendasi Tarif Unit (Kas KDKMP) | Rekomendasi Jasa Sopir (Jika Pakai Sopir) | Aturan Sopir & BBM |
|---|---|---:|---:|---|
| **Motor Roda 3 Tosa / Kaisar** (2 unit) | • **Per Rit Dalam Desa** (±2 jam)<br>• **Setengah Hari** (6 jam)<br>• **Harian Kerja** (12 jam)<br>• **Harian Penuh** (24 jam) | • Rp 25.000 – Rp 35.000<br>• Rp 50.000 – Rp 75.000<br>• Rp 80.000 – Rp 120.000<br>• Rp 120.000 – Rp 150.000 | • +Rp 15.000 – Rp 25.000 / rit<br>• +Rp 50.000 / 6 jam<br>• +Rp 75.000 – Rp 100.000 / 12 jam<br>• Opsional | Bisa **Lepas Kunci** atau **Dengan Sopir**. BBM ditanggung penyewa (*kembali sesuai posisi awal*). |
| **Pikap 4x4 Mahindra** (1 unit) | • **Per Rit** (area kecamatan, ±3 jam)<br>• **Setengah Hari** (6 jam)<br>• **Harian Kerja** (12 jam)<br>• **Harian Penuh** (24 jam) | • Rp 100.000 – Rp 150.000<br>• Rp 200.000 – Rp 250.000<br>• Rp 300.000 – Rp 400.000<br>• Rp 400.000 – Rp 500.000 | • +Rp 50.000 / rit<br>• +Rp 75.000 – Rp 100.000 / 6 jam<br>• +Rp 125.000 – Rp 150.000 / 12 jam<br>• Disesuaikan per hari | Default **Dengan Sopir KDKMP** (lepas kunci bisa diaktifkan per unit oleh admin jika diizinkan). BBM ditanggung penyewa. |
| **Truk 6 Ban Mitsubishi (Dipo)** (1 unit) | • **Per Rit** (area kecamatan, ±4 jam)<br>• **Harian Kerja** (12 jam, area Kab. Gresik)<br>*(Luar kota: tarif dasar + penyesuaian di WA)* | • Rp 200.000 – Rp 300.000<br>• Rp 500.000 – Rp 700.000 | • +Rp 75.000 – Rp 100.000 / rit<br>• +Rp 150.000 – Rp 200.000 / 12 jam | **Wajib Dengan Sopir KDKMP** (tidak ada lepas kunci). Solar, tol, parkir, & kuli muat ditanggung penyewa. |

**Patokan Denda Keterlambatan (Overtime) yang Transparan** (dicantumkan di syarat sewa, diinput petugas saat selesai jika terjadi keterlambatan):
- Tosa / Kaisar: `Rp 15.000 – Rp 25.000 / jam`
- Pikap 4x4 Mahindra: `Rp 35.000 – Rp 50.000 / jam`
- Truk 6 Ban Mitsubishi: `Rp 75.000 – Rp 100.000 / jam`
- *(Aturan praktis: keterlambatan > 4 jam dihitung tambahan 1 paket harian).*

### D. Aturan Sistem Waktu & Jeda Jadwal

- **Zona Waktu**: Seluruh jadwal menggunakan `Asia/Jakarta` (WIB), format tanggal `09/11/2026` dan jam `07.00`.
- **Jam Layanan Standar**: Mengikuti pengaturan jam buka–tutup layanan persewaan KDKMP (default `07.00–19.00` WIB; paket 24 jam tetap bisa berakhir pada jam yang sama keesokan harinya).
- **Jeda Persiapan (*Buffer Time*)**: Default **60 menit** (dapat diatur per KDKMP, mis. 30–120 menit) antar pemakaian kendaraan yang sama di hari yang sama untuk pengecekan kondisi, pembersihan bak, isi BBM, atau istirahat sopir.

---

## 3. Sistem Akun Pengurus (Member) & Hak Akses Login per KDKMP

> **Klarifikasi istilah**: "Member" pada sistem ini adalah **akun pengurus/petugas internal KDKMP desa** yang login ke `/admin` untuk mengelola operasional (bukan akun login warga/penyewa). Warga penyewa tetap memesan langsung tanpa perlu login.

### A. Penyesuaian Arsitektur Akun (Tetap `1 Akun = 1 KDKMP`)

Pada Fase 1 dan Fase 2, tabel `public.admins` mengunci `village_id UNIQUE` sehingga **1 KDKMP hanya memiliki 1 akun login**. Pada Fase 3, batasan tersebut diubah dengan cara yang aman dan kompatibel penuh dengan data lama:

- **1 akun tetap hanya terikat ke 1 KDKMP** (isolasi tenant tidak berubah; pengurus Desa A tidak akan pernah bisa membuka data Desa B).
- **1 KDKMP dapat memiliki beberapa akun pengurus/petugas**, terdiri atas 1 **Manajer Utama KDKMP** (`is_primary = true`) dan beberapa **Member / Petugas Operasional** (`is_primary = false`).
- Setiap akun desa memiliki 2 saklar akses modul:
  1. `access_store` → Akses modul **Gerai** (Produk, Transaksi, Pelanggan KTP/KK, Catatan PO, Laporan Gerai, Poster Promo, Kategori, Pengaturan Gerai).
  2. `access_rental` → Akses modul **Persewaan Kendaraan** (Pesanan & Jadwal Sewa, Armada & Tarif, Laporan Sewa, Pengaturan Sewa).
- Akun `village_admin` eksisting dari Fase 1 & 2 otomatis termigrasi menjadi `is_primary = true`, `access_store = true`, `access_rental = true` (nol perubahan alur bagi koperasi yang sudah berjalan).

### B. Matriks Hak Akses

| Peran | Gerai | Persewaan Kendaraan | Kelola Member Pengurus Desa | Kelola Wilayah & Master |
|---|---|---|---|---|
| **Super Admin** | Baca-Saja (kecuali Master Produk/Kategori/Satuan) | Baca-Saja (pantau 16 desa Kec. Sidayu) | Tetapkan Manajer Utama (`is_primary`) & aktifkan sewa desa | Penuh |
| **Manajer Utama KDKMP** (`is_primary = true`) | Sesuai centang (`access_store`, default aktif) | Sesuai centang (`access_rental`, default aktif) | **Ya** (Tambah/Edit/Reset Sandi/Nonaktifkan pengurus desanya) | — |
| **Member / Petugas Gerai** (`access_store = true, access_rental = false`) | **Penuh** | Tidak tampil | Tidak | — |
| **Member / Petugas Persewaan** (`access_store = false, access_rental = true`) | Tidak tampil | **Penuh** | Tidak | — |
| **Member / Petugas Gabungan** (`access_store = true, access_rental = true`) | **Penuh** | **Penuh** | Tidak | — |

> **Catatan Isolasi Data Pelanggan**: Member dengan akses khusus Persewaan (`access_store = false`) tidak melihat daftar pembelian sembako/LPG gerai di `/admin/pelanggan`, namun tetap dapat melakukan verifikasi/pencatatan NIK penyewa langsung pada formulir pesanan sewa.

### C. Alur Pengelolaan Member oleh KDKMP

1. **Siapa yang menambah member?**
   Manajer Utama KDKMP masuk ke menu **Member** (atau Super Admin tetap dapat memantau/membantu melalui panel Wilayah jika diperlukan).
2. **Data yang diisi**:
   - Nama Lengkap Petugas (contoh: *"Pak Budi — Sopir Truk"*, *"Mbak Sari — Kasir Gerai"*)
   - Email login
   - Nomor WhatsApp petugas *(opsional)*
   - Hak Akses: centang **Gerai**, **Persewaan Kendaraan**, atau **Keduanya**.
3. **Pembuatan Akun Otomatis**:
   Mengadopsi pola aman migrasi `0020_fix_assign_village_admin_auth.sql` (RPC `SECURITY DEFINER` yang langsung mengisi `auth.users` & `auth.identities`), menampilkan kata sandi sementara acak + tombol **Salin** dan **Kirim Kredensial via WhatsApp**, serta mewajibkan ganti sandi saat login pertama.
4. **Pengaman Free Tier**:
   Dibatasi maksimal **10–15 member aktif per KDKMP** pada RPC dan mendukung tombol **Nonaktifkan** (bukan hapus paksa) agar jejak riwayat transaksi (`created_by`) tetap utuh.
5. **Pengalaman Login**:
   - Jika login sebagai **Member Persewaan saja** (`access_rental = true, access_store = false`), halaman awal `/admin` otomatis menampilkan **Ringkasan & Jadwal Persewaan**, serta sidebar/bottom nav hanya berisi menu Persewaan.
   - Jika login sebagai **Gabungan / Manajer Utama**, sidebar menampilkan menu **Gerai** dan **Persewaan**; bottom nav mobile tetap **maksimal 5 item** dengan menu tambahan masuk ke drawer **Lainnya**.

---

## 4. Alur Publik: Banner di `/{kecamatan}/{desa}` & Halaman Pemesanan

### A. Banner Persewaan Kendaraan di Halaman Katalog (`/:kecamatan/:desa`)

- **Letak**: Tepat di bawah `<StoreHeader />` (di atas area pencarian/kategori produk), sehingga langsung terlihat tanpa menghalangi katalog sembako.
- **Kondisi Tampil**: Otomatis muncul hanya pada **16 desa di Kecamatan Sidayu** (atau desa yang mengaktifkan `rental_enabled = true`) dan memiliki minimal `1` armada aktif berstatus tersedia/servis. Pada desa lain yang `rental_enabled = false`, banner tidak ditampilkan.
- **Desain Sesuai Aturan R1–R4**:
  - Warna merah-putih bersih tanpa gradient (`bg-primary-50` berbingkai `border-primary-700/25`, tombol aksi `bg-primary-700` teks putih).
  - **Zero Fluff (R1)**: Ringkas dalam 1 kartu/baris responsif (mobile bertumpuk rapi, desktop 1 baris):
    - Kiri: Ikon Truk + Judul **"Persewaan Kendaraan KDKMP"** + 1 baris ringkasan dinamis (contoh: *"4 unit armada (Tosa, 4x4, Truk) · Mulai Rp 25.000"*).
    - Kanan: Tombol target sentuh `min-h-11` **"Pesan Kendaraan →"** menuju `/{kecamatan}/{desa}/sewa`.

### B. Rute & Struktur Halaman Pemesanan (`/:kecamatan/:desa/sewa`)

- **URL Bersih**: `/{kecamatan}/{desa}/sewa` (contoh: `/sidayu/golokan/sewa`).
  - Mudah dibagikan langsung ke grup WhatsApp warga desa.
  - Dapat diikutkan pada prerender statis build khusus Kecamatan Sidayu (`dist/sidayu/{desa}/sewa.html`, maksimal 21 file — jauh di bawah batas 20.000 file Cloudflare Pages) agar preview link WhatsApp langsung menampilkan *"Persewaan Kendaraan – KDKMP Desa ..."*.
  - Halaman ini di-`lazy()` load pada `App.jsx` sehingga **0 KB tambahan** pada ukuran bundle awal katalog sembako.
  - Jika URL `/sewa` diakses pada desa yang belum mengaktifkan `rental_enabled = true`, tampil ringkasan status *"Layanan persewaan kendaraan belum tersedia di koperasi ini"* dengan 1 tombol kembali ke halaman katalog desa.
- **Isi Halaman Pemesanan**:
  1. **Breadcrumb & Tombol Kembali**: `Beranda > Kec. Sidayu > KDKMP Desa Golokan > Persewaan Kendaraan` + tautan **"← Lihat Katalog Gerai"**.
  2. **Header Layanan Sewa**: Nama KDKMP, status Buka/Tutup layanan sewa, tombol WhatsApp Petugas Persewaan, dan catatan ketentuan umum (mis. syarat KTP/BBM).
  3. **Kartu Armada Tersedia**:
     - Foto kendaraan (opsional, terkompres WebP ≤ 800 px / ≤ 100 KB; jika belum diunggah, tampil ikon ilustrasi standar sesuai jenis unit — 0 KB storage).
     - Nama unit (mis. *Tosa Kaisar #1*, *Pikap 4x4 Mahindra*, *Truk 6 Ban Mitsubishi*), kapasitas angkut, keterangan sopir (*Boleh Lepas Kunci / Dengan Sopir* atau *Wajib Sopir KDKMP*), dan badge status (`Tersedia` / `Sedang Servis`).
     - Daftar tarif paket yang aktif pada unit tersebut menggunakan komponen `<Money>` dan `tabular-nums`.
     - Tombol **"Pilih & Cek Jadwal"** (`min-h-11`).
  4. **Formulir Cek Jadwal & Pengajuan Sewa** (bisa dalam panel/drawer `Sheet` mobile-first):
     - Pilih **Paket Durasi** (*Per Rit*, *6 Jam*, *12 Jam*, *24 Jam*) + jumlah hari (jika harian).
     - Pilih **Tanggal Mulai** & **Jam Mulai**.
     - **Pengecekan Jadwal Real-Time**: Menampilkan blok jadwal yang sudah terisi pada tanggal tersebut (contoh: `18/12: 07.00–13.00 WIB (Terbooking)` — **tanpa membocorkan nama/NIK/HP penyewa lain**) serta status hijau **"Tersedia"** atau merah **"Jadwal Bentrok"**.
     - Pilih **Opsi Pengemudi**: *Dengan Sopir KDKMP* atau *Lepas Kunci* (jika unit mengizinkan).
     - Data Penyewa: **Nama Lengkap**, **NIK (16 digit)**, **No. WhatsApp Aktif**, **Tujuan / Lokasi Muat & Bongkar**, **Jenis Muatan / Catatan**, dan **Metode Pembayaran** (`Tunai` / `Transfer / QRIS`).
     - **Ringkasan Estimasi Biaya**: Rincian Tarif Unit + Jasa Sopir + Estimasi Total (`<Money>`), disertai 1 baris keterangan BBM/tol/bongkar muat.
     - Tombol **"Ajukan Sewa via WhatsApp"** → menyimpan booking ke database secara atomik (mencegah tabrakan dua pendaftar di detik yang sama) dan membuka WhatsApp ke petugas persewaan (memakai mekanisme tab baru + `WaBlockedSheet` seperti checkout Fase 2).

### C. Contoh Format Pesan WhatsApp Pengajuan Sewa

```text
Halo KDKMP Desa Golokan (Persewaan Kendaraan), saya ingin mengajukan sewa:
----------------------------------------
Kode Booking : RNT-20261218-A4B2
Armada       : Truk 6 Ban Mitsubishi Dipo
Paket        : Harian Kerja (12 Jam)
Jadwal       : 19/12/2026 07.00 – 19.00 WIB
Opsi Sopir   : Dengan Sopir KDKMP
----------------------------------------
Rincian Estimasi:
- Sewa Unit  : Rp 600.000
- Jasa Sopir : Rp 150.000
Estimasi Total : Rp 750.000
*(Belum termasuk BBM/solar, tol, & bongkar muat)*

*Data Penyewa:*
- Nama       : Pak Ahmad
- NIK        : 352509xxxxxxxxxx
- No. WA     : 081234567890
- Tujuan     : Gudang Desa Golokan -> Pasar Induk Gresik
- Muatan     : Gabah (±4 ton)
- Pembayaran : Transfer / QRIS
----------------------------------------
Mohon konfirmasi persetujuan jadwal & rincian akhirnya. Terima kasih!
```

---

## 5. Evaluasi Fitur Tambahan: Mana yang Perlu vs Tidak Perlu

Agar sistem persewaan benar-benar **mudah dipakai pengurus desa** dan tidak menjadi beban operasional:

### A. Fitur Tambahan Ringan yang Sangat Disarankan (7 Poin)

| # | Fitur Tambahan | Mengapa Perlu di Lapangan? | Kenapa Tetap Sederhana / Tidak Ribet? |
|---:|---|---|---|
| 1 | **Anti Bentrok Jadwal (*Real-Time Conflict Check*)** | Mencegah 2 warga memesan Truk/4x4/Tosa di jam yang sama. | Cukup pilih unit + tanggal + jam, sistem otomatis cek irisan waktu + jeda buffer di DB. |
| 2 | **Blokir Jadwal Internal KDKMP & Status Servis** | Armada desa sering dipakai angkut barang PO gerai atau masuk bengkel ganti oli/servis. | Admin cukup 1 klik ubah status unit ke *Sedang Servis*, atau buat entri *Blokir Internal* pada tanggal tertentu. |
| 3 | **Gunakan Ulang Data Pelanggan NIK (`village_customers`)** | Memastikan penyewa (terutama lepas kunci Tosa) jelas identitasnya & terdata rapi. | Tidak membuat tabel pelanggan baru; cukup manfaatkan `village_customers` (ketik NIK di admin → nama & no. HP terisi otomatis). |
| 4 | **Alur Status Sewa + DP/Lunas + Biaya Tambahan** | Sewa butuh kepastian: apakah baru tanya di WA, sudah disetujui, sedang jalan, atau sudah kembali & lunas. | Cukup 4 status aktif (`Menunggu` → `Terjadwal` → `Sedang Dipakai` → `Selesai` / `Dibatalkan`) + kolom DP & Biaya Tambahan/Denda. |
| 5 | **Catatan Serah Terima Ringkas (KM & BBM — Opsional)** | Menghindari selisih paham soal sisa bensin atau lecet kendaraan saat dikembalikan. | Hanya 2 isian opsional saat serah terima & kembali (KM keluar/masuk + catatan 1 baris kondisi/BBM, boleh dikosongkan). |
| 6 | **Nomor WA Khusus Persewaan (Opsional)** | Petugas kendaraan sering berbeda orang dengan kasir gerai sembako. | 1 kolom opsional di Pengaturan Sewa; jika dikosongkan otomatis memakai Nomor WA utama KDKMP. |
| 7 | **Laporan Sewa Sederhana + Ekspor CSV** | Pengurus perlu tahu pendapatan masing-masing unit & total hak jasa sopir tiap bulan. | 1 halaman laporan ringkas: Total Order, Pendapatan Unit, Jasa Sopir, Denda, rekap per unit + tombol Unduh CSV. |

### B. Fitur yang Sebaiknya TIDAK Ditambahkan (Menghindari Kerumitan)

| Fitur yang Ditolak | Alasan Penolakan |
|---|---|
| **Upload Foto KTP / SIM ke Server** | Memakan jatah Storage 1 GB & Egress 5 GB Supabase Free Tier serta rawan kebocoran dokumen pribadi. Cukup verifikasi angka **NIK 16 digit** di sistem; foto SIM/KTP dikirim langsung lewat chat WA petugas atau dicek fisik saat ambil kunci. |
| **Payment Gateway Otomatis (VA / E-Wallet API)** | Menambah biaya transaksi pihak ketiga & verifikasi rumit. Tetap pakai Tunai / Transfer Rekening KDKMP / QRIS KDKMP. |
| **Hitung Tarif Jarak Otomatis via Google Maps API** | API berbayar & sering tidak akurat di jalan usaha tani/tambak. Cukup isi tujuan teks dan sepakati penyesuaian solar/jarak di WA. |
| **Pelacakan GPS Real-Time** | Membutuhkan alat GPS tracker di tiap kendaraan serta biaya paket data/server bulanan. |
| **Modul Akuntansi Penyusutan / Cicilan / Pajak STNK** | Terlalu kompleks untuk operasional harian petugas persewaan desa. |

---

## 6. Rancangan Alur Status & Panel Admin Persewaan

### A. Siklus Status Pesanan Sewa

```mermaid
flowchart LR
    Pending["Menunggu Konfirmasi\n(Submit dari Web / WA)"] -->|Petugas Setujui| Confirmed["Disetujui / Terjadwal\n(Jadwal Terkunci)"]
    Pending -->|Tidak Jadi / Batal| Cancelled["Dibatalkan\n(Jadwal Terbuka)"]
    Confirmed -->|Kunci Diserahkan| Ongoing["Sedang Dipakai\n(Opsional: KM & BBM Keluar)"]
    Confirmed -->|Batal Sebelum Jalan| Cancelled
    Ongoing -->|Unit Kembali| Completed["Selesai\n(Opsional: KM Masuk, Overtime, Lunas)"]
```

- **Rekomendasi penguncian slot jadwal**: Baik status `Menunggu Konfirmasi` (`pending`), `Disetujui` (`confirmed`), maupun `Sedang Dipakai` (`ongoing`) **menahan slot waktu** agar dua warga tidak mengirim pengajuan WA untuk jam yang sama secara bersamaan. Jika di WA penyewa ternyata tidak jadi, petugas cukup klik **Batalkan** (1 klik) sehingga jadwal langsung terbuka kembali.

### B. Halaman Admin Persewaan

1. **`/admin/sewa` — Pesanan & Jadwal Sewa**
   - Filter tab status: `Semua`, `Menunggu`, `Terjadwal`, `Sedang Dipakai`, `Selesai`, `Dibatalkan`.
   - Mode tampilan ringkas: **Daftar Pesanan** dan **Agenda Harian/Mingguan** (melihat siapa pakai Tosa #1, Tosa #2, 4x4, atau Truk hari ini).
   - Tombol **+ Catat Sewa Manual** (untuk warga yang datang langsung ke kantor KDKMP) dan **Blokir Jadwal Internal** (untuk kegiatan operasional KDKMP atau servis).
   - Aksi 1 klik pada detail pesanan: *Setujui Jadwal*, *Catat DP / Pelunasan*, *Sesuaikan Tarif / Tambah Biaya*, *Serahkan Unit*, *Selesaikan*, *Batalkan*, dan *Kirim Pesan WA* (kirim konfirmasi jadwal / pengingat jam kembali ke penyewa).
2. **`/admin/armada` — Daftar Kendaraan & Paket Tarif**
   - Tombol cepat **"Buat 4 Armada Standar KDKMP"** untuk desa yang baru mengaktifkan fitur persewaan (langsung membuat template 2 Tosa Kaisar, 1 Pikap 4x4 Mahindra, dan 1 Truk 6 Ban Mitsubishi beserta paket tarif rekomendasi yang tinggal disesuaikan).
   - Tambah/edit unit: Nama unit, Jenis, Plat nomor *(opsional, disarankan tidak diekspos penuh atau hanya kode unit di halaman publik jika tidak diperlukan)*, Kapasitas muat, Status unit (`Tersedia` / `Servis` / `Nonaktif`), Opsi Sopir (`Wajib Sopir` vs `Boleh Lepas Kunci`), Foto unit *(opsional)*, serta daftar paket tarif (*Per Rit*, *6 Jam*, *12 Jam*, *24 Jam*).
3. **`/admin/member` — Kelola Member KDKMP** *(khusus Manajer Utama `is_primary = true`, Super Admin baca-saja)*
   - Tambah akun member baru (pilih akses: *Gerai*, *Persewaan Kendaraan*, atau *Keduanya*).
   - Ubah hak akses, reset kata sandi, atau nonaktifkan akun member.
4. **`/admin/sewa/laporan` (atau tab `Persewaan` di `/admin/laporan`)**
   - Filter rentang tanggal + filter unit armada + unduh CSV UTF-8 BOM.
   - Menampilkan total sewa selesai, **Pendapatan Unit**, **Total Jasa Sopir**, **Biaya Tambahan/Denda**, **Sisa Belum Lunas**, dan performa per unit.
5. **`/admin/sewa/pengaturan` (atau bagian baru di `/admin/pengaturan`)**
   - Status/saklar aktifkan **Layanan Persewaan Kendaraan** (terbatas untuk desa yang diaktifkan pada pilot 16 desa Kec. Sidayu).
   - Nomor WA Khusus Persewaan *(opsional)*, Jam Operasional Sewa, Jeda Persiapan antar jadwal (menit), dan teks Syarat & Ketentuan Sewa singkat.
6. **Pantauan Super Admin (`/admin/wilayah` & `/admin/sewa`)**
   - Super Admin dapat mengaktifkan/menonaktifkan hak layanan persewaan (`rental_enabled`) bagi 16 desa di Kec. Sidayu serta memantau ringkasan sewa lintas 16 desa secara baca-saja (*read-only*).

---

## 7. Ringkasan Dampak Teknis & Batas Free Tier

### A. Rencana Perubahan Skema Database (Lanjutan Migrasi `0025+`)

1. **Tabel `public.admins` (diperbarui)**:
   - Lepas constraint `UNIQUE` pada `village_id`, ganti dengan partial unique index: maksimal 1 baris `is_primary = true` per `village_id` (`WHERE role = 'village_admin' AND is_primary = true`).
   - Tambah kolom: `full_name`, `phone`, `is_primary`, `access_store`, `access_rental`, `is_active`.
   - Tambah helper RLS: `is_village_member(vid)`, `can_access_store(vid)`, `can_access_rental(vid)`, `can_manage_members(vid)`.
2. **Tabel `public.villages` (diperbarui)**:
   - Tambah kolom: `rental_enabled`, `rental_whatsapp_number`, `rental_opening_hour`, `rental_closing_hour`, `rental_buffer_minutes`, `rental_terms`.
3. **Tabel Baru**:
   - `public.vehicles` — master unit armada per `village_id`.
   - `public.vehicle_rate_plans` — paket tarif & jasa sopir per `vehicle_id`.
   - `public.vehicle_bookings` — transaksi sewa warga & blokir jadwal internal, tanpa akses `SELECT` bagi `anon`.
4. **RPC Publik & Atomik**:
   - `get_village_rental_catalog(p_kecamatan, p_desa)` → mengembalikan profil sewa KDKMP, daftar armada aktif, paket tarif, dan **hanya rentang waktu terisi** (bebas PII warga).
   - `submit_public_vehicle_booking(...)` → memakai `pg_advisory_xact_lock` per `vehicle_id` untuk menjamin **0 bentrok jadwal**, memvalidasi NIK 16 digit & aturan sopir, menyimpan booking `pending`, dan menyinkronkan data warga ke `village_customers`.

### B. Kelayakan Free Tier (16 Desa Kecamatan Sidayu)

| Sumber Daya Free Tier | Batas Gratis | Estimasi Tambahan Fase 3 (16 Desa Sidayu) | Status |
|---|---|---|---|
| **Supabase Database** | 500 MB | 64 unit armada + ±256 baris tarif + ~2.000 booking/tahun ≈ **< 1 MB** | Sangat aman (< 0,2%) |
| **Supabase Auth** | 50.000 MAU | ±3–4 akun pengurus per desa (≈48–64 akun aktif) | Sangat aman (< 0,15%) |
| **Supabase Storage & Egress** | 1 GB / 5 GB | Maks. 64 foto unit × ≤ 100 KB WebP ≈ **≤ 6,4 MB** (atau pakai ikon standar 0 KB) | Sangat aman |
| **Cloudflare Pages Bundle & Files** | ≤ 200 KB gzip awal · 20.000 file | Halaman `/sewa` di-`lazy()` load; prerender Kec. Sidayu hanya +21 file | Tetap di bawah batas |

---

## 8. Usulan Pentahapan Sesi Implementasi & Keputusan untuk Dianalisa

### A. Rencana Pembagian Sesi (Jika Konsep Disetujui)

| Sesi | Fokus Pekerjaan | Estimasi |
|---|---|---|
| `F3-01` | **Multi-Member & RBAC Gerai/Persewaan** (`0025`): perluasan `admins`, helper RLS `can_access_store`/`can_access_rental`, RPC manajemen member desa, halaman `/admin/member`, & penyesuaian navigasi `AdminLayout`. | Berat |
| `F3-02` | **Fondasi DB Persewaan Kendaraan** (`0026`): kolom sewa di `villages`, tabel `vehicles`, `vehicle_rate_plans`, `vehicle_bookings`, RPC publik & admin anti double-booking, serta paritas mode demo. | Berat |
| `F3-03` | **Admin Armada, Paket Tarif, & Pengaturan Sewa**: `/admin/armada` (termasuk tombol *Buat 4 Armada Standar*), paket tarif unit + sopir, dan pengaturan layanan sewa. | Sedang |
| `F3-04` | **Banner `/{kec}/{desa}` & Halaman Pemesanan Publik `/{kec}/{desa}/sewa`**: komponen banner R1–R4, kartu armada, cek jadwal real-time, form NIK/tujuan/muatan, pesan WA, & prerender meta OG. | Berat |
| `F3-05` | **Admin Operasional Sewa, Agenda, Laporan CSV, & QA**: `/admin/sewa` (ubah status, catat manual, blokir jadwal, KM/BBM, DP/lunas), laporan sewa + CSV, serta audit R1–R4 & viewport 360/768/1280. | Berat |

### B. Poin Keputusan yang Perlu Dikonfirmasi Sebelum Coding

1. **Penguncian Slot saat `Menunggu Konfirmasi` (`pending`)**:
   Apakah pengajuan baru dari web (`pending`, sebelum petugas membalas WA) langsung menahan slot jadwal agar tidak direbut orang lain, atau baru mengunci setelah petugas klik *Setujui*? *(Rekomendasi: langsung tahan slot, dengan tombol Batalkan 1 klik jika penyewa batal di WA).*
2. **Skema Harga & Durasi**:
   Apakah kombinasi 4 paket (**Per Rit**, **6 Jam**, **12 Jam**, **24 Jam**) dengan kebijakan **belum termasuk BBM** dan pemisahan **Tarif Unit + Jasa Sopir** sudah sesuai kebutuhan KDKMP di lapangan?
3. **Aturan Lepas Kunci untuk Pikap 4x4 Mahindra**:
   Apakah defaultnya **Wajib Sopir KDKMP** (sama seperti Truk) atau boleh diatur fleksibel per desa? *(Rekomendasi: default Wajib Sopir, tapi admin desa diberi saklar per unit khusus 4x4 & Tosa; Truk tetap terkunci Wajib Sopir).*
4. **Pembuat Akun Member Pengurus & Pengaktifan 16 Desa Sidayu**:
   - Apakah **Manajer Utama KDKMP desa** berhak langsung menambah/menonaktifkan member pengurus Gerai & Persewaan di desanya sendiri (maks. 10–15 akun/desa), atau tetap lewat Super Admin? *(Rekomendasi: Manajer Utama KDKMP bisa kelola member pengurus desanya sendiri).*
   - Apakah saklar aktif layanan sewa (`rental_enabled`) untuk **16 desa di Kec. Sidayu** dikunci pengaktifannya oleh **Super Admin** (supaya 5 desa non-peserta tidak salah mengaktifkan), atau bebas dinyalakan tiap desa? *(Rekomendasi: `rental_enabled` dikontrol Super Admin pada tab Koperasi Kec. Sidayu; jika aktif, Manajer Utama desa bebas mengatur armada, tarif, & buka/tutup sementara layanan sewanya).*
5. **Penanda di Beranda / Daftar Desa (`/` & `/sidayu`)**:
   Apakah cukup banner di dalam halaman `/sidayu/{desa}`, atau kartu 16 desa tersebut di `/sidayu` juga perlu badge kecil *"Sewa Kendaraan"*?
6. **Penamaan Menu di Admin**:
   Apakah di sidebar/menu admin lebih nyaman memakai label **Member Pengurus** atau **Petugas / Staf KDKMP** agar tidak tertukar dengan "Anggota Koperasi (warga)"?
