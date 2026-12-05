import re, json, base64, io, urllib.request
from PIL import Image
UA = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140 Safari/537.36', 'Origin': 'https://www.gobaispace.com'}
def lire(url, delai=60):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=delai) as r: return r.status, dict(r.headers), r.read()
    except urllib.error.HTTPError as e: return e.code, dict(e.headers), b''
    except Exception as e: return 0, {}, str(e).encode()
s, h, b = lire('https://trek.nasa.gov/venus/TrekServices/ws/index/eq/searchItems?start=0&rows=300')
donnees = json.loads(b)
docs = donnees.get('response', {}).get('docs', [])
for d in docs:
    if 'Venus_Magellan' in json.dumps(d) and ('Mosaic' in json.dumps(d) or 'mosaic' in json.dumps(d) or 'Fresnel' in json.dumps(d)):
        print('FICHE', json.dumps({k: d.get(k) for k in ('title', 'productLabel', 'layerId', 'layerservice', 'resolution', 'description', 'thumbnailUrl', 'endPoint', 'bbox')}, ensure_ascii=False)[:900])
produits = ['Venus_Magellan_C3-MDIR_Global_Mosaic_2025m', 'Venus_Magellan_C3-MDIR_Colorized_Global_Mosaic_4641m', 'Venus_Magellan_LeftLook_mosaic_global_75m', 'Venus_Magellan_RightLook_mosaic_global_75m', 'Venus_Magellan_FresnelReflectivity_Global_4641m']
for p in produits:
    base = f'https://trek.nasa.gov/tiles/Venus/EQ/{p}/1.0.0/default/default028mm'
    s4, h4, x = lire(f'https://trek.nasa.gov/tiles/Venus/EQ/{p}/1.0.0/WMTSCapabilities.xml')
    texte = x.decode('utf-8', 'replace')
    print('MATRICES', p, re.findall(r'<ows:Identifier>([^<]+)</ows:Identifier>', texte)[:40])
    vus = []
    for z in range(0, 13):
        s2, h2, b2 = lire(f'{base}/{z}/{2 ** z // 2}/{(2 ** (z + 1)) // 3}.png')
        vus.append((z, s2, len(b2)))
        if s2 != 200: break
    print('NIVEAUX', p, vus)
    toile = Image.new('RGBA', (1024, 512))
    for y in range(2):
        for x in range(4):
            s3, h3, b3 = lire(f'{base}/1/{y}/{x}.png')
            if s3 == 200: toile.paste(Image.open(io.BytesIO(b3)).convert('RGBA'), (x * 256, y * 256))
    sortie = io.BytesIO(); toile.convert('RGB').save(sortie, 'JPEG', quality=70)
    print(f'=====DEBUT-IMAGE {p}.jpg=====')
    donnee = base64.b64encode(sortie.getvalue()).decode()
    for i in range(0, len(donnee), 120): print(donnee[i:i + 120])
    print('=====FIN-IMAGE=====')
