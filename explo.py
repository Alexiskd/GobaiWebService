import math, io, urllib.request, urllib.error
import numpy as np
from PIL import Image
UA = {'Origin': 'https://www.gobaispace.com', 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140 Safari/537.36'}
def lire(url):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40) as r: return r.status, r.headers.get('Content-Type'), r.read()
    except urllib.error.HTTPError as e: return e.code, e.headers.get('Content-Type'), e.read()[:200]
def tuile(lon, lat, z):
    n = 2 ** z; return int((lon + 180) / 360 * n), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
def bbox(x, y, z):
    n = 2 ** z; c = 2 * math.pi * 6378137
    return x / n * c - c / 2, c / 2 - (y + 1) / n * c, (x + 1) / n * c - c / 2, c / 2 - y / n * c
W = 'https://data.geopf.fr/wms-r?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS={c}&STYLES=&CRS=EPSG:3857&BBOX={o},{s},{e},{n}&WIDTH=304&HEIGHT=304&FORMAT=image/png'
for couche in ['HR.ORTHOIMAGERY.ORTHOPHOTOS', 'ORTHOIMAGERY.ORTHOPHOTOS']:
    for lieu, lon, lat, z in [('Paris', 2.35, 48.86, 11), ('Paris', 2.35, 48.86, 12), ('Genève bord', 6.115, 46.205, 15), ('Belgique 5 km', 3.26, 50.74, 15), ('Ajaccio côte', 8.70, 41.90, 14), ('Réunion', 55.47, -21.13, 12), ('Mer', -3.0, 46.0, 12)]:
        x, y = tuile(lon, lat, z); o, s, e, n = bbox(x, y, z)
        etat, type_, corps = lire(W.format(c=couche, o=o, s=s, e=e, n=n))
        if etat != 200 or not (type_ or '').startswith('image'): print(f'{couche:30} {lieu:14} z{z} {etat} {type_} {corps[:120]!r}'); continue
        im = np.asarray(Image.open(io.BytesIO(corps)).convert('RGBA'), dtype=float)
        blanc = ((im[..., :3] > 250).all(-1)).mean(); m = im[..., :3].reshape(-1, 3).mean(0)
        print(f'{couche:30} {lieu:14} z{z} 200 {type_} {im.shape[1]}x{im.shape[0]} moy {int(m[0])},{int(m[1])},{int(m[2])} blanc {blanc:.2f}')
