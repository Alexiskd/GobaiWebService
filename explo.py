import math, io, json, time, gzip, urllib.request, urllib.parse
import numpy as np
from PIL import Image
UA = {'Origin': 'https://www.gobaispace.com', 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140 Safari/537.36'}
def lire(url, delai=40):
    t = time.time()
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=delai) as r:
            return r.status, r.read(), time.time() - t
    except Exception as e:
        return 0, str(e).encode(), time.time() - t
def cadre(x, y, z, g=0):
    n = 2 ** z; c = 2 * math.pi * 6378137; m = c / n * g / 256
    return x / n * c - c / 2 - m, c / 2 - (y + 1) / n * c - m, (x + 1) / n * c - c / 2 + m, c / 2 - y / n * c + m
def tuile(lon, lat, z):
    n = 2 ** z; return int((lon + 180) / 360 * n), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
NCEI = 'https://gis.ngdc.noaa.gov/arcgis/rest/services/DEM_mosaics/DEM_global_mosaic/ImageServer/exportImage?'
def etire(lo): return {'rasterFunction': 'Stretch', 'rasterFunctionArguments': {'StretchType': 5, 'Min': 0, 'Max': 255, 'Statistics': [[lo, 0, lo / 2, 1]], 'DRA': False}, 'outputPixelType': 'U8'}
regle = {'rasterFunction': 'CompositeBand', 'rasterFunctionArguments': {'Rasters': [etire(-11000), etire(-2000), etire(-255)]}, 'outputPixelType': 'U8'}
print('=== NCEI trois étirements, bande de garde 8 px')
print('règle', len(json.dumps(regle, separators=(",", ":"))), json.dumps(regle, separators=(",", ":")))
G = 8; erreurs = []
for lieu, lon, lat, zz in [('Atlantique', -30, 40, 4), ('Bretagne', -5, 47.5, 6), ('Mariannes', 143, 13, 5), ('Méditerranée', 6, 41, 5)]:
    x_, y_ = tuile(lon, lat, zz); o, s, e, n = cadre(x_, y_, zz, G); cote = 256 + 2 * G
    q = dict(bbox=f'{o},{s},{e},{n}', bboxSR=3857, imageSR=3857, size=f'{cote},{cote}', f='image')
    a, c, d = lire(NCEI + urllib.parse.urlencode(dict(q, format='png24', renderingRule=json.dumps(regle, separators=(',', ':')))))
    b, f32, d2 = lire(NCEI + urllib.parse.urlencode(dict(q, format='tiff', pixelType='F32', compression='None')))
    if a != 200 or b != 200: print('échec', lieu, a, b); continue
    im = Image.open(io.BytesIO(c)); print(lieu, im.mode, im.size, f'{len(c)}o {d:.2f}s', 'transparence', im.info.get('transparency'))
    v = np.asarray(im.convert('RGB'), dtype=float); vrai = np.asarray(Image.open(io.BytesIO(f32)), dtype=float)
    p = np.where(v[..., 2] > 0, v[..., 2] / 255 * 255 - 255, np.where(v[..., 1] > 0, v[..., 1] / 255 * 2000 - 2000, v[..., 0] / 255 * 11000 - 11000))
    mer = vrai < -1
    err = (p - vrai)[mer]
    print(f'   erreur m : moy {err.mean():.1f} médiane {np.median(err):.1f} p5 {np.percentile(err,5):.1f} p95 {np.percentile(err,95):.1f} | terre vue terre {((v.min(-1) == 255) == (vrai >= 0)).mean():.3f}')
    for k, (lo, w) in enumerate([(-11000, 11000), (-2000, 2000), (-255, 255)]):
        sel = mer & (vrai > lo + 5) & (vrai < -5)
        if sel.sum() > 10:
            ajust = np.polyfit(vrai[sel], v[..., k][sel], 1)
            print(f'   bande {k}: valeur ≈ {ajust[0]:.5f}·prof + {ajust[1]:.2f} (attendu {255 / w:.5f}·prof + 255)')
