import math, io, urllib.request, urllib.error
import numpy as np
from PIL import Image
UA = {'Origin': 'https://www.gobaispace.com', 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140 Safari/537.36'}
def lire(url):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40) as r: return r.status, r.read()
    except urllib.error.HTTPError as e: return e.code, b''
    except Exception as e: return 'ERR', b''
def tuile(lon, lat, z):
    n = 2 ** z; return int((lon + 180) / 360 * n), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
G = 'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER={c}&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/jpeg'
W = 'https://data.geopf.fr/wms-r?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS={c}&STYLES=&CRS=EPSG:3857&BBOX={o},{s},{e},{n}&WIDTH=256&HEIGHT=256&FORMAT=image/jpeg'
def bbox(x, y, z):
    n = 2 ** z; c = 2 * math.pi * 6378137
    return x / n * c - c / 2, c / 2 - (y + 1) / n * c, (x + 1) / n * c - c / 2, c / 2 - y / n * c
for lieu, lon, lat in [('Paris', 2.35, 48.86), ('Beauce', 1.6, 48.3), ('Lyon', 4.84, 45.76), ('Ajaccio', 8.74, 41.93), ('Réunion', 55.47, -21.13), ('Guadeloupe', -61.66, 16.1), ('Mayotte', 45.15, -12.82)]:
    for couche in ['ORTHOIMAGERY.ORTHOPHOTOS', 'HR.ORTHOIMAGERY.ORTHOPHOTOS', 'ORTHOIMAGERY.ORTHOPHOTOS.BDORTHO']:
        ligne = []
        for z in (9, 10, 11, 12, 13, 14, 16, 18):
            x, y = tuile(lon, lat, z); etat, corps = lire(G.format(c=couche, z=z, x=x, y=y))
            if etat != 200: ligne.append(f'z{z}:{etat}'); continue
            im = np.asarray(Image.open(io.BytesIO(corps)).convert('RGB'), dtype=float)
            m = im.reshape(-1, 3).mean(0); ligne.append(f'z{z}:{int(m[0])},{int(m[1])},{int(m[2])}')
        print(f'{lieu:10} {couche:34}', ' '.join(ligne))
    x, y = tuile(lon, lat, 11); o, s, e, n = bbox(x, y, 11); etat, corps = lire(W.format(c='ORTHOIMAGERY.ORTHOPHOTOS', o=o, s=s, e=e, n=n))
    if etat == 200:
        m = np.asarray(Image.open(io.BytesIO(corps)).convert('RGB'), dtype=float).reshape(-1, 3).mean(0); print(f'{lieu:10} WMS z11 {int(m[0])},{int(m[1])},{int(m[2])}')
