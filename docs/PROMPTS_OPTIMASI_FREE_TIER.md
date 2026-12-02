# Prompt Eksekusi Per Sesi: Optimasi Free Tier (`OPT-01` – `OPT-03`)

Gunakan file ini untuk memulai **chat sesi baru** per tahap agar penggunaan token hemat dan setiap sesi tetap terhubung lewat [PLAN_OPTIMASI_FREE_TIER.md](PLAN_OPTIMASI_FREE_TIER.md).

Urutan eksekusi wajib: **`OPT-01` → `OPT-02` → `OPT-03`**.

---

## Sesi 1 — `OPT-01`: Perbaikan Bug DB Cascade Delete (`0019`) & Cache Auth/Profile

**Prasyarat:** Tidak ada (`TODO` awal).

### Prompt Siap Pakai (`OPT-01`)
```text
Baca AGENTS.md dan bagian OPT-01 + Log Handoff di docs/PLAN_OPTIMASI_FREE_TIER.md. Kerjakan HANYA scope Sesi OPT-01:

1. Buat supabase/migrations/0019_fix_cascade_delete_guards.sql (+ catat di supabase/README.md) untuk memperbaiki bug DELETE HTTP 500 / P0002 akibat ON DELETE CASCADE di 0016_stock_opname.sql (guard_stock_opname_item_mutations) dan pencegahan pola yang sama di 0015_suppliers_and_purchase_orders.sql (guard_purchase_order_item_mutations), serta tambah RPC delete_stock_opname_session(p_opname_id UUID) & delete_purchase_order(p_po_id UUID).
2. Perbarui deleteStockOpnameSession di src/lib/api.js memakai RPC delete_stock_opname_session (paritas demo tetap aman).
3. Tambah cache TTL + in-flight deduplication pada getAdminProfile di src/lib/api.js (invalidasi saat signOutAdmin / mutasi profil/wilayah) dan hentikan pemanggilan ganda getAdminProfile di src/admin/AuthContext.jsx (mount + TOKEN_REFRESHED saat user.id tidak berubah).
4. Ringankan listStockOpnames di src/lib/api.js dengan menghapus join bersarang items jika AdminStockOpnamePage.jsx tidak memerlukannya pada tampilan daftar (detail tetap via getStockOpnameById).
5. Tambah/perbarui unit test di src/lib/dataLayer.test.js dan src/admin/admin.test.jsx.

Verifikasi wajib: npm run lint, npm test, npm run build, dan audit R4. Setelah lulus, centang checklist OPT-01, ubah status menjadi DONE, dan catat handoff ringkas (maks. 10 baris) di docs/PLAN_OPTIMASI_FREE_TIER.md serta PROGRESS_FASE2.md. Jangan kerjakan OPT-02/OPT-03.
```

**Catatan setelah `OPT-01` selesai:** Jalankan isi file `supabase/migrations/0019_fix_cascade_delete_guards.sql` di **Supabase SQL Editor** agar perbaikan `DELETE` aktif di database live.

---

## Sesi 2 — `OPT-02`: Dynamic Import `demoData.js` & Pemisahan API Publik vs Admin

**Prasyarat:** `OPT-01` berstatus `DONE` (baca `Log Handoff Antar-Sesi` di [PLAN_OPTIMASI_FREE_TIER.md](PLAN_OPTIMASI_FREE_TIER.md)).

