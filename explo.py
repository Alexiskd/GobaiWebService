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
import os
print(open('wa/package/package.json').read())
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
    if etat != 200: return {429: 'T', 404: 'N', 400: 'B', 503: 'S', 502: 'S', 500: 'S'}.get(etat, '!') if etat != 'ERR' else 'E'
    im = image(corps)
    if im is None: return '?'
    vide = (im[..., 3] < 0.05) | ((im[..., 0] > 0.985) & (im[..., 1] > 0.985) & (im[..., 2] > 0.985))
    return 'd' if vide.mean() < 0.5 else '.'
print('===== Transects : - = dehors du contour, + = dedans ; d = la source a des données, . = vide ; pas de 500 m de -4 à +12 km')
polys_cache = {c: polygones(c) for c in set(CODE.values())}
travaux = []
with ThreadPoolExecutor(3) as pool:
    for source, nom, lat, lon, cap in TRANSECTS[:18]:
        pts = [point(lat, lon, cap, d) for d in PAS]
        travaux.append((source, nom, pts, [pool.submit(donnee, source, la, lo) for la, lo in pts]))
    for source, nom, pts, futurs in travaux:
        contour = ''.join('+' if dedans(lo, la, polys_cache[CODE[source]]) else '-' for la, lo in pts)
        donnees = ''.join(f.result() for f in futurs)
        bord = next((PAS[i] for i in range(1, len(PAS)) if contour[i] != contour[i - 1]), None)
        fin = max((PAS[i] for i, c in enumerate(donnees) if c == 'd'), default=None)
        print(f'  {source:10} {nom:18} contour {contour}\n  {"":10} {"":18} données {donnees}   bord du contour {bord} km, dernière donnée {fin} km')


def etat_wmts(gabarit, lat, lon, z):
    x, y = tuile(lon, lat, z); etat, type_, corps, d = lire(gabarit.format(z=z, x=x, y=y))
    if etat != 200: return str(etat)
    im = image(corps)
    return 'img?' if im is None else f'{((im[..., 0] > 0.96) & (im[..., 1] > 0.96) & (im[..., 2] > 0.96)).mean():.2f}'

# ---------- Rafales : limite de débit de chaque service
print('===== Rafales : 18 requêtes en parallèle, comme CesiumJS par serveur')
WMTS = {
  'ign': 'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/jpeg',
  'suisse': 'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg',
  'pays-bas': 'https://service.pdok.nl/hwh/luchtfotorgb/wmts/v1_0/Actueel_orthoHR/EPSG:3857/{z}/{x}/{y}.jpeg',
  'espagne': 'https://www.ign.es/wmts/pnoa-ma?request=GetTile&service=WMTS&version=1.0.0&layer=OI.OrthoimageCoverage&style=default&tilematrixset=GoogleMapsCompatible&tilematrix={z}&tilerow={y}&tilecol={x}&format=image/jpeg',
  'luxembourg': 'https://wmts1.geoportail.lu/opendata/wmts/ortho_latest/GLOBAL_WEBMERCATOR_4_V3/{z}/{x}/{y}.jpeg',
  'sentinel': 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg',
}
COEUR = {'ign': (48.85, 2.30), 'suisse': (47.37, 8.54), 'pays-bas': (52.37, 4.90), 'espagne': (40.42, -3.70), 'luxembourg': (49.61, 6.13), 'sentinel': (30.0, 20.0)}
def rafale(nom, gabarit, n=150, z=17):
    la, lo = COEUR[nom]; x0, y0 = tuile(lo, la, z if nom != 'sentinel' else 12)
    urls = []
    for k in range(n):
        dx, dy = k % 15, k // 15
        if '{o}' in gabarit:
            o, s, e, nn = bornes_tuile(x0 + dx, y0 + dy, z); urls.append(gabarit.format(o=o, s=s, e=e, n=nn))
        else:
            urls.append(gabarit.format(z=z if nom != 'sentinel' else 12, x=x0 + dx, y=y0 + dy))
    t0 = time.time()
    with ThreadPoolExecutor(18) as pool:
        res = list(pool.map(lire, urls))
    duree = time.time() - t0
    codes = {}
    for r in res: codes[r[0]] = codes.get(r[0], 0) + 1
    exemple = next((r for r in res if r[0] != 200), None)
    return f'  {nom:16} {n} requêtes en {duree:5.1f} s ({n / duree:5.1f}/s) codes {codes}' + (f'  ex. {exemple[1]} {exemple[2][:100]!r}' if exemple else '')
for nom, gabarit in WMTS.items():
    print(rafale(nom, gabarit))
print(rafale('ign', WMS_IGN.replace('WIDTH=32&HEIGHT=32', 'WIDTH=256&HEIGHT=256'), n=90) .replace('ign  ', 'ign wms'))
print(rafale('ign', WMTS['ign'], n=300))

