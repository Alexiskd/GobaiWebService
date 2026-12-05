import type { Relief } from '../contrat/cartes';                      // forme servie
import { sourcesDAltitudes } from './altitudes/sources';               // derniers niveaux servis par le serveur

/**
 * Attribution exigée par les données de Terrain Tiles (tilezen/joerd, docs/attribution.md, « Required attribution »),
 * mise bout à bout sur une ligne, sans rien retrancher.
 */
const CREDIT = [   // une ligne par jeu de données
  'ArcticDEM terrain data DEM(s) were created from DigitalGlobe, Inc., imagery and funded under National Science Foundation awards 1043681, 1559691, and 1542736;',   // Arctique
  'Australia terrain data © Commonwealth of Australia (Geoscience Australia) 2017;',   // Australie
  'Austria terrain data © offene Daten Österreichs – Digitales Geländemodell (DGM) Österreich;',   // Autriche
  'Canada terrain data contains information licensed under the Open Government Licence – Canada;',   // Canada
  'Europe terrain data produced using Copernicus data and information funded by the European Union - EU-DEM layers;',   // Europe
  'Global ETOPO1 terrain data U.S. National Oceanic and Atmospheric Administration',   // monde, dont les mers
  'Mexico terrain data source: INEGI, Continental relief, 2016;',        // Mexique
  'New Zealand terrain data Copyright 2011 Crown copyright (c) Land Information New Zealand and the New Zealand Government (All rights reserved);',   // Nouvelle-Zélande
  'Norway terrain data © Kartverket;',                                  // Norvège
  'United Kingdom terrain data © Environment Agency copyright and/or database right 2015. All rights reserved;',   // Royaume-Uni
  'United States 3DEP (formerly NED) and global GMTED2010 and SRTM terrain data courtesy of the U.S. Geological Survey.',   // États-Unis et monde
].join(' ');                                                            // une seule ligne dans la fenêtre Données

/**
 * Relief de la Terre (EF-307) : Terrain Tiles d'AWS Open Data, altitudes du monde entier en tuiles Terrarium, ouvertes et sans clé,
 * jusqu'au niveau 15, le dernier servi. Le relief monte en fondu de 150 à 50 km d'altitude ; plus haut, le globe reste lisse et
 * aucune tuile d'altitude n'est demandée.
 */
const TERRE: Relief = {
  nom: 'Terrain Tiles – AWS Open Data',                                 // nom de la source
  grille: 'web-mercator',                                               // tuiles Web Mercator
  tuiles: 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',   // copie publique, ouverte au navigateur (CORS)
  encodage: 'terrarium',                                                // altitudes codées sur trois couleurs
  niveaux: [4, 15],                                                     // lu à partir du niveau 4, au pas des carreaux dessinés vers 150 km d'altitude ; le niveau 16 n'existe pas
  apparition: [150_000, 50_000],                                        // relief absent au-dessus de 150 km, entier sous 50 km, comme les rues arrivent
  plancher: 0,                                                          // la mer au niveau zéro : son fond se lit sur la carte marine (EF-305)
  credit: CREDIT,                                                       // attribution exigée
  lien: 'https://registry.opendata.aws/terrain-tiles/',                 // page de la source
};

/**
 * Relief d'un astre de NASA Trek (EF-403) : ses altitudes, réencodées par le serveur en tuiles Terrarium de la grille géographique,
 * lues entre les niveaux qu'il sert, et montées en fondu comme sur la Terre.
 */
function trek(astre: string, nom: string, credit: string, lien: string): Relief {
  const { premier, dernier } = sourcesDAltitudes[astre];               // niveaux servis
  return {   // relief servi
    nom,                                                                // nom de la source
    grille: 'geographique',                                             // deux tuiles au premier niveau
    tuiles: `/api/v1/cartes/relief/${astre}/{z}/{x}/{y}`,               // route du serveur, sur la même origine
    encodage: 'terrarium',                                              // altitudes codées sur trois couleurs
    niveaux: [premier, dernier],                                        // à partir des carreaux dessinés vers 150 km, jusqu'au dernier niveau servi
    apparition: TERRE.apparition,                                       // même fondu que la Terre
    plancher: null,                                                     // pas de mer
    credit,                                                             // équipes de la mission, puis le service
    lien,                                                               // portail de l'astre
  };
}

/** Reliefs servis avec les astres : la Terre, puis les astres de NASA Trek. */
const RELIEFS: Readonly<Record<string, Relief>> = {
  terre: TERRE,                                                         // Terrain Tiles
  lune: trek('lune', 'LRO LOLA – Modèle numérique de terrain', 'NASA/GSFC – LRO LOLA · Moon Trek, NASA Solar System Treks', 'https://trek.nasa.gov/moon/'),   // 1 737 km de rayon
  mars: trek('mars', 'MOLA et HRSC – Modèle numérique de terrain', 'NASA/JPL/GSFC – MGS MOLA ; ESA/DLR/FU Berlin – Mars Express HRSC · Mars Trek, NASA Solar System Treks', 'https://trek.nasa.gov/mars/'),   // 3 396 km
  mercure: trek('mercure', 'MESSENGER – Modèle numérique de terrain de l’USGS', 'NASA/JHUAPL/Carnegie Institution of Washington – MESSENGER ; USGS · Mercury Trek, NASA Solar System Treks', 'https://trek.nasa.gov/mercury/'),   // 2 440 km
};

/** Relief servi avec un astre (EF-307, EF-403) ; aucun pour un astre sans altitudes. */
export function reliefDe(id: string): Relief | null {
  return RELIEFS[id] ?? null;                                           // les autres astres restent lisses
}
