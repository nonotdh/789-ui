# Framework Frontend — ui-kit

Framework UI generik untuk aplikasi web SPA gaya 789 / App Console.
Sumber hidup: `apps/common/ui-kit/` di repo `ui-template`. Berlaku di atas
template `style.css` (token 789).

---

## 1. Apa ini

`ui-kit` adalah kumpulan **komponen visual (CSS)** dan **perilaku (JS)** yang
diekstrak dari aplikasi nyata (app-console). Tujuannya: satu sumber untuk
komponen generik sehingga tiap aplikasi tidak menulis ulang badge, modal, tabel
beku, viewer PDF, dsb.

Dua lapisan:

| Lapisan | Berkas | Isi |
|---|---|---|
| Tokens/template | `style.css` (789) | warna, font, kartu, tabel `.compact`, `.grid`, dsb. |
| **ui-kit** | `core.css` | komponen generik di atas template. |
| **ui-kit** | `core.js` | perilaku generik (`UIKIT.*`). |
| **ui-kit** | `vendor/pdfjs/` | pdf.js 3.11.174 (viewer PDF). |
| **ui-kit** | `demo.html` | halaman demo (uji visual manual). |

---

## 2. Isi `core.css` (komponen)

| Komponen | Kelas | Keterangan |
|---|---|---|
| Badge | `.badge`, `.badge.ok/.warn/.baca` | status kecil. |
| Tombol | `.btn`, `.mini`, `.mini.danger`, `.cmd-btn`, `.cmd-btn.tulis`, `.ghost` | ukuran/variasi. |
| Form | `.form-grid`, `.form-aksi`, `.form-aksi-atas`, `.form-grid label.cek` | grid form responsif. |
| Hasil | `.hasil`, `.hasil .grid`, `.hasil pre` | wadah hasil perintah. |
| Header floating | `header`, `.hdr-inner`, `.hdr-kanan`, `.brand`, `.menu-wrap`, `.hamb`, `.icon-btn`, `.dropdown` | header sticky + menu. |
| Login | `.login-overlay`, `.login-box`, `.login-brand`, `.cek-sesi` | overlay login & cek sesi. |
| Sub-nav / tab | `.subnav a.sub`, `.tabs`, `.tab` | navigasi modul. |
| Modal | `.modal-overlay`, `.modal-box`, `.modal-head`, `.modal-body`, `.modal-box.lebar/.penuh` | modal + varian lebar/PDF. |
| Tabel beku | `.thead-beku`, `.thead-beku-tbl` | klon thead melayang. |
| PDF | `.pdf-bar`, `.pdf-kanvas`, `.pdf-hal` | viewer PDF. |
| Metode HTTP | `.meth`, `.meth.post/.put/.delete` | badge metode request. |
| Panel request | `.req-doc`, `.req-step`, `.req-line` | dokumentasi permintaan. |
| Chip | `.chip`, `.chip-daftar`, `.chip-x`, `.chip-cek` | tag/pilihan. |
| Jarak | `.hint-atas`, `.hint-sela`, `.grid-dok`, `.aksi-dok` | pengganti inline style (CSP). |

> **Aturan:** `core.css` HANYA berisi komponen generik. Komponen spesifik
> modul/bisnis tetap di `app.css` aplikasi. Jangan mencampur.

---

## 3. Isi `core.js` (perilaku) — `window.UIKIT`

| Fungsi | Keterangan |
|---|---|
| `api(path, opts)` | `fetch` wrapper: JSON, Bearer token, `on401`. `opts.tenang` menekan on401. |
| `esc(s)` | Escape HTML. |
| `rp(v)` | Format Rupiah (id-ID). |
| `num(v)` | Format angka (id-ID). |
| `pendek(s)` | Buang `http(s)://` & trailing slash. |
| `salin(teks, tombol?)` | Salin ke clipboard, feedback "tersalin ✓". |
| `salinManual(teks, beres?)` | Fallback `execCommand`. |
| `bukaModal(judul, isiHTML, lebar?)` | Buka modal. `lebar='pdf'` → lebar+penuh; selain itu truthy → lebar. |
| `tutupModal()` | Tutup modal (`#modalWrap`). |
| `pdfJsMuat()` | Load pdf.js (mengembalikan promise). |
| `pdfTampil(url, wadah, judul?)` | Render PDF ke `<canvas>` di `wadah` (zoom −/+, Buka, Unduh). |
| `theadBekuPasang()` | Aktifkan header tabel beku. Panggil sekali per app. |

