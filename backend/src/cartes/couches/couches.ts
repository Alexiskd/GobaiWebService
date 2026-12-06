import type { Calque, Couche, Mer, Source, Zone } from '../../contrat/cartes';          // formes servies
import { contours, dansLeCadre, lireWorldAtlas, type Topologie } from '../emprises';   // contours des pays, tirés de World Atlas
import { couchesTrek } from './trek';                                                  // mosaïques de NASA Trek des autres astres solides
import { paquetDe } from '../paquets/paquets';                                          // premiers niveaux embarqués dans le projet (EF-313)
import { couchesUsgs } from './usgs';                                                  // mosaïques de l'USGS des satellites de Saturne absents de Trek

/** Bornes de la Guyane [ouest, sud, est, nord], en degrés : les orthophotos de l'IGN n'en couvrent pas l'intérieur (404 au niveau 17). */
const GUYANE = [-55, 1, -51, 6] as const;

/** Bornes de l'Europe, en degrés : les Pays-Bas caribéens sortent de la couverture de PDOK. */
const EUROPE = [-25, 34, 45, 72] as const;

/** Toutes les zones d'un pays. */
const TOUT = (): boolean => true;

/** Premier niveau servi par les orthophotos nationales : l'interface les fait apparaître en fondu sous une altitude donnée, quel que soit le niveau des tuiles à l'écran. */
const NATIONAL = 9;

/** Bande du bord des orthophotos nationales, en km : 2 km à l'intérieur du contour, pour ne jamais demander une tuile vide. */
const INTERIEUR = 2;

/** Images du bord demandées par seconde, au plus : 40 par seconde et par adresse IP pour le WMS de la Géoplateforme (cartes.gouv.fr, CGU, 3.2). */
const DEBIT = 30;

/** Colorimétrie de Sentinel-2, la référence : la carte marine la reçoit aussi, pour que la mer garde un seul ton. */
const REFERENCE = { gamma: 1, luminosite: 1, contraste: 1, saturation: 0.8 };

/**
 * Rampe de la carte marine, [profondeur en m, rouge, vert, bleu], de la plus profonde à la moins profonde (EF-304, EF-305) :
 * mesurée sur la mer de Sentinel-2 cloudless, sombre au large (Pacifique, océan Indien) et plus claire près des côtes,
 * pour que la carte marine et la photo se rejoignent sans trait.
 */
const RAMPE: Mer['rampe'] = [[-6000, 12, 24, 45], [-3000, 15, 29, 53], [-1000, 18, 34, 61], [-200, 21, 40, 70], [0, 24, 44, 77]];

/** Profondeurs couvertes par les trois bandes des images de la NOAA, en m : l'océan, le talus, le plateau. Chaque bande va de 0, à cette profondeur et au-delà, à 255, au niveau de la mer. */
const ETIREMENTS = [11_000, 2_000, 255];

/** Règle de rendu demandée au service de la NOAA : l'altitude étirée sur une bande par profondeur, les trois réunies en une image (fonctions de raster d'ArcGIS). */
const REGLE = {   // composition de trois bandes
  rasterFunction: 'CompositeBand',                              // bandes réunies en une image
  rasterFunctionArguments: {   // ses bandes
    Rasters: ETIREMENTS.map((profondeur) => ({   // une bande par profondeur
      rasterFunction: 'Stretch',                                // étirement linéaire
      rasterFunctionArguments: { StretchType: 5, Min: 0, Max: 255, Statistics: [[-profondeur, 0, -profondeur / 2, 1]], DRA: false },   // de la profondeur (0) au niveau de la mer (255), mêmes bornes pour chaque image
      outputPixelType: 'U8',                                    // un octet par pixel
    })),
  },
  outputPixelType: 'U8',                                        // image de trois octets par pixel
};

