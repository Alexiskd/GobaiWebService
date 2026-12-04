import math, io, json, time, sys, urllib.request, urllib.error
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image
from scipy.optimize import minimize

R = 6378137.0
UA = {'Origin': 'https://www.gobaispace.com', 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140 Safari/537.36'}

def lire(url, essais=2):
    for k in range(essais):
        t0 = time.time()
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=40) as r:
                return r.status, r.headers.get('Content-Type'), r.read(), time.time() - t0
        except urllib.error.HTTPError as e:
            return e.code, e.headers.get('Content-Type'), e.read()[:120], time.time() - t0
        except Exception as e:
            if k == essais - 1:
                return 'ERR', str(e)[:60], b'', time.time() - t0

def tuile(lon, lat, z):
    n = 2 ** z
    return int((lon + 180) / 360 * n), int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)

def merc(lon, lat):
    return R * math.radians(lon), R * math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))

def bornes_tuile(x, y, z):
    n = 2 ** z; c = 2 * math.pi * R
    return x / n * c - c / 2, c / 2 - (y + 1) / n * c, (x + 1) / n * c - c / 2, c / 2 - y / n * c

def image(corps):
    try:
        return np.asarray(Image.open(io.BytesIO(corps)).convert('RGBA'), dtype=np.float64) / 255
    except Exception:
        return None

# ---------- World Atlas
topo = json.load(open('wa/package/countries-10m.json'))
(sx, sy), (tx, ty) = topo['transform']['scale'], topo['transform']['translate']
arcs = []
for arc in topo['arcs']:
    x = y = 0; pts = []
    for dx, dy in arc:
        x += dx; y += dy; pts.append((x * sx + tx, y * sy + ty))
    arcs.append(pts)
def anneau(ind):
    pts = []
    for i in ind:
        a = arcs[i] if i >= 0 else arcs[~i][::-1]
        pts.extend(a if not pts else a[1:])
    return pts
geoms = {g.get('id'): g for g in topo['objects']['countries']['geometries'] if g.get('id')}
def polygones(code):
    g = geoms[code]
    return [[anneau(r) for r in g['arcs']]] if g['type'] == 'Polygon' else [[anneau(r) for r in p] for p in g['arcs']]
def dedans(lon, lat, polys):
    c = False
    for p in polys:
        for r in p:
            j = len(r) - 1
            for i in range(len(r)):
                (xi, yi), (xj, yj) = r[i], r[j]
                if (yi > lat) != (yj > lat) and lon < (xj - xi) * (lat - yi) / (yj - yi) + xi:
                    c = not c
                j = i
    return c
def dp(points, tol):
    if len(points) < 3: return points
    a, b = points[0], points[-1]; dx, dy = b[0] - a[0], b[1] - a[1]; L = math.hypot(dx, dy)
    best, idx = -1, 0
    for i in range(1, len(points) - 1):
        p = points[i]
        d = abs(dy * p[0] - dx * p[1] + b[0] * a[1] - b[1] * a[0]) / L if L > 0 else math.hypot(p[0] - a[0], p[1] - a[1])
        if d > best: best, idx = d, i
    if best <= tol: return [a, b]
    return dp(points[:idx + 1], tol)[:-1] + dp(points[idx:], tol)
sys.setrecursionlimit(100000)
print('===== World Atlas : points après simplification (anneaux fermés)')
PAYS = {'250': 'France', '756': 'Suisse', '724': 'Espagne', '528': 'Pays-Bas', '442': 'Luxembourg'}
for code, nom in PAYS.items():
    polys = polygones(code)
    n = sum(len(r) for p in polys for r in p)
    parts = []
    for tol in (0.001, 0.002, 0.005):
        parts.append(f'{tol}°:{sum(len(dp(r, tol)) for p in polys for r in p)}')
    zones = [(round(min(q[0] for q in p[0]), 2), round(min(q[1] for q in p[0]), 2), round(max(q[0] for q in p[0]), 2), round(max(q[1] for q in p[0]), 2), len(p[0])) for p in polys]
    print(f'  {nom:11} polygones {len(polys)} anneaux {sum(len(p) for p in polys)} points {n}', ' '.join(parts))
    print('     ', sorted(zones, key=lambda z: -z[4])[:12])

