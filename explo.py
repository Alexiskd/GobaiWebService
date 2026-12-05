import math, io, json, time, base64, gzip, urllib.request, urllib.error, urllib.parse
import numpy as np
from PIL import Image
UA = {'Origin': 'https://www.gobaispace.com', 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140 Safari/537.36'}
def lire(url, extra=None):
    t = time.time()
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=dict(UA, **(extra or {}))), timeout=60) as r:
            return r.status, {k.lower(): v for k, v in r.headers.items()}, r.read(), time.time() - t
    except urllib.error.HTTPError as e:
        return e.code, {k.lower(): v for k, v in e.headers.items()}, e.read()[:300], time.time() - t
def cadre(x, y, z):
    n = 2 ** z; c = 2 * math.pi * 6378137
    return x / n * c - c / 2, c / 2 - (y + 1) / n * c, (x + 1) / n * c - c / 2, c / 2 - y / n * c
def tuile(lon, lat, z):
    n = 2 ** z; return int((lon + 180) / 360 * n), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
planche = []
def garder(nom, c):
    try:
        im = Image.open(io.BytesIO(c)).convert('RGBA'); planche.append((nom, im))
        a = np.asarray(im, dtype=int)
        print(f'   {nom}: {im.size} moy {a[...,0].mean():.0f},{a[...,1].mean():.0f},{a[...,2].mean():.0f} alpha0 {(a[...,3]==0).mean():.2f} valeurs R {np.unique(a[...,0])[:8]}…{np.unique(a[...,0])[-4:]} n={len(np.unique(a[...,0]))}')
    except Exception as ex: print('   illisible', nom, ex, c[:200])
print('=== GEBCO, couches à la côte')
for lieu, lon, lat, zz in [('Bretagne z8', -4.5, 48, 8), ('Marseille z10', 5.2, 43.2, 10)]:
    x_, y_ = tuile(lon, lat, zz); o, s, e_, n = cadre(x_, y_, zz)
    for couche in ['GEBCO_LATEST', 'GEBCO_LATEST_2', 'GEBCO_LATEST_3', 'GEBCO_LATEST_TID', 'GEBCO_LATEST_TID_2']:
        u = f'https://wms.gebco.net/mapserv?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS={couche}&STYLES=&CRS=EPSG:3857&BBOX={o},{s},{e_},{n}&WIDTH=256&HEIGHT=256&FORMAT=image/png&TRANSPARENT=TRUE'
        e, h, c, d = lire(u); print(f'{couche} {lieu} {e} {d:.2f}s'); garder(f'{couche[6:]} {lieu}', c)
    u = f'https://wms.gebco.net/mapserv?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=GEBCO_LATEST&STYLES=&CRS=EPSG:3857&BBOX={o},{s},{e_},{n}&WIDTH=256&HEIGHT=256&FORMAT=image/tiff'
    e, h, c, d = lire(u); print(f'tiff {lieu} {e} {d:.2f}s {h.get("content-type")} {len(c)}o {c[:16]}')
print('=== NCEI, composition dynamique')
base = 'https://gis.ngdc.noaa.gov/arcgis/rest/services/DEM_mosaics/DEM_global_mosaic/ImageServer/exportImage?'
etire = {'rasterFunction': 'Stretch', 'rasterFunctionArguments': {'StretchType': 5, 'Min': 1, 'Max': 255, 'Statistics': [[-11000, 0, -4000, 1000]], 'DRA': False}, 'outputPixelType': 'U8'}
ombre = {'rasterFunction': 'Hillshade', 'rasterFunctionArguments': {'Azimuth': 315, 'Altitude': 45, 'ZFactor': 1, 'SlopeType': 1}, 'outputPixelType': 'U8'}
for lieu, lon, lat, zz in [('Atlantique z3', -30, 40, 3), ('Bretagne z8', -4.5, 48, 8), ('Marseille z10', 5.2, 43.2, 10)]:
    x_, y_ = tuile(lon, lat, zz); o, s, e_, n = cadre(x_, y_, zz)
    q = dict(bbox=f'{o},{s},{e_},{n}', bboxSR=3857, imageSR=3857, size='256,256', format='png', f='image')
    for nom, regle in [('étirement', etire), ('ombrage', ombre), ('couleur', {'rasterFunction': 'ColorHillshade'}),
                       ('composite', {'rasterFunction': 'CompositeBand', 'rasterFunctionArguments': {'Rasters': [etire, ombre, etire]}, 'outputPixelType': 'U8'})]:
        e, h, c, d = lire(base + urllib.parse.urlencode(dict(q, renderingRule=json.dumps(regle))))
        print(f'{nom} {lieu} {e} {d:.2f}s {h.get("content-type")} {len(c)}o'); garder(f'{nom} {lieu}', c) if e == 200 and h.get('content-type', '').startswith('image') else print('   ', c[:300])
print('=== OpenFreeMap : CORS et poids')
e, h, c, d = lire('https://tiles.openfreemap.org/planet')
print('tilejson', e, 'acao', h.get('access-control-allow-origin'))
tj = json.loads(c)
for lieu, lon, lat, zz in [('Paris z14', 2.35, 48.86, 14), ('Paris z13', 2.35, 48.86, 13), ('Paris z11', 2.35, 48.86, 11), ('Lyon z14', 4.83, 45.76, 14), ('Campagne z14', 1.5, 47.5, 14)]:
    x_, y_ = tuile(lon, lat, zz); u = tj['tiles'][0].replace('{z}', str(zz)).replace('{x}', str(x_)).replace('{y}', str(y_))
    e, h, c, d = lire(u, {'Accept-Encoding': 'gzip, br'})
    print(f'{lieu}: {e} {d:.2f}s transfert {len(c)}o enc={h.get("content-encoding")} acao={h.get("access-control-allow-origin")} cache={h.get("cache-control")}')
e, h, c, d = lire('https://tiles.openfreemap.org/fonts/Noto%20Sans%20Regular/0-255.pbf')
print('glyphes', e, len(c), h.get('access-control-allow-origin'))
print('=== PLANCHE')
L = 256; cols = 5; rows = (len(planche) + cols - 1) // cols
img = Image.new('RGBA', (cols * L, rows * (L + 16)), (40, 40, 40, 255))
from PIL import ImageDraw
dr = ImageDraw.Draw(img)
for i, (nom, im) in enumerate(planche):
    x0, y0 = (i % cols) * L, (i // cols) * (L + 16)
    fond = Image.new('RGBA', (L, L), (255, 0, 255, 255)); fond.alpha_composite(im.resize((L, L)))
    img.paste(fond, (x0, y0 + 16)); dr.text((x0 + 2, y0 + 2), nom, fill=(255, 255, 255, 255))
b = io.BytesIO(); img.convert('RGB').save(b, 'WEBP', quality=80)
print('=====DEBUT-IMAGE planche')
s = base64.b64encode(b.getvalue()).decode()
for i in range(0, len(s), 4000): print(s[i:i + 4000])
print('=====FIN-IMAGE')
