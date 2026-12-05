# Essai jetable : angles de précession de l'UAI, cartes des petits satellites de Saturne, orientation des modèles de Phobos et Deimos.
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
# 1. Angles des termes périodiques des systèmes de Mars, Jupiter et Saturne
s, pck = lire('https://naif.jpl.nasa.gov/pub/naif/generic_kernels/pck/pck00011.tpc')
texte = pck.decode('latin-1')
for cle in ('BODY4_NUT_PREC_ANGLES', 'BODY5_NUT_PREC_ANGLES', 'BODY6_NUT_PREC_ANGLES', 'BODY4_MAX_PHASE_DEGREE', 'BODY5_MAX_PHASE_DEGREE', 'BODY6_MAX_PHASE_DEGREE'):
    for m in re.findall(rf'{cle}\s*=\s*\(?[^)=]*\)?', texte, re.S): print('ANGLES', re.sub(r'\s+', ' ', m)[:900])
# 2. Petits satellites de Saturne : autres noms chez Trek, puis USGS
CORPS = ['Mimas', 'Tethys', 'Dione', 'Rhea', 'Iapetus']
for portail in ('titan', 'enceladus'):
    s, b = lire(f'https://trek.nasa.gov/{portail}/TrekServices/ws/index/eq/searchItems?start=0&rows=300')
    t = b.decode('utf-8', 'replace')
    print('INDEX', portail, sorted(set(x for x in re.findall(r'"productLabel"\s*:\s*"([^"]+)"', t) if re.search(r'Mosaic|Global|Basemap|Clr|ppd|Map', x)))[:80])
    print('AUTRES', portail, sorted(set(x for x in re.findall(r'"productLabel"\s*:\s*"([^"]+)"', t) if re.search('|'.join(CORPS), x))))
taches = []
for corps in CORPS:
    for motif in ('{c}_Cassini_ISS_Global_Mosaic_{r}', '{c}_ISS_Global_Mosaic_{r}', '{c}_Cassini_Global_Mosaic_{r}', '{c}_Cassini_ISS_Mosaic_Global_{r}', '{c}_Cassini_ISS_Global_Mosaic_{r}_v2', '{c}_Cassini_Voyager_Global_Mosaic_{r}'):
        for r in ('100m', '150m', '154m', '200m', '250m', '280m', '300m', '400m', '417m', '450m', '500m', '783m', '800m', '1km'):
            taches.append((corps, motif.format(c=corps, r=r)))
def essai(t):
    corps, produit = t; s, b = lire(f'https://trek.nasa.gov/tiles/{corps}/EQ/{produit}/1.0.0/WMTSCapabilities.xml', 30); return corps, produit, s
with cf.ThreadPoolExecutor(12) as ex:
    for corps, produit, s in ex.map(essai, taches):
        if s == 200: print('TREK', corps, produit, s)
print('TREK essais', len(taches))
for corps in CORPS:
    carte = f'/maps/saturn/{corps.lower()}_simp_cyl.map'
    s, b = lire(f'https://planetarymaps.usgs.gov/cgi-bin/mapserv?map={carte}&SERVICE=WMS&VERSION=1.1.1&REQUEST=GetCapabilities')
    t = b.decode('utf-8', 'replace')
    couches = re.findall(r'<Layer[^>]*>\s*<Name>([^<]+)</Name>\s*<Title>([^<]*)</Title>', t)
    print('USGS', corps, s, len(b), couches[:12])
    for nom, titre in couches[:3]:
        s2, b2 = lire(f'https://planetarymaps.usgs.gov/cgi-bin/mapserv?map={carte}&SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS={nom}&STYLES=&SRS=EPSG:4326&BBOX=-180,-90,180,90&WIDTH=1024&HEIGHT=512&FORMAT=image/png')
        if s2 == 200 and b2[:4] == b'\x89PNG':
            im = Image.open(io.BytesIO(b2)); a = np.asarray(im.convert('RGBA'))
            print('USGS-CARTE', corps, nom, titre, im.size, im.mode, 'clarte', round(float(a[..., :3].mean() / 255), 3), 'noirs', round(float((a[..., :3].max(axis=2) < 4).mean()), 3))
            montrer(f'usgs-{corps.lower()}-{nom}.webp', im)
        else: print('USGS-CARTE', corps, nom, s2, b2[:80])
