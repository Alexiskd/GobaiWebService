import re, time, urllib.request
UA = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140 Safari/537.36', 'Origin': 'https://www.gobaispace.com'}
def lire(url, delai=40):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=delai) as r: return r.status, dict(r.headers), r.read()
    except urllib.error.HTTPError as e: return e.code, dict(e.headers), b''
    except Exception as e: return 0, {}, str(e).encode()
for corps, produit, ext in (('Mercury', 'Mercury_MESSENGER_MDIS_Basemap_BDR_Mosaic_Global_166m', 'jpg'), ('Ceres', 'Ceres_Dawn_FC_DLR_global_59ppd_Feb2016', 'jpg')):
    base = f'https://trek.nasa.gov/tiles/{corps}/EQ/{produit}/1.0.0'
    s, h, b = lire(f'{base}/WMTSCapabilities.xml')
    x = b.decode('utf-8', 'replace'); niveaux = re.findall(r'<TileMatrix><ows:Identifier>(\d+)</ows:Identifier>', x)
    vus = []
    for z in range(0, 12):
        s2, h2, b2 = lire(f'{base}/default/default028mm/{z}/{2 ** z // 2}/{2 ** z // 3}.{ext}')
        vus.append((z, s2, len(b2)))
        if s2 != 200: break
    print('NIVEAUX', corps, produit, 'capacites', (niveaux[0], niveaux[-1]) if niveaux else '-', 'sondes', vus, 'CORS', h2.get('Access-Control-Allow-Origin'))
