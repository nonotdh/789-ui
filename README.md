# ui-template — sumber UI bersama aplikasi 789

Satu tempat authoring CSS untuk tiga aplikasi web, lalu di-**sync** ke tiap app
(masing-masing tetap punya salinan lokal di web-root-nya — opsi 1: tanpa dependensi runtime).

| App | URL | File CSS di app | Master di repo ini |
|-----|-----|-----------------|--------------------|
| akses | akses.789.my.id | `public/assets/style.css` | `apps/akses/style.css` |
| dash  | app.789.my.id/dash  | `public/assets/style.css` | `apps/dash/style.css` |
| sp2d  | app.789.my.id/sp2d  | `public/assets/style.css` | `apps/sp2d/style.css` |

Nama file CSS kini **seragam `style.css`** di ketiga app.
JS perilaku bersama: `apps/common/components.js` → disalin ke `public/assets/components.js`
tiap app (lihat `extra` di `targets.json`).

Ketiga app jalan sebagai container Docker di VPS ini; web-root-nya bind-mount ke:
- akses → `/home/ubuntu/docker/akses-app/app`
- dash  → `/home/ubuntu/docker/dashboard-app/app`
- sp2d  → `/home/ubuntu/docker/sp2d-app/app`

## Struktur
- `apps/<app>/…` — **master** stylesheet tiap app (edit di sini).
- `base.css` — aturan yang **identik di ketiga app** (inti bersama). Hanya referensi,
  dibuat ulang oleh `tools/make_base.py`. Catatan: parser-nya sederhana sehingga aturan di
  dalam `@media` ikut ter-flatten — anggap base.css sebagai ringkasan, bukan sumber.
- `targets.json` — pemetaan master → path tujuan di tiap app.
- `sync.py` — deploy master ke tujuan (dry-run default, `--apply` menulis + backup).
- `tools/make_base.py` — regenerasi `base.css`.
- `apps/common/components.js` — **satu-satunya** JS bersama: menu akun, modal, tabs, toast,
  tinggi tabel sticky. Deklaratif lewat atribut `data-*`, jadi tidak menabrak handler per-app.
- `tools/test-components.html` — halaman uji perilaku (buka lewat `python3 -m http.server`).

## Alur kerja
```bash
# 1) edit master, mis. apps/dash/style.css
# 2) cek apa yang akan berubah (tidak menulis)
python3 sync.py
# 3) terapkan ke semua app (backup otomatis .bak-<timestamp>)
python3 sync.py --apply
```
CSS statis disajikan langsung nginx (bind mount) → **tidak perlu restart container**.
Karena tiap app punya `?v=N` di HTML-nya, setelah deploy naikkan `?v=` di layout masing-masing
agar browser/CDN memuat versi baru (cache-busting).

## components.js (perilaku bersama)
| Atribut | Fungsi |
|---------|--------|
| `data-menu-toggle="#user-menu"` | tombol ☰ membuka/menutup `.menu-pop` (klik luar / Esc menutup) |
| `data-modal-open="#modal"` / `data-modal-close` | buka/tutup `.modal`; klik latar & Esc menutup, body scroll dikunci, fokus ke input pertama |
| `data-ui-tabs` + `data-tab="k"` + `data-pane="k"` | tab: set `.on` dan `hidden` pane |
| `data-ui-fit` pada `.tscroll` | `maxHeight` tabel mengikuti viewport (header sticky) |
| `UI.toast(msg,'ok'|'err'|'warn')` | toast mandiri (gaya di-inject, tak butuh CSS app) |
| `UI.modal.open/close`, `UI.menu.toggle/close`, `UI.tabs.select`, `UI.fit` | API programatik |

**Status migrasi (28 Nov 2026):** ketiga app sudah memakai components.js —
`sp2d` (menu, modal, toast, tinggi tabel), `dash` (menu), `akses` (menu, toast).
Handler lama di `app.js` tiap app kini hanya *thin wrapper* (`toast()`→`UI.toast`,
`bukaModal/tutupModal`→`UI.modal.*`, `closeMenu()`→`UI.menu.close`). Dialog native
`<dialog>` di akses dibiarkan (sudah punya perilaku bawaan browser).

## Arsitektur klien
Ketiga app adalah **SPA** (hash-router) dengan **login overlay di dalam shell** — bukan halaman login
terpisah. akses membangun overlay dari JS; dash & sp2d merendernya di layout server-side, dokumen tetap
satu. `GET /` akses = shell HTML (identik byte-per-byte dengan `/login` dan `/masuk`, 200); `GET /` dash & sp2d
tanpa sesi = 200 JSON deskriptor API, sedangkan `/login` dan `/masuk` di keduanya = 404 JSON (rute itu
tidak ada, bukan halaman login). Jadi jangan merancang redirect ke `/login` atau memperlakukan auth sebagai halaman.

## Prinsip
- Satu sumber authoring (repo ini), salinan lokal per app → tak ada SPOF, tak ada isu CORS/CSP.
- `akses` adalah app **asal/paling kaya** (nav/menu/tombol lebih lengkap). `dash` versi ramping,
  `sp2d` = dash + ~27 komponen khas (tag status, dll). Jangan paksa menyeragamkan bagian yang
  memang sengaja beda tanpa cek tampilan.
- Token inti (bg `#f5f7fb`, primer `#2563eb`, header sticky, `.card` radius 10/border `#e2e7f0`,
  font `-apple-system`) identik di ketiga app — lihat `base.css`.

## Skill terkait
`789-ui-template` (Hermes) — design tokens & aturan pemakaian template UI bersama.
