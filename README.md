# ui-template — sumber UI & framework bersama aplikasi Nonot

Satu repo untuk **dua framework** yang dipakai aplikasi-aplikasi (789, app-console, dll.):

| Framework | Lapisan | Lokasi | Dokumentasi lengkap |
|---|---|---|---|
| **ui-kit** | Frontend (SPA) | `apps/common/ui-kit/` | `docs/FRONTEND-FRAMEWORK.md` |
| **backend-framework** | Backend (Python) | `backend-framework/` | `docs/BACKEND-FRAMEWORK.md` |

---

## Frontend — ui-kit

Komponen UI generik (CSS + JS) gaya 789 / App Console: badge, modal, header
floating, tabel beku, viewer PDF, form, subnav/tab, chip, panel request.

- Sumber: `apps/common/ui-kit/` (`core.css`, `core.js`, `vendor/pdfjs/`, `demo.html`).
- API: `window.UIKIT.*` (`api`, `esc/rp/num`, `salin`, `bukaModal/tutupModal`,
  `pdfTampil`, `theadBekuPasang`).
- Baca lengkap: **`docs/FRONTEND-FRAMEWORK.md`**.

## Backend — backend-framework

Fondasi generik aplikasi web Python (stdlib): HTTP server, auth PBKDF2, sesi
token, rate-limit login, audit, gzip, header keamanan, helper response.

- Sumber: `backend-framework/framework.py` (`Rangka`, `BaseHandler`, `jalan()`).
- Contoh: `backend-framework/app/server.example.py` (app-console).
- Baca lengkap: **`docs/BACKEND-FRAMEWORK.md`**.

---

## Struktur repo

```
ui-template/
├── README.md
├── docs/
│   ├── FRONTEND-FRAMEWORK.md
│   └── BACKEND-FRAMEWORK.md
├── apps/
│   ├── akses/            # master style.css tiap app 789
│   ├── dash/
│   ├── sp2d/
│   ├── common/
│   │   ├── components.js  # JS perilaku bersama 789 (menu/modal/tabs/toast)
│   │   └── ui-kit/        # FRAMEWORK FRONTEND (core.css + core.js + demo + pdfjs)
├── backend-framework/     # FRAMEWORK BACKEND (framework.py + contoh)
├── targets.json            # peta master → path tujuan tiap app
├── sync.py                 # deploy master ke app (dry-run default)
├── base.css                # aturan identik ketiga app (referensi)
└── tools/
```

---

## Alur kerja umum

```bash
# Frontend: ubah master kit/app → cek → terapkan → bump ?v=
python3 sync.py
python3 sync.py --apply

# Backend: ubah framework.py/server.py → restart container
docker restart app-console
```

Detail per framework ada di `docs/` masing-masing.
