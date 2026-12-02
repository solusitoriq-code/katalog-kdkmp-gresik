# Rencana Optimasi Free Tier & Stabilitas (`OPT-01` – `OPT-03`)

Dokumen penghubung antar-sesi chat untuk mengeksekusi hasil audit gabungan **Cloudflare Dashboard**, **Supabase Dashboard**, dan **`supabase_logs.json`**. Prompt siap pakai per sesi tersedia di [PROMPTS_OPTIMASI_FREE_TIER.md](PROMPTS_OPTIMASI_FREE_TIER.md).

Aturan eksekusi di setiap sesi baru:
1. Baca [AGENTS.md](../AGENTS.md) dan file ini **sebelum mengubah kode** (hemat konteks: jangan baca ulang seluruh repo di luar file scope sesi aktif).
2. Kerjakan **hanya 1 sesi** sesuai instruksi user (`OPT-01`, `OPT-02`, atau `OPT-03`).
3. Jalankan `npm run lint`, `npm test`, `npm run build`, serta audit R4 (`gradient|bg-linear|bg-radial|bg-conic|\bfrom-\w|\bvia-\w`).
4. Centang checklist sesi, ubah status di tabel ringkasan menjadi `DONE`, dan tulis **maks. 10 baris** di bagian **Log Handoff Antar-Sesi** (+ catat ringkas di [PROGRESS_FASE2.md](../PROGRESS_FASE2.md)).

---

## Ringkasan Sesi

| Sesi | Fokus | Status | Prasyarat | Output Utama |
|---|---|---|---|---|
| `OPT-01` | Fix bug `DELETE` cascade DB (`0019`) + Cache Auth/Profile & payload Opname | `DONE` | — | Migrasi `0019`, update `api.js` & `AuthContext.jsx` |
| `OPT-02` | Dynamic import `demoData.js` (`229,5 KB`) & pisah API Publik vs Admin | `DONE` | `OPT-01` selesai | `src/lib/publicApi.js`, chunk publik jauh lebih kecil |
| `OPT-03` | Optimasi chunk katalog, cache header `public/_headers`, & `sitemap.xml` | `DONE` | `OPT-02` selesai | `public/_headers`, lazy `CheckoutSheet`, `dist/sitemap.xml` |

---

## Ringkasan Temuan Audit (Konteks Ringkas untuk Sesi Baru)

1. **`supabase_logs.json` (500 entri, `2026-12-02 03:24Z–05:09Z`):**
   - **Bug nyata (`DATABASE 7.4% errors`):** `DELETE /rest/v1/stock_opnames` gagal `5×` berturut-turut dengan `HTTP 500` / Postgres `P0002` (`"Sesi stock opname tidak ditemukan."`). Akar masalah: di `0016_stock_opname.sql`, `stock_opname_items` memakai `ON DELETE CASCADE`; saat baris induk dihapus, trigger `BEFORE DELETE` anak (`guard_stock_opname_item_mutations`) melakukan `SELECT * FROM stock_opnames` sebelum memeriksa `v_via_rpc` dan mendapati induk sudah terhapus. Pola identik juga ada di `0015_suppliers_and_purchase_orders.sql` (`guard_purchase_order_item_mutations`).
   - **Beban Auth/Profile berulang:** `/rest/v1/admins` (`115×`) dan `/rest/v1/villages` (`115×`) dipanggil sangat sering karena `AuthContext.jsx` memicu `loadSessionAndProfile` dari `getAdminSession()` sekaligus `onAuthStateChange()`, sementara `getAdminProfile` di `api.js` belum memiliki cache/deduplikasi in-flight.
   - **Seluruh RPC (`0001`–`0018`) sehat:** Semua panggilan RPC (`get_village_catalog`, `get_operational_report`, `receive_purchase_order`, `create_stock_opname_session`, `adopt_master_product`, dll.) mengembalikan HTTP `200`. `AUTH 13.0% warnings` hanya berasal dari `1×` `400 refresh_token` kedaluwarsa.
