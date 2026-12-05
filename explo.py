# Essai jetable : bouchage des bandes vides du radar de Vénus, à Beta Regio et sur tout l'astre.
import io, base64, urllib.request, concurrent.futures as cf
import numpy as np
from PIL import Image
UA = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140 Safari/537.36', 'Origin': 'https://www.gobaispace.com'}
RADAR, C3, COULEURS = 'Venus_Magellan_LeftLook_mosaic_global_75m', 'Venus_Magellan_C3-MDIR_Global_Mosaic_2025m', 'Venus_Magellan_C3-MDIR_Colorized_Global_Mosaic_4641m'
def lire(url, delai=60):
    for essai in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=delai) as r: return r.status, r.read()
        except urllib.error.HTTPError as e: return e.code, b''
        except Exception: pass
    return 0, b''
def tuile(produit, z, x, y):
    s, b = lire(f'https://trek.nasa.gov/tiles/Venus/EQ/{produit}/1.0.0/default/default028mm/{z}/{y}/{x}.png')
    return Image.open(io.BytesIO(b)).convert('RGBA') if s == 200 else Image.new('RGBA', (256, 256))
def region(produit, z, lon0, lat0, lon1, lat1, largeur, hauteur):
    # tuiles qui couvrent la région, assemblées puis recadrées à la taille voulue
    n = 2 ** z; x0, x1 = int((lon0 + 180) / 360 * 2 * n), int((lon1 + 180) / 360 * 2 * n); y0, y1 = int((90 - lat1) / 180 * n), int((90 - lat0) / 180 * n)
    toile = Image.new('RGBA', ((x1 - x0 + 1) * 256, (y1 - y0 + 1) * 256))
    with cf.ThreadPoolExecutor(8) as ex:
        for (x, y), im in zip([(x, y) for y in range(y0, y1 + 1) for x in range(x0, x1 + 1)], ex.map(lambda c: tuile(produit, z, *c), [(x, y) for y in range(y0, y1 + 1) for x in range(x0, x1 + 1)])):
            toile.paste(im, ((x - x0) * 256, (y - y0) * 256))
    pas = 360 / (2 * n * 256)
    gauche, haut = (lon0 + 180) / pas - x0 * 256, (90 - lat1) / pas - y0 * 256
    return toile.crop((int(gauche), int(haut), int(gauche + (lon1 - lon0) / pas), int(haut + (lat1 - lat0) / pas))).resize((largeur, hauteur), Image.BILINEAR)
def monde(produit, z):
    toile = Image.new('RGBA', (256 * 2 ** (z + 1), 256 * 2 ** z))
    with cf.ThreadPoolExecutor(8) as ex:
        cles = [(x, y) for y in range(2 ** z) for x in range(2 ** (z + 1))]
        for (x, y), im in zip(cles, ex.map(lambda c: tuile(produit, z, *c), cles)): toile.paste(im, (x * 256, y * 256))
    return toile
def montrer(nom, image, qualite=75):
    sortie = io.BytesIO(); image.convert('RGB').save(sortie, 'WEBP', quality=qualite, method=6)
    print(f'=====DEBUT-IMAGE {nom} octets={len(sortie.getvalue())}=====')
    d = base64.b64encode(sortie.getvalue()).decode()
    for i in range(0, len(d), 120): print(d[i:i + 120])
    print('=====FIN-IMAGE=====')
def lum(x): return 0.3 * x[..., 0] + 0.59 * x[..., 1] + 0.11 * x[..., 2]
def clip(x):
    l = lum(x)[..., None]; n = x.min(axis=2, keepdims=True); m = x.max(axis=2, keepdims=True)
    x = np.where(n < 0, l + (x - l) * l / np.maximum(l - n, 1e-6), x)
    return np.where(m > 1, l + (x - l) * (1 - l) / np.maximum(m - l, 1e-6), x)
