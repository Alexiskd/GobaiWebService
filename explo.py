# Essai jetable : modèles de Phobos et Deimos de la NASA, texture réencodée en JPEG, indices sur 16 bits, repère de l'UAI posé sur le nœud.
import io, json, base64, struct, urllib.request
import numpy as np
from PIL import Image
MODELES = {   # adresse, rotation du modèle vers le repère de l'astre (x, y, z, w), nom
    'phobos': ('https://assets.science.nasa.gov/content/dam/science/psd/mars/resources/gltf_files/24878_Phobos_1_1000.glb', [0.5, 0.5, 0.5, 0.5]),
    'deimos': ('https://assets.science.nasa.gov/content/dam/science/psd/mars/resources/gltf_files/24879_Deimos_1_1000.glb', [0.7071067811865476, 0.0, 0.0, 0.7071067811865476]),
}
def tourner(q, p):
    x, y, z, w = q; u = np.array([x, y, z])
    return p + 2 * w * np.cross(u, p) + 2 * np.cross(u, np.cross(u, p))
for nom, (url, q) in MODELES.items():
    with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 Chrome/140'}), timeout=120) as r: b = r.read()
    n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20 + n]); binaire = b[20 + n + 8:]
    def acces(i, forme):
        a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]
        types = {5126: np.float32, 5125: np.uint32, 5123: np.uint16}
        debut = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        return np.frombuffer(binaire, types[a['componentType']], a['count'] * forme, debut).reshape(a['count'], forme) if forme > 1 else np.frombuffer(binaire, types[a['componentType']], a['count'], debut)
    p = g['meshes'][0]['primitives'][0]
    P = acces(p['attributes']['POSITION'], 3).astype(np.float32); N = acces(p['attributes']['NORMAL'], 3).astype(np.float32); T = acces(p['attributes']['TEXCOORD_0'], 2).astype(np.float32)
    I = acces(p['indices'], 1).astype(np.uint32)
    assert I.max() < 65536
    I16 = I.astype(np.uint16)
    vue = g['bufferViews'][g['images'][0]['bufferView']]
    image = Image.open(io.BytesIO(binaire[vue.get('byteOffset', 0):vue.get('byteOffset', 0) + vue['byteLength']])).convert('RGB')
    jpeg = io.BytesIO(); image.save(jpeg, 'JPEG', quality=85, optimize=True, progressive=False); jpeg = jpeg.getvalue()
    corps = tourner(q, P.astype(np.float64))
    print('REPERE', nom, 'etendues', np.round(corps.min(0), 2).tolist(), np.round(corps.max(0), 2).tolist(), 'rayon le plus grand', round(float(np.linalg.norm(corps, axis=1).max()), 3), 'texture', image.size, len(jpeg))
    morceaux = []
    def ajouter(donnees):
        while sum(len(m) for m in morceaux) % 4: morceaux.append(b'\0')
        debut = sum(len(m) for m in morceaux); morceaux.append(donnees); return debut
    vues, accesseurs = [], []
    for tableau, cible, type_, comp in ((P, 34962, 'VEC3', 5126), (N, 34962, 'VEC3', 5126), (T, 34962, 'VEC2', 5126), (I16, 34963, 'SCALAR', 5123)):
        donnees = tableau.tobytes(); debut = ajouter(donnees)
        vues.append({'buffer': 0, 'byteOffset': debut, 'byteLength': len(donnees), 'target': cible})
        acc = {'bufferView': len(vues) - 1, 'componentType': comp, 'count': int(tableau.shape[0]), 'type': type_}
        if type_ == 'VEC3' and len(accesseurs) == 0: acc['min'] = [float(x) for x in P.min(0)]; acc['max'] = [float(x) for x in P.max(0)]
        accesseurs.append(acc)
    debut = ajouter(jpeg); vues.append({'buffer': 0, 'byteOffset': debut, 'byteLength': len(jpeg)})
    binaire_neuf = b''.join(morceaux)
    while len(binaire_neuf) % 4: binaire_neuf += b'\0'
    gltf = {
        'asset': {'version': '2.0', 'copyright': 'NASA/JPL-Caltech', 'generator': 'GobaiWebService : modèle de la NASA, texture en JPEG, repère de l\'UAI'},
        'scene': 0, 'scenes': [{'nodes': [0]}],
        'nodes': [{'name': nom, 'mesh': 0, 'rotation': q}],
        'meshes': [{'name': nom, 'primitives': [{'attributes': {'POSITION': 0, 'NORMAL': 1, 'TEXCOORD_0': 2}, 'indices': 3, 'material': 0}]}],
        'materials': [{'name': nom, 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0, 'roughnessFactor': 1}}],
        'textures': [{'sampler': 0, 'source': 0}], 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}],
        'images': [{'bufferView': 4, 'mimeType': 'image/jpeg'}],
        'accessors': accesseurs, 'bufferViews': vues, 'buffers': [{'byteLength': len(binaire_neuf)}],
    }
    texte = json.dumps(gltf, separators=(',', ':'), ensure_ascii=False).encode('utf-8')
    while len(texte) % 4: texte += b' '
    sortie = b'glTF' + struct.pack('<II', 2, 12 + 8 + len(texte) + 8 + len(binaire_neuf)) + struct.pack('<I', len(texte)) + b'JSON' + texte + struct.pack('<I', len(binaire_neuf)) + b'BIN\0' + binaire_neuf
    print('GLB', nom, len(b), '->', len(sortie))
    print(f'=====DEBUT-FICHIER {nom}.glb=====')
    d = base64.b64encode(sortie).decode()
    for i in range(0, len(d), 120): print(d[i:i + 120])
    print('=====FIN-FICHIER=====')
