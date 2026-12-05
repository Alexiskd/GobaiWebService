import io, re, time, json, urllib.request
UA = {'User-Agent': 'Mozilla/5.0 (X11; Linux x86_64) Chrome/140 Safari/537.36', 'Origin': 'https://www.gobaispace.com'}
def lire(url, delai=40):
    t = time.time()
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=delai) as r: return r.status, dict(r.headers), r.read(), time.time() - t
    except urllib.error.HTTPError as e: return e.code, dict(e.headers), e.read()[:300], time.time() - t
    except Exception as e: return 0, {}, str(e).encode(), time.time() - t
# 1. jeu de tuiles d'un produit : la structure du XML
s, h, b, d = lire('https://trek.nasa.gov/tiles/Mars/EQ/Mars_Viking_MDIM21_ClrMosaic_global_232m/1.0.0/WMTSCapabilities.xml')
x = b.decode('utf-8', 'replace'); i = x.find('TileMatrixSet>'); print('XML', len(x)); print(x[x.find('<TileMatrixSet'):][:2500] if '<TileMatrixSet' in x else x[-3000:])
# 2. niveau le plus fin servi, en sondant une tuile par niveau
for corps, produit, ext in (('Mars', 'Mars_Viking_MDIM21_ClrMosaic_global_232m', 'jpg'), ('Mercury', 'Mercury_MESSENGER_MDIS_Basemap_EnhancedColor_Mosaic_Global_665m', 'jpg'), ('Moon', 'LRO_WAC_Mosaic_Global_303ppd_v02', 'jpg'), ('Ceres', 'Ceres_Dawn_FC_HAMO_ClrShade_DLR_Global_60ppd_Oct2016', 'jpg')):
    vus = []
    for z in range(0, 13):
        lignes = 2 ** z; colonnes = 2 * lignes
        s, h, b, d = lire(f'https://trek.nasa.gov/tiles/{corps}/EQ/{produit}/1.0.0/default/default028mm/{z}/{lignes // 2}/{colonnes // 3}.{ext}', 30)
        vus.append((z, s, len(b)))
        if s != 200 and z > 3: break
    print('NIVEAUX', corps, produit, vus)
    s, h, b, d = lire(f'https://trek.nasa.gov/tiles/{corps}/EQ/{produit}/1.0.0/default/default028mm/0/0/2.{ext}', 30)
    print('   colonne 2 au niveau 0 :', s)
# 3. services ArcGIS de chaque portail Trek : noms des mosaïques
for portail in ('venus', 'moon', 'mars', 'mercury', 'ceres', 'titan', 'europa', 'ganymede', 'callisto', 'io', 'enceladus', 'mimas', 'tethys', 'dione', 'rhea', 'iapetus', 'phobos', 'deimos', 'pluto', 'charon', 'vesta', 'icymoons'):
    for racine in ('trekarcgis', 'arcgis'):
        s, h, b, d = lire(f'https://trek.nasa.gov/{portail}/{racine}/rest/services?f=json', 30)
        if s != 200: continue
        try: j = json.loads(b)
        except Exception: print('PORTAIL', portail, racine, s, b[:100]); continue
        noms = [sv['name'] for sv in j.get('services', [])]
        for dossier in j.get('folders', []):
            s2, h2, b2, d2 = lire(f'https://trek.nasa.gov/{portail}/{racine}/rest/services/{dossier}?f=json', 30)
            try: noms += [sv['name'] for sv in json.loads(b2).get('services', [])]
            except Exception: pass
        mosaiques = [n for n in noms if re.search('mosaic|Mosaic|Clr|clr|Global', n)]
        print('PORTAIL', portail, racine, len(noms), 'services ;', mosaiques[:40])
        break
    else:
        print('PORTAIL', portail, 'absent')
