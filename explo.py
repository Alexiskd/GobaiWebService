import math, io, json, time, base64, urllib.request, urllib.error, urllib.parse
import numpy as np
from PIL import Image
UA = {'Origin': 'https://www.gobaispace.com', 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140 Safari/537.36'}
def lire(url):
    t = time.time()
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90) as r:
            return r.status, {k.lower(): v for k, v in r.headers.items()}, r.read(), time.time() - t
    except urllib.error.HTTPError as e:
        return e.code, {k.lower(): v for k, v in e.headers.items()}, e.read()[:400], time.time() - t
def cadre(x, y, z):
    n = 2 ** z; c = 2 * math.pi * 6378137
    return x / n * c - c / 2, c / 2 - (y + 1) / n * c, (x + 1) / n * c - c / 2, c / 2 - y / n * c
def tuile(lon, lat, z):
    n = 2 ** z; return int((lon + 180) / 360 * n), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
planche = []
print('=== Légende GEBCO')
for couche in ['GEBCO_LATEST_3', 'GEBCO_LATEST_2']:
    e, h, c, d = lire(f'https://wms.gebco.net/mapserv?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetLegendGraphic&LAYER={couche}&FORMAT=image/png&SLD_VERSION=1.1.0')
    print(couche, e, h.get('content-type'), len(c))
    if e == 200 and h.get('content-type', '').startswith('image'): planche.append((f'légende {couche}', Image.open(io.BytesIO(c)).convert('RGBA')))
base = 'https://gis.ngdc.noaa.gov/arcgis/rest/services/DEM_mosaics/DEM_global_mosaic/ImageServer/exportImage?'
def etire(lo, hi): return {'rasterFunction': 'Stretch', 'rasterFunctionArguments': {'StretchType': 5, 'Min': 0, 'Max': 255, 'Statistics': [[lo, hi, (lo + hi) / 2, 1]], 'DRA': False}, 'outputPixelType': 'U8'}
ombre = {'rasterFunction': 'Hillshade', 'rasterFunctionArguments': {'Azimuth': 315, 'Altitude': 45, 'ZFactor': 1}, 'outputPixelType': 'U8'}
masque = {'rasterFunction': 'Remap', 'rasterFunctionArguments': {'InputRanges': [-100000, 0, 0, 100000], 'OutputValues': [255, 0], 'AllowUnmatched': False}, 'outputPixelType': 'U8'}
print('=== NCEI : 4 bandes et alpha')
x_, y_ = tuile(-4.5, 48, 8); o, s, e_, n = cadre(x_, y_, 8)
q = dict(bbox=f'{o},{s},{e_},{n}', bboxSR=3857, imageSR=3857, size='256,256', f='image')
for nom, regle, fmt in [('4 bandes png32', {'rasterFunction': 'CompositeBand', 'rasterFunctionArguments': {'Rasters': [etire(-11000, 0), ombre, etire(-255, 0), masque]}, 'outputPixelType': 'U8'}, 'png32'),
                        ('masque', masque, 'png'), ('3 bandes png24', {'rasterFunction': 'CompositeBand', 'rasterFunctionArguments': {'Rasters': [etire(-11000, 0), ombre, etire(-255, 0)]}, 'outputPixelType': 'U8'}, 'png24')]:
    e, h, c, d = lire(base + urllib.parse.urlencode(dict(q, format=fmt, renderingRule=json.dumps(regle))))
    print(nom, e, f'{d:.2f}s', h.get('content-type'), len(c), '' if h.get('content-type', '').startswith('image') else c[:300])
    if e == 200 and h.get('content-type', '').startswith('image'):
        im = Image.open(io.BytesIO(c)); print('   mode', im.mode, im.size, 'info', {k: v for k, v in im.info.items() if k != 'icc_profile'})
        a = np.asarray(im.convert('RGBA'), dtype=int); print('   canaux moy', a.reshape(-1, 4).mean(0).round(1), 'alpha0', (a[..., 3] == 0).mean().round(2))
        planche.append((nom, im.convert('RGBA')))
