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
def rangee(lat, z): return int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * 2 ** z)
G = 4; cote = 256 + 2 * G
GEBCO = 'https://wms.gebco.net/mapserv?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=GEBCO_LATEST_2&STYLES=&CRS=EPSG:3857&BBOX={},{},{},{}&WIDTH={}&HEIGHT={}&FORMAT=image/png'
NCEI = 'https://gis.ngdc.noaa.gov/arcgis/rest/services/DEM_mosaics/DEM_global_mosaic/ImageServer/exportImage?'
etire = lambda lo: {'rasterFunction': 'Stretch', 'rasterFunctionArguments': {'StretchType': 5, 'Min': 0, 'Max': 255, 'Statistics': [[lo, 0, lo / 2, 1]], 'DRA': False}, 'outputPixelType': 'U8'}
regle = json.dumps({'rasterFunction': 'CompositeBand', 'rasterFunctionArguments': {'Rasters': [etire(-11000), etire(-2000), etire(-255)]}, 'outputPixelType': 'U8'}, separators=(',', ':'))
def runs(rgb): return 1 / max(1e-6, 1 - (rgb[:, 1:] == rgb[:, :-1]).all(-1).mean())
def image(source, x, y, z, g):
    o, s, e, n = cadre(x, y, z, g); c = 256 + 2 * g
    if source == 'gebco': a, b = lire(GEBCO.format(o, s, e, n, c, c))
    else: a, b = lire(NCEI + urllib.parse.urlencode(dict(bbox=f'{o},{s},{e},{n}', bboxSR=3857, imageSR=3857, size=f'{c},{c}', f='image', format='png24', renderingRule=regle)))
    if a != 200: return None
    return np.asarray(Image.open(io.BytesIO(b)).convert('RGBA'))
planches = []
for source, z in (('noaa', 5), ('gebco', 6), ('gebco', 7), ('gebco', 8)):
    n = 2 ** z; y = rangee(-17, z)
    for x in (n - 1, 0):
        for g in (G, 0):
            v = image(source, x, y, z, g)
            if v is None: print(source, z, x, g, 'échec'); continue
            blanc = (v[..., :3] == 255).all(-1); vide = v[..., 3] == 0
            colonnes = np.flatnonzero((blanc | vide).mean(axis=0) > 0.9)
            print(f'{source} z{z} x{x} garde {g}: suite {runs(v[..., :3]):.1f} blanc {blanc.mean():.2f} transparent {vide.mean():.2f} colonnes vides {len(colonnes)} [{colonnes.min() if len(colonnes) else "-"}..{colonnes.max() if len(colonnes) else "-"}]')
            if g == G: planches.append(Image.fromarray(v[..., :3].astype(np.uint8)).resize((200, 200)))
feuille = Image.new('RGB', (205 * len(planches), 200), (255, 0, 255))
for i, p in enumerate(planches): feuille.paste(p, (i * 205, 0))
tampon = io.BytesIO(); feuille.save(tampon, 'WEBP', quality=85); code = base64.b64encode(tampon.getvalue()).decode()
print('=====DEBUT-IMAGE bord-du-monde=====')
for i in range(0, len(code), 4000): print(code[i:i + 4000])
print('=====FIN-IMAGE')