# ---------- Transects
WMS_IGN = 'https://data.geopf.fr/wms-r?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ORTHOIMAGERY.ORTHOPHOTOS&STYLES=&CRS=EPSG:3857&BBOX={o},{s},{e},{n}&WIDTH=32&HEIGHT=32&FORMAT=image/png'
WMS = {
  'ign': WMS_IGN,
  'suisse': 'https://wms.geo.admin.ch/?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ch.swisstopo.swissimage&STYLES=&CRS=EPSG:3857&BBOX={o},{s},{e},{n}&WIDTH=32&HEIGHT=32&FORMAT=image/png&TRANSPARENT=true',
  'pays-bas': 'https://service.pdok.nl/hwh/luchtfotorgb/wms/v1_0?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=Actueel_orthoHR&STYLES=&CRS=EPSG:3857&BBOX={o},{s},{e},{n}&WIDTH=32&HEIGHT=32&FORMAT=image/png&TRANSPARENT=true',
  'espagne': 'https://www.ign.es/wms-inspire/pnoa-ma?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=OI.OrthoimageCoverage&STYLES=&CRS=EPSG:3857&BBOX={o},{s},{e},{n}&WIDTH=32&HEIGHT=32&FORMAT=image/png&TRANSPARENT=true',
  'luxembourg': 'https://wmts1.geoportail.lu/opendata/service?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ortho_latest&STYLES=&CRS=EPSG:3857&BBOX={o},{s},{e},{n}&WIDTH=32&HEIGHT=32&FORMAT=image/png&TRANSPARENT=true',
}
CODE = {'ign': '250', 'suisse': '756', 'pays-bas': '528', 'espagne': '724', 'luxembourg': '442'}
TRANSECTS = [
  ('ign', 'Brest St-Mathieu', 48.330, -4.770, 270), ('ign', 'Cap Ferret', 44.700, -1.250, 270), ('ign', 'Nice', 43.693, 7.265, 180),
  ('ign', 'Calais', 50.965, 1.860, 315), ('ign', 'Calanques', 43.205, 5.450, 180), ('ign', 'Cap de la Hève', 49.510, 0.070, 270),
  ('ign', 'Ajaccio', 41.918, 8.730, 225), ('ign', 'Biarritz', 43.480, -1.565, 290), ('ign', 'Canet', 42.700, 3.040, 90),
  ('ign', 'Dunkerque', 51.050, 2.350, 340), ('ign', 'Kehl', 48.575, 7.780, 90), ('ign', 'Genève', 46.155, 6.100, 45),
  ('ign', 'Tourcoing', 50.725, 3.180, 30), ('ign', 'Hendaye', 43.360, -1.785, 225), ('ign', 'Thionville', 49.470, 6.130, 0),
  ('ign', 'Menton', 43.785, 7.520, 70), ('ign', 'Bâle', 47.580, 7.560, 60), ('ign', 'Andorre', 42.540, 1.730, 225),
  ('suisse', 'Bâle → DE', 47.565, 7.600, 0), ('suisse', 'Tessin → IT', 45.850, 8.950, 180), ('suisse', 'Genève → FR', 46.200, 6.100, 270),
  ('pays-bas', 'Zandvoort', 52.370, 4.530, 270), ('pays-bas', 'Venlo → DE', 51.370, 6.200, 90), ('pays-bas', 'Breda → BE', 51.450, 4.750, 180),
  ('espagne', 'Barcelone', 41.380, 2.190, 135), ('espagne', 'Irun → FR', 43.330, -1.790, 45), ('espagne', 'Badajoz → PT', 38.880, -7.030, 270),
  ('luxembourg', '→ FR', 49.500, 6.100, 180), ('luxembourg', '→ DE', 49.750, 6.480, 90), ('luxembourg', '→ BE', 49.550, 5.870, 270),
]
PAS = [k * 0.5 for k in range(-8, 25)]
def point(lat, lon, cap, d):
    t = math.radians(cap)
    return lat + d * math.cos(t) / 111.32, lon + d * math.sin(t) / (111.32 * math.cos(math.radians(lat)))
def donnee(source, lat, lon):
    x, y = merc(lon, lat); h = 50 / math.cos(math.radians(lat))
    etat, type_, corps, d = lire(WMS[source].format(o=x - h, s=y - h, e=x + h, n=y + h))
    if etat != 200: return '!' if etat != 'ERR' else 'E'
    im = image(corps)
    if im is None: return '?'
    vide = (im[..., 3] < 0.05) | ((im[..., 0] > 0.985) & (im[..., 1] > 0.985) & (im[..., 2] > 0.985))
    return 'd' if vide.mean() < 0.5 else '.'