2. **Cloudflare `Performance` & `Cache`:**
   - Chunk bersama (`recentVillages-*.js` + `storeHours-*.js`, `454,84 kB` / `110,97 kB` gzip) menjadi penyumbang transfer terbesar (`~3,35 MB` dari `9,96 MB`) karena `src/lib/api.js` (`170,9 KB`) meng-import `src/lib/demoData.js` (`229,5 KB`) secara statis dan menggabungkan API publik + admin.
   - `/logo-kdkmp.jpg` (`1,85 MB` / `127` req) dan `/manifest.json` (`41` req) sering memicu `304 Not Modified` karena `public/_headers` baru mengatur `/assets/*`.
   - `CheckoutSheet` (`checkoutUtils` `10,99 kB`) dan `NotFoundPage` (`0,40 kB`) ikut dimuat sebagai chunk terpisah di `/sidayu/golokan`.

---

## Detail & Checklist Per Sesi

### Sesi `OPT-01` — Perbaikan DB Cascade Delete (`0019`) & Cache Auth/Profile
**Scope file:** `supabase/migrations/0019_fix_cascade_delete_guards.sql`, `supabase/README.md`, `src/lib/api.js`, `src/admin/AuthContext.jsx`, `src/admin/admin.test.jsx`, `src/lib/dataLayer.test.js`.
- [x] Buat migrasi `0019_fix_cascade_delete_guards.sql`:
  - Perbaiki `guard_stock_opname_item_mutations()` (cek `IF v_via_rpc` di baris paling atas sebelum `SELECT * FROM stock_opnames`) dan `guard_stock_opname_mutations()` + `guard_purchase_order_mutations()` / `guard_purchase_order_item_mutations()` agar cascade `DELETE` dari header berstatus `draft` (yang sudah lolos RLS & validasi header) tidak memicu `P0002` (mis. lewat GUC lokal `app.deleting_opname_id` / `app.deleting_po_id` atau menghapus anak di trigger `BEFORE DELETE` header saat `OLD.status = 'draft'`).
  - Tambah RPC atomik `delete_stock_opname_session(p_opname_id UUID)` (dan `delete_purchase_order(p_po_id UUID)` untuk draft tanpa penerimaan) dengan `SECURITY DEFINER`, `is_village_admin`, `FOR UPDATE`, serta `SET LOCAL app.via_opname_rpc = '1'`.
- [x] Update `deleteStockOpnameSession` di `src/lib/api.js` agar memanggil RPC `delete_stock_opname_session` di mode live (tetap aman jika fallback diperlukan, paritas demo terjaga).
- [x] Tambah cache TTL + *in-flight deduplication* pada `getAdminProfile` di `src/lib/api.js` (invalidasi pada `signOutAdmin`, `updateAdminVillageSettings`, dan mutasi wilayah/admin di `AdminWilayahPage`).
- [x] Perbaiki `src/admin/AuthContext.jsx` agar tidak memanggil `getAdminProfile` ganda pada mount (`getAdminSession` + `onAuthStateChange` `INITIAL_SESSION`) maupun saat `TOKEN_REFRESHED` jika `user.id` tidak berubah.
- [x] Ringankan `listStockOpnames` di `src/lib/api.js`: hapus join bersarang `items:stock_opname_items(...)` di daftar ringkasan (cukup pakai `total_items`, `total_diff_qty`, `total_diff_value` pada `stock_opnames`; detail item tetap via `getStockOpnameById`). Verifikasi dulu pemakaian properti `.items` di `AdminStockOpnamePage.jsx`.
- [x] Tambah/perbarui unit test (`dataLayer.test.js` & `admin.test.jsx`), lalu jalankan `npm run lint`, `npm test`, `npm run build`, dan audit R4.

**Tindakan manual user setelah `OPT-01`:** Jalankan `supabase/migrations/0019_fix_cascade_delete_guards.sql` di SQL Editor Supabase live.

