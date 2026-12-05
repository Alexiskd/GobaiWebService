import math, io, time, urllib.request, struct, zlib
import numpy as np
from PIL import Image
UA = {'Origin': 'https://www.gobaispace.com', 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140 Safari/537.36'}
def lire(url, delai=40):
    t = time.time()
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=delai) as r: return r.status, dict(r.headers), r.read(), time.time() - t
    except urllib.error.HTTPError as e: return e.code, dict(e.headers), e.read()[:200], time.time() - t
    except Exception as e: return 0, {}, str(e).encode(), time.time() - t
def morceaux(png):
    i = 8; noms = []
    while i < len(png):
        n = struct.unpack('>I', png[i:i + 4])[0]; t = png[i + 4:i + 8].decode('latin1'); noms.append(t); i += 12 + n
    return noms
def tuile(lon, lat, z):
    n = 2 ** z; x = (lon + 180) / 360 * n; y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n
    return int(x), int(y), (x % 1) * 256, (y % 1) * 256
BASES = {'us': 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png', 'us2': 'https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{x}/{y}.png', 'eu': 'https://elevation-tiles-prod-eu.s3.eu-central-1.amazonaws.com/terrarium/{z}/{x}/{y}.png'}
for nom, base in BASES.items():
    s, h, b, d = lire(base.format(z=0, x=0, y=0))
    print(nom, s, f'{d:.2f}s', h.get('Content-Type'), 'CORS', h.get('Access-Control-Allow-Origin'), 'cache', h.get('Cache-Control'), len(b), morceaux(b) if s == 200 else b[:100])
for nom, base in BASES.items():
    t = []
    for k in range(5):
        s, h, b, d = lire(base.format(z=12, x=2126 + k, y=1430)); t.append(round(d, 2))
    print('latence', nom, t)
print('=== altitudes lues (Terrarium : R*256 + G + B/256 - 32768)')
for lieu, lon, lat, attendu in (('Mont Blanc', 6.8652, 45.8326, 4806), ('Everest', 86.9250, 27.9881, 8849), ('mer Morte', 35.50, 31.50, -430), ('Paris Notre-Dame', 2.3499, 48.8530, 35), ('Atlantique', -30, 40, -3000), ('Titicaca', -69.4, -15.9, 3812), ('Pays-Bas polder', 4.60, 52.30, -4)):
    for z in (8, 12, 15):
        x, y, u, v = tuile(lon, lat, z)
        s, h, b, d = lire(BASES['us'].format(z=z, x=x, y=y))
        if s != 200: print(lieu, z, 'échec', s); continue
        a = np.asarray(Image.open(io.BytesIO(b)).convert('RGB')).astype(float)
        alt = a[..., 0] * 256 + a[..., 1] + a[..., 2] / 256 - 32768
        print(f'{lieu} z{z}: {alt[int(v), int(u)]:.0f} m (attendu {attendu}) ; tuile {alt.min():.0f}..{alt.max():.0f}')
for z in (15, 16):
    x, y, u, v = tuile(2.35, 48.85, z)
    s, h, b, d = lire(BASES['us'].format(z=z, x=x, y=y)); print('niveau', z, s, len(b))
