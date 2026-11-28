#!/usr/bin/env python3
"""sync.py — deploy master CSS + JS bersama dari repo ini ke tiap app 789 (opsi 1).

Sumber authoring: apps/<app>/<file>.css + apps/common/components.js di repo ini.
Tujuan: file di web-root bind-mount tiap container (lihat targets.json).
Tiap app boleh punya daftar "extra" (mis. components.js bersama).

Pemakaian:
  python3 sync.py            # dry-run: tampilkan apa yang berubah (tidak menulis)
  python3 sync.py --apply    # tulis ke app, dengan backup otomatis ke backups/

Static CSS/JS disajikan langsung nginx (bind mount) -> tidak perlu restart container.
"""
import json, shutil, hashlib, sys, time, pathlib

REPO = pathlib.Path(__file__).resolve().parent
CFG = json.loads((REPO / 'targets.json').read_text())
APPLY = '--apply' in sys.argv

def md5(p):
    return hashlib.md5(pathlib.Path(p).read_bytes()).hexdigest() if pathlib.Path(p).exists() else None

def pasang(name, src, dest, ts):
    """Salin satu berkas; kembalikan True bila isinya berubah."""
    src, dest = pathlib.Path(src), pathlib.Path(dest)
    if not src.exists():
        print(f"   SUMBER HILANG: {src}")
        return False
    h_src, h_dest = md5(src), md5(dest)
    if h_src == h_dest:
        print(f"   sama   {dest.name}  ({h_src[:8]})")
        return False
    print(f"   BEDA   {dest.name}  {str(h_dest)[:8]} -> {h_src[:8]}  (dari {src.name})")
    if not APPLY:
        print("          (dry-run: tidak menulis)")
        return True
    if dest.exists():
        bdir = REPO / 'backups'
        bdir.mkdir(exist_ok=True)
        bak = bdir / f"{name}-{dest.name}.bak-{ts}"
        shutil.copy2(dest, bak)
        print(f"          backup -> backups/{bak.name}")
    dest.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(src, dest)
    return True

ts = time.strftime('%Y%m%d-%H%M%S')
changed = 0
print(f"{'APPLY' if APPLY else 'DRY-RUN'} — {len(CFG['apps'])} app\n")
for name, c in CFG['apps'].items():
    print(f"[{name}]")
    src = REPO / c['src']
    if not src.exists():
        print(f"   SUMBER HILANG: {src}")
        continue
    berubah = pasang(name, src, c['dest'], ts)
    for e in c.get('extra', []):
        berubah = pasang(name, REPO / e['src'], e['dest'], ts) or berubah
    changed += 1 if berubah else 0

print(f"\n{changed} app perlu diupdate." + ("" if APPLY else "  Gunakan --apply untuk menulis."))
