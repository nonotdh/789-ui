#!/usr/bin/env python3
"""framework.py — fondasi generik aplikasi web backend Python (stdlib).

Diekstrak dari app-console `server.py` (27 Des 2026). Menyediakan lapisan
reusable yang TIDAK berisi logika bisnis:
  - penyimpanan JSON atomik (amankan tulis lintas thread/proses)
  - otentikasi PBKDF2 + sesi token + pembatas percobaan login per IP
  - BaseHandler: helper HTTP (json/file/body/token), header keamanan, gzip,
    keep-alive, proteksi CSRF (origin), routing berbasis path.
  - fabrikasi server (ThreadingHTTPServer)

Pemakaian:
    import framework
    fw = framework.Rangka(BASE="/console", PUBLIC=..., DATA_DIR=...)
    class H(fw.BaseHandler):
        def do_GET(self): ...
    fw.jalan(H, PORT=8096)

Semua fungsi terima konfigurasi lewat `Rangka` (bukan global) supaya reusable
lintas aplikasi. Perilaku identik dengan server.py asli.
"""
from __future__ import annotations

import gzip
import hashlib
import fcntl
import hmac
import json
import os
import secrets
import threading
import time
import traceback
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote, urlparse, parse_qs

__version__ = "1.0.0"


# ---------------------------------------------------------------------------
# Konfigurasi
# ---------------------------------------------------------------------------
class Rangka:
    """Wadah konfigurasi + state aplikasi framework."""

    def __init__(self, *, base="/", public_dir=None, data_dir="/data",
                 cookie="ac_token", sesi_umur=12*3600, sesi_panjang=30*24*3600,
                 audit_maks=2*1024*1024, gzip_min=1024,
                 fail_gal_max=6, fail_jeda=10*60, tahan_detik=5*60):
        self.BASE = base.rstrip("/")
        self.PUBLIC = public_dir
        self.DATA_DIR = data_dir
        self.COOKIE = cookie
        self.SESI_UMUR = sesi_umur
        self.SESI_PANJANG = sesi_panjang
        self.AUDIT_MAKS = audit_maks
        self.GZIP_MIN = gzip_min
        self.AUTH_FILE = os.path.join(data_dir, "auth.json")
        self.SESS_FILE = os.path.join(data_dir, "sessions.json")
        self.AUDIT = os.path.join(data_dir, "audit.jsonl")
        self._tulis_lock = threading.Lock()
        self._gagal_lock = threading.Lock()
        self._gagal_login = {}
        self.FAIL_GAL_MAX = fail_gal_max
        self.FAIL_JEDA = fail_jeda
        self.TAHAN_DETIK = tahan_detik

    # ---- storage JSON atomik ----
    def baca(self, path, default):
        try:
            with open(path, encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            return default

    def tulis(self, path, obj):
        with self._tulis_lock:
            tmp = f"{path}.{os.getpid()}.{threading.get_ident()}.tmp"
            try:
                with open(tmp, "w", encoding="utf-8") as f:
                    json.dump(obj, f, ensure_ascii=False, indent=1)
                os.chmod(tmp, 0o600)
                os.replace(tmp, path)
            finally:
                if os.path.exists(tmp):
                    try:
                        os.remove(tmp)
                    except OSError:
                        pass

    # ---- otentikasi ----
    @staticmethod
    def hash_pw(pw, salt):
        return hashlib.pbkdf2_hmac("sha256", pw.encode(), bytes.fromhex(salt), 200_000).hex()

    def buat_auth(self, username, password):
        salt = secrets.token_hex(16)
        self.tulis(self.AUTH_FILE, {"username": username, "salt": salt,
                                    "hash": self.hash_pw(password, salt),
                                    "dibuat": time.strftime("%Y-%m-%d %H:%M:%S")})

    def cek_login(self, username, password):
        a = self.baca(self.AUTH_FILE, None)
        if not a:
            return False
        return (hmac.compare_digest(username, a["username"]) and
                hmac.compare_digest(self.hash_pw(password, a["salt"]), a["hash"]))

    def akun(self):
        return self.baca(self.AUTH_FILE, {}).get("username", "admin")

    # ---- sesi ----
    def sesi_baru(self, umur=None):
        if umur is None:
            umur = self.SESI_UMUR
        kunci = self.SESS_FILE + ".lock"
        with open(kunci, "a+") as lk:
            try:
                fcntl.flock(lk.fileno(), fcntl.LOCK_EX)
            except Exception:
                pass
            try:
                s = self.baca(self.SESS_FILE, {})
                now = time.time()
                s = {k: v for k, v in s.items() if v > now}
                tok = secrets.token_urlsafe(32)
                s[tok] = now + umur
                self.tulis(self.SESS_FILE, s)
            finally:
                try:
                    fcntl.flock(lk.fileno(), fcntl.LOCK_UN)
                except Exception:
                    pass
        return tok

    def sesi_valid(self, tok):
        if not tok:
            return False
        s = self.baca(self.SESS_FILE, {})
        exp = s.get(tok)
        return bool(exp and exp > time.time())

    def sesi_hapus(self, tok):
        s = self.baca(self.SESS_FILE, {})
        s.pop(tok, None)
        self.tulis(self.SESS_FILE, s)

    # ---- audit ----
    def audit(self, entry):
        try:
            if os.path.exists(self.AUDIT) and os.path.getsize(self.AUDIT) > self.AUDIT_MAKS:
                os.replace(self.AUDIT, self.AUDIT + ".1")
            with open(self.AUDIT, "a", encoding="utf-8") as f:
                f.write(json.dumps(entry, ensure_ascii=False) + "\n")
        except Exception:
            pass

    # ---- pembatas percobaan login per IP ----
    def login_ditahan(self, ip):
        now = time.time()
        with self._gagal_lock:
            for k in [k for k, rec in self._gagal_login.items()
                      if now - max(rec[0][-1] if rec[0] else 0, rec[1]) > self.FAIL_JEDA]:
                self._gagal_login.pop(k, None)
            rec = self._gagal_login.get(ip)
            if not rec:
                return 0
            if rec[1] and rec[1] > now:
                return int(rec[1] - now)
            if len(rec[0]) >= self.FAIL_GAL_MAX:
                return self.TAHAN_DETIK
            return 0

    def login_catat(self, ip, sukses):
        now = time.time()
        with self._gagal_lock:
            if sukses:
                self._gagal_login.pop(ip, None)
                return
            rec = self._gagal_login.setdefault(ip, [[], 0.0])
            rec[0] = [t for t in rec[0] if now - t < self.FAIL_JEDA] + [now]
            if len(rec[0]) >= self.FAIL_GAL_MAX:
                rec[1] = now + self.TAHAN_DETIK

    @staticmethod
    def ip_klien(handler):
        for h in ("X-Real-IP", "X-Forwarded-For"):
            v = handler.headers.get(h)
            if v:
                return v.split(",")[0].strip()
        return handler.client_address[0]


# ---------------------------------------------------------------------------
# BaseHandler
# ---------------------------------------------------------------------------
class BaseHandler(BaseHTTPRequestHandler):
    """HTTP handler dengan seluruh perpipaan generik."""

    server_version = "FrameworkPy/1.0"
    sys_version = ""
    protocol_version = "HTTP/1.1"
    disable_nagle_algorithm = True
    timeout = 65

    # subclass menetapkan `fw = Rangka(...)` sebelum instantiate
    fw = None

    def log_message(self, fmt, *args):
        import sys
        sys.stderr.write("[%s] %s\n" % (time.strftime("%H:%M:%S"), fmt % args))

    # ---- path & token ----
    def _path(self, prefiks=None):
        fw = self.fw
        p = unquote(urlparse(self.path).path)
        prefiks = prefiks or [fw.BASE]
        for pre in prefiks:
            if pre and (p == pre or p.startswith(pre + "/")):
                p = p[len(pre):] or "/"
                break
        return p

    def _tok(self):
        fw = self.fw
        h = self.headers.get("Authorization") or ""
        if h.lower().startswith("bearer "):
            return h[7:].strip()
        c = self.headers.get("Cookie") or ""
        for part in c.split(";"):
            k, _, v = part.strip().partition("=")
            if k == fw.COOKIE:
                return v
        return ""

    def _tok_berkas(self):
        tok = self._tok()
        if tok:
            return tok
        t = (parse_qs(urlparse(self.path).query).get("t") or [""])[0]
        return t.strip()

    # ---- balasan ----
    def _kirim(self, code, raw, ctype, extra=None):
        fw = self.fw
        kepala = {
            "Content-Type": ctype,
            "X-Content-Type-Options": "nosniff",
            "X-Frame-Options": "DENY",
            "Referrer-Policy": "no-referrer",
            "Content-Security-Policy":
                "default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; "
                "script-src 'self' https://cdn.jsdelivr.net; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
        }
        kepala.update(extra or {})
        if (len(raw) >= fw.GZIP_MIN and "gzip" in (self.headers.get("Accept-Encoding") or "").lower()
                and ctype.split(";")[0] in ("application/json", "text/html", "text/css",
                                            "application/javascript", "text/plain")):
            raw = gzip.compress(raw, 6)
            kepala["Content-Encoding"] = "gzip"
            kepala["Vary"] = "Accept-Encoding"
        self.send_response(code)
        for k, v in kepala.items():
            self.send_header(k, v)
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        if self.command != "HEAD":
            try:
                self.wfile.write(raw)
            except (BrokenPipeError, ConnectionResetError):
                # klien memutus koneksi di tengah balasan — wajar, bukan error server
                self.close_connection = True

    def _json(self, code, obj, cookie=None):
        raw = json.dumps(obj, ensure_ascii=False, default=str).encode()
        extra = {"Cache-Control": "no-store"}
        if cookie:
            extra["Set-Cookie"] = cookie
        self._kirim(code, raw, "application/json; charset=utf-8", extra)

    def _file(self, path, ctype, cache="no-cache", extra=None):
        try:
            with open(path, "rb") as f:
                raw = f.read()
        except FileNotFoundError:
            self.send_error(404)
            return
        kepala = {
            "Cache-Control": cache,
            "X-Frame-Options": "SAMEORIGIN",
            "Content-Security-Policy": "default-src 'self' https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net; script-src 'self' https://cdn.jsdelivr.net; frame-ancestors 'self'",
            "Content-Disposition": 'inline; filename="%s"' % os.path.basename(path),
        }
        kepala.update(extra or {})
        self._kirim(200, raw, ctype, kepala)

    def _body(self):
        try:
            n = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            self.close_connection = True
            return None
        if n <= 0:
            return {}
        if n > 2_000_000:
            sisa = n
            while sisa > 0:
                blok = self.rfile.read(min(65536, sisa))
                if not blok:
                    break
                sisa -= len(blok)
            self.close_connection = True
            return None
        try:
            return json.loads(self.rfile.read(n) or b"{}")
        except Exception:
            return {}

    def _asal_asing(self):
        asal = self.headers.get("Origin")
        if not asal:
            return False
        host = (self.headers.get("Host") or "").lower()
        return urlparse(asal).netloc.lower() != host


# ---------------------------------------------------------------------------
# Server
# ---------------------------------------------------------------------------
def jalan(fw, handler_cls, port, host="0.0.0.0"):
    """Jalankan ThreadingHTTPServer dengan handler yg terikat `fw`."""
    handler_cls.fw = fw
    srv = ThreadingHTTPServer((host, port), handler_cls)
    srv.daemon_threads = True
    print(f"[framework] mendengarkan :{port} base={fw.BASE} data={fw.DATA_DIR}", flush=True)
    srv.serve_forever()
    return srv