def teinter(gris, teinte): return clip(teinte + (lum(gris) - lum(teinte))[..., None])   # mode « color » du canevas
TEINTE = Image.open('frontend/public/textures/venus-couleurs.webp').convert('RGB')
def empiler(couches, teinte):
    # de dessous à dessus : (image RGBA, teinter ?, gain de clarté)
    sortie = np.zeros(couches[0][0].size[::-1] + (3,), np.float32)
    for image, teinte_oui, gain in couches:
        a = np.asarray(image).astype(np.float32) / 255
        c = teinter(a[..., :3], teinte) if teinte_oui else a[..., :3]
        sortie = c * gain * a[..., 3:4] + sortie * (1 - a[..., 3:4])
    return Image.fromarray((np.clip(sortie, 0, 1) * 255).astype(np.uint8))
def proportion(image): a = np.asarray(image)[..., 3]; return round(float((a == 0).mean()), 4)
# Beta Regio : un carré de 4° autour de 25,3° N, 77,2° O, à la finesse du niveau 7 du radar
lon0, lat0, lon1, lat1 = -79.2, 23.3, -75.2, 27.3
radar = region(RADAR, 7, lon0, lat0, lon1, lat1, 1024, 1024)
c3 = region(C3, 5, lon0, lat0, lon1, lat1, 1024, 1024)
couleurs = region(COULEURS, 4, lon0, lat0, lon1, lat1, 1024, 1024)
teinte = np.asarray(TEINTE.crop((int((lon0 + 180) / 360 * 1024), int((90 - lat1) / 180 * 512), int((lon1 + 180) / 360 * 1024) + 1, int((90 - lat0) / 180 * 512) + 1)).resize((1024, 1024), Image.BILINEAR)).astype(np.float32) / 255
print('VIDES beta', 'radar', proportion(radar), 'c3', proportion(c3), 'couleurs', proportion(couleurs))
montrer('beta-deux.webp', empiler([(couleurs, False, 1), (radar, True, 1)], teinte))
montrer('beta-trois.webp', empiler([(couleurs, False, 1), (c3, True, 1), (radar, True, 1)], teinte))
# tout l'astre au niveau 2 : couverture et clarté moyenne de chaque mosaïque, teintées
r2, c32, k2 = monde(RADAR, 2), monde(C3, 2), monde(COULEURS, 2)
t2 = np.asarray(TEINTE.resize(r2.size, Image.BILINEAR)).astype(np.float32) / 255
for nom, im in (('radar', r2), ('c3', c32), ('couleurs', k2)):
    a = np.asarray(im).astype(np.float32) / 255; plein = a[..., 3] > 0.5
    print('MONDE', nom, 'vides', proportion(im), 'clarte', round(float(lum(a[..., :3])[plein].mean()), 4), 'ecart', round(float(lum(a[..., :3])[plein].std()), 4))
a, b = np.asarray(r2).astype(np.float32) / 255, np.asarray(c32).astype(np.float32) / 255
commun = (a[..., 3] > 0.5) & (b[..., 3] > 0.5)
print('COMMUN radar/c3', 'clarte', round(float(lum(a[..., :3])[commun].mean()), 4), round(float(lum(b[..., :3])[commun].mean()), 4), 'ecart', round(float(lum(a[..., :3])[commun].std()), 4), round(float(lum(b[..., :3])[commun].std()), 4))
k = np.asarray(k2).astype(np.float32) / 255
commun = (a[..., 3] > 0.5)
print('COMMUN radar/couleurs', 'clarte', round(float(lum(a[..., :3])[commun].mean()), 4), round(float(lum(k[..., :3])[commun].mean()), 4), 'ecart', round(float(lum(a[..., :3])[commun].std()), 4), round(float(lum(k[..., :3])[commun].std()), 4))
manque = (a[..., 3] < 0.5) & (b[..., 3] < 0.5)
print('RESTE apres c3', round(float(manque.mean()), 4), 'dont au-dela de 80 degres', round(float(manque[:int(r2.size[1] * 10 / 180)].mean() + manque[-int(r2.size[1] * 10 / 180):].mean()), 4))
montrer('monde-trois.webp', empiler([(k2, False, 1), (c32, True, 1), (r2, True, 1)], t2).resize((2048, 1024)), 70)
