# Framework Backend — backend-framework

Fondasi generik aplikasi web backend Python (stdlib). Diekstrak dari app-console
`server.py` (27 Des 2026). Sumber hidup: `backend-framework/` di repo `ui-template`.

---

## 1. Apa ini

Lapisan reusable **tanpa logika bisnis** untuk aplikasi backend Python yang butuh:

- HTTP server sendiri (`ThreadingHTTPServer`, keep-alive, TCP_NODELAY)
- penyimpanan JSON atomik lintas thread/proses
- otentikasi PBKDF2 + sesi token (HttpOnly cookie) + pembatas percobaan login per IP
- audit log (jsonl, rotasi), gzip, header keamanan, proteksi CSRF (origin)
- helper response HTTP (`_json/_file/_body/_tok` dll.)

---

## 2. Berkas

| Berkas | Isi |
|---|---|
| `framework.py` | `Rangka` (konfigurasi + state) + `BaseHandler` + `jalan()`. |
| `app/server.example.py` | Contoh pakai (app-console): route bisnis `do_GET/do_POST`. |
| `README.md` | Dokumen ini (ringkas). |

---

## 3. Konsep inti

### `Rangka` — wadah konfigurasi & state
Satu instance berisi seluruh fondasi: path data, sesi, audit, rate-limit, lock.
Semua fungsi terima `Rangka` (bukan global) supaya reusable lintas aplikasi.

```python
fw = Rangka(
    base="/console",
    public_dir="public",
    data_dir="/data",
    cookie="ac_token",
    sesi_umur=12 * 3600,
    sesi_panjang=30 * 24 * 3600,
    audit_maks=2 * 1024 * 1024,
    gzip_min=1024,
)
```

### `BaseHandler` — handler HTTP dengan perpipaan lengkap
Turunkan untuk membuat aplikasi. Semua helper generik sudah diwarisi.

### `jalan()` — jalankan server
```python
jalan(fw, H, PORT=8096)   # mengikat fw ke H, lalu serve_forever
```

---

## 4. API `Rangka`

| Fungsi | Keterangan |
|---|---|
| `baca(path, default)` | Baca JSON; `default` bila rusak/tak ada. |
| `tulis(path, obj)` | Tulis JSON atomik (tmp + rename, di-lock). |
| `hash_pw(pw, salt)` | PBKDF2-SHA256 (200k iterasi). |
| `buat_auth(username, password)` | Tulis `auth.json` (salt + hash). |
| `cek_login(username, password)` | Verifikasi constant-time (hmac). |
| `akun()` | Username aktif (dari `auth.json`). |
| `sesi_baru(umur)` | Buat token sesi baru di `sessions.json` (lock file). |
| `sesi_valid(tok)` | Cek token masih hidup. |
| `sesi_hapus(tok)` | Hapus token (logout). |
| `audit(entry)` | Append `audit.jsonl` (rotasi di `AUDIT_MAKS`). |
| `login_ditahan(ip)` | Sisa detik penahanan login (0 = boleh coba). |
| `login_catat(ip, sukses)` | Catat keberhasilan/kegagalan login. |
| `ip_klien(handler)` | IP klien (X-Real-IP / X-Forwarded-For). |

---

## 5. API `BaseHandler`

| Fungsi | Keterangan |
|---|---|
| `_path(prefiks)` | Hapus prefiks BASE dari path (mendukung alias, mis. `/sipd`). |
| `_tok()` | Bearer header ATAU cookie `ac_token`. |
| `_tok_berkas()` | `_tok()` ATAU `?t=` (untuk link berkas/iframe). |
| `_kirim(code, raw, ctype, extra)` | Balasan + header keamanan + gzip + Content-Length. |
| `_json(code, obj, cookie)` | Balasan JSON (no-store, opsional Set-Cookie). |
| `_file(path, ctype, cache, extra)` | Sajikan berkas (XFO SAMEORIGIN, inline). |
| `_body()` | Baca body JSON (≤2 MB; None = tolak). |
| `_asal_asing()` | Deteksi CSRF lintas-origin (POST dari Origin ≠ Host). |

Konstanta kelas:
- `BATAS_UNGGAH = 25 * 1024 * 1024` — ukuran maks unggah berkas mentah.

---

## 6. Contoh aplikasi

```python
import framework
from framework import Rangka, BaseHandler, jalan

fw = Rangka(base="/console", public_dir="public", data_dir="/data", cookie="ac_token")
if not os.path.exists(fw.AUTH_FILE):
    fw.buat_auth("admin", "sandiAwal")

class H(BaseHandler):
    BATAS_UNGGAH = 25 * 1024 * 1024

    def do_GET(self):
        p = self._path([fw.BASE])
        if p == "/health":
            return self._json(200, {"ok": True})
        if not fw.sesi_valid(self._tok()):
            return self._json(401, {"ok": False, "error": "belum masuk"})
        if p == "/api/data":
            return self._json(200, {"ok": True, "data": {...}})
        return self._json(404, {"ok": False, "error": "tidak ditemukan"})

    def do_POST(self):
        if self._asal_asing():
            return self._json(403, {"ok": False, "error": "origin ditolak"})
        d = self._body()
        if d is None:
            return self._json(413, {"ok": False, "error": "body terlalu besar"})
        if self._path([fw.BASE]) == "/api/login":
            ...  # pakai fw.cek_login / fw.sesi_baru
        return self._json(200, {"ok": True})

jalan(fw, H, PORT=8096)
```

---

## 7. Login & sesi (pola)

```python
# GET/POST /api/login
if not fw.cek_login(u, pw):
    fw.login_catat(ip, False)
    return self._json(401, {"ok": False, "error": "nama pengguna atau sandi salah"})
fw.login_catat(ip, True)
tok = fw.sesi_baru(umur)
ck = f"ac_token={tok}; Path={fw.BASE or '/'}; HttpOnly; SameSite=Lax; Max-Age={umur}"
return self._json(200, {"ok": True, "token": tok, "umur": umur}, cookie=ck)
```

Proteksi: `fw.login_ditahan(ip)` sebelum verifikasi (rate-limit).

---

## 8. Keamanan bawaan (`_kirim`)

- `X-Content-Type-Options: nosniff`
- `X-Frame-Options: DENY` (halaman) / `SAMEORIGIN` (berkas)
- `Referrer-Policy: no-referrer`
- `Content-Security-Policy: default-src 'self'; …` (tanpa unsafe-inline script)
- gzip untuk JSON/HTML/CSS/JS ≥ `gzip_min`
- `BrokenPipeError`/`ConnectionResetError` ditangani (klien putus koneksi)

---

## 9. Jebakan / aturan

1. **Jangan menaruh logika bisnis di `framework.py`** — itu milik `server.py`/bridge.
2. `server.py` (contoh) hanya berisi konfigurasi `fw` + route; fondasi di framework.
3. Kala mengubah helper generik di `server.py`: pindahkan ke `framework.py` dulu.
4. `python3 -m py_compile` gagal di container dengan `app/` di-mount `:ro` —
   cukup `python -c "import framework, server; ..."` dengan `PYTHONPATH=/app`.
5. Env: `PORT`, `APP_BASE`, `CONSOLE_DATA`.
6. `sesi_baru` mengunci `sessions.json` (`fcntl.flock`) — dua proses bisa menulis
   bersamaan tanpa saling menimpa.

---

## 10. Deployment (app-console, contoh)

`app/` di-mount `:ro` → cukup `docker restart app-console` setelah mengubah
`framework.py`/`server.py`. Rebuild hanya bila `Dockerfile` berubah.
