import io, re, time, urllib.request, urllib.parse, base64
import numpy as np
from PIL import Image
Image.MAX_IMAGE_PIXELS = None
UA = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140 Safari/537.36'}
def lire(url, delai=120):
    t = time.time()
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=delai) as r: return r.status, dict(r.headers), r.read(), time.time() - t, r.geturl()
    except urllib.error.HTTPError as e: return e.code, dict(e.headers), e.read()[:300], time.time() - t, url
    except Exception as e: return 0, {}, str(e).encode(), time.time() - t, url
def montrer(nom, image, largeur=1024):
    im = image.convert('RGB'); im = im.resize((largeur, int(im.size[1] * largeur / im.size[0])))
    t = io.BytesIO(); im.save(t, 'WEBP', quality=80); c = base64.b64encode(t.getvalue()).decode()
    print(f'=====DEBUT-IMAGE {nom}====='); [print(c[i:i + 4000]) for i in range(0, len(c), 4000)]; print('=====FIN-IMAGE')
def fichier(nom, octets):
    c = base64.b64encode(octets).decode()
    print(f'=====DEBUT-FICHIER {nom}====='); [print(c[i:i + 4000]) for i in range(0, len(c), 4000)]; print('=====FIN-FICHIER')
PAGE = 'https://www.shadedrelief.com/natural3/pages/clouds.html'
s, h, b, d, fin = lire(PAGE)
html = b.decode('latin-1')
liens = re.findall(r'href\s*=\s*"([^"]+)"', html, re.I)
print('page', s, len(b), 'liens', liens)
for u in ('https://www.shadedrelief.com/natural3/index.html', 'https://www.shadedrelief.com/natural3/pages/use.html', 'https://earthobservatory.nasa.gov/features/NightLights', 'https://www.earthdata.nasa.gov/data/tools/gibs', 'https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api', 'https://nasa-gibs.github.io/gibs-api-docs/'):
    s2, h2, b2, d2, fin2 = lire(u, 30)
    texte = re.sub(r'<[^>]+>', ' ', b2.decode('utf-8', 'replace')); texte = re.sub(r'\s+', ' ', texte)
    print('URL', u, s2, '->', fin2, '|', texte[:200] if s2 != 200 else '', '| domaine public' if re.search('public domain', texte, re.I) else '', '|', [m for m in re.findall(r'[^.]{0,160}(?:public domain|terms of use|Terms of Use)[^.]{0,160}', texte)][:3])
jpgs = [urllib.parse.urljoin(PAGE, l) for l in liens if l.lower().endswith(('.jpg', '.jpeg', '.zip', '.tif'))]
print('images', jpgs)
cible = next((l for l in jpgs if 'fair' in l.lower()), jpgs[0] if jpgs else None)
print('cible', cible)
s, h, b, d, fin = lire(cible, 300)
print('telechargement', s, f'{d:.1f}s', h.get('Content-Type'), len(b))
im = Image.open(io.BytesIO(b)); print('image', im.size, im.mode)
L = np.asarray(im.convert('L')).astype(np.float32)
print('luminance centiles', np.percentile(L, [1, 5, 10, 25, 50, 75, 90, 95, 99]).round(1))
rgb = np.asarray(im.convert('RGB')).astype(np.float32)
print('couleur moyenne', rgb.mean(axis=(0, 1)).round(1), 'ecart R-B', np.abs(rgb[..., 0] - rgb[..., 2]).mean().round(2))
montrer('ne3-original', im, 1024)
a = Image.fromarray(L.astype(np.uint8), 'L').resize((2048, 1024), Image.LANCZOS)
alpha = np.asarray(a)
print('alpha 2048 centiles', np.percentile(alpha, [1, 10, 50, 90, 99]), '>0', (alpha > 0).mean().round(3), '>128', (alpha > 128).mean().round(3))
rgba = np.zeros((1024, 2048, 4), np.uint8); rgba[..., :3] = 255; rgba[..., 3] = alpha
for q, aq in ((80, 100), (80, 90), (80, 70), (80, 50)):
    t = io.BytesIO(); Image.fromarray(rgba, 'RGBA').save(t, 'WEBP', quality=q, method=6, alpha_quality=aq, exact=False)
    o = t.getvalue(); back = np.asarray(Image.open(io.BytesIO(o)).convert('RGBA'))[..., 3].astype(int)
    print('webp', q, aq, len(o), 'ecart alpha moyen', np.abs(back - alpha).mean().round(3), 'max', np.abs(back - alpha).max())
    if aq == 90: fichier('nuages-aq90.webp', o)
    if aq == 70: fichier('nuages-aq70.webp', o)
fond = Image.new('RGBA', (2048, 1024), (10, 30, 70, 255)); fond.alpha_composite(Image.fromarray(rgba, 'RGBA')); montrer('ne3-sur-bleu', fond, 2048)
