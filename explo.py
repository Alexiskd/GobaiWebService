import io, re, time, urllib.request, base64
from PIL import Image
UA = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140 Safari/537.36', 'Origin': 'https://www.gobaispace.com'}
def lire(url, delai=40):
    t = time.time()
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=delai) as r: return r.status, dict(r.headers), r.read(), time.time() - t
    except urllib.error.HTTPError as e: return e.code, dict(e.headers), e.read()[:300], time.time() - t
    except Exception as e: return 0, {}, str(e).encode(), time.time() - t
def montrer(nom, image, largeur=512):
    im = image.convert('RGB'); im = im.resize((largeur, int(im.size[1] * largeur / im.size[0])))
    t = io.BytesIO(); im.save(t, 'WEBP', quality=80); c = base64.b64encode(t.getvalue()).decode()
    print(f'=====DEBUT-IMAGE {nom}====='); [print(c[i:i + 4000]) for i in range(0, len(c), 4000)]; print('=====FIN-IMAGE')
for corps, produit, ext in (('Ceres', 'Ceres_Dawn_FC_DLR_global_59ppd_Feb2016', 'jpg'), ('Ceres', 'Ceres_Dawn_FC_DLR_global_59ppd_Feb2016', 'png'), ('Ceres', 'Ceres_Dawn_FC_HAMO_ClrShade_DLR_Global_60ppd_Oct2016', 'jpg'), ('Venus', 'Venus_Magellan_Topography_Global_4641m_gapfilled_v02', 'png'), ('Venus', 'Venus_Magellan_MicrowaveEmissivity_Global_4641m', 'png'), ('Mercury', 'Mercury_MESSENGER_MDIS_Basemap_EnhancedColor_Mosaic_Global_665m', 'jpg'), ('Mars', 'Mars_Viking_MDIM21_ClrMosaic_global_232m', 'jpg'), ('Moon', 'LRO_WAC_Mosaic_Global_303ppd_v02', 'jpg')):
    base = f'https://trek.nasa.gov/tiles/{corps}/EQ/{produit}/1.0.0'
    s, h, b, d = lire(f'{base}/WMTSCapabilities.xml', 30)
    x = b.decode('utf-8', 'replace'); niveaux = re.findall(r'<TileMatrix><ows:Identifier>(\d+)</ows:Identifier>', x); formats = re.findall(r'<Format>([^<]+)</Format>', x)
    print('WMTS', corps, produit, ext, s, (niveaux[0], niveaux[-1]) if niveaux else '-', formats[:1])
    if s != 200: continue
    w = Image.new('RGB', (1024, 512))
    ok = True
    for (z, y0, x0) in ((1, 0, 0), (1, 0, 1), (1, 0, 2), (1, 0, 3), (1, 1, 0), (1, 1, 1), (1, 1, 2), (1, 1, 3)):
        s2, h2, b2, d2 = lire(f'{base}/default/default028mm/{z}/{y0}/{x0}.{ext}', 30)
        try: w.paste(Image.open(io.BytesIO(b2)).convert('RGB'), (x0 * 256, y0 * 256))
        except Exception: ok = False
    if ok: montrer(f'{corps}-{produit}', w, 1024)