# ---------- Niveau 19 en montagne et dans les îles
print('===== IGN WMTS : niveaux 17 à 19 hors des villes (part de blanc)')
for nom, lat, lon in [('Mont Blanc', 45.833, 6.865), ('Pic du Midi', 42.937, 0.142), ('Cévennes', 44.2, 3.6), ('Vosges', 48.0, 7.0), ('Corse', 42.2, 9.1), ('Ouessant', 48.46, -5.09), ('Porquerolles', 43.0, 6.2), ('Chausey', 48.87, -1.82)]:
    print(f'  {nom:13}', ' '.join(f'z{z}:{etat_wmts(WMTS["ign"], lat, lon, z)}' for z in (17, 18, 19)))

# ---------- Colorimétrie v2 : le blanc reste blanc, Sentinel-2 désaturé sert de cible
print('===== Colorimétrie v2')
ECHANTILLONS = {
  'ign': [(48.86, 2.35), (48.3, 1.6), (45.5, 2.9), (45.9, 6.8), (44.2, -0.8), (43.7, 5.4), (48.1, -2.8), (49.0, 4.0), (44.84, -0.58), (45.76, 4.84), (42.8, 0.5), (48.1, 6.9)],
  'suisse': [(47.37, 8.54), (46.95, 7.45), (46.2, 7.5), (46.7, 9.6), (46.52, 6.63), (47.05, 8.31), (46.2, 8.9), (47.3, 7.2)],
  'espagne': [(40.42, -3.70), (39.4, -3.0), (37.4, -5.9), (42.9, -8.5), (42.6, 0.0), (39.47, -0.38), (41.6, -4.7), (39.0, -6.0)],
  'pays-bas': [(52.37, 4.90), (52.5, 5.6), (53.1, 5.8), (52.15, 5.85), (51.92, 4.48), (50.9, 5.85), (53.22, 6.57), (51.5, 3.8)],
  'luxembourg': [(49.61, 6.13), (49.8, 6.1), (49.95, 6.0), (49.55, 6.35), (49.7, 6.3)],
}
Wt = np.array([0.2125, 0.7154, 0.0721]); QS = np.linspace(0.05, 0.95, 19)
def T(c, e, k=1.0, s=1.0):   # CesiumJS : gamma (pow), luminosité, contraste, saturation ; luminosité choisie pour garder le blanc
    b = 0.5 + 0.5 / k
    c = (np.power(np.clip(c, 0, 1), e) * b - 0.5) * k + 0.5
    y = (c @ Wt)[:, None]
    return np.clip(y + (c - y) * s, 0, 1)
def chroma(c): return np.abs(c - (c @ Wt)[:, None]).mean()
def paires(source):
    def une(la, lo):
        x, y = tuile(lo, la, 13)
        a = lire(WMTS[source].format(z=13, x=x, y=y)); b = lire(WMTS['sentinel'].format(z=13, x=x, y=y))
        if a[0] != 200 or b[0] != 200: return None
        ia, ib = image(a[2]), image(b[2])
        return None if ia is None or ib is None else (ia[..., :3].reshape(-1, 3), ib[..., :3].reshape(-1, 3))
    with ThreadPoolExecutor(4) as pool:
        res = [r for r in pool.map(lambda p: une(*p), ECHANTILLONS[source]) if r is not None]
    return np.concatenate([r[0] for r in res]), np.concatenate([r[1] for r in res]), len(res)
rng = np.random.default_rng(1)
for SAT in (0.8,):
    print(f'  saturation commune de Sentinel-2 : {SAT}')
    for source in ECHANTILLONS:
        S, Rf, n = paires(source)
        i = rng.choice(len(S), size=min(60000, len(S)), replace=False); S, Rf = S[i], Rf[i]
        cible = T(Rf, 1.0, 1.0, SAT); Rq = np.quantile(cible @ Wt, QS); Rc = chroma(cible)
        e1 = minimize(lambda p: float(np.sum((np.quantile(T(S, p[0]) @ Wt, QS) - Rq) ** 2)) if p[0] > 0.2 else 1e9, [1.0], method='Nelder-Mead').x[0]
        s1 = Rc / max(1e-6, chroma(T(S, e1)))
        e2, k2 = minimize(lambda p: float(np.sum((np.quantile(T(S, p[0], p[1]) @ Wt, QS) - Rq) ** 2)) if p[0] > 0.2 and p[1] >= 1 else 1e9, [1.0, 1.05], method='Nelder-Mead').x
        s2 = Rc / max(1e-6, chroma(T(S, e2, k2)))
        def resume(c): y = c @ Wt; return f'Y {y.mean():.3f} q10 {np.quantile(y, .1):.3f} q50 {np.quantile(y, .5):.3f} q90 {np.quantile(y, .9):.3f} chroma {chroma(c):.3f}'
        print(f'  {source:11} {n} tuiles  source  {resume(S)}')
        print(f'  {"":11} cible   {resume(cible)}')
        print(f'  {"":11} A gamma CesiumJS {1 / e1:.3f} saturation {s1:.3f} → {resume(T(S, e1, 1, s1))}')
        print(f'  {"":11} B gamma CesiumJS {1 / e2:.3f} contraste {k2:.3f} luminosité {0.5 + 0.5 / k2:.3f} saturation {s2:.3f} → {resume(T(S, e2, k2, s2))}')
