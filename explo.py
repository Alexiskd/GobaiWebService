import math, io, re, urllib.request, urllib.error
from PIL import Image
def tuile(lon, lat, z):
    n = 2 ** z; x = int((lon + 180) / 360 * n); y = int((1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2 * n)
    return x, y
def lire(url):
    req = urllib.request.Request(url, headers={'Origin': 'https://www.gobaispace.com', 'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140 Safari/537.36', 'Referer': 'https://www.gobaispace.com/'})
    try:
        with urllib.request.urlopen(req, timeout=20) as r:
            corps = r.read(); return r.status, r.headers.get('Content-Type'), r.headers.get('Access-Control-Allow-Origin'), corps
    except urllib.error.HTTPError as e:
        return e.code, e.headers.get('Content-Type'), e.headers.get('Access-Control-Allow-Origin'), e.read()[:200]
    except Exception as e:
        return 'ERR', str(e)[:80], None, b''
def decrire(corps):
    try:
        im = Image.open(io.BytesIO(corps)); mode = im.mode; im = im.convert('RGBA'); px = list(im.getdata()); n = len(px)
        moy = [round(sum(p[k] for p in px) / n) for k in range(4)]
        blanc = sum(1 for p in px if p[0] > 245 and p[1] > 245 and p[2] > 245) / n
        noir = sum(1 for p in px if p[0] < 8 and p[1] < 8 and p[2] < 8) / n
        transp = sum(1 for p in px if p[3] < 10) / n
        return f'{im.size} {mode} moy={moy} blanc={blanc:.2f} noir={noir:.2f} transp={transp:.2f}'
    except Exception as e:
        return 'non-image ' + repr(corps[:80])
SOURCES = {
  'ign': 'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/jpeg',
  'suisse': 'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg',
  'autriche': 'https://mapsneu.wien.gv.at/basemap/bmaporthofoto30cm/normal/google3857/{z}/{y}/{x}.jpeg',
  'pays-bas': 'https://service.pdok.nl/hwh/luchtfotorgb/wmts/v1_0/Actueel_orthoHR/EPSG:3857/{z}/{x}/{y}.jpeg',
  'espagne': 'https://www.ign.es/wmts/pnoa-ma?service=WMTS&request=GetTile&version=1.0.0&format=image/jpeg&layer=OI.OrthoimageCoverage&tilematrixset=GoogleMapsCompatible&tilematrix={z}&tilerow={y}&tilecol={x}&style=default',
  'etats-unis': 'https://basemap.nationalmap.gov/arcgis/rest/services/USGSImageryOnly/MapServer/tile/{z}/{y}/{x}',
  'japon': 'https://cyberjapandata.gsi.go.jp/xyz/seamlessphoto/{z}/{x}/{y}.jpg',
  'luxembourg': 'https://wmts1.geoportail.lu/opendata/wmts/ortho_latest/GLOBAL_WEBMERCATOR_4_V3/{z}/{x}/{y}.jpeg',
}
LIEUX = {
  'ign': [('Paris', 2.35, 48.86), ('Lyon', 4.83, 45.76), ('Ajaccio', 8.74, 41.92), ('mer de Biscaye', -5.0, 46.0), ('Genève', 6.14, 46.20), ('Zurich', 8.54, 47.37), ('Bruxelles', 4.35, 50.85), ('Barcelone', 2.17, 41.39), ('La Réunion', 55.45, -21.0), ('Guadeloupe', -61.5, 16.25), ('New York', -74.0, 40.71)],
  'suisse': [('Zurich', 8.54, 47.37), ('Paris', 2.35, 48.86), ('Mulhouse', 7.34, 47.75)],
  'autriche': [('Vienne', 16.37, 48.21), ('Munich', 11.58, 48.14)],
  'pays-bas': [('Amsterdam', 4.90, 52.37), ('Bruxelles', 4.35, 50.85)],
  'espagne': [('Madrid', -3.70, 40.42), ('Paris', 2.35, 48.86), ('Perpignan', 2.89, 42.70)],
  'etats-unis': [('New York', -74.0, 40.71), ('Paris', 2.35, 48.86)],
  'japon': [('Tokyo', 139.69, 35.69), ('Séoul', 126.98, 37.57)],
  'luxembourg': [('Luxembourg', 6.13, 49.61), ('Paris', 2.35, 48.86)],
}
NIVEAUX = {'ign': [3, 6, 10, 13, 16, 19, 20, 21], 'etats-unis': [6, 10, 13, 15, 16, 17]}
for nom, gabarit in SOURCES.items():
    print('=====', nom)
    for lieu, lon, lat in LIEUX[nom]:
        for z in NIVEAUX.get(nom, [6, 10, 13, 16, 18, 19, 20]):
            x, y = tuile(lon, lat, z)
            etat, type_, cors, corps = lire(gabarit.format(z=z, x=x, y=y))
            print(f'  {lieu:14} z={z:2} {etat} {type_} cors={cors} {len(corps)}o ' + (decrire(corps) if etat == 200 else repr(corps[:100])))
# Capacités de l'IGN pour la couche des orthophotos : limites de la grille PM, niveau par niveau
etat, type_, cors, corps = lire('https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetCapabilities&VERSION=1.0.0')
t = corps.decode('utf-8', 'replace')
print('===== capacités IGN', etat, len(t))
for bloc in re.findall(r'<Layer>(.*?)</Layer>', t, re.S):
    ident = re.search(r'<ows:Identifier>(.*?)</ows:Identifier>', bloc)
    if not ident or ident.group(1) not in ('ORTHOIMAGERY.ORTHOPHOTOS', 'ORTHOIMAGERY.ORTHOPHOTOS.BDORTHO', 'HR.ORTHOIMAGERY.ORTHOPHOTOS'): continue
    print('couche', ident.group(1), re.findall(r'<ows:Title>(.*?)</ows:Title>', bloc)[:1], re.findall(r'<Format>(.*?)</Format>', bloc), re.findall(r'<ows:LowerCorner>(.*?)</ows:LowerCorner>\s*<ows:UpperCorner>(.*?)</ows:UpperCorner>', bloc)[:2])
    for lien in re.findall(r'<TileMatrixSetLink>(.*?)</TileMatrixSetLink>', bloc, re.S):
        if '<TileMatrixSet>PM' not in lien: continue
        for m in re.findall(r'<TileMatrix>(\d+)</TileMatrix>\s*<MinTileRow>(\d+)</MinTileRow>\s*<MaxTileRow>(\d+)</MaxTileRow>\s*<MinTileCol>(\d+)</MinTileCol>\s*<MaxTileCol>(\d+)</MaxTileCol>', lien):
            z, r0, r1, c0, c1 = map(int, m); n = 2 ** z
            ouest = c0 / n * 360 - 180; est = (c1 + 1) / n * 360 - 180
            nord = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * r0 / n)))); sud = math.degrees(math.atan(math.sinh(math.pi * (1 - 2 * (r1 + 1) / n))))
            print(f'   PM z={z:2} lignes {r0}-{r1} colonnes {c0}-{c1} → ouest {ouest:.2f} sud {sud:.2f} est {est:.2f} nord {nord:.2f}')
    print('   attribution', re.findall(r'<Title>(.*?)</Title>', bloc)[:3])