print('===== Transects : - = dehors du contour, + = dedans ; d = la source a des données, . = vide ; pas de 500 m de -4 à +12 km')
polys_cache = {c: polygones(c) for c in set(CODE.values())}
travaux = []
with ThreadPoolExecutor(24) as pool:
    for source, nom, lat, lon, cap in TRANSECTS:
        pts = [point(lat, lon, cap, d) for d in PAS]
        travaux.append((source, nom, pts, [pool.submit(donnee, source, la, lo) for la, lo in pts]))
    for source, nom, pts, futurs in travaux:
        contour = ''.join('+' if dedans(lo, la, polys_cache[CODE[source]]) else '-' for la, lo in pts)
        donnees = ''.join(f.result() for f in futurs)
        bord = next((PAS[i] for i in range(1, len(PAS)) if contour[i] != contour[i - 1]), None)
        fin = max((PAS[i] for i, c in enumerate(donnees) if c == 'd'), default=None)
        print(f'  {source:10} {nom:18} contour {contour}\n  {"":10} {"":18} données {donnees}   bord du contour {bord} km, dernière donnée {fin} km')

# ---------- DOM
print('===== IGN WMTS dans les DOM (état/part de blanc) z13 z15 z17 z19')
WMTS_IGN = 'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/jpeg'
DOM = [('Cayenne', 4.93, -52.33), ('St-Laurent', 5.50, -54.03), ('Maripasoula', 3.64, -54.03), ('Saül', 3.62, -53.21), ('Camopi', 3.17, -52.33),
       ('Guyane sud', 2.40, -53.00), ('St-Denis', -20.88, 55.45), ('Cilaos', -21.13, 55.47), ('Fournaise', -21.24, 55.71), ('Mamoudzou', -12.78, 45.23),
       ('Pointe-à-Pitre', 16.24, -61.53), ('Soufrière', 16.04, -61.66), ('Fort-de-France', 14.61, -61.07), ('Pelée', 14.81, -61.17)]
def etat_wmts(gabarit, lat, lon, z):
    x, y = tuile(lon, lat, z); etat, type_, corps, d = lire(gabarit.format(z=z, x=x, y=y))
    if etat != 200: return str(etat)
    im = image(corps)
    return 'img?' if im is None else f'{((im[..., 0] > 0.96) & (im[..., 1] > 0.96) & (im[..., 2] > 0.96)).mean():.2f}'
with ThreadPoolExecutor(24) as pool:
    futurs = [(nom, lat, lon, [pool.submit(etat_wmts, WMTS_IGN, lat, lon, z) for z in (13, 15, 17, 19)]) for nom, lat, lon in DOM]
    for nom, lat, lon, fs in futurs:
        print(f'  {nom:15} dans le contour {dedans(lon, lat, polys_cache["250"])}  ', ' '.join(f.result() for f in fs))