---

### Sesi `OPT-02` — Dynamic Import `demoData.js` & Pemisahan API Publik vs Admin
**Scope file:** `src/lib/publicApi.js`, `src/lib/demoConstants.js` (jika perlu konstanta ringan tanpa data), `src/lib/api.js`, `src/pages/HomePage.jsx`, `src/pages/SubdistrictPage.jsx`, `src/pages/VillageCatalogPage.jsx`, `src/features/checkout/CheckoutSheet.jsx`, `src/features/checkout/checkoutSubmit.js`, test terkait.
- [x] Pastikan `isDemoActive()` / `isDemoMode()` di jalur publik & admin memuat `demoData.js` via `await import('./demoData')` secara dinamis, bukan static `import { ... } from './demoData'` di top-level.
- [x] Pisahkan konstanta ringan (`SUPER_ADMIN_USER_ID`, `ORDER_STATUSES`) bila masih dibutuhkan secara sinkron tanpa menarik 229,5 KB fixture simulasi.
- [x] Buat `src/lib/publicApi.js` berisi `getSubdistricts`, `getVillageDirectory`, `getVillageCatalog`, `recordOrderLog`, `createOrder` (+ invalidasi cache terkait) yang bebas dari kode admin (POS, PO, Stock Opname, Reports, Master Products, `image.js`).
- [x] Arahkan `HomePage.jsx`, `SubdistrictPage.jsx`, `VillageCatalogPage.jsx`, dan komponen checkout publik untuk meng-import dari `src/lib/publicApi.js`; pertahankan re-export di `src/lib/api.js` agar impor admin & test eksisting tidak pecah.
- [x] Verifikasi hasil `npm run build`: cek ukuran chunk publik di `dist/assets/` dan pastikan string fixture demo (`KDKMP Desa Golokan`) **tidak** masuk ke chunk utama publik maupun `AdminApp`.
- [x] Jalankan `npm run lint`, `npm test`, `npm run build`, dan audit R4.

---

### Sesi `OPT-03` — Cache Header Cloudflare, Chunk Katalog, & `sitemap.xml`
**Scope file:** `public/_headers`, `public/robots.txt`, `src/pages/VillageCatalogPage.jsx`, `src/lib/wilayahMeta.js`, `scripts/prerenderWilayahHtml.js`, `src/lib/wilayahMeta.test.js`.
- [x] Perbarui `public/_headers`: pertahankan `/assets/*` `immutable` dan tambahkan `Cache-Control: public, max-age=86400, stale-while-revalidate=604800` untuk `/logo-kdkmp.jpg`, `/manifest.json`, `/robots.txt`, dan `/sitemap.xml` (tanpa rule wildcard atau `404.html`).
- [x] Lazy-load `CheckoutSheet` (dan evaluasi `CartSheet` / `NotFoundPage`) di `VillageCatalogPage.jsx` agar `checkoutUtils` hanya diunduh saat pembeli membuka checkout/keranjang, serta hilangkan chunk mikro `0,2–0,4 kB` yang tidak perlu.
- [x] Tambah generator `sitemap.xml` (menggunakan `resolveSiteUrl` dan `buildWilayahRouteMetas` dari `wilayahMeta.js`) ke `dist/sitemap.xml` saat `npm run build`, serta tambahkan `Sitemap:` pada `public/robots.txt`.
- [x] Tambah unit test untuk `buildSitemapXml` & output `dist/sitemap.xml` di `wilayahMeta.test.js`.
- [x] Jalankan `npm run lint`, `npm test`, `npm run build`, audit R4, serta cek isi `dist/_headers` dan `dist/sitemap.xml`.

---

## Prompt Siap Pakai untuk Sesi Chat Baru

Copy-paste salah satu prompt singkat berikut di chat baru secara berurutan:

