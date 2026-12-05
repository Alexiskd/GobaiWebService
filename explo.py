# Essai jetable : CORS des tuiles de Trek et de l'USGS, repère des modèles de Phobos et Deimos par leurs calottes et leur bande.
import io, re, json, base64, struct, urllib.request
import numpy as np
from PIL import Image
def entetes(url):
    r = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 Chrome/140', 'Origin': 'https://www.gobaispace.com'})
    try:
        with urllib.request.urlopen(r, timeout=60) as rep: return rep.status, dict(rep.headers), len(rep.read())
    except urllib.error.HTTPError as e: return e.code, dict(e.headers), 0
for url in ('https://trek.nasa.gov/tiles/Moon/EQ/LRO_WAC_Mosaic_Global_303ppd_v02/1.0.0/default/default028mm/1/0/0.jpg',
            'https://trek.nasa.gov/tiles/Io/EQ/Io_GalileoSSI_Voyager_Global_Mosaic_1km/1.0.0/default/default028mm/1/0/0.png',
            'https://planetarymaps.usgs.gov/cgi-bin/mapserv?map=/maps/saturn/mimas_simp_cyl.map&SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=CASSINI_MIMAS_MOSAIC&STYLES=&SRS=EPSG:4326&BBOX=-180,-90,0,90&WIDTH=256&HEIGHT=256&FORMAT=image/png',
            'https://planetarymaps.usgs.gov/cgi-bin/mapserv?map=/maps/saturn/rhea_simp_cyl.map&SERVICE=WMS&VERSION=1.1.1&REQUEST=GetMap&LAYERS=CASSINI_VOYAGER&STYLES=&SRS=EPSG:4326&BBOX=-180,-90,0,90&WIDTH=256&HEIGHT=256&FORMAT=image/jpeg'):
    s, h, n = entetes(url)
    print('CORS', s, n, {k: v for k, v in h.items() if k.lower() in ('access-control-allow-origin', 'content-type', 'cache-control', 'server')}, url[:90])
def glb(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 Chrome/140'}), timeout=120) as r: b = r.read()
    n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n]); binaire = b[20 + n + 8:]
    def acces(i):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]
        types = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}; nb = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3}[a['type']]
        debut = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        x = np.frombuffer(binaire, types[a['componentType']], a['count'] * nb, debut)
        return x.reshape(a['count'], nb) if nb > 1 else x
    p = g['meshes'][0]['primitives'][0]
    return acces(p['attributes']['POSITION']).astype(np.float64), acces(p['attributes']['TEXCOORD_0']).astype(np.float64)
for nom, url in (('phobos', 'https://assets.science.nasa.gov/content/dam/science/psd/mars/resources/gltf_files/24878_Phobos_1_1000.glb'), ('deimos', 'https://assets.science.nasa.gov/content/dam/science/psd/mars/resources/gltf_files/24879_Deimos_1_1000.glb')):
    P, UV = glb(url)
    d = P / np.linalg.norm(P, axis=1)[:, None]
    u, v = UV[:, 0], UV[:, 1]
    gauche = (u < 0.5) & (v < 0.37); droite = (u >= 0.5) & (v < 0.37)
    c1 = d[gauche].mean(0); c2 = d[droite].mean(0)
    print('CALOTTES', nom, 'gauche', gauche.sum(), np.round(c1 / np.linalg.norm(c1), 3).tolist(), 'droite', droite.sum(), np.round(c2 / np.linalg.norm(c2), 3).tolist())
    bas = v[v > 0.4]; milieu = (bas.min() + bas.max()) / 2
    for cible in (0.0, 0.25, 0.5, 0.75):
        sel = (np.abs(u - cible) < 0.015) & (np.abs(v - milieu) < 0.12) & (v > 0.4) if cible > 0 else ((u < 0.03) | (u > 0.97)) & (np.abs(v - milieu) < 0.12) & (v > 0.4)
        m = d[sel].mean(0)
        print('BANDE', nom, 'u', cible, 'v milieu', round(float(milieu), 3), 'sommets', int(sel.sum()), 'direction', np.round(m / np.linalg.norm(m), 3).tolist())
    nord = c1 - c2; nord /= np.linalg.norm(nord)
    x = d[(np.abs(u - 0.5) < 0.015) & (np.abs(v - milieu) < 0.12) & (v > 0.4)].mean(0); x -= nord * (x @ nord); x /= np.linalg.norm(x)
    y = np.cross(nord, x)
    est = d[(np.abs(u - 0.75) < 0.015) & (np.abs(v - milieu) < 0.12) & (v > 0.4)].mean(0)
    print('REPERE', nom, 'x (u=0,5)', np.round(x, 3).tolist(), 'y', np.round(y, 3).tolist(), 'z (calotte gauche)', np.round(nord, 3).tolist(), 'u=0,75 sur y', round(float(est @ y / np.linalg.norm(est)), 3))
    R = np.array([x, y, nord])   # lignes : axes de l'astre dans le repère du modèle
    Q = P @ R.T
    print('ETENDUES', nom, 'dans le repère de l astre', np.round(Q.min(0), 2).tolist(), np.round(Q.max(0), 2).tolist())
