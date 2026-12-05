import math, io, json, time, urllib.request, urllib.parse
import numpy as np
from PIL import Image
UA = {'Origin': 'https://www.gobaispace.com', 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140 Safari/537.36'}
def lire(url, delai=40):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=delai) as r: return r.status, r.read()
    except Exception as e: return 0, str(e).encode()
def cadre(x, y, z, g=0):
    n = 2 ** z; c = 2 * math.pi * 6378137; m = c / n * g / 256
    return x / n * c - c / 2 - m, c / 2 - (y + 1) / n * c - m, (x + 1) / n * c - c / 2 + m, c / 2 - y / n * c + m
P = np.array([[0, 10, 59, -7000], [0, 43, 99, -6000], [16, 70, 136, -5000], [23, 92, 171, -4000], [23, 132, 196, -3000], [22, 170, 214, -2000], [53, 197, 229, -1000], [86, 226, 247, -500], [136, 241, 236, -200], [185, 255, 237, -100], [219, 255, 237, 0]], float)
def palette(rgb):
    best = np.full(rgb.shape[:2], np.inf); prof = np.zeros(rgb.shape[:2])
    for i in range(len(P) - 1):
        a, b = P[i, :3], P[i + 1, :3]; d = b - a; L = (d * d).sum()
        t = np.clip(((rgb - a) * d).sum(-1) / L, 0, 1); dist = np.linalg.norm(rgb - a - t[..., None] * d, axis=-1)
        m = dist < best; best[m] = dist[m]; prof[m] = (P[i, 3] + t * (P[i + 1, 3] - P[i, 3]))[m]
    return prof, best
G = 4; cote = 256 + 2 * G
NCEI = 'https://gis.ngdc.noaa.gov/arcgis/rest/services/DEM_mosaics/DEM_global_mosaic/ImageServer/exportImage?'
GEBCO = 'https://wms.gebco.net/mapserv?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=GEBCO_LATEST_2&STYLES=&CRS=EPSG:3857&BBOX={},{},{},{}&WIDTH={}&HEIGHT={}&FORMAT=image/png'
etire = lambda lo: {'rasterFunction': 'Stretch', 'rasterFunctionArguments': {'StretchType': 5, 'Min': 0, 'Max': 255, 'Statistics': [[lo, 0, lo / 2, 1]], 'DRA': False}, 'outputPixelType': 'U8'}
regle = json.dumps({'rasterFunction': 'CompositeBand', 'rasterFunctionArguments': {'Rasters': [etire(-11000), etire(-2000), etire(-255)]}, 'outputPixelType': 'U8'}, separators=(',', ':'))
print('=== GEBCO niveau 6 autour des Fidji : part lue comme terre (écart > 12), comparée à la NOAA')
for y in (33, 34, 35, 36, 37):
    for x in (61, 62, 63, 0, 1, 2):
        o, s, e, n = cadre(x, y, 6, G)
        a, c = lire(GEBCO.format(o, s, e, n, cote, cote))
        q = dict(bbox=f'{o},{s},{e},{n}', bboxSR=3857, imageSR=3857, size=f'{cote},{cote}', f='image')
        b, f32 = lire(NCEI + urllib.parse.urlencode(dict(q, format='tiff', pixelType='F32', compression='None')))
        if a != 200 or b != 200: print(x, y, 'échec', a, b, c[:120]); continue
        im = Image.open(io.BytesIO(c)); rgba = np.asarray(im.convert('RGBA'), float)
        vrai = np.asarray(Image.open(io.BytesIO(f32)), float)
        prof, dist = palette(rgba[..., :3]); mer = vrai < -80; terre = (dist > 12) & (rgba[..., 3] > 0)
        faux = terre & mer
        print(f'{x:2d},{y} mode {im.mode} alpha0 {int((rgba[..., 3] == 0).sum())} mer {mer.mean():.2f} lue-terre {terre.mean():.2f} faux {faux.mean():.2f} prof-NOAA [{vrai.min():.0f},{np.median(vrai):.0f}] écart-médian {np.median(dist):.1f}')
        if faux.mean() > 0.05:
            idx = np.argwhere(faux)[:: max(1, int(faux.sum() // 6))][:6]
            print('   exemples', [(tuple(int(v) for v in rgba[i, j, :3]), int(vrai[i, j]), round(float(dist[i, j]), 1)) for i, j in idx])
print('=== NOAA au bord du monde : bande de garde au-delà de ±180°')
for x, cols in ((63, slice(cote - G, cote)), (0, slice(0, G))):
    o, s, e, n = cadre(x, 35, 6, G)
    q = dict(bbox=f'{o},{s},{e},{n}', bboxSR=3857, imageSR=3857, size=f'{cote},{cote}', f='image', format='png24', renderingRule=regle)
    a, c = lire(NCEI + urllib.parse.urlencode(q))
    if a != 200: print(x, 'échec', a, c[:200]); continue
    im = Image.open(io.BytesIO(c)); v = np.asarray(im.convert('RGBA'))
    print(x, im.mode, 'transparence', im.info.get('transparency'), 'garde', v[100, cols].tolist(), 'dedans', v[100, G + 2 if x == 0 else cote - G - 3].tolist())
    o, s, e, n = cadre(x, 35, 6, G); a, c = lire(GEBCO.format(o, s, e, n, cote, cote))
    if a == 200: g = np.asarray(Image.open(io.BytesIO(c)).convert('RGBA')); print('   GEBCO', 'garde', g[100, cols].tolist(), 'dedans', g[100, G + 2 if x == 0 else cote - G - 3].tolist())