print('=== GEBCO_LATEST_2 : palette de la mer')
paires = []
places = [('Bretagne', -4.5, 48, 8), ('Golfe Lion', 4, 42.7, 9), ('Atlantique', -30, 40, 6), ('Pacifique', -150, 10, 6), ('Caraïbes', -61.5, 15.5, 8), ('Mariannes', 143, 13, 6), ('Manche', -1, 50, 9), ('Bahamas', -77.5, 24.5, 8), ('Indien', 75, -20, 6), ('Hawaï', -155.5, 19.6, 8), ('Japon', 140, 35, 7), ('Pérou', -78, -12, 6), ('Kermadec', -177, -30, 6), ('Adriatique', 15, 43, 8), ('Mer du Nord', 3, 55, 7), ('Islande', -20, 63, 7)]
for lieu, lon, lat, zz in places:
    x_, y_ = tuile(lon, lat, zz); o, s, e, n = cadre(x_, y_, zz)
    a, c, d = lire(f'https://wms.gebco.net/mapserv?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=GEBCO_LATEST_2&STYLES=&CRS=EPSG:3857&BBOX={o},{s},{e},{n}&WIDTH=256&HEIGHT=256&FORMAT=image/png')
    b, f32, d2 = lire(NCEI + urllib.parse.urlencode(dict(bbox=f'{o},{s},{e},{n}', bboxSR=3857, imageSR=3857, size='256,256', f='image', format='tiff', pixelType='F32', compression='None')))
    if a != 200 or b != 200: print('échec', lieu, a, b, f'{d:.1f}s'); continue
    g = np.asarray(Image.open(io.BytesIO(c)).convert('RGB'), dtype=int); vrai = np.asarray(Image.open(io.BytesIO(f32)), dtype=float)
    paires.append(np.column_stack([vrai.ravel(), g.reshape(-1, 3)]))
P = np.concatenate(paires)
cle = (P[:, 1].astype(int) << 16) | (P[:, 2].astype(int) << 8) | P[:, 3].astype(int)
couleurs, inverse, nombre = np.unique(cle, return_inverse=True, return_counts=True)
liste = []
for i, k in enumerate(couleurs):
    p = P[inverse == i, 0]
    if nombre[i] >= 8 and np.median(p) < 0: liste.append((float(np.median(p)), int(k >> 16), int((k >> 8) & 255), int(k & 255), int(nombre[i])))
liste.sort()
print('couleurs de mer (n ≥ 8) :', len(liste))
print('JSON', json.dumps([[r, g, b, round(p)] for p, r, g, b, n in liste]))
terre = []
for i, k in enumerate(couleurs):
    p = P[inverse == i, 0]
    if nombre[i] >= 8 and np.median(p) > 0: terre.append((int(k >> 16), int((k >> 8) & 255), int(k & 255)))
print('couleurs de terre', len(terre), 'exemples', terre[:: max(1, len(terre) // 25)])
print('=== World Atlas : traits à 0,01° sans les petites îles')
def charger(nom): return json.loads(lire(f'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/{nom}')[1])
t = charger('countries-10m.json'); sx, sy = t['transform']['scale']; tx, ty = t['transform']['translate']
A = []
for arc in t['arcs']:
    x = y = 0; pts = []
    for dx, dy in arc: x += dx; y += dy; pts.append((x * sx + tx, y * sy + ty))
    A.append(np.array(pts))
def dp(p, tol):
    if len(p) < 3: return p
    garde = np.zeros(len(p), bool); garde[0] = garde[-1] = True; pile = [(0, len(p) - 1)]
    while pile:
        i, j = pile.pop()
        if j - i < 2: continue
        a, b = p[i], p[j]; d = b - a; l2 = d @ d; seg = p[i + 1:j] - a
        if l2 == 0: dd = (seg ** 2).sum(1)
        else:
            tt = np.clip(seg @ d / l2, 0, 1); dd = ((seg - tt[:, None] * d) ** 2).sum(1)
        k = int(dd.argmax())
        if dd[k] > tol * tol: garde[i + 1 + k] = True; pile += [(i, i + 1 + k), (i + 1 + k, j)]
    return p[garde]
usage = [0] * len(A); anneaux_seuls = set()
for g in t['objects']['countries']['geometries']:
    polys = g['arcs'] if g['type'] == 'MultiPolygon' else [g['arcs']] if g['type'] == 'Polygon' else []
    for poly in polys:
        for anneau in poly:
            for i in anneau: usage[i if i >= 0 else ~i] += 1
            if len(anneau) == 1: anneaux_seuls.add(anneau[0] if anneau[0] >= 0 else ~anneau[0])
for tol, ile in [(0.01, 0.0), (0.01, 0.02), (0.01, 0.05), (0.005, 0.02)]:
    garde = []
    for i, a in enumerate(A):
        if i in anneaux_seuls and usage[i] == 1:
            ext = a.max(0) - a.min(0)
            if max(ext) < ile: continue
        garde.append(dp(a, tol))
    q = [np.round(a / 0.001).astype(int) for a in garde]
    js = json.dumps([[int(v) for v in np.concatenate([a[0], np.diff(a, axis=0).ravel()])] for a in q], separators=(',', ':'))
    print(f'tolérance {tol} îles < {ile}° retirées : arcs {len(garde)} points {sum(map(len, garde))} JSON {len(js)/1e6:.2f} Mo gzip {len(gzip.compress(js.encode()))/1e6:.2f} Mo')
