import math, io, urllib.request, urllib.error
import numpy as np
from PIL import Image
UA = {'Origin': 'https://www.gobaispace.com', 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140 Safari/537.36'}
def lire(url):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40) as r: return r.status, r.read()
    except urllib.error.HTTPError as e: return e.code, b''
def tuile(lon, lat, z):
    n = 2 ** z; return int((lon + 180) / 360 * n), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
T = 'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER={c}&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/jpeg'
for lieu, lon, lat in [('Corte', 9.15, 42.31), ('Bastia', 9.45, 42.70), ('Réunion', 55.48, -21.10), ('Basse-Terre', -61.66, 16.04), ('Grande-Terre', -61.45, 16.30), ('Martinique', -61.02, 14.65), ('Mayotte', 45.15, -12.82), ('Massif central', 2.9, 45.2), ('Bretagne', -3.2, 48.2), ('Alsace', 7.5, 48.3)]:
    ligne = f'{lieu:14}'
    for z in (8, 9, 10, 11, 12):
        x, y = tuile(lon, lat, z)
        e1, hr = lire(T.format(c='HR.ORTHOIMAGERY.ORTHOPHOTOS', z=z, x=x, y=y))
        e2, df = lire(T.format(c='ORTHOIMAGERY.ORTHOPHOTOS', z=z, x=x, y=y))
        if e1 != 200 or e2 != 200: ligne += f' z{z}:{e1}/{e2}'; continue
        a = np.asarray(Image.open(io.BytesIO(hr)).convert('RGB'), dtype=int); b = np.asarray(Image.open(io.BytesIO(df)).convert('RGB'), dtype=int)
        blanc = (a > 245).all(-1); mer = (b[..., 2] > b[..., 0] + 15) & (b[..., 2] > 60)
        ligne += f' z{z}: blanc {blanc.mean():.2f} mer {mer.mean():.2f} blanc-sur-terre {(blanc & ~mer).mean():.2f}'
    print(ligne)
