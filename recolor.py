"""
Rebranding Event Pro International — palette noir & blanc + nom.
Usage (depuis la racine du projet, venv activé) :
    python recolor.py            # applique les changements dans frontend/src
    python recolor.py --dry      # montre seulement ce qui changerait
Idempotent : on peut le relancer sans risque. Pensez à faire un commit Git avant.
L'or (#C9A84C, #A07020) est conservé : il sert d'accent aux badges Pro/premium.
"""
import re, sys, colorsys
from pathlib import Path

DRY = '--dry' in sys.argv
SRC = Path('frontend/src')
if not SRC.exists():
    sys.exit("Lancez ce script depuis la racine du projet (le dossier qui contient frontend et backend).")

HEX = {  # vert / crème  →  noir / gris neutres
 '1B6B4A':'111111', '0F4A32':'000000', '0F3D2B':'0A0A0A', '0F2D1F':'0A0A0A',
 '0A0E0C':'0A0A0A', '10261C':'111111', '0A2A1D':'0A0A0A', '1F6F4E':'262626', 'E3F1E9':'F0F0F0', '6B6F66':'6B6B6B', '2D9E6B':'333333', '5B6661':'5F5F5F', '8A8F84':'8A8A8A', 'EAF4EE':'F2F2F2',
 'E8F5EE':'F2F2F2', 'EAF5EF':'F2F2F2', 'F1F5F3':'F5F5F5', 'F4F6F5':'F5F5F5',
 'E8ECEA':'E5E5E5', 'CFE7DA':'D9D9D9',
 '3B4A42':'404040', '242C28':'262626', '1A211E':'1C1C1C', '141A17':'141414',
 'FAF7F0':'FAFAFA', 'F1EBDC':'F2F2F2', 'E6DFCC':'E5E5E5', 'E8E5DC':'E5E5E5',
}
RGBA = [  # (r,g,b) vert → neutre
 ((27,107,74),(17,17,17)), ((15,61,43),(10,10,10)), ((16,38,28),(10,10,10)),
 ((15,74,50),(0,0,0)), ((15,45,31),(10,10,10)),
]
TEXT = [('EventHotline Pro','Event Pro'), ('EventHotline','Event Pro International')]

# couleurs « sémantiques » vertes à ne PAS signaler (succès, statuts)
KEEP_GREEN = {'10B981','34D399','86EFAC','14532D','22C55E','16A34A','4ADE80','059669','047857','065F46','D1FAE5','DCFCE7','BBF7D0'}

hexre = re.compile(r'#([0-9A-Fa-f]{6})\b')
def sub_hex(m):
    k = m.group(1).upper()
    return '#' + HEX[k] if k in HEX else m.group(0)
def sub_rgba(txt):
    for (r,g,b),(R,G,B) in RGBA:
        txt = re.sub(rf'rgba\(\s*{r}\s*,\s*{g}\s*,\s*{b}\s*,', f'rgba({R},{G},{B},', txt)
    return txt
def greenish(h):
    r,g,b = (int(h[i:i+2],16)/255 for i in (0,2,4))
    hh,s,v = colorsys.rgb_to_hsv(r,g,b)
    return 0.22 <= hh <= 0.5 and s >= 0.04 and v >= 0.15

files = [p for p in SRC.rglob('*') if p.suffix in ('.js','.jsx','.css') and 'node_modules' not in p.parts]
changed = 0; left = {}
for p in files:
    t = p.read_text(encoding='utf-8')
    n = hexre.sub(sub_hex, t)
    n = sub_rgba(n)
    if p.suffix != '.css':
        for a,b in TEXT:
            n = n.replace(a,b)
    for h in set(x.upper() for x in hexre.findall(n)):
        if greenish(h) and h not in KEEP_GREEN: left.setdefault(h,set()).add(p.name)
    if n != t:
        changed += 1
        print(('[dry] ' if DRY else 'modifié  ') + str(p))
        if not DRY: p.write_text(n, encoding='utf-8')
print(f'\n{changed} fichier(s) {"à modifier" if DRY else "modifié(s)"} sur {len(files)}.')
if left:
    print('\nCouleurs vertes restantes à vérifier (non remplacées automatiquement) :')
    for h,fs in sorted(left.items()): print(f'  #{h}  ←  {", ".join(sorted(fs))}')