/** Palette de GEBCO (couche GEBCO_LATEST_2), [rouge, vert, bleu, profondeur en m], de la plus profonde à la moins profonde : linéaire entre ces paliers, mesurée sur 16 lieux à côté des altitudes de la NOAA. */
const PALETTE_GEBCO: Mer['palette'] = [[0, 10, 59, -7000], [0, 43, 99, -6000], [16, 70, 136, -5000], [23, 92, 171, -4000], [23, 132, 196, -3000], [22, 170, 214, -2000], [53, 197, 229, -1000], [86, 226, 247, -500], [136, 241, 236, -200], [185, 255, 237, -100], [219, 255, 237, 0]];

/**
 * Sources de l'imagerie de la Terre, de la plus prioritaire à la moins prioritaire (EF-301, EF-302) : orthophotos ouvertes de la France,
 * puis des pays voisins qui en publient sans clé, puis Sentinel-2 sur le monde entier. Chaque source est réglée sur la colorimétrie
 * commune (EF-304) : les tons de Sentinel-2, terres désaturées. Les réglages ont été mesurés sur des tuiles du niveau 13 prises aux mêmes
 * endroits que Sentinel-2 : le gamma aligne les tons ; la saturation aligne les couleurs, sans jamais monter au-dessus de celle
 * de la photo, pour que les terres restent désaturées ; le noir et le blanc ne bougent pas.
 */
