# Essai jetable : cartes des satellites chez NASA Trek, éléments de rotation de l'UAI (PCK de NAIF), modèles de Phobos et Deimos.
import io, re, json, base64, struct, urllib.request, concurrent.futures as cf
import numpy as np
from PIL import Image
UA = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140 Safari/537.36', 'Origin': 'https://www.gobaispace.com'}
def lire(url, delai=90):
    for essai in range(3):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=delai) as r: return r.status, r.read()
        except urllib.error.HTTPError as e: return e.code, b''
        except Exception: pass
    return 0, b''
def montrer(nom, image, qualite=70):
    sortie = io.BytesIO(); image.convert('RGB').save(sortie, 'WEBP', quality=qualite, method=6)
    print(f'=====DEBUT-IMAGE {nom} octets={len(sortie.getvalue())}=====')
    d = base64.b64encode(sortie.getvalue()).decode()
    for i in range(0, len(d), 120): print(d[i:i + 120])
    print('=====FIN-IMAGE=====')
# 1. Éléments de rotation : le PCK texte de NAIF (rapport de l'UAI de 2015)
s, pck = lire('https://naif.jpl.nasa.gov/pub/naif/generic_kernels/pck/pck00011.tpc')
print('PCK', s, len(pck))
texte = pck.decode('latin-1')
for corps in ('401', '402', '499', '501', '502', '503', '504', '599', '601', '602', '603', '604', '605', '606', '608', '699'):
    for ligne in re.findall(rf'BODY{corps}_[A-Z_]+\s*=\s*\([^)]*\)', texte, re.S):
        print('PCK', re.sub(r'\s+', ' ', ligne))
# 2. Mosaïques de Trek candidates
CANDIDATS = {
    'Io': ['Io_GalileoSSI-Voyager_Global_Mosaic_ClrMerge_1km', 'Io_GalileoSSI_Voyager_Global_Mosaic_1km', 'Io_Voyager_GalileoSSI_Global_Mosaic_1km', 'Io_SSI_VGR_Mosaic_Global_1km'],
    'Europa': ['Europa_Voyager_GalileoSSI_global_mosaic_500m', 'Europa_Voyager_GalileoSSI_Global_Mosaic_500m', 'Voyager_GalileoSSI_global_mosaic_500m'],
    'Ganymede': ['Ganymede_Voyager_GalileoSSI_Global_ClrMosaic_1435m', 'Ganymede_Voyager_GalileoSSI_global_mosaic_1km', 'Ganymede_Voyager_GalileoSSI_Global_Mosaic_1km'],
    'Callisto': ['Callisto_Voyager_GalileoSSI_global_mosaic_1km', 'Callisto_Voyager_GalileoSSI_Global_Mosaic_1km'],
    'Mimas': ['Mimas_Cassini_ISS_Global_Mosaic_250m', 'Mimas_ISS_Global_Mosaic_250m'],
    'Enceladus': ['Enceladus_Cassini_ISS_Global_Mosaic_100m_HPF', 'Cassini_ISS_Global_Mosaic_100m_HPF'],
    'Tethys': ['Tethys_Cassini_ISS_Global_Mosaic_250m', 'Tethys_ISS_Global_Mosaic_250m'],
    'Dione': ['Dione_Cassini_ISS_Global_Mosaic_154m', 'Dione_Cassini_ISS_Global_Mosaic_250m'],
    'Rhea': ['Rhea_Cassini_ISS_Global_Mosaic_417m', 'Rhea_Cassini_ISS_Global_Mosaic_250m'],
    'Titan': ['Titan_ISS_P19658_Mosaic_Global_4km', 'ISS_P19658_Mosaic_Global_4km', 'Titan_HiSAR_Global_Mosaic_351m'],
    'Iapetus': ['Iapetus_Cassini_ISS_Global_Mosaic_783m', 'Iapetus_Cassini_ISS_Global_Mosaic_800m'],
}
for portail in ('icymoons', 'titan', 'europa', 'ganymede', 'io', 'callisto', 'enceladus', 'mimas', 'tethys', 'dione', 'rhea', 'iapetus', 'phobos', 'deimos', 'saturn', 'jupiter'):
    s, b = lire(f'https://trek.nasa.gov/{portail}/TrekServices/ws/index/eq/searchItems?start=0&rows=300')
    noms = sorted(set(re.findall(r'"productLabel"\s*:\s*"([^"]+)"', b.decode('utf-8', 'replace')))) if s == 200 else []
    print('INDEX', portail, s, len(b), noms[:60])
