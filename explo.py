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

WMTS7 = {
  'ign': 'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/jpeg',
  'suisse': 'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg',
  'pays-bas': 'https://service.pdok.nl/hwh/luchtfotorgb/wmts/v1_0/Actueel_orthoHR/EPSG:3857/{z}/{x}/{y}.jpeg',
  'espagne': 'https://www.ign.es/wmts/pnoa-ma?request=GetTile&service=WMTS&version=1.0.0&layer=OI.OrthoimageCoverage&style=default&tilematrixset=GoogleMapsCompatible&tilematrix={z}&tilerow={y}&tilecol={x}&format=image/jpeg',
  'luxembourg': 'https://wmts1.geoportail.lu/opendata/wmts/ortho_latest/GLOBAL_WEBMERCATOR_4_V3/{z}/{x}/{y}.jpeg',
  'sentinel': 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg',
}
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
        a = lire(WMTS7[source].format(z=13, x=x, y=y)); b = lire(WMTS7['sentinel'].format(z=13, x=x, y=y))
        if a[0] != 200 or b[0] != 200: return None
        ia, ib = image(a[2]), image(b[2])
        return None if ia is None or ib is None else (ia[..., :3].reshape(-1, 3), ib[..., :3].reshape(-1, 3))
    with ThreadPoolExecutor(4) as pool:
        res = [r for r in pool.map(lambda p: une(*p), ECHANTILLONS[source]) if r is not None]
    return np.concatenate([r[0] for r in res]), np.concatenate([r[1] for r in res]), len(res)
rng = np.random.default_rng(1)
for SAT in (0.8, 0.7):
    print(f'  saturation commune de Sentinel-2 : {SAT}')
    for source in ECHANTILLONS:
        S, Rf, n = paires(source)
        i = rng.choice(len(S), size=min(60000, len(S)), replace=False); S, Rf = S[i], Rf[i]
        cible = T(Rf, 1.0, 1.0, SAT); Rq = np.quantile(cible @ Wt, QS); Rc = chroma(cible)
        e1 = minimize(lambda p: float(np.sum((np.quantile(T(S, p[0]) @ Wt, QS) - Rq) ** 2)) if p[0] > 0.2 else 1e9, [1.0], method='Nelder-Mead').x[0]
        s1 = Rc / max(1e-6, chroma(T(S, e1)))
        e2, k2 = minimize(lambda p: float(np.sum((np.quantile(T(S, p[0], p[1]) @ Wt, QS) - Rq) ** 2)) if 0.3 < p[0] < 4 and 0.6 <= p[1] <= 1.6 else 1e9, [1.0, 0.95], method='Nelder-Mead').x
        s2 = Rc / max(1e-6, chroma(T(S, e2, k2)))
        def resume(c): y = c @ Wt; return f'Y {y.mean():.3f} q10 {np.quantile(y, .1):.3f} q50 {np.quantile(y, .5):.3f} q90 {np.quantile(y, .9):.3f} chroma {chroma(c):.3f}'
        print(f'  {source:11} {n} tuiles  source  {resume(S)}')
        print(f'  {"":11} cible   {resume(cible)}')
        print(f'  {"":11} A gamma CesiumJS {1 / e1:.3f} saturation {s1:.3f} → {resume(T(S, e1, 1, s1))}')
        print(f'  {"":11} B gamma CesiumJS {1 / e2:.3f} contraste {k2:.3f} luminosité {0.5 + 0.5 / k2:.3f} saturation {s2:.3f} → {resume(T(S, e2, k2, s2))}')
