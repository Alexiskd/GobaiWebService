import math, io, time, urllib.request, urllib.error
from PIL import Image
R = 6378137.0
def tuile(lon, lat, z):
    n = 2 ** z; x = int((lon + 180) / 360 * n); y = int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
    return x, y
def bbox(x, y, z):
    n = 2 ** z; c = 2 * math.pi * R
    ouest = x / n * c - c / 2; est = (x + 1) / n * c - c / 2; nord = c / 2 - y / n * c; sud = c / 2 - (y + 1) / n * c
    return ouest, sud, est, nord
def lire(url):
    req = urllib.request.Request(url, headers={'Origin': 'https://www.gobaispace.com', 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140 Safari/537.36'})
    t0 = time.time()
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            corps = r.read(); return r.status, r.headers.get('Content-Type'), r.headers.get('Access-Control-Allow-Origin'), corps, time.time() - t0
    except urllib.error.HTTPError as e:
        return e.code, e.headers.get('Content-Type'), e.headers.get('Access-Control-Allow-Origin'), e.read()[:160], time.time() - t0
    except Exception as e:
        return 'ERR', str(e)[:80], None, b'', time.time() - t0
def decrire(corps):
    try:
        im = Image.open(io.BytesIO(corps)); mode = im.mode; im = im.convert('RGBA'); px = list(im.get_flattened_data()) if hasattr(im, 'get_flattened_data') else list(im.getdata()); n = len(px)
        blanc = sum(1 for p in px if p[0] > 245 and p[1] > 245 and p[2] > 245 and p[3] > 10) / n
        transp = sum(1 for p in px if p[3] < 10) / n
        moy = [round(sum(p[k] for p in px if p[3] > 10) / max(1, n - transp * n)) for k in range(3)]
        return f'{mode} moy={moy} blanc={blanc:.2f} transp={transp:.2f}'
    except Exception:
        return 'non-image ' + repr(corps[:100])
WMTS_IGN = 'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/jpeg'
WMS = {
  'ign': 'https://data.geopf.fr/wms-r?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ORTHOIMAGERY.ORTHOPHOTOS&STYLES=&CRS=EPSG:3857&BBOX={o},{s},{e},{n}&WIDTH=256&HEIGHT=256&FORMAT=image/png&TRANSPARENT=true',
  'suisse': 'https://wms.geo.admin.ch/?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ch.swisstopo.swissimage&STYLES=&CRS=EPSG:3857&BBOX={o},{s},{e},{n}&WIDTH=256&HEIGHT=256&FORMAT=image/png&TRANSPARENT=true',
  'pays-bas': 'https://service.pdok.nl/hwh/luchtfotorgb/wms/v1_0?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=Actueel_orthoHR&STYLES=&CRS=EPSG:3857&BBOX={o},{s},{e},{n}&WIDTH=256&HEIGHT=256&FORMAT=image/png&TRANSPARENT=true',
  'espagne': 'https://www.ign.es/wms-inspire/pnoa-ma?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=OI.OrthoimageCoverage&STYLES=&CRS=EPSG:3857&BBOX={o},{s},{e},{n}&WIDTH=256&HEIGHT=256&FORMAT=image/png&TRANSPARENT=true',
  'luxembourg': 'https://wmsproxy.geoportail.lu/ogcproxywms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ortho_latest&STYLES=&CRS=EPSG:3857&BBOX={o},{s},{e},{n}&WIDTH=256&HEIGHT=256&FORMAT=image/png&TRANSPARENT=true',
}
print('===== IGN WMTS : côtes et bandes frontalières')
for lieu, lon, lat in [('Brest port', -4.49, 48.38), ('Nice plage', 7.265, 43.693), ('Calais côte', 1.86, 50.965), ('Marseille calanque', 5.45, 43.205), ('Kehl (DE, 1 km)', 7.815, 48.575), ('Genève (CH, 1 km)', 6.115, 46.205), ('Bâle (CH, 1 km)', 7.575, 47.585), ('Belgique (1 km)', 3.215, 50.705), ('Belgique (5 km)', 3.26, 50.74)]:
    ligne = []
    for z in [13, 15, 16, 17, 18, 19]:
        x, y = tuile(lon, lat, z); etat, type_, cors, corps, d = lire(WMTS_IGN.format(z=z, x=x, y=y))
        ligne.append(f'z{z}:{etat}' + ('' if etat != 200 else ('/blanc' if decrire(corps).find('blanc=1.00') > 0 else ('/' + decrire(corps).split('blanc=')[1][:4]))))
    print(f'  {lieu:20}', ' '.join(ligne))
print('===== WMS transparents')
for nom, gabarit in WMS.items():
    for lieu, lon, lat in [('Paris', 2.35, 48.86), ('Genève', 6.14, 46.20), ('Zurich', 8.54, 47.37), ('Amsterdam', 4.90, 52.37), ('Bruxelles', 4.35, 50.85), ('Madrid', -3.70, 40.42), ('Perpignan', 2.89, 42.70), ('Luxembourg', 6.13, 49.61), ('Hendaye', -1.78, 43.36)]:
        for z in [13, 17]:
            x, y = tuile(lon, lat, z); o, s, e, n = bbox(x, y, z)
            etat, type_, cors, corps, d = lire(gabarit.format(o=o, s=s, e=e, n=n))
            print(f'  {nom:10} {lieu:11} z={z} {etat} {type_} cors={cors} {len(corps)}o {d:.2f}s ' + (decrire(corps) if etat == 200 else repr(corps[:120])))
