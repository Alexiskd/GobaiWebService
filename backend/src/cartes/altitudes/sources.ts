/** Place des tuiles d'un astre dans BP : les tables de l'ancienne version, gardées avec leurs données. */
export type PlaceDansLaBase = { table: 'moon_relief_tiles' } | { table: 'body_relief_tiles'; corps: string };

/** Une source d'altitudes de NASA Trek : un ImageServer ArcGIS, lu par le serveur et réencodé en tuiles Terrarium (EF-403). */
export interface SourceDAltitudes {
  serveur: string;                // adresse de l'ImageServer
  reference: string | null;       // référence spatiale à écrire dans la demande, si le service l'exige
  borne: number;                  // altitude absolue la plus grande de l'astre, en m, avec une marge : au-delà, absence de donnée
  premier: number;                // premier niveau servi, celui des carreaux dessinés vers 150 km d'altitude, quand le relief commence à monter : plus grandes, les tuiles ne se verraient pas
  dernier: number;                // dernier niveau servi : au-delà, le globe agrandit ce niveau
  base: PlaceDansLaBase;          // place de ses tuiles dans BP
}

/**
 * Altitudes des astres solides cartographiés autres que la Terre, en grille géographique (EF-403) : la Lune par LOLA, en
 * mètres au-dessus de la sphère de 1 737,4 km, à 256 pixels par degré ; Mars par le mélange de MOLA et de HRSC à 200 m ;
 * Mercure par le modèle de l'USGS tiré de MESSENGER, à 665 m. Les mêmes que l'ancienne version, avec leurs derniers niveaux.
 */
export const sourcesDAltitudes: Readonly<Record<string, SourceDAltitudes>> = {
  lune: {   // la Lune : −9,1 à +10,8 km
    serveur: 'https://trek.nasa.gov/moon/trekarcgis/rest/services/LRO_LOLA_DEM_Global_256ppd_v06/ImageServer',   // LRO LOLA, Moon Trek
    reference: null,                                            // degrés de la Lune, la référence du service
    borne: 12_000,                                              // au-delà : absence de donnée
    premier: 3,                                                 // 22,5° par tuile, sous les carreaux du niveau 6 ; plus grandes, LOLA les fait en une minute
    dernier: 8,                                                 // 364 pixels par degré : LOLA entier, à peine agrandi
    base: { table: 'moon_relief_tiles' },                       // table de la Lune
  },
  mars: {   // Mars : −8,5 à +21,2 km
    serveur: 'https://trek.nasa.gov/mars/trekarcgis/rest/services/Mars_MOLA_blend200ppx_HRSC_DEM_clon0dd_200mpp_lzw/ImageServer',   // MGS MOLA et MEX HRSC, Mars Trek
    reference: null,                                            // degrés de Mars, la référence du service
    borne: 25_000,                                              // au-delà : absence de donnée
    premier: 4,                                                 // 11,25° par tuile, sous les carreaux du niveau 7
    dernier: 8,                                                 // 364 pixels par degré : les 200 m entiers
    base: { table: 'body_relief_tiles', corps: 'mars' },        // table commune, sous le nom de l'ancienne version
  },
  mercure: {   // Mercure : environ −5,4 à +4,5 km
    serveur: 'https://trek.nasa.gov/mercury/arcgis/rest/services/mercury/Mercury_Messenger_USGS_DEM_Global_665m_v2/ImageServer',   // MESSENGER, USGS, Mercury Trek
    reference: '19900',                                         // degrés de Mercure, à écrire pour ce service
    borne: 12_000,                                              // au-delà : absence de donnée
    premier: 4,                                                 // 11,25° par tuile, sous les carreaux du niveau 7
    dernier: 6,                                                 // 91 pixels par degré : les 665 m entiers
    base: { table: 'body_relief_tiles', corps: 'mercury' },     // table commune, sous le nom de l'ancienne version
  },
};

/** Niveau le plus fin préchargé dans BP pour la Lune (8.2 : prêt avant l'affichage) : 2 688 tuiles, du niveau 3 au niveau 5. */
export const PRECHARGE = 5;
