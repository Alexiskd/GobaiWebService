import math, io, json, time, base64, struct, zlib, gzip, urllib.request, urllib.error, urllib.parse
import numpy as np
from PIL import Image, ImageDraw
UA = {'Origin': 'https://www.gobaispace.com', 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140 Safari/537.36'}
def lire(url, extra=None, delai=30):
    t = time.time()
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=dict(UA, **(extra or {}))), timeout=delai) as r:
            return r.status, {k.lower(): v for k, v in r.headers.items()}, r.read(), time.time() - t
    except urllib.error.HTTPError as e:
        return e.code, {k.lower(): v for k, v in e.headers.items()}, e.read()[:400], time.time() - t
    except Exception as e:
        return 0, {}, str(e).encode(), time.time() - t
def cadre(x, y, z):
    n = 2 ** z; c = 2 * math.pi * 6378137
    return x / n * c - c / 2, c / 2 - (y + 1) / n * c, (x + 1) / n * c - c / 2, c / 2 - y / n * c
def tuile(lon, lat, z):
    n = 2 ** z; return int((lon + 180) / 360 * n), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
NCEI = 'https://gis.ngdc.noaa.gov/arcgis/rest/services/DEM_mosaics/DEM_global_mosaic/ImageServer/exportImage?'
def tags_tiff(b):
    ordre = '<' if b[:2] == b'II' else '>'
    ifd = struct.unpack(ordre + 'I', b[4:8])[0]; n = struct.unpack(ordre + 'H', b[ifd:ifd + 2])[0]; t = {}
    for i in range(n):
        tag, typ, cnt, val = struct.unpack(ordre + 'HHII', b[ifd + 2 + 12 * i: ifd + 14 + 12 * i])
        if typ == 3 and cnt == 1: val = struct.unpack(ordre + 'H', b[ifd + 10 + 12 * i: ifd + 12 + 12 * i])[0]
        t[tag] = (typ, cnt, val)
    return t
print('=== NCEI : formats compressés F32')
x_, y_ = tuile(-30, 40, 4); o, s, e_, n = cadre(x_, y_, 4)
q = dict(bbox=f'{o},{s},{e_},{n}', bboxSR=3857, imageSR=3857, size='256,256', f='image', pixelType='F32', noData='', interpolation='RSP_BilinearInterpolation')
for nom, extra in [('tiff brut', dict(format='tiff', compression='None')), ('tiff LZ77', dict(format='tiff', compression='LZ77')), ('tiff Deflate', dict(format='tiff', compression='Deflate')),
                   ('bsq', dict(format='bsq')), ('lerc2 0.5', dict(format='lerc', lercVersion=2, compressionTolerance=0.5))]:
    e, h, c, d = lire(NCEI + urllib.parse.urlencode(dict(q, **extra)), {'Accept-Encoding': 'gzip'})
    print(f'{nom:12} {e} {d:.2f}s type={h.get("content-type")} enc={h.get("content-encoding")} {len(c)}o acao={h.get("access-control-allow-origin")}')
    if e == 200 and c[:2] in (b'II', b'MM'):
        t = tags_tiff(c); print('    tags', {k: t[k] for k in sorted(t) if k in (256, 257, 258, 259, 273, 277, 278, 279, 284, 317, 339, 322, 323, 324, 325)})
