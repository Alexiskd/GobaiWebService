import re, json, base64, io, urllib.request
UA = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140 Safari/537.36', 'Origin': 'https://www.gobaispace.com'}
def lire(url, delai=60):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=delai) as r: return r.status, dict(r.headers), r.read()
    except urllib.error.HTTPError as e: return e.code, dict(e.headers), b''
    except Exception as e: return 0, {}, str(e).encode()
s, h, b = lire('https://trek.nasa.gov/tiles/apidoc/trekAPI.html?body=venus')
page = b.decode('utf-8', 'replace')
print('APIDOC', s, len(b))
print('NOMS', sorted(set(re.findall(r'Venus_[A-Za-z0-9_.-]+', page))))
print('SCRIPTS', re.findall(r'src="([^"]+)"', page)[:20])
print('URLS', sorted(set(re.findall(r'https?://[^"\'\s<>]+', page)))[:60])
for src in re.findall(r'src="([^"]+\.js)"', page):
    u = src if src.startswith('http') else 'https://trek.nasa.gov/tiles/apidoc/' + src
    s2, h2, b2 = lire(u)
    t = b2.decode('utf-8', 'replace')
    print('JS', u, s2, len(b2), sorted(set(re.findall(r'https?://[^"\'\s<>]+', t)))[:30])
for u in ['https://trek.nasa.gov/tiles/apidoc/json/venus.json', 'https://trek.nasa.gov/tiles/Venus/EQ/', 'https://trek.nasa.gov/venus/TrekServices/ws/index/eq/searchItems?proj=urn:ogc:def:crs:IAU2000::29900&start=0&rows=200&facetKeys=productType&facetValues=Mosaic', 'https://trek.nasa.gov/venus/TrekServices/ws/index/eq/searchItems?start=0&rows=300']:
    s3, h3, b3 = lire(u)
    t = b3.decode('utf-8', 'replace')
    print('ESSAI', u, s3, len(b3), sorted(set(re.findall(r'Venus_[A-Za-z0-9_.-]+', t)))[:80])
candidats = ['Venus_Magellan_FresnelReflectivity_Global_4641m', 'Venus_Magellan_MicrowaveEmissivity_Global_4641m', 'Venus_Magellan_Global_Mosaic_750m', 'Venus_Magellan_Global_Mosaic_4641m', 'Venus_Magellan_C3_MDIR_Colorized_Global_Mosaic_2025m', 'Venus_Magellan_C3-MDIR_Global_Mosaic_2025m', 'Venus_Magellan_C3-MDIR_Colorized_Global_Mosaic_2025m', 'Venus_Magellan_LeftLook_mosaic_global_75m', 'Venus_Magellan_Topography_Global_4641m_gapfilled_v02', 'Venus_Magellan_Colorized_Topography_Global_4641m']
for p in candidats:
    base = f'https://trek.nasa.gov/tiles/Venus/EQ/{p}/1.0.0'
    s4, h4, b4 = lire(f'{base}/WMTSCapabilities.xml')
    x = b4.decode('utf-8', 'replace')
    niveaux = re.findall(r'<TileMatrix>\s*<ows:Identifier>(\d+)</ows:Identifier>', x)
    formats = re.findall(r'<Format>([^<]+)</Format>', x)
    gabarits = re.findall(r'template="([^"]+)"', x)
    print('CAPACITES', p, s4, len(b4), 'niveaux', (niveaux[0], niveaux[-1]) if niveaux else '-', formats[:2], gabarits[:1])
