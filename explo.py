import math, io, json, time, re, gzip, urllib.request, urllib.error, urllib.parse
import numpy as np
from PIL import Image
UA = {'Origin': 'https://www.gobaispace.com', 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140 Safari/537.36', 'Accept-Encoding': 'gzip'}
def lire(url, n=0):
    t = time.time()
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60) as r:
            corps = r.read()
            if r.headers.get('Content-Encoding') == 'gzip': corps = gzip.decompress(corps)
            return r.status, dict(r.headers), corps, time.time() - t
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), e.read()[:300], time.time() - t
    except Exception as e:
        return 0, {}, str(e).encode(), time.time() - t
def cadre(x, y, z):
    n = 2 ** z; c = 2 * math.pi * 6378137
    return x / n * c - c / 2, c / 2 - (y + 1) / n * c, (x + 1) / n * c - c / 2, c / 2 - y / n * c
def tuile(lon, lat, z):
    n = 2 ** z; return int((lon + 180) / 360 * n), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
def resume(nom, url):
    e, h, c, d = lire(url)
    cors = h.get('Access-Control-Allow-Origin') or h.get('access-control-allow-origin')
    ty = h.get('Content-Type') or h.get('content-type')
    info = ''
    if e == 200 and ty and ty.startswith('image'):
        try:
            im = Image.open(io.BytesIO(c)); info = f'{im.mode} {im.size}'
            a = np.asarray(im.convert('RGBA'), dtype=int)
            info += f' moy {a[...,0].mean():.0f},{a[...,1].mean():.0f},{a[...,2].mean():.0f} alpha0 {(a[...,3]==0).mean():.2f} blanc {((a[...,:3]>250).all(-1)).mean():.2f}'
        except Exception as ex: info = f'illisible {ex}'
    else: info = c[:200]
    print(f'{nom:34} {e} {d:5.2f}s cors={cors} {ty} {len(c)}o {info}')
    return e, h, c
print('=== NCEI ImageServer')
for svc in ['DEM_mosaics/DEM_global_mosaic', 'DEM_mosaics/DEM_global_mosaic_hillshade']:
    e, h, c, d = lire(f'https://gis.ngdc.noaa.gov/arcgis/rest/services/{svc}/ImageServer?f=json')
    j = json.loads(c) if e == 200 else {}
    print(svc, e, {k: j.get(k) for k in ['pixelType', 'bandCount', 'serviceDataType', 'minValues', 'maxValues', 'maxImageWidth', 'maxImageHeight', 'allowRasterFunction', 'allowedMosaicMethods', 'capabilities', 'copyrightText', 'pixelSizeX']})
    print('  formats', j.get('supportedImageFormatTypes') if 'supportedImageFormatTypes' in j else '?', '| fonctions', [f.get('name') for f in j.get('rasterFunctionInfos', [])])
    print('  description', (j.get('description') or '')[:300].replace('\n', ' '))
z = 5
for lieu, lon, lat, zz in [('Atlantique z3', -30, 40, 3), ('Bretagne z6', -4.5, 48, 6), ('Pacifique z2', -150, 0, 2), ('Méditerranée z8', 5, 42, 8)]:
    x, y = tuile(lon, lat, zz); o, s, e_, n = cadre(x, y, zz)
    base = 'https://gis.ngdc.noaa.gov/arcgis/rest/services/DEM_mosaics/DEM_global_mosaic_hillshade/ImageServer/exportImage?'
    q = dict(bbox=f'{o},{s},{e_},{n}', bboxSR=3857, imageSR=3857, size='256,256', format='png', f='image', renderingRule=json.dumps({'rasterFunction': 'ColorHillshade'}))
    resume(f'hillshade {lieu}', base + urllib.parse.urlencode(q))
    base2 = 'https://gis.ngdc.noaa.gov/arcgis/rest/services/DEM_mosaics/DEM_global_mosaic/ImageServer/exportImage?'
    regle = {'rasterFunction': 'Stretch', 'rasterFunctionArguments': {'StretchType': 5, 'Min': 0, 'Max': 255, 'Statistics': [[-11000, 0, -4000, 1000]], 'DRA': False}, 'outputPixelType': 'U8'}
    q2 = dict(bbox=f'{o},{s},{e_},{n}', bboxSR=3857, imageSR=3857, size='256,256', format='png', f='image', renderingRule=json.dumps(regle))
    resume(f'stretch {lieu}', base2 + urllib.parse.urlencode(q2))
    regle3 = {'rasterFunction': 'Hillshade', 'rasterFunctionArguments': {'Azimuth': 315, 'Altitude': 45, 'ZFactor': 1}}
    q3 = dict(q2, renderingRule=json.dumps(regle3))
    resume(f'hillshade dyn {lieu}', base2 + urllib.parse.urlencode(q3))
    q4 = dict(q2, renderingRule=json.dumps({'rasterFunction': 'Remap', 'rasterFunctionArguments': {'InputRanges': [0, 100000], 'OutputValues': [1], 'NoDataRanges': [0, 100000]}, 'outputPixelType': 'F32'}), format='lerc')
    resume(f'lerc remap {lieu}', base2 + urllib.parse.urlencode(q4))
