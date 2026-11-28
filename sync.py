#!/usr/bin/env python3
"""sync.py — deploy master CSS dari repo ini ke tiap app 789 (opsi 1).

Sumber authoring: apps/<app>/<file>.css di repo ini.
Tujuan: file di web-root bind-mount tiap container (lihat targets.json).

Pemakaian:
  python3 sync.py            # dry-run: tampilkan apa yang berubah (tidak menulis)
  python3 sync.py --apply    # tulis ke app, dengan backup otomatis .bak-<ts>

Static CSS disajikan langsung nginx (bind mount) -> tidak perlu restart container.
"""
import json, shutil, hashlib, sys, time, pathlib

REPO = pathlib.Path(__file__).resolve().parent
CFG = json.loads((REPO / 'targets.json').read_text())
APPLY = '--apply' in sys.argv

def md5(p):
    return hashlib.md5(pathlib.Path(p).read_bytes()).hexdigest() if pathlib.Path(p).exists() else None

ts = time.strftime('%Y%m%d-%H%M%S')
changed = 0
print(f"{'APPLY' if APPLY else 'DRY-RUN'} — {len(CFG['apps'])} app\n")
for name, c in CFG['apps'].items():
    src = REPO / c['src']
    dest = pathlib.Path(c['dest'])
    if not src.exists():
        print(f"[{name}] SUMBER HILANG: {src}"); continue
    h_src, h_dest = md5(src), md5(dest)
    same = (h_src == h_dest)
    status = 'sama' if same else 'BEDA -> update'
    print(f"[{name}] {status}")
    print(f"   src : {src}  ({h_src[:8]})")
    print(f"   dest: {dest}  ({str(h_dest)[:8]})")
    if not same:
        changed += 1
        if APPLY:
            if dest.exists():
                bdir = REPO / 'backups'
                bdir.mkdir(exist_ok=True)
                bak = bdir / f"{name}-{dest.name}.bak-{ts}"
                shutil.copy2(dest, bak)
                print(f"   backup -> backups/{bak.name}")
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, dest)
            print(f"   TERTULIS (md5 {md5(dest)[:8]})")
        else:
            print("   (dry-run: tidak menulis; jalankan --apply untuk menerapkan)")

print(f"\n{changed} app perlu diupdate." + ("" if APPLY else "  Gunakan --apply untuk menulis."))
