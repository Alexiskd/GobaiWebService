import io, json, re, struct, time, urllib.request, base64
from PIL import Image
UA = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140 Safari/537.36', 'Origin': 'https://www.gobaispace.com'}
def lire(url, delai=60):
    t = time.time()
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=delai) as r: return r.status, dict(r.headers), r.read(), time.time() - t
    except urllib.error.HTTPError as e: return e.code, dict(e.headers), e.read()[:400], time.time() - t
    except Exception as e: return 0, {}, str(e).encode(), time.time() - t
def montrer(nom, image, largeur=512, qualite=80):
    im = image.convert('RGB') if image.mode not in ('RGB',) else image
    if largeur: im = im.resize((largeur, int(im.size[1] * largeur / im.size[0])))
    t = io.BytesIO(); im.save(t, 'WEBP', quality=qualite); c = base64.b64encode(t.getvalue()).decode()
    print(f'=====DEBUT-IMAGE {nom}====='); [print(c[i:i + 4000]) for i in range(0, len(c), 4000)]; print('=====FIN-IMAGE')
# 1. mosaïques de la Lune
for produit, ext in (('Kaguya_TCortho_Mosaic_Global_4096ppd', 'png'), ('LRO_WAC_Mosaic_Global_303ppd_v02', 'jpg')):
    base = f'https://trek.nasa.gov/tiles/Moon/EQ/{produit}/1.0.0'
    s, h, b, d = lire(f'{base}/WMTSCapabilities.xml')
    x = b.decode('utf-8', 'replace'); niveaux = re.findall(r'<TileMatrix><ows:Identifier>(\d+)</ows:Identifier>', x); formats = re.findall(r'<Format>([^<]+)</Format>', x)
    print('WMTS', produit, s, (niveaux[0], niveaux[-1]) if niveaux else '-', formats[:2], 'CORS', h.get('Access-Control-Allow-Origin'))
    w = Image.new('RGBA', (1024, 512), (255, 0, 255, 255)); modes = set(); trous = []
    for y0 in range(2):
        for x0 in range(4):
            s2, h2, b2, d2 = lire(f'{base}/default/default028mm/1/{y0}/{x0}.{ext}')
            try:
                im = Image.open(io.BytesIO(b2)); modes.add(im.mode); im = im.convert('RGBA')
                px = list(im.getdata()); trous.append((x0, y0, sum(1 for p in px if p[3] < 128), sum(1 for p in px if p[3] >= 128 and max(p[:3]) <= 4)))
                w.paste(im, (x0 * 256, y0 * 256), im)
            except Exception as e: print('ERREUR tuile', produit, x0, y0, s2, b2[:100])
    print('NIVEAU1', produit, 'modes', modes, 'transparents/noirs', trous)
    montrer(f'lune-{produit}', w, 1024)
    if ext == 'png':   # pôle nord au niveau 3 : rangée 0
        w = Image.new('RGBA', (2048, 256), (255, 0, 255, 255))
        for x0 in range(0, 16, 2):
            s2, h2, b2, d2 = lire(f'{base}/default/default028mm/3/0/{x0}.{ext}')
            try: im = Image.open(io.BytesIO(b2)).convert('RGBA'); w.paste(im, (x0 // 2 * 256, 0), im)
            except Exception: pass
        montrer(f'pole-nord-{produit}', w, 2048)
        for z in (6, 8, 9, 10, 11):
            s2, h2, b2, d2 = lire(f'{base}/default/default028mm/{z}/{2 ** z // 2 - 3}/{2 ** z // 3}.{ext}')
            print('SONDE', produit, z, s2, len(b2))
# 2. couleurs du SVS
s, h, b, d = lire('https://svs.gsfc.nasa.gov/vis/a000000/a004700/a004720/lroc_color_2k.jpg', 120)
print('SVS', s, len(b), h.get('Content-Type'), h.get('Last-Modified'))
if s == 200:
    im = Image.open(io.BytesIO(b)); print('SVS image', im.size, im.mode)
    for q in (75, 85, 90):
        t = io.BytesIO(); im.convert('RGB').save(t, 'WEBP', quality=q, method=6); print('SVS webp', q, len(t.getvalue()))
    t = io.BytesIO(); im.convert('RGB').save(t, 'WEBP', quality=85, method=6); c = base64.b64encode(t.getvalue()).decode()
    print('=====DEBUT-FICHIER lune-couleurs.webp====='); [print(c[i:i + 4000]) for i in range(0, len(c), 4000)]; print('=====FIN-FICHIER')
    montrer('svs-apercu', im, 1024)
# 3. altitudes
def tiff(octets):
    o = '<' if octets[:2] == b'II' else '>'
    (ifd,) = struct.unpack(o + 'I', octets[4:8]); (n,) = struct.unpack(o + 'H', octets[ifd:ifd + 2])
    tags = {}
    for k in range(n):
        e = octets[ifd + 2 + 12 * k: ifd + 14 + 12 * k]; tag, typ, cnt = struct.unpack(o + 'HHI', e[:8])
        taille = {1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 11: 4, 12: 8, 16: 8}.get(typ, 1) * cnt
        brut = e[8:12] if taille <= 4 else octets[struct.unpack(o + 'I', e[8:12])[0]:][:taille]
        if typ == 3: v = struct.unpack(o + 'H' * cnt, brut[:2 * cnt])
        elif typ == 4: v = struct.unpack(o + 'I' * cnt, brut[:4 * cnt])
        elif typ == 2: v = brut[:cnt].decode('latin-1')
        elif typ == 12: v = struct.unpack(o + 'd' * cnt, brut[:8 * cnt])
        else: v = ('typ', typ, cnt)
        tags[tag] = v if not isinstance(v, tuple) or len(v) > 1 else v[0]
    return o, tags
for nom, url, srs in (
    ('lune-lola', 'https://trek.nasa.gov/moon/trekarcgis/rest/services/LRO_LOLA_DEM_Global_256ppd_v06/ImageServer', None),
    ('mars-mola-hrsc', 'https://trek.nasa.gov/mars/trekarcgis/rest/services/Mars_MOLA_blend200ppx_HRSC_DEM_clon0dd_200mpp_lzw/ImageServer', None),
    ('mercure-dem-a', 'https://trek.nasa.gov/mercury/arcgis/rest/services/mercury/Mercury_Messenger_USGS_DEM_Global_665m_v2/ImageServer', '19900'),
    ('mercure-dem-b', 'https://trek.nasa.gov/venus/trekarcgis/rest/services/mercury/Mercury_Messenger_USGS_DEM_Global_665m_v2/ImageServer', None),
):
    s, h, b, d = lire(url + '?f=json')
    try: j = json.loads(b); print('SERVEUR', nom, s, json.dumps({k: j.get(k) for k in ('pixelType', 'bandCount', 'extent', 'spatialReference', 'pixelSizeX', 'pixelSizeY', 'noDataValue', 'minValues', 'maxValues', 'capabilities', 'allowedMosaicMethods', 'maxImageHeight', 'maxImageWidth', 'singleFusedMapCache')})[:1400], 'CORS', h.get('Access-Control-Allow-Origin'))
    except Exception as e: print('SERVEUR', nom, s, b[:300]); continue
    params = {'bbox': '-90,0,0,90', 'size': '256,256', 'format': 'tiff', 'pixelType': 'F32', 'compression': 'None', 'interpolation': 'RSP_BilinearInterpolation', 'f': 'image'}
    if srs: params.update({'bboxSR': srs, 'imageSR': srs})
    s, h, b, d = lire(url + '/exportImage?' + urllib.parse.urlencode(params))
    print('EXPORT', nom, s, len(b), h.get('Content-Type'), f'{d:.2f} s')
    if s == 200 and b[:2] in (b'II', b'MM'):
        o, tags = tiff(b)
        print('TIFF', nom, o, {k: (v if not isinstance(v, (tuple, str)) or len(str(v)) < 120 else str(v)[:120]) for k, v in sorted(tags.items())})
        decal = tags.get(273); comptes = tags.get(279)
        if isinstance(decal, int): decal, comptes = (decal,), (comptes,)
        if decal:
            data = b''.join(b[a:a + c] for a, c in zip(decal, comptes)); vals = struct.unpack(o + 'f' * (len(data) // 4), data)
            finis = [v for v in vals if v == v and abs(v) < 1e30]
            print('ALTITUDES', nom, len(vals), 'finies', len(finis), 'min', min(finis) if finis else '-', 'max', max(finis) if finis else '-')
    t0 = time.time(); n = 0
    for k in range(4):
        params['bbox'] = f'{-180 + 45 * k},-45,{-135 + 45 * k},0'; s, h, b, d = lire(url + '/exportImage?' + urllib.parse.urlencode(params)); n += 1
    print('DEBIT', nom, f'{(time.time() - t0) / n:.2f} s par tuile', s)
s, h, b, d = lire('https://trek.nasa.gov/moon/trekarcgis/rest/services?f=json')
try: j = json.loads(b); print('LUNE-SERVICES', [x['name'] for x in j.get('services', []) if 'LOLA' in x['name'] or 'DEM' in x['name']][:40], j.get('folders'))
except Exception: print('LUNE-SERVICES', s, b[:200])
