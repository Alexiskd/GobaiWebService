import math, io, json, time, urllib.request, urllib.error
import numpy as np
from PIL import Image
UA = {'Origin': 'https://www.gobaispace.com', 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140 Safari/537.36'}
def lire(url, delai=30):
    t = time.time()
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=delai) as r:
            return r.status, r.read(), time.time() - t
    except Exception as e:
        return 0, str(e).encode(), time.time() - t
def cadre(x, y, z):
    n = 2 ** z; c = 2 * math.pi * 6378137
    return x / n * c - c / 2, c / 2 - (y + 1) / n * c, (x + 1) / n * c - c / 2, c / 2 - y / n * c
def tuile(lon, lat, z):
    n = 2 ** z; return int((lon + 180) / 360 * n), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
def gebco(couche, o, s, e, n):
    return lire(f'https://wms.gebco.net/mapserv?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS={couche}&STYLES=&CRS=EPSG:3857&BBOX={o},{s},{e},{n}&WIDTH=256&HEIGHT=256&FORMAT=image/png&TRANSPARENT=TRUE')
print('=== GEBCO_LATEST contre GEBCO_LATEST_2 (pixels de mer)')
X = []
for lieu, lon, lat, zz in [('Atlantique', -30, 40, 6), ('Mariannes', 143, 13, 6), ('Golfe Lion', 4, 42.7, 9), ('Caraïbes', -61.5, 15.5, 8), ('Hawaï', -155.5, 19.6, 8)]:
    x_, y_ = tuile(lon, lat, zz); o, s, e, n = cadre(x_, y_, zz)
    a1, c1, d1 = gebco('GEBCO_LATEST', o, s, e, n); a2, c2, d2 = gebco('GEBCO_LATEST_2', o, s, e, n)
    if a1 != 200 or a2 != 200: print('échec', lieu); continue
    L1 = np.asarray(Image.open(io.BytesIO(c1)).convert('RGB'), dtype=float); L2 = np.asarray(Image.open(io.BytesIO(c2)).convert('RGB'), dtype=float)
    mer = (L2[..., 2] > L2[..., 0] + 20)
    r = L1[mer] / np.maximum(L2[mer], 1)
    print(f'{lieu:10} mer {mer.mean():.2f} ratio moyen {r.mean(0).round(3)} écart {r.std(0).round(3)} corr(R/G,G/B) {np.corrcoef(r[:,1], r[:,2])[0,1]:.3f}')
    A = np.column_stack([L2[mer].reshape(-1, 3), np.ones(mer.sum())])
    for k in range(3):
        coef, *_ = np.linalg.lstsq(np.column_stack([L2[mer][:, k], np.ones(mer.sum())]), L1[mer][:, k], rcond=None)
        print(f'    canal {k}: L1 ≈ {coef[0]:.3f}·L2 + {coef[1]:.1f}')
    X.append((L1[mer], L2[mer]))
print('=== Sentinel-2 cloudless 2016 en mer')
for lieu, lon, lat, zz in [('Atlantique', -30, 40, 6), ('Pacifique', -150, 10, 5), ('Golfe Lion', 4, 42.7, 9), ('Iroise', -5.2, 48.2, 10), ('Méditerranée', 18, 35, 6), ('Caraïbes', -61.5, 15.5, 8), ('Bahamas', -77.5, 24.5, 8), ('Manche', -1, 50, 9), ('Indien', 75, -20, 5), ('Mer du Nord', 3, 55, 7)]:
    x_, y_ = tuile(lon, lat, zz)
    a, c, d = lire(f'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{zz}/{y_}/{x_}.jpg')
    if a != 200: print('échec', lieu, c[:100]); continue
    im = np.asarray(Image.open(io.BytesIO(c)).convert('RGB'), dtype=float)
    g = im.mean(-1, keepdims=True); sat = g + 0.8 * (im - g)
    print(f'{lieu:12} z{zz} moy {im.reshape(-1,3).mean(0).round(1)} p10 {np.percentile(im.reshape(-1,3),10,axis=0).round(0)} p90 {np.percentile(im.reshape(-1,3),90,axis=0).round(0)} | sat 0,8 moy {sat.reshape(-1,3).mean(0).round(1)}')
print('=== World Atlas : traits et terres')
def charger(nom):
    a, c, d = lire(f'https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/{nom}')
    return json.loads(c)
def arcs_absolus(t):
    sx, sy = t['transform']['scale']; tx, ty = t['transform']['translate']; res = []
    for arc in t['arcs']:
        x = y = 0; pts = []
        for dx, dy in arc: x += dx; y += dy; pts.append((x * sx + tx, y * sy + ty))
        res.append(pts)
    return res
def dp(p, tol):
    if len(p) < 3: return p
    garde = [False] * len(p); garde[0] = garde[-1] = True; pile = [(0, len(p) - 1)]
    while pile:
        i, j = pile.pop(); ax, ay = p[i]; bx, by = p[j]; dx, dy = bx - ax, by - ay; l2 = dx * dx + dy * dy; m = -1; k = -1
        for q in range(i + 1, j):
            px, py = p[q]
            if l2 == 0: dd = (px - ax) ** 2 + (py - ay) ** 2
            else:
                t_ = max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / l2)); dd = (px - ax - t_ * dx) ** 2 + (py - ay - t_ * dy) ** 2
            if dd > m: m, k = dd, q
        if m > tol * tol: garde[k] = True; pile += [(i, k), (k, j)]
    return [q for q, g in zip(p, garde) if g]
pays = charger('countries-10m.json'); terres = charger('land-10m.json')
A = arcs_absolus(pays); usage = [0] * len(A)
def compter(g):
    if g['type'] == 'Polygon':
        for anneau in g['arcs']:
            for i in anneau: usage[i if i >= 0 else ~i] += 1
    elif g['type'] == 'MultiPolygon':
        for poly in g['arcs']:
            for anneau in poly:
                for i in anneau: usage[i if i >= 0 else ~i] += 1
for g in pays['objects']['countries']['geometries']: compter(g)
print('arcs', len(A), 'points', sum(map(len, A)), 'frontières', sum(1 for u in usage if u >= 2), 'côtes', sum(1 for u in usage if u == 1), 'inutilisés', sum(1 for u in usage if u == 0))
for tol in [0.002, 0.005, 0.01, 0.02, 0.05]:
    f = [dp(a, tol) for a, u in zip(A, usage) if u >= 2]; c = [dp(a, tol) for a, u in zip(A, usage) if u == 1]
    nf = sum(map(len, f)); nc = sum(map(len, c))
    js = json.dumps([[[round(x, 3), round(y, 3)] for x, y in a] for a in f + c], separators=(',', ':'))
    print(f'tolérance {tol}: frontières {nf} pts, côtes {nc} pts, JSON {len(js)/1e6:.2f} Mo')
T = arcs_absolus(terres); print('land-10m arcs', len(T), 'points', sum(map(len, T)), 'géométries', len(terres['objects']['land']['geometries']))
