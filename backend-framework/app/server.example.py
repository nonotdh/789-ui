#!/usr/bin/env python3
# App Console — server HTTP (stdlib) + API perintah aplikasi.
#
# Menggunakan `framework.py` (fondasi generik: auth, sesi, rate-limit, handler HTTP).
# Bind 0.0.0.0:8096 di container, dipublikasikan lewat proxy nginx app.789.my.id/console.
# Data (auth.json, sessions.json, audit.jsonl, out/) di volume /data.
from __future__ import annotations

import os
import sys
import time
import json
import secrets
import traceback
from urllib.parse import urlparse, parse_qs

import framework
from framework import Rangka, BaseHandler, jalan

APP_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.environ.get("CONSOLE_DATA") or "/data"
DPA_DIR = os.path.join(DATA_DIR, "dpa")
OUT_DIR = os.path.join(DATA_DIR, "out")
os.environ.setdefault("CONSOLE_OUT", OUT_DIR)
PUBLIC = os.path.join(APP_DIR, "public")
PORT = int(os.environ.get("PORT") or 8096)
BASE = (os.environ.get("APP_BASE") or "/console").rstrip("/")
os.makedirs(OUT_DIR, exist_ok=True)

sys.path.insert(0, APP_DIR)
import akun_db  # noqa: E402
import commands  # noqa: E402
import sipd_bridge as bridge  # noqa: E402
import srikandi_bridge as srikandi  # noqa: E402
import tte  # noqa: E402

# Instance framework: seluruh fondasi generik (auth/sesi/audit/rate-limit/handler).
fw = Rangka(
    base=BASE,
    public_dir=PUBLIC,
    data_dir=DATA_DIR,
    cookie="ac_token",
    sesi_umur=12 * 3600,
    sesi_panjang=30 * 24 * 3600,
    audit_maks=2 * 1024 * 1024,
    gzip_min=1024,
)

AUTH_FILE = fw.AUTH_FILE
SESS_FILE = fw.SESS_FILE
AUDIT = fw.AUDIT
SESI_UMUR = fw.SESI_UMUR
SESI_PANJANG = fw.SESI_PANJANG

