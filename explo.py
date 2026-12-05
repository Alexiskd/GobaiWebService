import io, base64, urllib.request, concurrent.futures as cf
import numpy as np
from PIL import Image
UA = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140 Safari/537.36', 'Origin': 'https://www.gobaispace.com'}
def lire(url, delai=60):
    for essai in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=delai) as r: return r.status, r.read()
        except urllib.error.HTTPError as e: return e.code, b''
        except Exception: pass
    return 0, b''
def mosaique(produit, z):
    base = f'https://trek.nasa.gov/tiles/Venus/EQ/{produit}/1.0.0/default/default028mm/{z}'
    toile = Image.new('RGBA', (256 * 2 ** (z + 1), 256 * 2 ** z))
    taches = [(x, y) for y in range(2 ** z) for x in range(2 ** (z + 1))]
    def une(c):
        x, y = c; s, b = lire(f'{base}/{y}/{x}.png'); return c, s, b
    manquees = 0
    with cf.ThreadPoolExecutor(8) as ex:
        for (x, y), s, b in ex.map(une, taches):
            if s == 200: toile.paste(Image.open(io.BytesIO(b)).convert('RGBA'), (x * 256, y * 256))
            else: manquees += 1
    print('MOSAIQUE', produit, z, toile.size, 'manquees', manquees)
    return toile
def montrer(nom, image, qualite=72):
    sortie = io.BytesIO(); image.save(sortie, 'WEBP' if nom.endswith('.webp') else 'JPEG', quality=qualite, method=6) if nom.endswith('.webp') else image.save(sortie, 'JPEG', quality=qualite)
    print(f'=====DEBUT-IMAGE {nom} octets={len(sortie.getvalue())}=====')
    d = base64.b64encode(sortie.getvalue()).decode()
    for i in range(0, len(d), 120): print(d[i:i + 120])
    print('=====FIN-IMAGE=====')
couleur = mosaique('Venus_Magellan_C3-MDIR_Colorized_Global_Mosaic_4641m', 3)
a = np.asarray(couleur)
print('ALPHA couleurs', 'transparents', int((a[..., 3] == 0).sum()), 'noirs opaques', int(((a[..., 3] > 0) & (a[..., :3].max(axis=2) < 8)).sum()), 'total', a.shape[0] * a.shape[1])
gauche = mosaique('Venus_Magellan_LeftLook_mosaic_global_75m', 2)
g = np.asarray(gauche)
print('ALPHA gauche', 'transparents', int((g[..., 3] == 0).sum()), 'noirs opaques', int(((g[..., 3] > 0) & (g[..., :3].max(axis=2) < 8)).sum()), 'total', g.shape[0] * g.shape[1])
c3 = mosaique('Venus_Magellan_C3-MDIR_Global_Mosaic_2025m', 2)
c = np.asarray(c3)
print('ALPHA c3', 'transparents', int((c[..., 3] == 0).sum()), 'noirs opaques', int(((c[..., 3] > 0) & (c[..., :3].max(axis=2) < 8)).sum()), 'total', c.shape[0] * c.shape[1])
teinte = couleur.convert('RGB').resize((2048, 1024), Image.LANCZOS)
for q in (70, 80):
    montrer(f'venus-couleurs-q{q}.webp', teinte, q)
def lum(x): return 0.3 * x[..., 0] + 0.59 * x[..., 1] + 0.11 * x[..., 2]
def clip(x):
    l = lum(x)[..., None]; n = x.min(axis=2, keepdims=True); m = x.max(axis=2, keepdims=True)
    x = np.where(n < 0, l + (x - l) * l / np.maximum(l - n, 1e-6), x)
    return np.where(m > 1, l + (x - l) * (1 - l) / np.maximum(m - l, 1e-6), x)
def couleur_sur(gris, teinte):
    return clip(teinte + (lum(gris) - lum(teinte))[..., None])
gg = g.astype(np.float32) / 255
tt = np.asarray(teinte.resize((gauche.width, gauche.height), Image.BILINEAR)).astype(np.float32) / 255
mele = couleur_sur(gg[..., :3], tt)
fond = np.asarray(couleur.convert('RGB').resize((gauche.width, gauche.height), Image.BILINEAR)).astype(np.float32) / 255
alpha = gg[..., 3:4]
compose = mele * alpha + fond * (1 - alpha)
montrer('venus-compose.jpg', Image.fromarray((np.clip(compose, 0, 1) * 255).astype(np.uint8)))
montrer('venus-fond-couleurs.jpg', couleur.convert('RGB').resize((2048, 1024)))
print('MOYENNES', 'gauche gris', float(lum(gg[..., :3])[alpha[..., 0] > 0.5].mean()), 'couleurs', float(lum(fond).mean()))
