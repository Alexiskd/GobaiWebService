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
CANDIDATS = {
  'Moon': ['LRO_WAC_Mosaic_Global_303ppd_v02', 'Kaguya_TCortho_Mosaic_Global_4096ppd', 'Lunar_LRO_LOLA_ClrShade_Global_128ppd', 'LRO_LOLA_Shade_Global_256ppd_v06'],
  'Mars': ['Mars_Viking_MDIM21_ClrMosaic_global_232m', 'Mars_MGS_MOLA_ClrShade_merge_global_463m'],
  'Mercury': ['Mercury_MESSENGER_MDIS_Basemap_EnhancedColor_Mosaic_Global_665m', 'Mercury_BepiColombo_SYMBIOS_Global_Mosaic_1km', 'Mercury_MESSENGER_MDIS_Basemap_BDR_Mosaic_Global_166m'],
  'Venus': ['Venus_Magellan_C3_MDIR_Colorized_Global_Mosaic_2025m', 'Venus_Magellan_Global_Mosaic_4641m', 'Venus_Magellan_Global_Mosaic_750m'],
  'Ceres': ['Ceres_Dawn_FC_HAMO_ClrShade_DLR_Global_60ppd_Oct2016', 'Ceres_Dawn_FC_HAMO_Mosaic_Global_140m', 'Ceres_Dawn_FC_LAMO_Mosaic_Global_35m', 'Ceres_Dawn_FC_HAMO_Mosaic_Global_32ppd'],
  'Io': ['Io_Voyager_GalileoSSI_Global_Mosaic_1km', 'Io_GalileoSSI_Voyager_Global_Mosaic_1km'],
  'Europa': ['Europa_Voyager_GalileoSSI_Global_Mosaic_500m'],
  'Ganymede': ['Ganymede_Voyager_GalileoSSI_Global_ClrMosaic_1435m', 'Ganymede_Voyager_GalileoSSI_Global_Mosaic_1km'],
  'Callisto': ['Callisto_Voyager_GalileoSSI_Global_Mosaic_1km'],
  'Titan': ['Titan_ISS_P19658_Mosaic_Global_4km', 'Titan_HiSAR_Global_Mosaic_351m'],
  'Enceladus': ['Enceladus_Cassini_ISS_Global_Mosaic_100m_HPF'],
  'Mimas': ['Mimas_Cassini_ISS_Global_Mosaic_250m'],
  'Tethys': ['Tethys_Cassini_ISS_Global_Mosaic_250m'],
  'Dione': ['Dione_Cassini_ISS_Global_Mosaic_154m', 'Dione_Cassini_ISS_Global_Mosaic_250m'],
  'Rhea': ['Rhea_Cassini_ISS_Global_Mosaic_417m', 'Rhea_Cassini_ISS_Global_Mosaic_250m'],
  'Iapetus': ['Iapetus_Cassini_ISS_Global_Mosaic_783m', 'Iapetus_Cassini_ISS_Global_Mosaic_800m'],
}
for corps, produits in CANDIDATS.items():
    for produit in produits:
        base = f'https://trek.nasa.gov/tiles/{corps}/EQ/{produit}/1.0.0'
        s, h, b, d = lire(f'{base}/WMTSCapabilities.xml', 40)
        x = b.decode('utf-8', 'replace')
        if s != 200:
            print('CAP', corps, produit, s, f'{d:.1f}s', x[:120].replace('\n', ' ')); continue
        jeux = re.findall(r'<TileMatrixSet>\s*<ows:Identifier>([^<]+)</ows:Identifier>(.*?)</TileMatrixSet>', x, re.S)
        gabarit = re.findall(r'template="([^"]+)"', x)
        formats = re.findall(r'<Format>([^<]+)</Format>', x)
        crs = re.findall(r'<ows:SupportedCRS>([^<]+)</ows:SupportedCRS>', x)
        bbox = re.findall(r'<ows:(?:WGS84)?BoundingBox[^>]*>\s*<ows:LowerCorner>([^<]+)</ows:LowerCorner>\s*<ows:UpperCorner>([^<]+)</ows:UpperCorner>', x)
        print('CAP', corps, produit, s, f'{d:.1f}s', 'formats', formats[:3], 'gabarit', gabarit[:1], 'crs', crs[:2], 'bbox', bbox[:2])
        for nom, corps_jeu in jeux:
            niveaux = re.findall(r'<TileMatrix>\s*<ows:Identifier>([^<]+)</ows:Identifier>.*?<MatrixWidth>(\d+)</MatrixWidth>\s*<MatrixHeight>(\d+)</MatrixHeight>', corps_jeu, re.S)
            tailles = re.findall(r'<TileWidth>(\d+)</TileWidth>', corps_jeu)
            print('   JEU', nom, 'niveaux', len(niveaux), niveaux[:2], niveaux[-1:] , 'tuile', tailles[:1])
        ext = 'png' if any('png' in f for f in formats) else 'jpg'
        tuile = f'{base}/default/default028mm/0/0/0.{ext}'
        s2, h2, b2, d2 = lire(tuile, 40)
        try:
            im = Image.open(io.BytesIO(b2)); info = (im.size, im.mode)
        except Exception as e:
            im = None; info = str(e)[:60]
        print('   TUILE', s2, f'{d2:.1f}s', h2.get('Content-Type'), 'CORS', h2.get('Access-Control-Allow-Origin'), 'cache', h2.get('Cache-Control'), len(b2), info)
        if im is not None:
            s3, h3, b3, d3 = lire(f'{base}/default/default028mm/0/0/1.{ext}', 40)
            try:
                im2 = Image.open(io.BytesIO(b3)); w = Image.new('RGB', (im.size[0] * 2, im.size[1])); w.paste(im.convert('RGB'), (0, 0)); w.paste(im2.convert('RGB'), (im.size[0], 0)); montrer(f'{corps}-{produit}', w, 512)
            except Exception as e:
                print('   TUILE2', s3, str(e)[:60])