- **Chat Baru 1:** `Baca AGENTS.md dan docs/PLAN_OPTIMASI_FREE_TIER.md, lalu kerjakan hanya Sesi OPT-01 sampai verifikasi lulus dan update log handoff.`
- **Chat Baru 2:** `Baca AGENTS.md dan docs/PLAN_OPTIMASI_FREE_TIER.md, lalu kerjakan hanya Sesi OPT-02 sampai verifikasi lulus dan update log handoff.`
- **Chat Baru 3:** `Baca AGENTS.md dan docs/PLAN_OPTIMASI_FREE_TIER.md, lalu kerjakan hanya Sesi OPT-03 sampai verifikasi lulus dan update log handoff.`

---

## Log Handoff Antar-Sesi

> Setiap sesi yang selesai wajib menambah ringkasan maks. 10 baris di bawah ini agar sesi berikutnya langsung paham tanpa membaca ulang seluruh riwayat.

- **Perencanaan · 2026-12-02:** Baseline sebelum `OPT-01`: `npm test` lulus `17` file / `200` test, `dist/assets/index-*.js` `89,83 kB` gzip, `dist/assets/storeHours-*.js` `110,97 kB` gzip (masih membawa `demoData.js` `229,5 KB` & API admin). Siap eksekusi `OPT-01` di chat baru.
- **Selesai `OPT-01` · 2026-12-02:**
  - `supabase/migrations/0019_fix_cascade_delete_guards.sql` (+ `supabase/README.md`): perbaiki `guard_stock_opname_mutations`/`guard_stock_opname_item_mutations` & `guard_purchase_order_mutations`/`guard_purchase_order_item_mutations` (`v_via_rpc` di atas, `app.deleting_*_id` + hapus item anak sebelum header dihapus), plus RPC `delete_stock_opname_session(UUID)` & `delete_purchase_order(UUID)` (`SECURITY DEFINER`, `FOR UPDATE`, `is_village_admin`).
  - `src/lib/api.js`: `deleteStockOpnameSession` memanggil RPC `delete_stock_opname_session` (fallback aman hanya jika `PGRST202`/`42883`, demo tetap utuh); `getAdminProfile` memakai cache TTL (`DEFAULT_TTL_MS`) + *in-flight deduplication* + `invalidateAdminProfileCache` di auth/profil/wilayah; `getAdminStockOpnames` pakai `OPNAME_LIST_LIVE_SELECT` tanpa join `stock_opname_items`; `onAdminAuthStateChange` meneruskan `(session, event)`.
  - `src/admin/AuthContext.jsx`: tambah `createAuthProfileCoordinator` & `subscribeAuthSession` untuk mencegah `getAdminProfile` ganda pada mount (`getAdminSession` + `INITIAL_SESSION`) dan `TOKEN_REFRESHED` saat `user.id` sama.
  - Verifikasi: `npm run lint` (0 error), `npm test` (`17` file / `203` test), `npm run build` (`index-IOeoaiKJ.js` `89,83 kB` gzip, `storeHours-BsNBuxJ9.js` `111,44 kB` gzip, `AdminApp-Di5eZml_.js` `97,16 kB` gzip), audit R4 (0 temuan produksi). Catatan: migrasi `0019` belum dijalankan ke Supabase live; siap lanjut `OPT-02`.