### Prompt Siap Pakai (`OPT-02`)
```text
Baca AGENTS.md dan bagian OPT-02 + Log Handoff di docs/PLAN_OPTIMASI_FREE_TIER.md. Kerjakan HANYA scope Sesi OPT-02:

1. Buat src/lib/publicApi.js berisi fungsi publik (getSubdistricts, getVillageDirectory, getVillageCatalog, recordOrderLog, createOrder + invalidasi cache terkait) yang bebas dari kode admin (POS, PO, Opname, Laporan, Master Products, image.js).
2. Arahkan HomePage.jsx, SubdistrictPage.jsx, VillageCatalogPage.jsx, dan fitur checkout publik untuk meng-import dari src/lib/publicApi.js; pertahankan re-export di src/lib/api.js agar impor admin dan test eksisting tetap kompatibel.
3. Ubah pemuatan src/lib/demoData.js di publicApi.js dan api.js menjadi dynamic import (await import('./demoData')) yang hanya dipanggil saat isDemoActive() bernilai true. Pisahkan konstanta ringan (mis. SUPER_ADMIN_USER_ID, ORDER_STATUSES) ke modul kecil jika masih dibutuhkan secara sinkron tanpa menarik 229,5 KB data simulasi.
4. Verifikasi ukuran bundle di dist/assets/ setelah npm run build dan pastikan fixture demo (mis. string 'KDKMP Desa Golokan') tidak masuk ke chunk utama publik maupun AdminApp.

Verifikasi wajib: npm run lint, npm test, npm run build, dan audit R4. Setelah lulus, centang checklist OPT-02, ubah status menjadi DONE, dan catat handoff ringkas (maks. 10 baris, termasuk perbandingan ukuran chunk gzip sebelum vs sesudah) di docs/PLAN_OPTIMASI_FREE_TIER.md serta PROGRESS_FASE2.md. Jangan kerjakan OPT-03.
```

---

## Sesi 3 — `OPT-03`: Cache Header Cloudflare, Chunk Katalog, & `sitemap.xml`

**Prasyarat:** `OPT-02` berstatus `DONE` (baca `Log Handoff Antar-Sesi` di [PLAN_OPTIMASI_FREE_TIER.md](PLAN_OPTIMASI_FREE_TIER.md)).

### Prompt Siap Pakai (`OPT-03`)
```text
Baca AGENTS.md dan bagian OPT-03 + Log Handoff di docs/PLAN_OPTIMASI_FREE_TIER.md. Kerjakan HANYA scope Sesi OPT-03:

1. Perbarui public/_headers: pertahankan /assets/* immutable dan tambahkan Cache-Control: public, max-age=86400, stale-while-revalidate=604800 untuk /logo-kdkmp.jpg, /manifest.json, /robots.txt, dan /sitemap.xml (tanpa membuat 404.html atau rule /* /index.html 200).
2. Lazy-load CheckoutSheet (dan cek efisiensi chunk NotFoundPage / CartSheet) di src/pages/VillageCatalogPage.jsx agar kode checkout hanya diunduh saat pembeli membuka checkout/keranjang dan tidak membentuk chunk mikro yang tidak perlu.
3. Tambah generator sitemap.xml di src/lib/wilayahMeta.js & scripts/prerenderWilayahHtml.js untuk mencetak dist/sitemap.xml saat npm run build menggunakan resolveSiteUrl dan buildWilayahRouteMetas, serta tambahkan baris Sitemap di public/robots.txt.
4. Tambah unit test untuk sitemap di src/lib/wilayahMeta.test.js.

Verifikasi wajib: npm run lint, npm test, npm run build, audit R4, serta cek isi dist/_headers dan dist/sitemap.xml. Setelah lulus, centang checklist OPT-03, ubah status menjadi DONE, dan catat handoff final (maks. 10 baris) di docs/PLAN_OPTIMASI_FREE_TIER.md serta PROGRESS_FASE2.md.
```

---

## Versi Super Singkat (Alternatif Hemat Token)

Jika ingin prompt sesingkat mungkin karena instruksi detail sudah tertulis di [PLAN_OPTIMASI_FREE_TIER.md](PLAN_OPTIMASI_FREE_TIER.md):

- **Sesi 1:** `Baca AGENTS.md dan docs/PLAN_OPTIMASI_FREE_TIER.md, kerjakan hanya Sesi OPT-01 hingga verifikasi lulus dan update log handoff.`
- **Sesi 2:** `Baca AGENTS.md dan docs/PLAN_OPTIMASI_FREE_TIER.md, kerjakan hanya Sesi OPT-02 hingga verifikasi lulus dan update log handoff.`
- **Sesi 3:** `Baca AGENTS.md dan docs/PLAN_OPTIMASI_FREE_TIER.md, kerjakan hanya Sesi OPT-03 hingga verifikasi lulus dan update log handoff.`