# ---------- Formats et couleur de fond des WMS
print('===== WMS : formats et fond')
VARIANTES = [
  ('ign fond magenta', 'https://data.geopf.fr/wms-r?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ORTHOIMAGERY.ORTHOPHOTOS&STYLES=&CRS=EPSG:3857&BBOX={o},{s},{e},{n}&WIDTH=256&HEIGHT=256&FORMAT=image/png&TRANSPARENT=FALSE&BGCOLOR=0xFF00FF'),
  ('ign jpeg', 'https://data.geopf.fr/wms-r?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ORTHOIMAGERY.ORTHOPHOTOS&STYLES=&CRS=EPSG:3857&BBOX={o},{s},{e},{n}&WIDTH=256&HEIGHT=256&FORMAT=image/jpeg'),
  ('pdok png', 'https://service.pdok.nl/hwh/luchtfotorgb/wms/v1_0?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=Actueel_orthoHR&STYLES=&CRS=EPSG:3857&BBOX={o},{s},{e},{n}&WIDTH=256&HEIGHT=256&FORMAT=image/png'),
  ('pdok png transparent', 'https://service.pdok.nl/hwh/luchtfotorgb/wms/v1_0?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=Actueel_orthoHR&STYLES=&CRS=EPSG:3857&BBOX={o},{s},{e},{n}&WIDTH=256&HEIGHT=256&FORMAT=image/png&TRANSPARENT=TRUE'),
  ('pdok fond magenta', 'https://service.pdok.nl/hwh/luchtfotorgb/wms/v1_0?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=Actueel_orthoHR&STYLES=&CRS=EPSG:3857&BBOX={o},{s},{e},{n}&WIDTH=256&HEIGHT=256&FORMAT=image/png&TRANSPARENT=FALSE&BGCOLOR=0xFF00FF'),
  ('pdok wmts png', 'TUILE:https://service.pdok.nl/hwh/luchtfotorgb/wmts/v1_0/Actueel_orthoHR/EPSG:3857/{z}/{x}/{y}.png'),
  ('suisse png', WMS['suisse'].replace('WIDTH=32&HEIGHT=32', 'WIDTH=256&HEIGHT=256')),
  ('espagne png', WMS['espagne'].replace('WIDTH=32&HEIGHT=32', 'WIDTH=256&HEIGHT=256')),
  ('luxembourg png', WMS['luxembourg'].replace('WIDTH=32&HEIGHT=32', 'WIDTH=256&HEIGHT=256')),
]
LIEUX = [('demi-bord Kehl', 48.575, 7.80), ('demi-bord Zandvoort', 52.37, 4.52), ('demi-bord Genève', 46.20, 6.13), ('demi-bord Hendaye', 43.36, -1.78), ('demi-bord Luxembourg', 49.45, 6.10), ('mer', 46.0, -3.0)]
def essai(nom, gabarit, lieu, lat, lon, z=15):
    x, y = tuile(lon, lat, z)
    if gabarit.startswith('TUILE:'):
        url = gabarit[6:].format(z=z, x=x, y=y)
    else:
        o, s, e, n = bornes_tuile(x, y, z); url = gabarit.format(o=o, s=s, e=e, n=n)
    etat, type_, corps, d = lire(url)
    if etat != 200: return f'  {nom:22} {lieu:22} {etat} {type_} {corps[:80]!r}'
    im = image(corps)
    if im is None: return f'  {nom:22} {lieu:22} 200 {type_} non-image'
    rgb = im[..., :3]
    blanc = ((rgb > 0.985).all(-1)).mean(); presque = ((rgb > 0.92).all(-1) & ~(rgb > 0.985).all(-1)).mean()
    magenta = ((np.abs(rgb - [1, 0, 1]) < 0.02).all(-1)).mean(); presque_m = ((np.abs(rgb - [1, 0, 1]) < 0.25).all(-1) & ~(np.abs(rgb - [1, 0, 1]) < 0.02).all(-1)).mean()
    return f'  {nom:22} {lieu:22} 200 {type_:12} {len(corps):7}o {d:.2f}s blanc={blanc:.3f} presque-blanc={presque:.3f} magenta={magenta:.3f} presque-magenta={presque_m:.3f} transp={(im[..., 3] < 0.05).mean():.3f} alpha-partiel={((im[..., 3] > 0.05) & (im[..., 3] < 0.95)).mean():.3f}'
with ThreadPoolExecutor(16) as pool:
    for f in [pool.submit(essai, nom, g, lieu, la, lo) for nom, g in VARIANTES for lieu, la, lo in LIEUX]:
        print(f.result())

# ---------- Gabarits WMTS
print('===== Gabarits WMTS (z13 et z17 au coeur du pays)')
WMTS = {
  'ign': WMTS_IGN,
  'suisse': 'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg',
  'pays-bas': 'https://service.pdok.nl/hwh/luchtfotorgb/wmts/v1_0/Actueel_orthoHR/EPSG:3857/{z}/{x}/{y}.jpeg',
  'espagne': 'https://www.ign.es/wmts/pnoa-ma?request=GetTile&service=WMTS&version=1.0.0&layer=OI.OrthoimageCoverage&style=default&tilematrixset=GoogleMapsCompatible&tilematrix={z}&tilerow={y}&tilecol={x}&format=image/jpeg',
  'luxembourg': 'https://wmts1.geoportail.lu/opendata/wmts/ortho_latest/GLOBAL_WEBMERCATOR_4_V3/{z}/{x}/{y}.jpeg',
  'sentinel': 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg',
}
COEUR = {'ign': (46.6, 2.4), 'suisse': (46.9, 7.6), 'pays-bas': (52.2, 5.5), 'espagne': (40.0, -3.7), 'luxembourg': (49.7, 6.1), 'sentinel': (46.6, 2.4)}
for nom, gabarit in WMTS.items():
    la, lo = COEUR[nom]; lignes = []
    for z in (13, 17, 20, 21):
        x, y = tuile(lo, la, z); etat, type_, corps, d = lire(gabarit.format(z=z, x=x, y=y))
        lignes.append(f'z{z}:{etat}/{type_}/{len(corps)}o/{d:.2f}s')
    print(f'  {nom:11}', ' '.join(lignes))