function sources(topologie: Topologie): Source[] {
  const pays = contours(topologie, {   // contours des pays couverts
    '250': (zone: Zone) => !dansLeCadre(zone, GUYANE),          // France, sans la Guyane
    '756': TOUT,                                                // Suisse
    '724': TOUT,                                                // Espagne, avec les Baléares, les Canaries, Ceuta et Melilla
    '528': (zone: Zone) => dansLeCadre(zone, EUROPE),           // Pays-Bas d'Europe
    '442': TOUT,                                                // Luxembourg
  });
  return [   // de la plus prioritaire à la moins prioritaire
    {   // France : orthophotos de l'IGN, sous Licence Ouverte
      id: 'ign-orthophotos',                                    // identifiant stable
      nom: 'IGN – Orthophotographies',                          // nom de la source
      grille: 'web-mercator',                                   // tuiles Web Mercator
      tuiles: 'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=HR.ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/jpeg', // WMTS de la Géoplateforme, sans limite de débit ; la couche HR garde la même photo à tous les niveaux
      bord: 'https://data.geopf.fr/wms-r?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=HR.ORTHOIMAGERY.ORTHOPHOTOS&STYLES=&CRS=EPSG:3857&BBOX={ouest},{sud},{est},{nord}&WIDTH={cote}&HEIGHT={cote}&FORMAT=image/png', // WMS : jamais d'erreur hors de la France, là où le WMTS répond 404
      debit: DEBIT,                                             // sous la limite du WMS de la Géoplateforme
      blanc: true,                                              // hors de ses photos, l'IGN rend du blanc
      niveaux: [NATIONAL, 19],                                  // 20 cm par pixel au niveau 19, dernier niveau servi
      emprise: pays.get('250') ?? [],                           // métropole, Corse, Antilles, Réunion et Mayotte
      marges: [INTERIEUR, 1.5],                                 // les photos débordent du contour de 0,5 à 4,5 km, en mer comme chez les voisins : coupées à 1,5 km, en fondu le long de la côte plutôt qu'aux carrés de leurs dalles
      couleurs: { gamma: 0.69, luminosite: 1, contraste: 1, saturation: 1 },   // mesuré sur 12 tuiles de métropole
      teinte: null,                                             // ses propres couleurs
      poles: null,                                              // entière jusqu'aux pôles
      mer: null,                                                // une photo
      paquet: null,                                             // toutes ses tuiles chez la source
      credit: 'IGN – BD ORTHO®, Licence Ouverte Etalab 2.0',     // attribution de la Licence Ouverte
      lien: 'https://geoservices.ign.fr',                       // page de la source
    },
    {   // Suisse : SWISSIMAGE de swisstopo, données ouvertes de la Confédération
      id: 'swisstopo-swissimage',                               // identifiant stable
      nom: 'swisstopo – SWISSIMAGE',                            // nom de la source
      grille: 'web-mercator',                                   // tuiles Web Mercator
      tuiles: 'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg',   // WMTS de la Confédération
      bord: null,                                               // les photos débordent de plus de 12 km : les tuiles suffisent au bord
      debit: null,                                              // aucune image du bord à limiter
      blanc: false,                                             // pas de blanc près de la frontière
      niveaux: [NATIONAL, 20],                                  // 10 cm par pixel
      emprise: pays.get('756') ?? [],                           // Suisse
      marges: [INTERIEUR, 2],                                   // la photo suisse s'arrête à 2 km chez les voisins
      couleurs: { gamma: 0.64, luminosite: 1, contraste: 1, saturation: 1 },   // mesuré sur 8 tuiles
      teinte: null,                                             // ses propres couleurs
      poles: null,                                              // entière jusqu'aux pôles
      mer: null,                                                // une photo
      paquet: null,                                             // toutes ses tuiles chez la source
      credit: '© swisstopo',                                    // mention exigée par les conditions des données ouvertes de swisstopo
      lien: 'https://www.swisstopo.admin.ch',                   // page de la source
    },
    {   // Espagne : PNOA de l'IGN espagnol, CC BY 4.0
      id: 'pnoa-maxima-actualidad',                             // identifiant stable
      nom: 'PNOA – Máxima actualidad',                          // nom de la source
      grille: 'web-mercator',                                   // tuiles Web Mercator
      tuiles: 'https://www.ign.es/wmts/pnoa-ma?request=GetTile&service=WMTS&version=1.0.0&layer=OI.OrthoimageCoverage&style=default&tilematrixset=GoogleMapsCompatible&tilematrix={z}&tilerow={y}&tilecol={x}&format=image/jpeg', // WMTS de l'IGN espagnol
      bord: null,                                               // hors d'Espagne, le service montre son propre fond : le contour le coupe
      debit: null,                                              // aucune image du bord à limiter
      blanc: false,                                             // pas de blanc hors d'Espagne
      niveaux: [NATIONAL, 20],                                  // 25 cm par pixel, servis jusqu'au niveau 20
      emprise: pays.get('724') ?? [],                           // Espagne
      marges: [INTERIEUR, 1.5],                                 // les photos débordent de 2,5 km : coupées à 1,5 km, en fondu le long de la côte
      couleurs: { gamma: 0.76, luminosite: 1, contraste: 1, saturation: 0.81 },   // mesuré sur 8 tuiles
      teinte: null,                                             // ses propres couleurs
      poles: null,                                              // entière jusqu'aux pôles
      mer: null,                                                // une photo
      paquet: null,                                             // toutes ses tuiles chez la source
      credit: 'PNOA máxima actualidad CC-BY 4.0 scne.es',       // formule d'attribution demandée par l'IGN espagnol
      lien: 'https://pnoa.ign.es',                              // page de la source
    },
    {   // Pays-Bas : photos aériennes de Beeldmateriaal Nederland, servies par PDOK, CC BY 4.0
      id: 'pdok-luchtfoto',                                     // identifiant stable
      nom: 'PDOK – Luchtfoto Beeldmateriaal',                   // nom de la source
      grille: 'web-mercator',                                   // tuiles Web Mercator
      tuiles: 'https://service.pdok.nl/hwh/luchtfotorgb/wmts/v1_0/Actueel_orthoHR/EPSG:3857/{z}/{x}/{y}.jpeg',   // WMTS de PDOK
      bord: 'https://service.pdok.nl/hwh/luchtfotorgb/wms/v1_0?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=Actueel_orthoHR&STYLES=&CRS=EPSG:3857&BBOX={ouest},{sud},{est},{nord}&WIDTH={cote}&HEIGHT={cote}&FORMAT=image/jpeg', // WMS en JPEG : un cadre plus large que la tuile, pour adoucir le bord des photos
      debit: DEBIT,                                             // même retenue que pour l'IGN
      blanc: true,                                              // hors de ses photos, PDOK rend du blanc
      niveaux: [NATIONAL, 21],                                  // 8 cm par pixel
      emprise: pays.get('528') ?? [],                           // Pays-Bas d'Europe
      marges: [INTERIEUR, 1.5],                                 // les photos débordent de 1,5 à 4 km
      couleurs: { gamma: 0.55, luminosite: 1, contraste: 1, saturation: 1 },   // mesuré sur 8 tuiles
      teinte: null,                                             // ses propres couleurs
      poles: null,                                              // entière jusqu'aux pôles
      mer: null,                                                // une photo
      paquet: null,                                             // toutes ses tuiles chez la source
      credit: 'Luchtfoto © Beeldmateriaal Nederland (PDOK), CC BY 4.0',   // attribution de la licence
      lien: 'https://www.beeldmateriaal.nl',                    // page de la source
    },
    {   // Luxembourg : orthophoto de l'Administration du cadastre et de la topographie, CC0
      id: 'geoportail-lu-ortho',                                // identifiant stable
      nom: 'geoportail.lu – Orthophoto',                        // nom de la source
      grille: 'web-mercator',                                   // tuiles Web Mercator
      tuiles: 'https://wmts1.geoportail.lu/opendata/wmts/ortho_latest/GLOBAL_WEBMERCATOR_4_V3/{z}/{x}/{y}.jpeg',   // WMTS du Géoportail luxembourgeois
      bord: 'https://wmts1.geoportail.lu/opendata/service?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ortho_latest&STYLES=&CRS=EPSG:3857&BBOX={ouest},{sud},{est},{nord}&WIDTH={cote}&HEIGHT={cote}&FORMAT=image/png&TRANSPARENT=true', // WMS en PNG : un blanc exact hors des photos
      debit: DEBIT,                                             // même retenue que pour l'IGN
      blanc: true,                                              // hors de ses photos, le service rend du blanc
      niveaux: [NATIONAL, 21],                                  // servi jusqu'au niveau 21
      emprise: pays.get('442') ?? [],                           // Luxembourg
      marges: [INTERIEUR, 2],                                   // les photos s'arrêtent à la frontière, à 500 m près
      couleurs: { gamma: 0.45, luminosite: 1, contraste: 1, saturation: 1 },   // mesuré sur 5 tuiles
      teinte: null,                                             // ses propres couleurs
      poles: null,                                              // entière jusqu'aux pôles
      mer: null,                                                // une photo
      paquet: null,                                             // toutes ses tuiles chez la source
      credit: 'Orthophoto © Administration du cadastre et de la topographie (geoportail.lu), CC0',   // la licence n'exige rien : la source est citée
      lien: 'https://www.geoportail.lu',                        // page de la source
    },
    {   // la mer vue de près : GEBCO, au-delà de la vue de l'espace (EF-305)
      id: 'gebco',                                              // identifiant stable
      nom: 'GEBCO',                                             // nom de la source
      grille: 'web-mercator',                                   // tuiles Web Mercator
      tuiles: 'https://wms.gebco.net/mapserv?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=GEBCO_LATEST_2&STYLES=&CRS=EPSG:3857&BBOX={ouest},{sud},{est},{nord}&WIDTH={cote}&HEIGHT={cote}&FORMAT=image/png',   // WMS de GEBCO, couleurs par altitude
      bord: null,                                               // chaque image a déjà son cadre
      debit: 20,                                                // service communautaire : vingt images par seconde au plus
      blanc: false,                                             // le blanc n'est pas une absence de donnée
      niveaux: [6, 8],                                          // grille de 15 secondes d'arc, environ 460 m, un pixel au niveau 8 : au-delà, CesiumJS agrandit ce niveau, sans marches
      emprise: null,                                            // toutes les mers
      marges: [0, 0],                                           // sans contour, sans bande
      couleurs: REFERENCE,                                      // même ton que la photo
      teinte: null,                                             // ses propres couleurs
      poles: null,                                              // entière jusqu'aux pôles
      mer: { lecture: 'palette', etirements: [], palette: PALETTE_GEBCO, rampe: RAMPE },   // profondeurs lues sur la palette de GEBCO
      paquet: null,                                             // toutes ses tuiles chez la source
      credit: 'Imagery reproduced from the GEBCO_2026 Grid, GEBCO Compilation Group (2026)',   // texte demandé par GEBCO
      lien: 'https://www.gebco.net',                            // page de la source
    },
    {   // la mer vue de l'espace : ETOPO 2022, de la NOAA (EF-305)
      id: 'etopo-2022',                                         // identifiant stable
      nom: 'ETOPO 2022 – NOAA',                                 // nom de la source
      grille: 'web-mercator',                                   // tuiles Web Mercator
      tuiles: `https://gis.ngdc.noaa.gov/arcgis/rest/services/DEM_mosaics/DEM_global_mosaic/ImageServer/exportImage?bbox={ouest},{sud},{est},{nord}&bboxSR=3857&imageSR=3857&size={cote},{cote}&format=png24&f=image&renderingRule=${encodeURIComponent(JSON.stringify(REGLE))}`,   // altitudes de la mosaïque mondiale de la NOAA, fondée sur ETOPO 2022
      bord: null,                                               // chaque image a déjà son cadre
      debit: null,                                              // service sans limite annoncée
      blanc: false,                                             // le blanc est la terre, lue sur les bandes
      niveaux: [0, 5],                                          // la Terre vue de l'espace ; au-delà, GEBCO
      emprise: null,                                            // toutes les mers
      marges: [0, 0],                                           // sans contour, sans bande
      couleurs: REFERENCE,                                      // même ton que la photo
      teinte: null,                                             // ses propres couleurs
      poles: null,                                              // entière jusqu'aux pôles
      mer: { lecture: 'etirements', etirements: ETIREMENTS, palette: [], rampe: RAMPE },   // profondeurs lues sur trois bandes étirées
      paquet: paquetDe('etopo-2022'),                           // premiers niveaux servis par le site (EF-313)
      credit: 'NOAA National Centers for Environmental Information. 2022: ETOPO 2022 15 Arc-Second Global Relief Model. DOI: 10.25921/fd45-gt74',   // citation demandée par la NOAA
      lien: 'https://www.ncei.noaa.gov/products/etopo-global-relief-model',   // page de la source
    },
    {   // le monde entier : Sentinel-2 cloudless de 2016, par EOX
      id: 'sentinel-2-2016',                                    // identifiant stable
      nom: 'Sentinel-2 cloudless 2016',                         // nom de la source
      grille: 'web-mercator',                                   // tuiles Web Mercator
      tuiles: 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg',   // couche « s2cloudless_3857 » du WMTS d'EOX, grille Web Mercator « g »
      bord: null,                                               // la source couvre tout
      debit: null,                                              // aucune image du bord
      blanc: false,                                             // le blanc est la glace
      niveaux: [0, 14],                                         // 10 m par pixel au niveau 14 : au-delà, CesiumJS agrandit ce niveau
      emprise: null,                                            // le monde entier
      marges: [0, 0],                                           // sans contour, sans bande
      couleurs: REFERENCE,                                      // la référence, aux terres désaturées ; la mer reste bleu profond et la glace blanche
      teinte: null,                                             // ses propres couleurs
      poles: null,                                              // entière jusqu'aux pôles
      mer: null,                                                // une photo
      paquet: paquetDe('sentinel-2-2016'),                      // premiers niveaux servis par le site (EF-313)
      credit: 'Sentinel-2 cloudless - https://s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 & 2017)', // texte exigé par EOX
      lien: 'https://s2maps.eu',                                // page de la source
    },
  ];
}

