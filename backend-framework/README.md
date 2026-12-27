# backend-framework — fondasi generik aplikasi web Python (stdlib)

Diekstrak dari app-console `server.py` (27 Des 2026). Lapisan reusable **tanpa
logika bisnis**, untuk aplikasi backend Python yang perlu:

- HTTP server sendiri (stdlib `ThreadingHTTPServer`, keep-alive, TCP_NODELAY)
- penyimpanan JSON atomik lintas thread/proses
- otentikasi PBKDF2 + sesi token (HttpOnly cookie) + pembatas percobaan login per IP
- audit log (jsonl, rotasi), gzip, header keamanan, proteksi CSRF (origin)
- helper response HTTP (`_json/_file/_body/_tok` dll.)

## Berkas

| Berkas | Isi |
|---|---|
| `framework.py` | `Rangka` (konfigurasi+state) + `BaseHandler` + `jalan()`. |
| `server.py` | Contoh pakai: app-console (memakai framework, menambah route bisnis). |

## Pemakaian

```python
import framework
from framework import Rangka, BaseHandler, jalan

fw = Rangka(base="/console", public_dir="public", data_dir="/data", cookie="ac_token")
# (opsional) reset auth awal:
fw.buat_auth("admin", "sandiAwal")

class H(BaseHandler):
    def do_GET(self):
        p = self._path([fw.BASE])
        if not fw.sesi_valid(self._tok()):
            return self._json(401, {"ok": False, "error": "belum masuk"})
        if p == "/api/health":
            return self._json(200, {"ok": True})
        ...
    def do_POST(self):
        if self._asal_asing():
            return self._json(403, {"ok": False, "error": "origin ditolak"})
        d = self._body()
        ...

jalan(fw, H, PORT=8096)   # mengikat fw ke H dan serve_forever
```

## API `Rangka`

| Fungsi | Keterangan |
|---|---|
| `baca(path, default)` / `tulis(path, obj)` | JSON atomik (tmp+rename, lock). |
| `hash_pw(pw, salt)` | PBKDF2-SHA256 (200k iterasi). |
| `buat_auth(username, password)` | Tulis `auth.json`. |
| `cek_login(username, password)` | Verifikasi constant-time. |
| `akun()` | Username aktif (dari `auth.json`). |
| `sesi_baru(umur)` / `sesi_valid(tok)` / `sesi_hapus(tok)` | Kelola `sessions.json` (lock file). |
| `audit(entry)` | Append `audit.jsonl` (rotasi di `AUDIT_MAKS`). |
| `login_ditahan(ip)` / `login_catat(ip, sukses)` | Rate-limit login per IP. |

## API `BaseHandler`

| Fungsi | Keterangan |
|---|---|
| `_path(prefiks)` | Hapus prefiks BASE dari path (mendukung alias `/sipd`). |
| `_tok()` | Bearer header ATAU cookie `ac_token`. |
| `_tok_berkas()` | `_tok()` ATAU `?t=` (untuk link berkas/iframe). |
| `_kirim(code, raw, ctype, extra)` | Header keamanan + gzip + Content-Length. |
| `_json(code, obj, cookie)` | Balasan JSON (no-store, opsional Set-Cookie). |
| `_file(path, ctype, cache, extra)` | Sajikan berkas (XFO SAMEORIGIN, inline). |
| `_body()` | Baca body JSON (≤2 MB; None = tolak). |
| `_asal_asing()` | Deteksi CSRF lintas-origin. |

## Catatan

- app-console: `server.py` kini hanya berisi konfigurasi `fw` + route bisnis
  (`do_GET`/`do_POST`); semua fondasi di `framework.py`.
- Jangan menaruh logika bisnis di `framework.py` — itu milik `server.py`/bridge.
- Port & env: `PORT`, `APP_BASE`, `CONSOLE_DATA`.
