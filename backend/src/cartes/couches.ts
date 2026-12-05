import type { Couche, Source, Zone } from '../contrat/cartes';                          // formes servies
import { contours, dansLeCadre, lireWorldAtlas, type Topologie } from './emprises';    // contours des pays, tirés de World Atlas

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
      tuiles: 'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=HR.ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/jpeg', // WMTS de la Géoplateforme, sans limite de débit ; la couche HR garde la même photo à tous les niveaux
      bord: 'https://data.geopf.fr/wms-r?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=HR.ORTHOIMAGERY.ORTHOPHOTOS&STYLES=&CRS=EPSG:3857&BBOX={ouest},{sud},{est},{nord}&WIDTH={cote}&HEIGHT={cote}&FORMAT=image/png', // WMS : jamais d'erreur hors de la France, là où le WMTS répond 404
      debit: DEBIT,                                             // sous la limite du WMS de la Géoplateforme
      blanc: true,                                              // hors de ses photos, l'IGN rend du blanc
      niveaux: [NATIONAL, 19],                                  // 20 cm par pixel au niveau 19, dernier niveau servi
      emprise: pays.get('250') ?? [],                           // métropole, Corse, Antilles, Réunion et Mayotte
      marges: [INTERIEUR, 1.5],                                 // les photos débordent du contour de 0,5 à 4,5 km, en mer comme chez les voisins : coupées à 1,5 km, en fondu le long de la côte plutôt qu'aux carrés de leurs dalles
      couleurs: { gamma: 0.69, luminosite: 1, contraste: 1, saturation: 1 },   // mesuré sur 12 tuiles de métropole
      credit: 'IGN – BD ORTHO®, Licence Ouverte Etalab 2.0',     // attribution de la Licence Ouverte
      lien: 'https://geoservices.ign.fr',                       // page de la source
    },
    {   // Suisse : SWISSIMAGE de swisstopo, données ouvertes de la Confédération
      id: 'swisstopo-swissimage',                               // identifiant stable
      nom: 'swisstopo – SWISSIMAGE',                            // nom de la source
      tuiles: 'https://wmts.geo.admin.ch/1.0.0/ch.swisstopo.swissimage/default/current/3857/{z}/{x}/{y}.jpeg',   // WMTS de la Confédération
      bord: null,                                               // les photos débordent de plus de 12 km : les tuiles suffisent au bord
      debit: null,                                              // aucune image du bord à limiter
      blanc: false,                                             // pas de blanc près de la frontière
      niveaux: [NATIONAL, 20],                                  // 10 cm par pixel
      emprise: pays.get('756') ?? [],                           // Suisse
      marges: [INTERIEUR, 2],                                   // la photo suisse s'arrête à 2 km chez les voisins
      couleurs: { gamma: 0.64, luminosite: 1, contraste: 1, saturation: 1 },   // mesuré sur 8 tuiles
      credit: '© swisstopo',                                    // mention exigée par les conditions des données ouvertes de swisstopo
      lien: 'https://www.swisstopo.admin.ch',                   // page de la source
    },
    {   // Espagne : PNOA de l'IGN espagnol, CC BY 4.0
      id: 'pnoa-maxima-actualidad',                             // identifiant stable
      nom: 'PNOA – Máxima actualidad',                          // nom de la source
      tuiles: 'https://www.ign.es/wmts/pnoa-ma?request=GetTile&service=WMTS&version=1.0.0&layer=OI.OrthoimageCoverage&style=default&tilematrixset=GoogleMapsCompatible&tilematrix={z}&tilerow={y}&tilecol={x}&format=image/jpeg', // WMTS de l'IGN espagnol
      bord: null,                                               // hors d'Espagne, le service montre son propre fond : le contour le coupe
      debit: null,                                              // aucune image du bord à limiter
      blanc: false,                                             // pas de blanc hors d'Espagne
      niveaux: [NATIONAL, 20],                                  // 25 cm par pixel, servis jusqu'au niveau 20
      emprise: pays.get('724') ?? [],                           // Espagne
      marges: [INTERIEUR, 1.5],                                 // les photos débordent de 2,5 km : coupées à 1,5 km, en fondu le long de la côte
      couleurs: { gamma: 0.76, luminosite: 1, contraste: 1, saturation: 0.81 },   // mesuré sur 8 tuiles
      credit: 'PNOA máxima actualidad CC-BY 4.0 scne.es',       // formule d'attribution demandée par l'IGN espagnol
      lien: 'https://pnoa.ign.es',                              // page de la source
    },
    {   // Pays-Bas : photos aériennes de Beeldmateriaal Nederland, servies par PDOK, CC BY 4.0
      id: 'pdok-luchtfoto',                                     // identifiant stable
      nom: 'PDOK – Luchtfoto Beeldmateriaal',                   // nom de la source
      tuiles: 'https://service.pdok.nl/hwh/luchtfotorgb/wmts/v1_0/Actueel_orthoHR/EPSG:3857/{z}/{x}/{y}.jpeg',   // WMTS de PDOK
      bord: 'https://service.pdok.nl/hwh/luchtfotorgb/wms/v1_0?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=Actueel_orthoHR&STYLES=&CRS=EPSG:3857&BBOX={ouest},{sud},{est},{nord}&WIDTH={cote}&HEIGHT={cote}&FORMAT=image/jpeg', // WMS en JPEG : un cadre plus large que la tuile, pour adoucir le bord des photos
      debit: DEBIT,                                             // même retenue que pour l'IGN
      blanc: true,                                              // hors de ses photos, PDOK rend du blanc
      niveaux: [NATIONAL, 21],                                  // 8 cm par pixel
      emprise: pays.get('528') ?? [],                           // Pays-Bas d'Europe
      marges: [INTERIEUR, 1.5],                                 // les photos débordent de 1,5 à 4 km
      couleurs: { gamma: 0.55, luminosite: 1, contraste: 1, saturation: 1 },   // mesuré sur 8 tuiles
      credit: 'Luchtfoto © Beeldmateriaal Nederland (PDOK), CC BY 4.0',   // attribution de la licence
      lien: 'https://www.beeldmateriaal.nl',                    // page de la source
    },
    {   // Luxembourg : orthophoto de l'Administration du cadastre et de la topographie, CC0
      id: 'geoportail-lu-ortho',                                // identifiant stable
      nom: 'geoportail.lu – Orthophoto',                        // nom de la source
      tuiles: 'https://wmts1.geoportail.lu/opendata/wmts/ortho_latest/GLOBAL_WEBMERCATOR_4_V3/{z}/{x}/{y}.jpeg',   // WMTS du Géoportail luxembourgeois
      bord: 'https://wmts1.geoportail.lu/opendata/service?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap&LAYERS=ortho_latest&STYLES=&CRS=EPSG:3857&BBOX={ouest},{sud},{est},{nord}&WIDTH={cote}&HEIGHT={cote}&FORMAT=image/png&TRANSPARENT=true', // WMS en PNG : un blanc exact hors des photos
      debit: DEBIT,                                             // même retenue que pour l'IGN
      blanc: true,                                              // hors de ses photos, le service rend du blanc
      niveaux: [NATIONAL, 21],                                  // servi jusqu'au niveau 21
      emprise: pays.get('442') ?? [],                           // Luxembourg
      marges: [INTERIEUR, 2],                                   // les photos s'arrêtent à la frontière, à 500 m près
      couleurs: { gamma: 0.45, luminosite: 1, contraste: 1, saturation: 1 },   // mesuré sur 5 tuiles
      credit: 'Orthophoto © Administration du cadastre et de la topographie (geoportail.lu), CC0',   // la licence n'exige rien : la source est citée
      lien: 'https://www.geoportail.lu',                        // page de la source
    },
    {   // le monde entier : Sentinel-2 cloudless de 2016, par EOX
      id: 'sentinel-2-2016',                                    // identifiant stable
      nom: 'Sentinel-2 cloudless 2016',                         // nom de la source
      tuiles: 'https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless_3857/default/g/{z}/{y}/{x}.jpg',   // couche « s2cloudless_3857 » du WMTS d'EOX, grille Web Mercator « g »
      bord: null,                                               // la source couvre tout
      debit: null,                                              // aucune image du bord
      blanc: false,                                             // le blanc est la glace
      niveaux: [0, 14],                                         // 10 m par pixel au niveau 14 : au-delà, CesiumJS agrandit ce niveau
      emprise: null,                                            // le monde entier
      marges: [0, 0],                                           // sans contour, sans bande
      couleurs: { gamma: 1, luminosite: 1, contraste: 1, saturation: 0.8 },   // la référence, aux terres désaturées ; la mer reste bleu profond et la glace blanche
      credit: 'Sentinel-2 cloudless - https://s2maps.eu by EOX IT Services GmbH (Contains modified Copernicus Sentinel data 2016 & 2017)', // texte exigé par EOX
      lien: 'https://s2maps.eu',                                // page de la source
    },
  ];
}

/** Couches de chaque astre, construites à la première demande : la lecture de World Atlas ne ralentit pas le démarrage. */
let table: Readonly<Record<string, readonly Couche[]>> | null = null;

/** Couches servies pour un astre, dans l'ordre, la première étant le fond par défaut (EF-204) ; aucune pour un astre sans carte. */
export function couchesDe(id: string): Couche[] {
  table ??= { terre: [{ id: 'imagerie', sources: sources(lireWorldAtlas()) }] };   // une seule couche fusionnée pour la Terre ; les autres astres solides au lot 5
  return [...(table[id] ?? [])];                                // copie : le listing servi ne touche jamais la table
}