print('=== GEBCO WMS')
e, h, c, d = lire('https://wms.gebco.net/mapserv?SERVICE=WMS&REQUEST=GetCapabilities&VERSION=1.3.0')
print('capabilities', e, f'{d:.2f}s', len(c), 'cors', h.get('Access-Control-Allow-Origin'))
x = c.decode('utf-8', 'replace')
print('formats', re.findall(r'<Format>([^<]+)</Format>', x)[:20])
print('crs', sorted(set(re.findall(r'<CRS>([^<]+)</CRS>', x)))[:30])
for bloc in re.findall(r'<Layer[^>]*>\s*<Name>([^<]+)</Name>\s*<Title>([^<]*)</Title>', x): print('  couche', bloc)
for m in re.findall(r'<Style>\s*<Name>([^<]+)</Name>\s*<Title>([^<]*)</Title>', x)[:20]: print('  style', m)
for m in re.findall(r'<Attribution>.*?</Attribution>', x, re.S)[:3]: print('  attribution', re.sub(r'\s+', ' ', m)[:300])
print('  fees', re.findall(r'<Fees>([^<]*)</Fees>', x)[:2], 'contraintes', [re.sub(r'\s+', ' ', t)[:300] for t in re.findall(r'<AccessConstraints>([^<]*)</AccessConstraints>', x)[:2]])
for lieu, lon, lat, zz in [('Atlantique z3', -30, 40, 3), ('Bretagne z8', -4.5, 48, 8), ('Méditerranée z10', 5, 42, 10)]:
    x_, y_ = tuile(lon, lat, zz); o, s, e_, n = cadre(x_, y_, zz)
    for couche in ['GEBCO_LATEST', 'GEBCO_LATEST_2', 'GEBCO_LATEST_TID']:
        for fmt in ['image/png']:
            u = f'https://wms.gebco.net/mapserv?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS={couche}&STYLES=&CRS=EPSG:3857&BBOX={o},{s},{e_},{n}&WIDTH=256&HEIGHT=256&FORMAT={fmt}&TRANSPARENT=TRUE'
            resume(f'{couche} {lieu}', u)
print('=== OpenFreeMap')
e, h, c, d = lire('https://tiles.openfreemap.org/planet')
print('tilejson', e, f'{d:.2f}s', 'cors', h.get('Access-Control-Allow-Origin'))
tj = json.loads(c) if e == 200 else {}
print({k: tj.get(k) for k in ['tiles', 'minzoom', 'maxzoom', 'attribution', 'bounds', 'name', 'version']})
print('couches', [(l.get('id'), l.get('minzoom'), l.get('maxzoom'), list((l.get('fields') or {}).keys())[:25]) for l in tj.get('vector_layers', [])])
def varint(b, i):
    r = s = 0
    while True:
        v = b[i]; i += 1; r |= (v & 0x7F) << s; s += 7
        if v < 0x80: return r, i
def champs(b):
    i = 0
    while i < len(b):
        cle, i = varint(b, i); f, t = cle >> 3, cle & 7
        if t == 0: v, i = varint(b, i); yield f, v
        elif t == 2: l, i = varint(b, i); yield f, b[i:i + l]; i += l
        elif t == 5: yield f, b[i:i + 4]; i += 4
        elif t == 1: yield f, b[i:i + 8]; i += 8
        else: raise ValueError(t)
if tj.get('tiles'):
    for lieu, lon, lat, zz in [('Paris z14', 2.35, 48.86, 14), ('Paris z12', 2.35, 48.86, 12), ('Paris z10', 2.35, 48.86, 10), ('France z6', 2.35, 46.5, 6), ('Pacifique z8', -150, 0, 8)]:
        x_, y_ = tuile(lon, lat, zz)
        u = tj['tiles'][0].replace('{z}', str(zz)).replace('{x}', str(x_)).replace('{y}', str(y_))
        e, h, c, d = lire(u)
        print(f'{lieu}: {e} {d:.2f}s {len(c)}o cors={h.get("Access-Control-Allow-Origin")} enc={h.get("Content-Encoding")} type={h.get("Content-Type")} cache={h.get("Cache-Control")}')
        if e == 200 and c:
            for f, couche in champs(c):
                if f != 3: continue
                nom = ''; n = 0; cles = []; etendue = None; valeurs = []
                for g, v in champs(couche):
                    if g == 1: nom = v.decode()
                    elif g == 2: n += 1
                    elif g == 3: cles.append(v.decode())
                    elif g == 5: etendue = v
                    elif g == 4:
                        for h2, w in champs(v):
                            if h2 == 1 and len(valeurs) < 12: valeurs.append(w.decode('utf-8', 'replace'))
                print(f'   {nom:22} {n:5} objets, étendue {etendue}, clés {cles[:22]} valeurs {valeurs[:12]}')
print('=== ERDDAP ETOPO 2022')
x_, y_ = tuile(-30, 40, 3); o, s, e_, n = cadre(x_, y_, 3)
resume('erddap info', 'https://coastwatch.pfeg.noaa.gov/erddap/info/ETOPO_2022_v1_15s/index.json')
resume('erddap png', 'https://coastwatch.pfeg.noaa.gov/erddap/griddap/ETOPO_2022_v1_15s.transparentPng?z%5B(45):40:(35)%5D%5B(-40):40:(-20)%5D&.draw=surface&.vars=longitude%7Clatitude%7Cz&.colorBar=Rainbow%7CC%7CLinear%7C-6000%7C0%7C&.size=256%7C256')