print('=== GEBCO : fiabilité et étalonnage LATEST_2 / LATEST_3')
planche = []; paires = []; durees = []; echecs = 0
lieux = [('Bretagne', -4.5, 48, 8), ('Golfe Lion', 4, 42.7, 9), ('Atlantique', -30, 40, 6), ('Pacifique', -150, 10, 6), ('Caraïbes', -61.5, 15.5, 8), ('Mariannes', 143, 13, 6), ('Manche', -1, 50, 9), ('Bahamas', -77.5, 24.5, 8), ('Arctique', 0, 75, 6), ('Indien', 75, -20, 6), ('Hawaï', -155.5, 19.6, 8), ('Japon', 140, 35, 7)]
for lieu, lon, lat, zz in lieux:
    x_, y_ = tuile(lon, lat, zz); o, s, e_, n = cadre(x_, y_, zz)
    res = {}
    for couche in ['GEBCO_LATEST_2', 'GEBCO_LATEST_3']:
        e, h, c, d = lire(f'https://wms.gebco.net/mapserv?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS={couche}&STYLES=&CRS=EPSG:3857&BBOX={o},{s},{e_},{n}&WIDTH=256&HEIGHT=256&FORMAT=image/png&TRANSPARENT=TRUE', delai=20)
        durees.append(d)
        if e != 200: echecs += 1; print('  échec', lieu, couche, e, c[:80]); continue
        res[couche] = np.asarray(Image.open(io.BytesIO(c)).convert('RGBA'), dtype=float)
    e, h, c, d = lire(NCEI + urllib.parse.urlencode(dict(bbox=f'{o},{s},{e_},{n}', bboxSR=3857, imageSR=3857, size='256,256', f='image', format='tiff', pixelType='F32', compression='None')))
    if e != 200 or len(res) < 2: continue
    prof = np.asarray(Image.open(io.BytesIO(c)), dtype=float)
    g2, g3 = res['GEBCO_LATEST_2'], res['GEBCO_LATEST_3']
    mer = prof < 0
    print(f'{lieu:10} z{zz} mer NCEI {mer.mean():.2f} | G3 opaque {(g3[...,3]>0).mean():.2f} dont mer {((g3[...,3]>0)&mer).mean():.2f} | G3 transparent en mer {((g3[...,3]==0)&mer).mean():.2f} | G2 = G3 là où G3 opaque {np.abs(g2[...,:3]-g3[...,:3])[g3[...,3]>0].max() if (g3[...,3]>0).any() else -1}')
    paires.append(np.column_stack([prof.ravel(), g2[..., 0].ravel(), g2[..., 1].ravel(), g2[..., 2].ravel()]))
    for nom, im in [(f'G2 {lieu} z{zz}', g2), (f'G3 {lieu} z{zz}', g3)]: planche.append((nom, Image.fromarray(im.astype(np.uint8), 'RGBA')))
print(f'GEBCO : {len(durees)} requêtes, échecs {echecs}, durée médiane {np.median(durees):.2f}s, max {max(durees):.2f}s')
P = np.concatenate(paires)
cle = (P[:, 1].astype(int) << 16) | (P[:, 2].astype(int) << 8) | P[:, 3].astype(int)
couleurs, inverse, nombre = np.unique(cle, return_inverse=True, return_counts=True)
print('couleurs distinctes G2', len(couleurs))
rang = []
for i, k in enumerate(couleurs):
    if nombre[i] < 20: continue
    p = P[inverse == i, 0]
    rang.append((np.median(p), k >> 16, (k >> 8) & 255, k & 255, nombre[i], np.percentile(p, 10), np.percentile(p, 90)))
rang.sort()
print('couleur → profondeur médiane NCEI (p10, p90), n ≥ 20 :')
for r in rang[::max(1, len(rang) // 70)]: print(f'  {r[0]:9.1f} m  rgb {r[1]:3} {r[2]:3} {r[3]:3}  n {r[4]:5}  p10 {r[5]:9.1f} p90 {r[6]:9.1f}')
L = 256; cols = 6; rows = (len(planche) + cols - 1) // cols
img = Image.new('RGBA', (cols * L, rows * (L + 16)), (40, 40, 40, 255)); dr = ImageDraw.Draw(img)
for i, (nom, im) in enumerate(planche):
    x0, y0 = (i % cols) * L, (i // cols) * (L + 16)
    fond = Image.new('RGBA', (L, L), (255, 0, 255, 255)); fond.alpha_composite(im); img.paste(fond, (x0, y0 + 16)); dr.text((x0 + 2, y0 + 2), nom, fill=(255, 255, 255, 255))
b = io.BytesIO(); img.convert('RGB').save(b, 'WEBP', quality=75)
print('=====DEBUT-IMAGE planche')
s = base64.b64encode(b.getvalue()).decode()
for i in range(0, len(s), 4000): print(s[i:i + 4000])
print('=====FIN-IMAGE')