print('=== Étalonnage teinte GEBCO_LATEST_3 → profondeur (NCEI, flottants TIFF)')
paires = []
for lieu, lon, lat, zz in [('Bretagne', -4.5, 48, 8), ('Atlantique', -30, 40, 5), ('Méditerranée', 5.2, 43.2, 9), ('Pacifique', -150, 10, 4), ('Caraïbes', -61.5, 15.5, 8), ('Fosse Mariannes', 143, 13, 5), ('Golfe Lion', 4, 43, 9), ('Manche', -1, 50, 8), ('Bahamas', -77.5, 24.5, 8), ('Arctique', 0, 75, 5)]:
    x_, y_ = tuile(lon, lat, zz); o, s, e_, n = cadre(x_, y_, zz)
    eg, hg, cg, dg = lire(f'https://wms.gebco.net/mapserv?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=GEBCO_LATEST_3&STYLES=&CRS=EPSG:3857&BBOX={o},{s},{e_},{n}&WIDTH=256&HEIGHT=256&FORMAT=image/png&TRANSPARENT=TRUE')
    el, hl, cl, dl = lire(f'https://wms.gebco.net/mapserv?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=GEBCO_LATEST&STYLES=&CRS=EPSG:3857&BBOX={o},{s},{e_},{n}&WIDTH=256&HEIGHT=256&FORMAT=image/png&TRANSPARENT=TRUE')
    en, hn, cn, dn = lire(base + urllib.parse.urlencode(dict(bbox=f'{o},{s},{e_},{n}', bboxSR=3857, imageSR=3857, size='256,256', f='image', format='tiff', pixelType='F32', compression='None')))
    print(lieu, zz, eg, el, en, hn.get('content-type'), len(cn), f'{dg:.2f}s {dl:.2f}s {dn:.2f}s')
    if eg != 200 or en != 200: continue
    try:
        prof = np.asarray(Image.open(io.BytesIO(cn)), dtype=float)
    except Exception as ex:
        print('   tiff illisible', ex, cn[:64]); continue
    g = np.asarray(Image.open(io.BytesIO(cg)).convert('RGBA'), dtype=float); l = np.asarray(Image.open(io.BytesIO(cl)).convert('RGBA'), dtype=float)
    print('   prof', prof.shape, prof.min().round(1), prof.max().round(1), 'terre transparente GEBCO', ((g[..., 3] == 0) == (prof >= 0)).mean().round(3), 'mer opaque', (g[..., 3] > 0).mean().round(2))
    m = g[..., 3] > 0
    paires.append(np.column_stack([prof[m], g[..., 0][m], g[..., 1][m], g[..., 2][m], l[..., 0][m], l[..., 1][m], l[..., 2][m]]))
    planche.append((f'G3 {lieu}', Image.open(io.BytesIO(cg)).convert('RGBA')))
P = np.concatenate(paires)
print('paires', len(P))
bornes = [-11000, -8000, -6000, -5000, -4000, -3000, -2500, -2000, -1500, -1000, -750, -500, -300, -200, -150, -100, -75, -50, -30, -20, -10, -5, 0, 1]
for a, b in zip(bornes[:-1], bornes[1:]):
    k = (P[:, 0] >= a) & (P[:, 0] < b)
    if k.sum() < 5: print(f'[{a},{b}) n={k.sum()}'); continue
    print(f'[{a:6},{b:6}) n={k.sum():6} G3 moy {P[k,1].mean():5.1f} {P[k,2].mean():5.1f} {P[k,3].mean():5.1f} ét {P[k,1].std():4.1f} {P[k,2].std():4.1f} {P[k,3].std():4.1f} | LATEST/G3 {np.median(P[k,4]/np.maximum(P[k,1],1)):4.2f} {np.median(P[k,5]/np.maximum(P[k,2],1)):4.2f} {np.median(P[k,6]/np.maximum(P[k,3],1)):4.2f}')
L = 256; cols = 5; rows = (len(planche) + cols - 1) // cols
img = Image.new('RGBA', (cols * L, rows * (L + 16)), (40, 40, 40, 255))
from PIL import ImageDraw
dr = ImageDraw.Draw(img)
for i, (nom, im) in enumerate(planche):
    x0, y0 = (i % cols) * L, (i // cols) * (L + 16)
    im2 = im.copy(); im2.thumbnail((L, L))
    fond = Image.new('RGBA', (L, L), (255, 0, 255, 255)); fond.alpha_composite(im2, (0, 0))
    img.paste(fond, (x0, y0 + 16)); dr.text((x0 + 2, y0 + 2), nom, fill=(255, 255, 255, 255))
b = io.BytesIO(); img.convert('RGB').save(b, 'WEBP', quality=80)
print('=====DEBUT-IMAGE planche')
s = base64.b64encode(b.getvalue()).decode()
for i in range(0, len(s), 4000): print(s[i:i + 4000])
print('=====FIN-IMAGE')
