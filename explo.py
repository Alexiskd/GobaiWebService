import io, time, urllib.request, base64
import numpy as np
from PIL import Image
UA = {'Origin': 'https://www.gobaispace.com', 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140 Safari/537.36'}
def lire(url, delai=60):
    t = time.time()
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=delai) as r: return r.status, dict(r.headers), r.read(), time.time() - t
    except urllib.error.HTTPError as e: return e.code, dict(e.headers), e.read()[:300], time.time() - t
    except Exception as e: return 0, {}, str(e).encode(), time.time() - t
def montrer(nom, image, largeur=1024):
    im = image.convert('RGB'); im = im.resize((largeur, int(im.size[1] * largeur / im.size[0])))
    t = io.BytesIO(); im.save(t, 'WEBP', quality=80); c = base64.b64encode(t.getvalue()).decode()
    print(f'=====DEBUT-IMAGE {nom}====='); [print(c[i:i + 4000]) for i in range(0, len(c), 4000)]; print('=====FIN-IMAGE')
GIBS = 'https://gibs.earthdata.nasa.gov/wmts/epsg3857/best/{couche}/default/{date}/GoogleMapsCompatible_Level8/{z}/{y}/{x}.{ext}'
for couche, date, ext in (('VIIRS_Black_Marble', '2016-01-01', 'png'), ('VIIRS_CityLights_2012', '2012-01-01', 'jpg'), ('VIIRS_CityLights_2012', 'default', 'jpg')):
    for z, x, y in ((0, 0, 0), (8, 129, 88), (9, 259, 176)):
        s, h, b, d = lire(GIBS.format(couche=couche, date=date, ext=ext, z=z, x=x, y=y))
        print(couche, date, z, s, f'{d:.2f}s', h.get('Content-Type'), 'CORS', h.get('Access-Control-Allow-Origin'), 'cache', h.get('Cache-Control'), len(b), b[:80] if s != 200 else '')
mos = Image.new('RGB', (1024, 1024))
for x in range(4):
    for y in range(4):
        s, h, b, d = lire(GIBS.format(couche='VIIRS_Black_Marble', date='2016-01-01', ext='png', z=2, x=x, y=y))
        if s == 200: mos.paste(Image.open(io.BytesIO(b)).convert('RGB'), (x * 256, y * 256))
montrer('black-marble-z2', mos, 1024)
a = np.asarray(mos).astype(int); print('black marble z2 : moyenne', a.mean(axis=(0, 1)).round(1), 'centiles', np.percentile(a.sum(axis=2), [50, 90, 99, 99.9]))
NASA = 'https://eoimages.gsfc.nasa.gov/images/imagerecords/57000/57747/'
for nom in ('cloud_combined_2048.jpg', 'cloud_combined_4096.jpg', 'cloud_combined_8192.tif'):
    s, h, b, d = lire(NASA + nom, 120)
    print(nom, s, f'{d:.1f}s', h.get('Content-Type'), len(b))
    if s == 200 and nom.endswith('2048.jpg'):
        im = Image.open(io.BytesIO(b)); print('taille', im.size, im.mode)
        montrer('nuages-2048', im, 1024)
        l = np.asarray(im.convert('L')).astype(np.float32)
        print('luminance centiles', np.percentile(l, [10, 50, 90, 99]))
        for q in (80, 90):
            rgba = np.zeros((l.shape[0], l.shape[1], 4), np.uint8); rgba[..., :3] = 255; rgba[..., 3] = l.astype(np.uint8)
            t = io.BytesIO(); Image.fromarray(rgba, 'RGBA').save(t, 'WEBP', quality=q, method=6); print('webp alpha q', q, len(t.getvalue()))
            if q == 85 or q == 80:
                c = base64.b64encode(t.getvalue()).decode()
                print(f'=====DEBUT-FICHIER nuages-2048-q{q}.webp====='); [print(c[i:i + 4000]) for i in range(0, len(c), 4000)]; print('=====FIN-FICHIER')
