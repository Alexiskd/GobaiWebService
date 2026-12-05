import math, io, json, urllib.request, urllib.parse, base64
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
def tuile(lon, lat, z):
    n = 2 ** z; return int((lon + 180) / 360 * n), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
GEBCO = 'https://wms.gebco.net/mapserv?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=GEBCO_LATEST_2&STYLES=&CRS=EPSG:3857&BBOX={},{},{},{}&WIDTH=256&HEIGHT=256&FORMAT=image/png'
NCEI = 'https://gis.ngdc.noaa.gov/arcgis/rest/services/DEM_mosaics/DEM_global_mosaic/ImageServer/exportImage?'
def runs(rgb):
    egal = (rgb[:, 1:] == rgb[:, :-1]).all(-1)
    return 1 / max(1e-6, 1 - egal.mean())
def blocs(rgb):
    # largeur médiane des paliers : écart entre deux changements de couleur le long des rangées
    largeurs = []
    for r in rgb[::16]:
        ch = np.flatnonzero((r[1:] != r[:-1]).any(-1))
        if len(ch) > 1: largeurs += list(np.diff(ch))
    return np.percentile(largeurs, [50, 90]).tolist() if largeurs else None
print('=== GEBCO : paliers (longueur moyenne des suites de pixels identiques, médiane et 90e centile des paliers)')
planches = []
for lieu, lon, lat in (('Fidji ouest', 172, -17), ('Atlantique', -30, 40), ('Bretagne large', -9, 46.5), ('Pacifique nord', -150, 30)):
    ligne = []
    for z in (5, 6, 7, 8):
        x, y = tuile(lon, lat, z); o, s, e, n = cadre(x, y, z)
        a, c = lire(GEBCO.format(o, s, e, n))
        if a != 200: ligne.append(f'z{z} échec {a}'); continue
        rgb = np.asarray(Image.open(io.BytesIO(c)).convert('RGB')).astype(int)
        ligne.append(f'z{z} suite {runs(rgb):.1f} paliers {blocs(rgb)}')
        if lieu == 'Fidji ouest': planches.append(Image.fromarray(rgb.astype(np.uint8)))
    print(lieu, ' | '.join(ligne))
feuille = Image.new('RGB', (256 * len(planches) + 10 * (len(planches) - 1), 256), (255, 255, 255))
for i, p in enumerate(planches): feuille.paste(p, (i * 266, 0))
tampon = io.BytesIO(); feuille.save(tampon, 'WEBP', quality=80); code = base64.b64encode(tampon.getvalue()).decode()
print('=====DEBUT-IMAGE gebco-niveaux=====')
for i in range(0, len(code), 4000): print(code[i:i + 4000])
print('=====FIN-IMAGE')
print('=== GEBCO : largeur du blanc au bord du monde, par niveau')
for z in (6, 7, 8):
    n = 2 ** z; y = tuile(180, -17, z)[1]
    for x in (n - 1, 0):
        o, s, e, nn = cadre(x, y, z); a, c = lire(GEBCO.format(o, s, e, nn))
        if a != 200: print(z, x, 'échec', a); continue
        rgb = np.asarray(Image.open(io.BytesIO(c)).convert('RGB')).astype(int)
        blanc = (rgb >= 255).all(-1).mean(axis=0)
        cols = np.flatnonzero(blanc > 0.9)
        print(f'z{z} x{x} colonnes blanches {len(cols)} de {cols.min() if len(cols) else "-"} à {cols.max() if len(cols) else "-"}')
print('=== NOAA : bandes en désaccord par niveau (part de NaN)')
etire = lambda lo: {'rasterFunction': 'Stretch', 'rasterFunctionArguments': {'StretchType': 5, 'Min': 0, 'Max': 255, 'Statistics': [[lo, 0, lo / 2, 1]], 'DRA': False}, 'outputPixelType': 'U8'}
regle = json.dumps({'rasterFunction': 'CompositeBand', 'rasterFunctionArguments': {'Rasters': [etire(-11000), etire(-2000), etire(-255)]}, 'outputPixelType': 'U8'}, separators=(',', ':'))
E = [11000, 2000, 255]
def decode(v):
    out = np.full(v.shape[:2], np.nan)
    for i in range(v.shape[0]):
        for j in range(v.shape[1]):
            p = v[i, j]; b = 2
            while b > 0 and p[b] == 0: b -= 1
            d = (p[b] - 255) * E[b] / 255
            if all(abs(p[k] - (255 + 255 * d / E[k])) <= 2 for k in range(b)): out[i, j] = d
    return out
for lieu, lon, lat in (('Fidji ouest', 172, -17), ('Bretagne large', -9, 46.5)):
    for z in (5, 6, 7):
        x, y = tuile(lon, lat, z); o, s, e, n = cadre(x, y, z)
        q = dict(bbox=f'{o},{s},{e},{n}', bboxSR=3857, imageSR=3857, size='256,256', f='image', format='png24', renderingRule=regle)
        a, c = lire(NCEI + urllib.parse.urlencode(q))
        if a != 200: print(lieu, z, 'échec', a); continue
        v = np.asarray(Image.open(io.BytesIO(c)).convert('RGBA')).astype(int)
        d = decode(v[::4, ::4])
        print(lieu, f'z{z} NaN {np.isnan(d).mean():.3f} suite {runs(v[..., :3]):.1f} paliers {blocs(v[..., :3])}')