class H(BaseHandler):
    # helper HTTP generik (path/token/kirim/json/file/body/asal) diwarisi dari
    # framework.BaseHandler; `fw` diikat `jalan()`.
    BATAS_UNGGAH = 25 * 1024 * 1024

    def do_HEAD(self):
        self.do_GET()


    def do_GET(self):
        mentah = urlparse(self.path).path
        if BASE and mentah == BASE:
            # /console tanpa garis miring membuat aset relatif (assets/...) mencari di /assets -> 404.
            self.send_response(301)
            self.send_header("Location", BASE + "/")
            self.send_header("Content-Length", "0")
            self.end_headers()
            return
        p = self._path([BASE] + (["/sipd"] if BASE == "/console" else []))
        if p == "/health":
            return self._json(200, {"ok": True, "aplikasi": "sipd-console"})
        if p in ("/", "/index.html"):
            return self._file(os.path.join(PUBLIC, "index.html"), "text/html; charset=utf-8")
        if p in ("/manifest.webmanifest", "/sw.js"):
            # PWA: manifest & service worker harus di akar scope aplikasi (/console/),
            # bukan di /assets/, supaya start_url "./" dan scope "./" jatuh tepat.
            nama = "manifest.webmanifest" if p.endswith(".webmanifest") else "sw.js"
            ctype = ("application/manifest+json; charset=utf-8" if nama.endswith(".webmanifest")
                     else "application/javascript; charset=utf-8")
            extra = None
            if nama == "sw.js":
                extra = {"Service-Worker-Allowed": (BASE or "") + "/"}
            return self._file(os.path.join(PUBLIC, nama), ctype, extra=extra)
        if p.startswith("/assets/"):
            # izinkan sub-folder (mis. assets/vendor/pdfjs/pdf.min.js) tetapi jangan keluar folder
            rel = p[len("/assets/"):].lstrip("/")
            dasar = os.path.realpath(os.path.join(PUBLIC, "assets"))
            path = os.path.realpath(os.path.join(dasar, rel))
            if not (path == dasar or path.startswith(dasar + os.sep)):
                return self._json(403, {"ok": False, "error": "path di luar aset"})
            ctype = {"css": "text/css; charset=utf-8", "js": "application/javascript; charset=utf-8",
                     "mjs": "application/javascript; charset=utf-8",
                     "svg": "image/svg+xml", "png": "image/png", "ico": "image/x-icon",
                     "webmanifest": "application/manifest+json; charset=utf-8",
                     "pdf": "application/pdf"}.get(
                path.rsplit(".", 1)[-1], "application/octet-stream")
            return self._file(path, ctype)
        if p == "/api/settings":
            if not fw.sesi_valid(self._tok()):
                return self._json(401, {"ok": False, "error": "belum masuk"})
            info = {"akun": akun_db.list_akun(),
                    "aplikasi": {"username": fw.akun()}}
            return self._json(200, {"ok": True, "data": info})
        if p == "/api/akun":
            if not fw.sesi_valid(self._tok()):
                return self._json(401, {"ok": False, "error": "belum masuk"})
            return self._json(200, {"ok": True, "data": {
                "modul": list(akun_db.MODUL),
                "akun": {k: akun_db.list_akun(k) for k in akun_db.MODUL}}})
        if p == "/api/srk-grup":
            if not fw.sesi_valid(self._tok()):
                return self._json(401, {"ok": False, "error": "belum masuk"})
            return self._json(200, {"ok": True, "data": {"grup": akun_db.grup_list("srikandi")}})
        if p == "/api/srk-alur":
            # Setelan alur naskah (verifikator/penandatangan/tembusan). Dibaca dari DB +
            # daftar hidup SRIKANDI; selalu `?akun=` supaya daftar hidup sesuai akun.
            if not fw.sesi_valid(self._tok()):
                return self._json(401, {"ok": False, "error": "belum masuk"})
            q = parse_qs(urlparse(self.path).query)
            aid = (q.get("akun") or [""])[0].strip()
            try:
                h = srikandi.setelan(akun=aid or None)
            except SystemExit as e:
                return self._json(400, {"ok": False, "error": str(e)})
            except Exception as e:  # noqa: BLE001
                return self._json(500, {"ok": False,
                                        "error": f"{type(e).__name__}: {e}"[:200]})
            return self._json(200, {"ok": True, "data": h})
        if p == "/api/tahun":
            if not fw.sesi_valid(self._tok()):
                return self._json(401, {"ok": False, "error": "belum masuk"})
            return self._json(200, {"ok": True, "data": {
                k: (None if commands.MODUL[k].get("tanpa_tahun") else bridge.tahun_aktif(k))
                for k in commands.MODUL}})
        if p == "/api/boot":
            if not fw.sesi_valid(self._tok()):
                return self._json(401, {"ok": False, "error": "belum masuk"})
            try:
                boot = commands.boot()
            except Exception as e:
                return self._json(500, {"ok": False, "error": f"{type(e).__name__}: {e}"[:300]})
            return self._json(200, {"ok": True, "data": boot,
                                    "user": fw.akun()})
        if p == "/api/tte":
            # Pemeriksaan tanda tangan elektronik untuk berkas yang sedang dipratinjau.
            # jenis=out → data/out/<nama>; jenis=dpa → data/dpa/<rel>
            if not fw.sesi_valid(self._tok_berkas()):
                return self._json(401, {"ok": False, "error": "belum masuk"})
            q = parse_qs(urlparse(self.path).query)
            jenis = (q.get("jenis") or ["out"])[0]
            nama = (q.get("nama") or [""])[0]
            if not nama:
                return self._json(400, {"ok": False, "error": "nama berkas kosong"})
            if jenis == "dpa":
                berkas = os.path.realpath(os.path.join(DPA_DIR, nama))
                if not berkas.startswith(os.path.realpath(DPA_DIR) + os.sep):
                    return self._json(403, {"ok": False, "error": "path di luar arsip"})
            else:
                berkas = os.path.realpath(os.path.join(OUT_DIR, os.path.basename(nama)))
                if not berkas.startswith(os.path.realpath(OUT_DIR) + os.sep):
                    return self._json(403, {"ok": False, "error": "path di luar hasil"})
            if not os.path.exists(berkas):
                return self._json(404, {"ok": False, "error": "berkas tidak ada"})
            if berkas.rsplit(".", 1)[-1].lower() != "pdf":
                return self._json(400, {"ok": False, "error": "hanya berkas PDF"})
            try:
                paksa = (q.get("paksa") or [""])[0] in ("1", "ya", "true")
                data = tte.periksa(berkas, paksa=paksa)
            except Exception as e:
                return self._json(500, {"ok": False,
                                        "error": f"{type(e).__name__}: {e}"[:300]})
            fw.audit({"waktu": time.strftime("%Y-%m-%d %H:%M:%S"),
                   "aksi": "periksa-tte", "berkas": os.path.basename(berkas),
                   "jumlah": data.get("jumlah")})
            return self._json(200, {"ok": True, "data": data})
        if p.startswith("/api/dpa/"):
            # arsip dokumen DPA: data/dpa/<tahun>/jadwal<N>/<kode_skpd>/<dokumen>.pdf
            if not fw.sesi_valid(self._tok_berkas()):
                return self._json(401, {"ok": False, "error": "belum masuk"})
            rel = p[len("/api/dpa/"):]
            berkas = os.path.realpath(os.path.join(DPA_DIR, rel))
            if not berkas.startswith(os.path.realpath(DPA_DIR) + os.sep):
                return self._json(403, {"ok": False, "error": "path di luar arsip"})
            ext = berkas.rsplit(".", 1)[-1].lower()
            ctype = {"pdf": "application/pdf", "zip": "application/zip",
                     "json": "application/json; charset=utf-8"}.get(ext, "application/octet-stream")
            return self._file(berkas, ctype)
        if p.startswith("/api/file/"):
            if not fw.sesi_valid(self._tok_berkas()):
                return self._json(401, {"ok": False, "error": "belum masuk"})
            nama = os.path.basename(p[len("/api/file/"):])
            ext = nama.rsplit(".", 1)[-1].lower()
            ctype = {"pdf": "application/pdf", "zip": "application/zip",
                     "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                     "json": "application/json", "csv": "text/csv"}.get(ext, "application/octet-stream")
            return self._file(os.path.join(OUT_DIR, nama), ctype)
        return self._json(404, {"ok": False, "error": "tidak ditemukan"})

    # ---- POST ----
    def do_POST(self):
        p = self._path([BASE] + (["/sipd"] if BASE == "/console" else []))
        if self._asal_asing():
            return self._json(403, {"ok": False, "error": "origin tidak diizinkan"})
        if p == "/api/unggah":
            return self._unggah()
        d = self._body()
        if d is None:
            return self._json(413, {"ok": False, "error": "body terlalu besar / tidak valid"})
        if p == "/api/login":
            ip = fw.ip_klien(self)
            tahan = fw.login_ditahan(ip)
            if tahan:
                fw.audit({"waktu": time.strftime("%Y-%m-%d %H:%M:%S"), "aksi": "login-ditahan", "ip": ip})
                return self._json(429, {"ok": False,
                                        "error": f"terlalu banyak percobaan gagal, coba lagi {tahan} detik"})
            u = str(d.get("u") or "").strip()
            pw = str(d.get("p") or "")
            if not fw.cek_login(u, pw):
                time.sleep(0.7)
                fw.login_catat(ip, False)
                fw.audit({"waktu": time.strftime("%Y-%m-%d %H:%M:%S"), "aksi": "login-gagal", "user": u, "ip": ip})
                return self._json(401, {"ok": False, "error": "nama pengguna atau sandi salah"})
            fw.login_catat(ip, True)
            ingat = bool(d.get("ingat"))
            umur = fw.SESI_PANJANG if ingat else fw.SESI_UMUR
            tok = fw.sesi_baru(umur)
            fw.audit({"waktu": time.strftime("%Y-%m-%d %H:%M:%S"), "aksi": "login", "user": u,
                   "ip": ip, "ingat": ingat})
            # Cookie HttpOnly bertahan (Max-Age) → browser ditutup pun tetap masuk;
            # SPA juga menyimpan token di localStorage (lihat app.js).
            ck = (f"ac_token={tok}; Path={BASE or '/'}; HttpOnly; SameSite=Lax; "
                  f"Max-Age={umur}")
            return self._json(200, {"ok": True, "token": tok, "umur": umur}, cookie=ck)
        if p == "/api/logout":
            tok = self._tok()
            s = fw.baca(SESS_FILE, {})
            s.pop(tok, None)
            fw.tulis(SESS_FILE, s)
            return self._json(200, {"ok": True},
                              cookie=f"ac_token=; Path={BASE or '/'}; HttpOnly; Max-Age=0")
        if p == "/api/tahun":
            if not fw.sesi_valid(self._tok()):
                return self._json(401, {"ok": False, "error": "belum masuk"})
            modul = str(d.get("modul") or "").strip()
            try:
                tahun = int(d.get("tahun") or 0)
            except (TypeError, ValueError):
                return self._json(400, {"ok": False, "error": "tahun harus angka"})
            if modul not in commands.MODUL:
                return self._json(400, {"ok": False, "error": "modul tidak dikenal"})
            if tahun < 2000 or tahun > 2100:
                return self._json(400, {"ok": False, "error": "tahun di luar rentang"})
            try:
                th = bridge.set_tahun(modul, tahun)
            except Exception as e:
                return self._json(500, {"ok": False, "error": f"{type(e).__name__}: {e}"[:200]})
            fw.audit({"waktu": time.strftime("%Y-%m-%d %H:%M:%S"), "aksi": "tahun-aktif",
                   "modul": modul, "tahun": th, "user": fw.akun()})
            return self._json(200, {"ok": True, "data": {"modul": modul, "tahun": th,
                                                         "tahun_opsi": bridge.tahun_opsi(modul)}})
        if p == "/api/run":
            if not fw.sesi_valid(self._tok()):
                return self._json(401, {"ok": False, "error": "belum masuk"})
            cid = str(d.get("id") or "")
            params = d.get("params") or {}
            try:
                hasil = commands.jalankan(cid, params)
            except Exception as e:
                hasil = {"ok": False, "pesan": f"{type(e).__name__}: {e}",
                         "trace": traceback.format_exc()[-800:]}
            params_log = {k: ("***" if "sandi" in k.lower() or "password" in k.lower() else v)
                          for k, v in (params or {}).items()}
            fw.audit({"waktu": time.strftime("%Y-%m-%d %H:%M:%S"), "aksi": "run", "id": cid,
                   "params": params_log, "ok": bool(hasil.get("ok")),
                   "durasi": hasil.get("durasi"), "pesan": str(hasil.get("pesan") or "")[:200]})
            return self._json(200, {"ok": True, "data": hasil})
        if p == "/api/akun":
            if not fw.sesi_valid(self._tok()):
                return self._json(401, {"ok": False, "error": "belum masuk"})
            try:
                data = akun_db.simpan(d, oleh=fw.akun())
            except Exception as e:
                return self._json(400, {"ok": False, "error": f"{type(e).__name__}: {e}"[:300]})
            bridge.reset_tokens()
            srikandi.reset_tokens()
            fw.audit({"waktu": time.strftime("%Y-%m-%d %H:%M:%S"), "aksi": "akun-simpan",
                   "akun": data.get("id"), "modul": data.get("modul"),
                   "user": fw.akun()})
            return self._json(200, {"ok": True,
                                    "data": {"akun": {k: akun_db.list_akun(k) for k in akun_db.MODUL},
                                             "tersimpan": data}})
        if p == "/api/srk-alur":
            # Simpan setelan alur naskah / kembalikan ke bawaan (aksi=hapus).
            if not fw.sesi_valid(self._tok()):
                return self._json(401, {"ok": False, "error": "belum masuk"})
            aksi = (d.get("aksi") or "simpan").strip()
            try:
                if aksi == "hapus":
                    h = srikandi.setelan_hapus(akun=d.get("akun") or None)
                else:
                    h = srikandi.setelan_simpan(d, oleh=fw.akun())
            except SystemExit as e:
                return self._json(400, {"ok": False, "error": str(e)})
            except Exception as e:  # noqa: BLE001
                return self._json(500, {"ok": False,
                                        "error": f"{type(e).__name__}: {e}"[:200]})
            fw.audit({"waktu": time.strftime("%Y-%m-%d %H:%M:%S"), "aksi": "alur-naskah",
                   "detail": aksi, "akun": str(d.get("akun") or ""),
                   "user": fw.akun()})
            return self._json(200, {"ok": True, "data": h})
        if p == "/api/srk-grup":
            if not fw.sesi_valid(self._tok()):
                return self._json(401, {"ok": False, "error": "belum masuk"})
            aksi = (d.get("aksi") or "simpan").strip()
            try:
                if aksi == "hapus":
                    gid = str(d.get("id") or "")
                    ok = akun_db.grup_hapus(gid)
                    if not ok:
                        return self._json(404, {"ok": False, "error": "grup tidak ditemukan"})
                    return self._json(200, {"ok": True, "data": {"id": gid, "dihapus": True}})
                info = akun_db.grup_simpan(d, oleh=fw.akun())
            except ValueError as e:
                return self._json(400, {"ok": False, "error": str(e)})
            except Exception as e:  # noqa: BLE001
                return self._json(500, {"ok": False, "error": f"{type(e).__name__}: {e}"[:200]})
            fw.audit({"waktu": time.strftime("%Y-%m-%d %H:%M:%S"), "aksi": "grup_tujuan",
                   "nama": info.get("nama", ""), "byte": 0,
                   "user": fw.akun()})
            return self._json(200, {"ok": True, "data": info})
        if p == "/api/akun/hapus":
            if not fw.sesi_valid(self._tok()):
                return self._json(401, {"ok": False, "error": "belum masuk"})
            aid = str(d.get("id") or "")
            if not akun_db.hapus(aid, oleh=fw.akun()):
                return self._json(404, {"ok": False, "error": "akun tidak ditemukan"})
            bridge.reset_tokens()
            srikandi.reset_tokens()
            fw.audit({"waktu": time.strftime("%Y-%m-%d %H:%M:%S"), "aksi": "akun-hapus", "akun": aid,
                   "user": fw.akun()})
            return self._json(200, {"ok": True,
                                    "data": {"akun": {k: akun_db.list_akun(k) for k in akun_db.MODUL}}})
        if p == "/api/akun/lihat":
            if not fw.sesi_valid(self._tok()):
                return self._json(401, {"ok": False, "error": "belum masuk"})
            row = akun_db.ambil(str(d.get("id") or ""))
            if not row:
                return self._json(404, {"ok": False, "error": "akun tidak ditemukan"})
            fw.audit({"waktu": time.strftime("%Y-%m-%d %H:%M:%S"), "aksi": "akun-lihat",
                   "akun": row["id"], "user": fw.akun()})
            return self._json(200, {"ok": True,
                                    "data": {"username": row["username"], "password": row["password"],
                                             "pin": row["pin"]}})
        if p == "/api/akun/uji":
            if not fw.sesi_valid(self._tok()):
                return self._json(401, {"ok": False, "error": "belum masuk"})
            aid = str(d.get("id") or "")
            row = akun_db.ambil(aid) or {}
            try:
                if row.get("modul") == "srikandi":
                    hasil = srikandi.uji_akun(aid)
                else:
                    hasil = bridge.uji_akun(aid)
            except Exception as e:
                return self._json(400, {"ok": False, "error": f"{type(e).__name__}: {e}"[:300]})
            fw.audit({"waktu": time.strftime("%Y-%m-%d %H:%M:%S"), "aksi": "akun-uji",
                   "akun": aid, "ok": bool(hasil.get("ok"))})
            return self._json(200, {"ok": True, "data": hasil})
        if p == "/api/akun/otp":
            # SRIKANDI: verifikasi OTP login lalu catat perangkat tepercaya (sekali per akun)
            if not fw.sesi_valid(self._tok()):
                return self._json(401, {"ok": False, "error": "belum masuk"})
            aid = str(d.get("id") or "")
            row = akun_db.ambil(aid)
            if not row or row.get("modul") != "srikandi":
                return self._json(400, {"ok": False, "error": "akun srikandi tidak ditemukan"})
            try:
                hasil = srikandi.otp(row, str(d.get("otp") or "").strip())
            except Exception as e:
                return self._json(400, {"ok": False, "error": f"{type(e).__name__}: {e}"[:300]})
            fw.audit({"waktu": time.strftime("%Y-%m-%d %H:%M:%S"), "aksi": "akun-otp",
                   "akun": aid, "ok": bool(hasil.get("ok"))})
            return self._json(200, {"ok": True, "data": hasil})
        if p == "/api/password":
            if not fw.sesi_valid(self._tok()):
                return self._json(401, {"ok": False, "error": "belum masuk"})
            if not cek_login(fw.akun(), str(d.get("lama") or "")):
                return self._json(400, {"ok": False, "error": "sandi lama salah"})
            baru = str(d.get("baru") or "")
            if len(baru) < 8:
                return self._json(400, {"ok": False, "error": "sandi baru minimal 8 karakter"})
            fw.buat_auth(fw.akun(), baru)
            # sandi berganti: sesi lain (perangkat lain) diputus, sesi ini tetap
            ini = self._tok()
            s = fw.baca(SESS_FILE, {})
            fw.tulis(SESS_FILE, {ini: s[ini]} if ini in s else {})
            fw.audit({"waktu": time.strftime("%Y-%m-%d %H:%M:%S"), "aksi": "sandi-ganti"})
            return self._json(200, {"ok": True})
        return self._json(404, {"ok": False, "error": "tidak ditemukan"})



def main():
    akun_db.init()          # database akun aplikasi (SQLite) — dibuat bila belum ada
    if not os.path.exists(AUTH_FILE):
        pw = os.environ.get("APP_INIT_PASSWORD") or secrets.token_urlsafe(9)
        fw.buat_auth("admin", pw)
        print(f"[sipd-console] akun awal dibuat: admin / {pw}", flush=True)
    try:
        commands.mulai_pekerja()      # pekerja tarik dokumen DPA (antrean, di luar sesi browser)
    except Exception as e:
        print(f"[sipd-console] pekerja DPA gagal start: {e}", flush=True)
    jalan(fw, H, PORT)


if __name__ == "__main__":
    main()