- **Selesai `OPT-02` · 2026-12-02:**
  - `src/lib/demoConstants.js` & `src/lib/demoData.js`: pisahkan konstanta ringan (`SUPER_ADMIN_USER_ID`, `ORDER_STATUSES`, `DEMO_SESSION_KEY`, `readDemoSession`) tanpa menarik data simulasi.
  - `src/lib/publicApi.js` & halaman/checkout publik (`HomePage.jsx`, `SubdistrictPage.jsx`, `VillageCatalogPage.jsx`, `checkoutSubmit.js`): pisahkan `getSubdistricts`, `getVillageDirectory`, `getVillageCatalog`, `recordOrderLog`, `createOrder` (+ `invalidateVillageCatalogCache`/`invalidateSubdistrictCache`/`invalidatePublicCache`) bebas kode admin/`image.js`; muat `demoData.js` via `await import('./demoData')` saat `isDemoActive()` `true`.
  - `src/lib/api.js` & test (`dataLayer.test.js`, `checkout.test.jsx`, `admin.test.jsx`): hapus static import/export `demoData.js` (dynamic `loadDemoData()` hanya di branch demo/DEV fallback), pertahankan re-export fungsi publik + konstanta di `api.js`, arahkan helper test `resetDemo*`/`getDemoStorageObject` langsung ke `demoData.js`, dan tambah test `OPT-02`.
  - Perbandingan chunk gzip (sebelum vs sesudah): `storeHours-*.js` turun `111,44 kB` → `61,95 kB` (`-49,49 kB` / `-44,4%`), `index-*.js` `89,84 kB` → `89,88 kB`, `VillageCatalogPage-*.js` `10,02 kB` → `10,02 kB`, `AdminApp-*.js` `97,16 kB` → `116,06 kB` (`api.js` pindah dari shared chunk ke admin), dan `demoData-BuvQFCCp.js` terpisah menjadi chunk lazy `28,87 kB` gzip (`0` fixture `demoData` di chunk publik maupun `AdminApp`, hanya placeholder input form di admin).
  - Verifikasi: `npm run lint` (0 error), `npm test` (`17` file / `205` test), `npm run build` (`374` HTML prerender), audit R4 (`0` temuan produksi). Siap lanjut `OPT-03`.
- **Selesai `OPT-03` · 2026-12-02:**
  - `public/_headers` & `public/robots.txt`: pertahankan `/assets/*` `immutable`, tambah `Cache-Control: public, max-age=86400, stale-while-revalidate=604800` untuk `/logo-kdkmp.jpg`, `/manifest.json`, `/robots.txt`, `/sitemap.xml` (tanpa `404.html` atau `_redirects`), serta tambah `Sitemap: https://kdkmpgresik.my.id/sitemap.xml`.
  - `src/pages/VillageCatalogPage.jsx` & `src/App.jsx`: lazy-load `CheckoutSheet` (`Suspense` hanya aktif saat checkout dibuka + prefetch `loadCheckoutSheet` saat keranjang dibuka), `CartSheet` tetap di chunk katalog karena berbagi `CartContent`/`CartRevalidationBanner` agar tidak membuat chunk mikro baru, dan impor `NotFoundPage` secara statis di `App.jsx` sehingga chunk mikro `NotFoundPage-*.js` (`0,40 kB`) hilang (catatan: `reservedSlugs` `0,13 kB` & `useDebouncedValue` `0,22 kB` tetap otomatis dipisah Rolldown; percobaan `codeSplitting` manual malah memicu `rolldown-runtime` `0,59 kB` atau menarik `checkoutUtils`).
  - `src/lib/wilayahMeta.js`, `scripts/prerenderWilayahHtml.js`, & `src/lib/wilayahMeta.test.js`: tambah `escapeXml` & `buildSitemapXml`, `writeSitemapFile` di `closeBundle()` untuk menghasilkan `dist/sitemap.xml` (`375` `<loc>`: root + `18` kec. + `356` desa/kelurahan), dan 2 test sitemap di `wilayahMeta.test.js`.
  - Perbandingan chunk: `VillageCatalogPage-*.js` turun `10,02 kB` → `8,23 kB` gzip (`-17,9%`), `CheckoutSheet-Do5uhruF.js` (`2,99 kB` gzip) & `checkoutUtils-YH_K-PAb.js` (`1,00 kB` gzip) hanya dimuat saat membuka keranjang/checkout.
  - Verifikasi: `npm run lint` (0 error), `npm test` (`17` file / `207` test), `npm run build` (`374` HTML + `sitemap.xml`), audit R4 (`0` temuan produksi), cek `dist/_headers` & `dist/sitemap.xml` (`375` URL, tanpa `404.html`/`_redirects`). Sesi `OPT-01`–`OPT-03` selesai.