retenus = {}
for corps, produits in CANDIDATS.items():
    for produit in produits:
        s, b = lire(f'https://trek.nasa.gov/tiles/{corps}/EQ/{produit}/1.0.0/WMTSCapabilities.xml')
        if s != 200: print('CAPACITES', corps, produit, s); continue
        t = b.decode('utf-8', 'replace')
        niveaux = re.findall(r'<ows:Identifier>(\d+)</ows:Identifier>', t)
        formats = sorted(set(re.findall(r'<Format>([^<]+)</Format>', t)))
        print('CAPACITES', corps, produit, s, 'niveaux', niveaux[:1], niveaux[-1:], formats, re.findall(r'<ows:Title>([^<]+)</ows:Title>', t)[:2])
        retenus.setdefault(corps, (produit, 'png' if 'image/png' in formats else 'jpg', int(niveaux[-1]) if niveaux else 0))
# niveaux réellement servis et aperçu au niveau 2
for corps, (produit, ext, dernier) in retenus.items():
    base = f'https://trek.nasa.gov/tiles/{corps}/EQ/{produit}/1.0.0/default/default028mm'
    servis = []
    for z in range(0, 12):
        s, b = lire(f'{base}/{z}/0/0.{ext}')
        servis.append((z, s, len(b)))
        if s != 200 and z > 2: break
    print('NIVEAUX', corps, produit, servis)
    toile = Image.new('RGBA', (2048, 1024))
    cles = [(x, y) for y in range(4) for x in range(8)]
    def une(c):
        x, y = c; s, b = lire(f'{base}/2/{y}/{x}.{ext}'); return c, s, b
    with cf.ThreadPoolExecutor(8) as ex:
        for (x, y), s, b in ex.map(une, cles):
            if s == 200: toile.paste(Image.open(io.BytesIO(b)).convert('RGBA'), (x * 256, y * 256))
    a = np.asarray(toile)
    print('APERCU', corps, 'vides', round(float((a[..., 3] == 0).mean()), 4), 'clarte', round(float(a[..., :3].mean() / 255), 3))
    montrer(f'{corps.lower()}.webp', toile.resize((1024, 512)))
# 3. Modèles de Phobos et Deimos
for nom, url in (('phobos', 'https://assets.science.nasa.gov/content/dam/science/psd/mars/resources/gltf_files/24878_Phobos_1_1000.glb'), ('deimos', 'https://assets.science.nasa.gov/content/dam/science/psd/mars/resources/gltf_files/24879_Deimos_1_1000.glb')):
    s, b = lire(url)
    print('MODELE', nom, s, len(b))
    if s != 200 or b[:4] != b'glTF': continue
    longueur = struct.unpack('<I', b[12:16])[0]
    gltf = json.loads(b[20:20 + longueur])
    print('GLTF', nom, 'asset', gltf.get('asset'), 'scenes', len(gltf.get('scenes', [])), 'noeuds', len(gltf.get('nodes', [])), 'maillages', len(gltf.get('meshes', [])), 'materiaux', len(gltf.get('materials', [])), 'textures', len(gltf.get('textures', [])), 'images', [(i.get('mimeType'), i.get('bufferView')) for i in gltf.get('images', [])], 'extensions', gltf.get('extensionsUsed'))
    for n in gltf.get('nodes', []): print('NOEUD', nom, {k: n[k] for k in n if k in ('name', 'mesh', 'children', 'matrix', 'rotation', 'scale', 'translation')})
    for m in gltf.get('meshes', []):
        for p in m['primitives']:
            pos = gltf['accessors'][p['attributes']['POSITION']]
            print('PRIMITIVE', nom, m.get('name'), 'attributs', list(p['attributes']), 'sommets', pos['count'], 'min', pos.get('min'), 'max', pos.get('max'), 'indices', gltf['accessors'][p['indices']]['count'] if 'indices' in p else None, 'materiau', p.get('material'))
    for mat in gltf.get('materials', []): print('MATERIAU', nom, json.dumps(mat)[:300])
    for v in gltf.get('bufferViews', [])[:2]: print('VUE', nom, v)
    for i, image in enumerate(gltf.get('images', [])):
        vue = gltf['bufferViews'][image['bufferView']]
        debut = 20 + longueur + 8 + vue.get('byteOffset', 0)
        im = Image.open(io.BytesIO(b[debut:debut + vue['byteLength']]))
        print('IMAGE', nom, i, im.size, im.mode)
        montrer(f'{nom}-texture-{i}.webp', im.convert('RGB').resize((min(im.size[0], 1024), int(min(im.size[0], 1024) * im.size[1] / im.size[0]))))
