import io, time, urllib.request, base64
import numpy as np
from PIL import Image
UA = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140 Safari/537.36'}
def lire(url, delai=60):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=delai) as r: return r.status, r.read()
    except Exception as e: return 0, str(e).encode()
def montrer(nom, image, largeur=None, qualite=82):
    im = image.convert('RGB')
    if largeur: im = im.resize((largeur, int(im.size[1] * largeur / im.size[0])), Image.LANCZOS)
    t = io.BytesIO(); im.save(t, 'WEBP', quality=qualite); c = base64.b64encode(t.getvalue()).decode()
    print(f'=====DEBUT-IMAGE {nom}====='); [print(c[i:i + 4000]) for i in range(0, len(c), 4000)]; print('=====FIN-IMAGE')
K = 'https://trek.nasa.gov/tiles/Moon/EQ/Kaguya_TCortho_Mosaic_Global_4096ppd/1.0.0/default/default028mm/{z}/{y}/{x}.png'
L = 'https://trek.nasa.gov/tiles/Moon/EQ/LRO_WAC_Mosaic_Global_303ppd_v02/1.0.0/default/default028mm/{z}/{y}/{x}.jpg'
def tuile(modele, z, x, y, mode):
    s, b = lire(modele.format(z=z, x=x, y=y))
    return np.asarray(Image.open(io.BytesIO(b)).convert(mode), dtype=np.float32) / 255 if s == 200 else None
# 1. accord de LROC sur Kaguya, niveau 3, rangées 2 à 5
paires_k, paires_l = [], []
for y in range(2, 6):
    for x in range(0, 16, 3):
        k = tuile(K, 3, x, y, 'LA'); l = tuile(L, 3, x, y, 'L')
        if k is None or l is None: continue
        m = k[..., 1] > 0.99
        paires_k.append(k[..., 0][m]); paires_l.append(l[m])
pk = np.concatenate(paires_k); pl = np.concatenate(paires_l)
a, b = np.polyfit(pl, pk, 1)
print('ACCORD', len(pk), 'kaguya moyenne', pk.mean(), 'ecart', pk.std(), 'lroc moyenne', pl.mean(), 'ecart', pl.std(), 'droite k = a l + b', a, b)
for g in (0.8, 0.9, 1.0, 1.1, 1.2, 1.3):
    lg = pl ** (1 / g); a2, b2 = np.polyfit(lg, pk, 1); r = pk - (a2 * lg + b2)
    print('GAMMA', g, 'a', a2, 'b', b2, 'residu', np.sqrt((r ** 2).mean()))
# contraste et luminosité de CesiumJS : (luminosite × l − 0,5) × contraste + 0,5 = a l + b
c = 1 - 2 * b; br = a / c
print('CESIUM contraste', c, 'luminosite', br)
# 2. aperçu de la composition au niveau 2 : LROC réglé, Kaguya par-dessus avec fondu des pôles, couleurs du SVS
s, svsb = lire('https://svs.gsfc.nasa.gov/vis/a000000/a004700/a004720/lroc_color_2k.jpg', 120)
svs = np.asarray(Image.open(io.BytesIO(svsb)).convert('RGB').resize((2048, 1024)), dtype=np.float32) / 255
lroc = np.zeros((1024, 2048), np.float32); kag = np.zeros((1024, 2048), np.float32); alpha = np.zeros((1024, 2048), np.float32)
for y in range(4):
    for x in range(8):
        l = tuile(L, 2, x, y, 'L'); k = tuile(K, 2, x, y, 'LA')
        if l is not None: lroc[y * 256:(y + 1) * 256, x * 256:(x + 1) * 256] = l
        if k is not None: kag[y * 256:(y + 1) * 256, x * 256:(x + 1) * 256] = k[..., 0]; alpha[y * 256:(y + 1) * 256, x * 256:(x + 1) * 256] = k[..., 1]
lroc_r = np.clip((br * lroc - 0.5) * c + 0.5, 0, 1)
lat = 90 - (np.arange(1024) + 0.5) * 180 / 1024
def fondu(v, a0, a1):
    t = np.clip((v - a0) / (a1 - a0), 0, 1); return t
poles = 1 - fondu(np.abs(lat), 70, 84)[:, None]
for nom, p in (('sans-fondu', np.ones_like(poles)), ('fondu', poles)):
    al = alpha * p
    gris = kag * al + lroc_r * (1 - al)
    # mode « color » : la teinte et la saturation du SVS, la clarté du gris (W3C SetLum, ClipColor)
    lum = lambda c: 0.3 * c[..., 0] + 0.59 * c[..., 1] + 0.11 * c[..., 2]
    d = gris - lum(svs); col = svs + d[..., None]
    l = lum(col)[..., None]; n = col.min(-1, keepdims=True); x = col.max(-1, keepdims=True)
    col = np.where(n < 0, l + (col - l) * l / np.maximum(l - n, 1e-6), col)
    col = np.where(x > 1, l + (col - l) * (1 - l) / np.maximum(x - l, 1e-6), col)
    montrer(f'lune-{nom}', Image.fromarray((np.clip(col, 0, 1) * 255).astype(np.uint8)), 2048)
    montrer(f'lune-{nom}-gris', Image.fromarray((np.clip(gris, 0, 1) * 255).astype(np.uint8)), 1024)
montrer('lroc-regle', Image.fromarray((lroc_r * 255).astype(np.uint8)), 1024)