# ---------- Colorimétrie
print('===== Colorimétrie : tuiles z13 de chaque source et de Sentinel-2 au même endroit')
ECHANTILLONS = {
  'ign': [(48.86, 2.35), (48.3, 1.6), (45.5, 2.9), (45.9, 6.8), (44.2, -0.8), (43.7, 5.4), (48.1, -2.8), (49.0, 4.0), (44.84, -0.58), (45.76, 4.84), (42.8, 0.5), (48.1, 6.9)],
  'suisse': [(47.37, 8.54), (46.95, 7.45), (46.2, 7.5), (46.7, 9.6), (46.52, 6.63), (47.05, 8.31), (46.2, 8.9), (47.3, 7.2)],
  'espagne': [(40.42, -3.70), (39.4, -3.0), (37.4, -5.9), (42.9, -8.5), (42.6, 0.0), (39.47, -0.38), (41.6, -4.7), (39.0, -6.0)],
  'pays-bas': [(52.37, 4.90), (52.5, 5.6), (53.1, 5.8), (52.15, 5.85), (51.92, 4.48), (50.9, 5.85), (53.22, 6.57), (51.5, 3.8)],
  'luxembourg': [(49.61, 6.13), (49.8, 6.1), (49.95, 6.0), (49.55, 6.35), (49.7, 6.3)],
}
W = np.array([0.2125, 0.7154, 0.0721])
QS = np.linspace(0.02, 0.98, 25)
def transformer(c, g, b, k, s=1.0):
    c = np.power(np.clip(c, 0, 1), 1 / g) * b
    c = (c - 0.5) * k + 0.5
    y = (c @ W)[:, None]
    return np.clip(y + (c - y) * s, 0, 1)
def chroma(c):
    return np.abs(c - (c @ W)[:, None]).mean()
def paires(source):
    def une(la, lo):
        x, y = tuile(lo, la, 13)
        a = lire(WMTS[source].format(z=13, x=x, y=y)); b = lire(WMTS['sentinel'].format(z=13, x=x, y=y))
        if a[0] != 200 or b[0] != 200: return None
        ia, ib = image(a[2]), image(b[2])
        return None if ia is None or ib is None else (ia[..., :3].reshape(-1, 3), ib[..., :3].reshape(-1, 3))
    with ThreadPoolExecutor(12) as pool:
        res = [f.result() for f in [pool.submit(une, la, lo) for la, lo in ECHANTILLONS[source]]]
    res = [r for r in res if r is not None]
    return np.concatenate([r[0] for r in res]), np.concatenate([r[1] for r in res]), len(res)
rng = np.random.default_rng(1)
for source in ECHANTILLONS:
    S, Rf, n = paires(source)
    i = rng.choice(len(S), size=min(60000, len(S)), replace=False); S, Rf = S[i], Rf[i]
    Rq = np.quantile(Rf @ W, QS)
    def perte(p):
        g, b, k = p
        if min(g, b, k) < 0.3: return 1e9
        return float(np.sum((np.quantile(transformer(S, g, b, k) @ W, QS) - Rq) ** 2))
    meilleur = minimize(perte, [1, 1, 1], method='Nelder-Mead', options={'xatol': 1e-3, 'fatol': 1e-7, 'maxiter': 800}).x
    g, b, k = meilleur
    s = chroma(Rf) / max(1e-6, chroma(transformer(S, g, b, k)))
    T = transformer(S, g, b, k, s)
    blanc = transformer(np.array([[1.0, 1.0, 1.0]]), g, b, k, s)[0]
    print(f'  {source:11} tuiles {n}  source: Y moy {np.mean(S @ W):.3f} q10 {np.quantile(S @ W, .1):.3f} q90 {np.quantile(S @ W, .9):.3f} chroma {chroma(S):.3f} RGB moy {np.round(S.mean(0), 3)}')
    print(f'  {"":11} sentinel: Y moy {np.mean(Rf @ W):.3f} q10 {np.quantile(Rf @ W, .1):.3f} q90 {np.quantile(Rf @ W, .9):.3f} chroma {chroma(Rf):.3f} RGB moy {np.round(Rf.mean(0), 3)}')
    print(f'  {"":11} réglage : gamma {g:.3f} luminosité {b:.3f} contraste {k:.3f} saturation {s:.3f} → Y moy {np.mean(T @ W):.3f} q10 {np.quantile(T @ W, .1):.3f} q90 {np.quantile(T @ W, .9):.3f} chroma {chroma(T):.3f} RGB moy {np.round(T.mean(0), 3)} blanc→{np.round(blanc, 3)}')