/**
 * Calques de la Terre, de dessous à dessus (EF-306) : littoraux et frontières de World Atlas, montrés de loin et retirés
 * avant que leur tracé au kilomètre ne s'écarte des photos ; rues et routes d'OpenFreeMap, montrées de près. Aucun interrupteur :
 * l'altitude seule décide (4.1).
 */
const CALQUES: readonly Calque[] = [
  {   // littoraux
    id: 'littoraux',                                            // traits de côte
    nom: 'Natural Earth – World Atlas',                         // nom de la source
    adresse: '/api/v1/cartes/traits',                           // traits servis par le serveur
    niveaux: [0, 10],                                           // dessinés jusqu'au niveau 10 ; agrandis au-delà, quand ils disparaissent
    apparition: null,                                           // visibles de l'espace
    disparition: [800_000, 400_000],                            // retirés en descendant : la photo montre la côte
    credit: 'Made with Natural Earth – World Atlas',            // la source ne demande rien : elle est citée
    lien: 'https://www.naturalearthdata.com',                   // page de la source
  },
  {   // frontières
    id: 'frontieres',                                           // frontières des pays
    nom: 'Natural Earth – World Atlas',                         // nom de la source
    adresse: '/api/v1/cartes/traits',                           // traits servis par le serveur
    niveaux: [0, 10],                                           // dessinées jusqu'au niveau 10
    apparition: null,                                           // visibles de l'espace
    disparition: [300_000, 120_000],                            // retirées plus bas que les littoraux : aucune photo ne les dément
    credit: 'Made with Natural Earth – World Atlas',            // la source ne demande rien : elle est citée
    lien: 'https://www.naturalearthdata.com',                   // page de la source
  },
  {   // rues et routes
    id: 'rues',                                                 // rues et routes, avec leurs noms
    nom: 'OpenFreeMap',                                         // nom de la source
    adresse: 'https://tiles.openfreemap.org/planet',            // description des tuiles vectorielles, dont l'adresse change à chaque mise à jour
    niveaux: [8, 14],                                           // autoroutes dès le niveau 8 ; au-delà du niveau 14, les données de ce niveau sont redessinées plus fines
    apparition: [150_000, 60_000],                              // montrées en descendant
    disparition: null,                                          // visibles jusqu'au sol
    credit: 'OpenFreeMap © OpenMapTiles Data from OpenStreetMap',   // texte demandé par OpenFreeMap
    lien: 'https://openfreemap.org',                            // page de la source
  },
];

/** Couches de chaque astre, construites à la première demande : la lecture de World Atlas ne ralentit pas le démarrage. */
let table: Readonly<Record<string, readonly Couche[]>> | null = null;

/** Couches servies pour un astre, dans l'ordre, la première étant le fond par défaut (EF-204) ; aucune pour un astre sans carte. */
export function couchesDe(id: string): Couche[] {
  table ??= { terre: [{ id: 'imagerie', noms: { fr: 'Imagerie', en: 'Imagery' }, sources: sources(lireWorldAtlas()) }], ...couchesTrek, ...couchesUsgs };   // une seule couche fusionnée pour la Terre, une mosaïque de NASA Trek ou de l'USGS pour les autres astres solides cartographiés
  return [...(table[id] ?? [])];                                // copie : le listing servi ne touche jamais la table
}

/** Calques servis pour un astre, de dessous à dessus ; aucun pour un astre sans carte. */
export function calquesDe(id: string): Calque[] {
  return id === 'terre' ? [...CALQUES] : [];                    // la Terre seule au lot 4 ; copie : le listing servi ne touche jamais la table
}
