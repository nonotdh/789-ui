#!/usr/bin/env python3
"""Generate base.css = aturan yang IDENTIK di ketiga app (inti bersama 789).
Hanya referensi/dokumentasi; sync.py meng-deploy master per-app (apps/<app>/...).
"""
import re, json, pathlib

REPO = pathlib.Path(__file__).resolve().parent.parent
FILES = {
    'akses': REPO/'apps/akses/app.css',
    'dash':  REPO/'apps/dash/style.css',
    'sp2d':  REPO/'apps/sp2d/style.css',
}

def rules(css):
    css = re.sub(r'/\*.*?\*/', '', css, flags=re.S)
    return re.findall(r'([^{}]+)\{([^{}]*)\}', css)

def nsel(s): return re.sub(r'\s+', ' ', s.strip())
def nbody(b): return b.strip()

data = {}
for k, f in FILES.items():
    data[k] = {nsel(s): nbody(b) for s, b in rules(f.read_text())}

common_sel = set(data['akses'])
for k in data:
    common_sel &= set(data[k])

identical = [s for s in common_sel
             if data['akses'][s] == data['dash'][s] == data['sp2d'][s]]

header = ("/* base.css — INTI BERSAMA gaya 789 (identik di akses, dash, sp2d).\n"
          "   Referensi token/komponen yang sama persis di ketiga app.\n"
          "   Dibuat otomatis oleh tools/make_base.py. Jangan diedit manual. */\n\n")
out = [header]
for s in sorted(identical):
    out.append(f"{s}{{{data['dash'][s]}}}\n")

(REPO/'base.css').write_text(''.join(out))
print(f"base.css: {len(identical)} rule identik ditulis.")
