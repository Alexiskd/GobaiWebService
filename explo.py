import io, re, time, urllib.request, base64
from PIL import Image
UA = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140 Safari/537.36', 'Origin': 'https://www.gobaispace.com'}
def lire(url, delai=60):
    t = time.time()
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=delai) as r: return r.status, dict(r.headers), r.read(), time.time() - t
    except urllib.error.HTTPError as e: return e.code, dict(e.headers), e.read()[:300], time.time() - t
    except Exception as e: return 0, {}, str(e).encode(), time.time() - t
def montrer(nom, image, largeur=512):
    im = image.convert('RGB'); im = im.resize((largeur, int(im.size[1] * largeur / im.size[0])))
    t = io.BytesIO(); im.save(t, 'WEBP', quality=80); c = base64.b64encode(t.getvalue()).decode()
    print(f'=====DEBUT-IMAGE {nom}====='); [print(c[i:i + 4000]) for i in range(0, len(c), 4000)]; print('=====FIN-IMAGE')
# 1. pages de l'API Trek : noms des produits EQ de chaque astre
for corps in ('moon', 'mars', 'mercury', 'venus', 'io', 'europa', 'ganymede', 'callisto', 'titan', 'enceladus', 'mimas', 'tethys', 'dione', 'rhea', 'iapetus', 'phobos', 'deimos', 'ceres', 'vesta'):
    s, h, b, d = lire(f'https://trek.nasa.gov/tiles/apidoc/trekAPI.html?body={corps}', 30)
    texte = b.decode('utf-8', 'replace')
    produits = sorted(set(re.findall(r'tiles/([A-Za-z]+)/EQ/([A-Za-z0-9_\-\.]+)', texte)))
    print('API', corps, s, len(b), produits[:40])