# 4. Orientation des modèles de Phobos et Deimos
def glb(url):
    s, b = lire(url)
    n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n]); binaire = b[20 + n + 8:]
    def acces(i):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]
        types = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}; nb = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]
        debut = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        return np.frombuffer(binaire, types[a['componentType']], a['count'] * nb, debut).reshape(a['count'], nb) if nb > 1 else np.frombuffer(binaire, types[a['componentType']], a['count'], debut)
    p = g['meshes'][0]['primitives'][0]
    return acces(p['attributes']['POSITION']).astype(np.float64), acces(p['attributes']['TEXCOORD_0']).astype(np.float64), acces(p['indices'])
for nom, url, rayons in (('phobos', 'https://assets.science.nasa.gov/content/dam/science/psd/mars/resources/gltf_files/24878_Phobos_1_1000.glb', (13.0, 11.4, 9.1)), ('deimos', 'https://assets.science.nasa.gov/content/dam/science/psd/mars/resources/gltf_files/24879_Deimos_1_1000.glb', (7.8, 6.0, 5.1))):
    P, UV, I = glb(url)
    tri = I.reshape(-1, 3)
    a, b_, c = P[tri[:, 0]], P[tri[:, 1]], P[tri[:, 2]]
    aire = np.linalg.norm(np.cross(b_ - a, c - a), axis=1) / 2; centre = (a + b_ + c) / 3
    m = (centre * aire[:, None]).sum(0) / aire.sum()
    print('CENTRE', nom, np.round(m, 3), 'aire', round(float(aire.sum()), 1))
    Q = centre - m
    cov = (Q.T * aire) @ Q / aire.sum()
    val, vec = np.linalg.eigh(cov)
    ordre = np.argsort(val)[::-1]; val, vec = val[ordre], vec[:, ordre]
    if np.linalg.det(vec) < 0: vec[:, 2] *= -1
    print('AXES', nom, 'valeurs', np.round(val, 3), 'vecteurs (colonnes : long, moyen, court)', np.round(vec, 3).tolist())
    X = (P - m) @ vec   # repère principal : x le long, z le court
    print('ETENDUES', nom, np.round(X.min(0), 2).tolist(), np.round(X.max(0), 2).tolist())
    u, v = UV[:, 0], UV[:, 1]
    print('UV', nom, 'u', round(float(u.min()), 3), round(float(u.max()), 3), 'v', round(float(v.min()), 3), round(float(v.max()), 3))
    hist = np.histogram(v, bins=20, range=(0, 1))[0]; print('V-HIST', nom, hist.tolist())
    bande = v > 0.45
    for signe_z in (1, -1):
        Xs = X.copy(); Xs[:, 2] *= signe_z; Xs[:, 1] *= signe_z   # rotation propre de 180° autour de x si signe -1
        phi = np.degrees(np.arctan2(Xs[bande, 1], Xs[bande, 0])); lat = np.degrees(np.arctan2(Xs[bande, 2], np.hypot(Xs[bande, 0], Xs[bande, 1])))
        corr_v = np.corrcoef(v[bande], lat)[0, 1]
        meilleurs = []
        for pente in (360, -360):
            for decal in np.arange(0, 360, 2):
                ecart = (u[bande] * pente + decal - phi + 180) % 360 - 180
                meilleurs.append((float(np.sqrt((ecart ** 2).mean())), pente, float(decal)))
        meilleurs.sort()
        print('BANDE', nom, 'signe_z', signe_z, 'corr(v, lat)', round(float(corr_v), 3), 'meilleur', [(round(e, 1), p, d) for e, p, d in meilleurs[:3]])
    # creux : écart au rayon de l'ellipsoïde, moyenné sur une calotte de 25°
    r = np.linalg.norm(X, axis=1); d = X / r[:, None]
    ax = np.array(rayons)
    r_ell = 1 / np.sqrt(((d / ax) ** 2).sum(1))
    res = r - r_ell
    meilleur = None
    for k in range(0, len(d), 37):
        voisins = d @ d[k] > np.cos(np.radians(25))
        moy = res[voisins].mean()
        if meilleur is None or moy < meilleur[0]: meilleur = (moy, k)
    k = meilleur[1]; dk = d[k]
    print('CREUX', nom, 'ecart moyen', round(float(meilleur[0]), 2), 'km', 'direction (repère principal)', np.round(dk, 3).tolist(), 'lon', round(float(np.degrees(np.arctan2(dk[1], dk[0]))), 1), 'lat', round(float(np.degrees(np.arcsin(dk[2]))), 1), 'uv', np.round(UV[k], 3).tolist())
