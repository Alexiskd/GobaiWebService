import io, re, time, json, urllib.request
UA = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140 Safari/537.36', 'Origin': 'https://www.gobaispace.com'}
def lire(url, delai=40):
    t = time.time()
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=delai) as r: return r.status, dict(r.headers), r.read(), time.time() - t
    except urllib.error.HTTPError as e: return e.code, dict(e.headers), e.read()[:300], time.time() - t
    except Exception as e: return 0, {}, str(e).encode(), time.time() - t
s, h, b, d = lire('https://trek.nasa.gov/venus/trekarcgis/rest/services?f=json')
j = json.loads(b); noms = [sv['name'] for sv in j.get('services', [])]
for dossier in j.get('folders', []):
    s2, h2, b2, d2 = lire(f'https://trek.nasa.gov/venus/trekarcgis/rest/services/{dossier}?f=json')
    try: noms += [sv['name'] for sv in json.loads(b2).get('services', [])]
    except Exception: pass
print('DOSSIERS', j.get('folders'))
for nom in sorted(set(noms)):
    if re.search(r'^(venus|mercury|io|europa|ganymede|callisto|titan|mimas|tethys|dione|rhea|iapetus|phobos|deimos|ceres|enceladus|pluto|charon)/', nom, re.I) and not re.search(r'_(np|sp|NP|SP)$', nom):
        print('SERVICE', nom)
CORPS = {'venus': 'Venus', 'mercury': 'Mercury', 'io': 'Io', 'europa': 'Europa', 'ganymede': 'Ganymede', 'callisto': 'Callisto', 'titan': 'Titan', 'enceladus': 'Enceladus', 'phobos': 'Phobos', 'ceres': 'Ceres'}
for nom in sorted(set(noms)):
    dossier, _, produit = nom.partition('/')
    if dossier.lower() in CORPS and re.search(r'[Mm]osaic|Clr|Global', produit) and not re.search(r'_(np|sp|NP|SP)$', produit) and not re.search('DEM|Slope|Roughness|Geolog|Count', produit):
        s3, h3, b3, d3 = lire(f'https://trek.nasa.gov/tiles/{CORPS[dossier.lower()]}/EQ/{produit}/1.0.0/WMTSCapabilities.xml', 30)
        x = b3.decode('utf-8', 'replace')
        niveaux = re.findall(r'<TileMatrix><ows:Identifier>(\d+)</ows:Identifier>', x)
        formats = re.findall(r'<Format>([^<]+)</Format>', x)
        print('WMTS', dossier, produit, s3, 'niveaux', (niveaux[0], niveaux[-1]) if niveaux else '-', formats[:1])