---

## 4. Konfigurasi (`window.UIKIT`)

Semua opsi punya default; set sebelum `core.js` dimuat (file eksternal, **bukan** inline):

```js
window.UIKIT = {
  base: '/console',                 // default: location.pathname tanpa index.html
  token: () => TOKEN,               // default: baca storage 'ac_token'
  tokenNama: 'ac_token',            // nama kunci storage fallback
  pdfjsDir: 'assets/vendor/pdfjs/', // default
  on401: () => keluarLokal()        // dipanggil saat API balas 'belum masuk'
};
```

> ⚠ **Jangan** menaruh `<script>` inline di HTML untuk konfigurasi ini —
> kena CSP `default-src 'self'`. Simpan di file eksternal atau andalkan default.

---

## 5. Pemakaian di aplikasi

```html
<!-- CSS: template 789 dulu, lalu kit -->
<link rel="stylesheet" href="assets/style.css?v=N">
<link rel="stylesheet" href="assets/core.css?v=N">

<!-- JS: core.js SEBELUM app.js, tanpa defer -->
<script src="assets/core.js?v=N"></script>
<script src="assets/app.js?v=N"></script>
```

Dengan `app.js` memakai `window.UIKIT.*` (mis. `UIKIT.api`, `UIKIT.bukaModal`).

**Urutan muat penting:**
1. `style.css` (template) → `core.css` (kit) → `app.css` (spesifik).
2. `core.js` → `app.js`.

---

## 6. Komponen & pola kunci

### Header floating (sticky)
```html
<header>
  <div class="hdr-inner">
    <div class="kiri">
      <div class="menu-wrap"><button class="hamb" id="btnNav">☰</button>
        <div class="dropdown" id="ddNav" hidden>…</div></div>
      <a class="brand" href="#/"><span class="logo">AC</span>App</a>
    </div>
    <div class="hdr-kanan">… tombol akun …</div>
  </div>
</header>
```
Sticky bekerja karena `header` adalah **child langsung `<body>`** (bukan di dalam
`<section>`). Header di dalam `section` — sticky menempel sebatas section, gagal.

### Modal
```js
const wrap = UIKIT.bukaModal('Judul', '<div class="form-grid">…</div>', 'pdf');
// tutup:
UIKIT.tutupModal();
```

### Tabel beku
Struktur wajib: `.tscroll > table[thead]`.
```js
UIKIT.theadBekuPasang();  // sekali per app
```
Tabel di dalam `.modal-*` dilewati otomatis.

### Viewer PDF
```js
const wadah = document.getElementById('pdfTarget');
UIKIT.pdfTampil(url, wadah, 'nama.pdf');
```
Butuh `vendor/pdfjs/` (pdf.min.js + pdf.worker.min.js) di `pdfjsDir`.

---

## 7. Integrasi & sync (repo ui-template)

- Master kit: `apps/common/ui-kit/`.
- Salin ke aplikasi lewat `sync.py` — tambah entri di `targets.json`:
```json
"app-console": {
  "src": "apps/common/ui-kit/core.css",
  "dest": "…/app/public/assets/core.css",
  "extra": [{ "src": "apps/common/ui-kit/core.js", "dest": "…/assets/core.js" }]
}
```
- Setiap ubah `core.css`/`core.js`: edit di repo → `python3 sync.py --apply` →
  naikkan `?v=` di `index.html` (Cloudflare cache ~4 jam).

---

## 8. Jebakan / aturan

1. **Muat `core.js` sebelum `app.js`** — `window.UIKIT` harus siap.
2. **Jangan inline `<script>` konfigurasi** — kena CSP.
3. **`core.css` setelah `style.css`**, sebelum `app.css`.
4. **Jangan masukkan komponen spesifik modul ke `core.css`**.
5. Tabel beku: butuh `.tscroll > table[thead]`; tabel dalam modal dilewati.
6. PDF: butuh `vendor/pdfjs/`; tidak perlu restart container untuk aset statis.
7. Header sticky: harus child langsung `<body>`.
8. `overflow-wrap:anywhere` jangan diwariskan ke `table/td/button` (min-content
   memecah huruf).

---

## 9. Demo

- `apps/common/ui-kit/demo.html` — lihat semua komponen.
- Jalankan: `python3 -m http.server` di folder kit, buka `/demo.html`.
- Verifikasi: 390px `scrollWidth == innerWidth`, modal buka/tutup, PDF render,
  header beku muncul saat scroll melewati tabel.
