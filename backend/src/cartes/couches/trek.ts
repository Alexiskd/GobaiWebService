import type { Couche, Couleurs, Source, Teinte } from '../../contrat/cartes';   // formes servies
import { paquetDe } from '../paquets/paquets';                        // premiers niveaux embarqués dans le projet (EF-313)

/** Réglage neutre des couleurs : une mosaïque montrée telle qu'elle est publiée. */
export const NEUTRE: Couleurs = { gamma: 1, luminosite: 1, contraste: 1, saturation: 1 };

/**
 * Couleurs de la Lune du CGI Moon Kit (EF-402) : la carte en couleurs de 2025 du Scientific Visualization Studio de la NASA, tirée
 * de la mosaïque LROC WAC normalisée, celle que le studio recommande pour le rendu ; 2 048 × 1 024 pixels, importée dans le projet.
 */
const COULEURS_DE_LA_LUNE: Teinte = {
  nom: 'CGI Moon Kit – Couleurs de la Lune',                           // nom de la source
  image: '/textures/lune-couleurs.webp',                                // image servie par le site
  credit: "NASA's Scientific Visualization Studio – CGI Moon Kit",      // crédit demandé par le studio
  lien: 'https://svs.gsfc.nasa.gov/4720',                               // page de la source
};

/**
 * Couleurs de Vénus (EF-405) : la mosaïque colorisée de Magellan servie par Venus Trek, ramenée à 1 024 × 512 pixels et importée
 * dans le projet ; elle colore la mosaïque radar à 75 m, grise, comme la mosaïque colorisée qui la porte en dessous.
 */
const COULEURS_DE_VENUS: Teinte = {
  nom: 'Magellan SAR – Mosaïque colorisée',                             // nom de la source
  image: '/textures/venus-couleurs.webp',                               // image servie par le site
  credit: 'NASA/JPL/USGS – Magellan SAR, mosaïque colorisée · Venus Trek, NASA Solar System Treks',   // équipes de la mission, puis le service
  lien: 'https://trek.nasa.gov/venus/',                                 // portail de Vénus
};

/**
 * Accord de la mosaïque radar à 2 km de Vénus sur celle à 75 m, mesuré sur tout l'astre au niveau 2, sur les pixels communs : un quart
 * plus claire, elle est ramenée à 0,8 × C3, même clarté moyenne, contraste à 4 % près. Ses pièces, dans les bandes vides du radar à
 * 75 m, en gardent la clarté.
 */
const C3_SUR_RADAR: Couleurs = { gamma: 1, luminosite: 0.8, contraste: 1, saturation: 1 };

/**
 * Accord de la mosaïque colorisée de Vénus sur le radar à 75 m, mesuré de même : 0,9 × couleurs, même clarté moyenne. Son contraste,
 * deux fois plus fort, est gardé : CesiumJS le réduit en tirant chaque couleur vers le gris, ce qui délaverait ses pièces.
 */
const COULEURS_SUR_RADAR: Couleurs = { gamma: 1, luminosite: 0.9, contraste: 1, saturation: 1 };

/**
 * Accord de LROC sur Kaguya, mesuré sur 24 tuiles du niveau 3 entre 45° nord et 45° sud (1,5 million de pixels) : même clarté
 * moyenne et même contraste, soit 0,76 × LROC + 0,04, que CesiumJS écrit en luminosité 0,83 puis contraste 0,92.
 */
const LROC_SUR_KAGUYA: Couleurs = { gamma: 1, luminosite: 0.83, contraste: 0.92, saturation: 1 };

/** Une mosaïque de NASA Trek, avec ce que son service ne dit pas de lui-même. */
interface Mosaique {
  id: string;                     // identifiant stable de la source
  nom: string;                    // nom affiché de la source
  corps: string;                  // nom de l'astre dans les adresses de Trek : « Mars »
  produit: string;                // nom de la mosaïque chez Trek
  format: 'jpg' | 'png';          // format de ses tuiles ; le PNG porte la transparence des zones vides
  dernier: number;                // dernier niveau servi, lu dans ses capacités WMTS
  equipes: string;                // mission et équipes à citer
  portail: string | null;         // portail Trek de l'astre : « mars » ; null : l'astre n'en a pas, ses tuiles seules sont servies
  couleurs?: Couleurs;            // réglage, neutre par défaut
  teinte?: Teinte;                // couleurs posées sur ses tuiles grises
  poles?: [number, number];       // effacement vers les pôles
}

/**
 * Source d'une mosaïque de NASA Trek (chapitre 8 : cartes des astres) : tuiles de 256 pixels en grille géographique, deux tuiles
 * au premier niveau, ouvertes et sans clé. Au-delà de son dernier niveau, CesiumJS agrandit ce niveau.
 */
function trek({ id, nom, corps, produit, format, dernier, equipes, portail, couleurs = NEUTRE, teinte, poles }: Mosaique): Source {
  return {   // source servie
    id,                                                         // identifiant stable
    nom,                                                        // nom de la source
    grille: 'geographique',                                     // longitude et latitude à pas égaux
    tuiles: `https://trek.nasa.gov/tiles/${corps}/EQ/${produit}/1.0.0/default/default028mm/{z}/{y}/{x}.${format}`,   // WMTS de Trek : niveau, rangée, colonne
    bord: null,                                                 // la mosaïque couvre tout l'astre
    debit: null,                                                // aucune image du bord
    blanc: false,                                               // le blanc est une surface claire
    niveaux: [0, dernier],                                      // tous ses niveaux
    emprise: null,                                              // l'astre entier
    marges: [0, 0],                                             // sans contour, sans bande
    couleurs,                                                   // réglage
    teinte: teinte ?? null,                                     // couleurs posées, ou les siennes
    poles: poles ?? null,                                       // effacée vers les pôles, ou entière
    mer: null,                                                  // une image
    paquet: paquetDe(id),                                       // premiers niveaux servis par le site pour les astres de EF-313, sinon aucun
    credit: `${equipes} · ${portail ? `${corps} Trek, ` : ''}NASA Solar System Treks`,   // équipes de la mission, puis le service et son portail
    lien: `https://trek.nasa.gov/${portail ? `${portail}/` : ''}`,   // portail de l'astre, ou celui du service
  };
}

/** Couche unique d'un astre cartographié par NASA Trek ou l'USGS : son imagerie, nommée comme celle de la Terre, ses sources par ordre de priorité. */
export function imagerie(...sources: Source[]): Couche[] {
  return [{ id: 'imagerie', noms: { fr: 'Imagerie', en: 'Imagery' }, sources }];   // fond de carte par défaut (EF-204)
}

/**
 * Fonds de carte des astres solides cartographiés par NASA Trek (EF-401) : Mercure dans la mosaïque en couleurs renforcées de
 * MESSENGER, fond par défaut de l'ancienne version ; Mars dans la mosaïque en couleurs de Viking ; Cérès dans la mosaïque de la
 * caméra de Dawn. La Lune (EF-402) : la mosaïque de la caméra TC de Kaguya, ses zones vides comblées par celle de LROC WAC,
 * placée dessous et accordée sur elle, Kaguya s'effaçant vers les pôles de 70° à 84°, où ses bandes d'orbites diffèrent ; les deux
 * en couleurs du CGI Moon Kit. Vénus (EF-405) : la mosaïque radar à 75 m de Magellan, puis celle à 2 km, qui comble la moitié de ses
 * bandes vides, les deux en couleurs de la mosaïque colorisée, placée sous elles pour le reste ; les deux dernières sont accordées au
 * radar. Les satellites de Jupiter (EF-407), dans les mosaïques de Galileo et de Voyager, celle de Ganymède en couleurs ; Encelade
 * et Titan dans celles de Cassini. Callisto n'a pas de portail : ses tuiles seules sont servies par Trek.
 */
export const couchesTrek: Readonly<Record<string, readonly Couche[]>> = {
  mercure: imagerie(trek({ id: 'messenger-mdis-couleurs', nom: 'MESSENGER MDIS – Couleurs renforcées', corps: 'Mercury', produit: 'Mercury_MESSENGER_MDIS_Basemap_EnhancedColor_Mosaic_Global_665m', format: 'jpg', dernier: 7, equipes: 'NASA/JHUAPL/Carnegie Institution of Washington – MESSENGER MDIS', portail: 'mercury' })),   // 665 m par pixel, niveaux 0 à 7
  mars: imagerie(trek({ id: 'viking-mdim21-couleurs', nom: 'Viking MDIM 2.1 – Couleurs', corps: 'Mars', produit: 'Mars_Viking_MDIM21_ClrMosaic_global_232m', format: 'jpg', dernier: 7, equipes: 'NASA/JPL-Caltech/USGS – Viking MDIM 2.1', portail: 'mars' })),   // 232 m par pixel, niveaux 0 à 7
  ceres: imagerie(trek({ id: 'dawn-fc-2016', nom: 'Dawn FC – Mosaïque globale 2016', corps: 'Ceres', produit: 'Ceres_Dawn_FC_DLR_global_59ppd_Feb2016', format: 'jpg', dernier: 5, equipes: 'NASA/JPL-Caltech/UCLA/MPS/DLR/IDA – Dawn Framing Camera', portail: 'ceres' })),   // 59 pixels par degré, niveaux 0 à 5
  lune: imagerie(   // la Lune : Kaguya, puis LROC dessous
    trek({ id: 'kaguya-tc', nom: 'Kaguya TC – Mosaïque globale', corps: 'Moon', produit: 'Kaguya_TCortho_Mosaic_Global_4096ppd', format: 'png', dernier: 10, equipes: 'JAXA/SELENE – Kaguya Terrain Camera', portail: 'moon', teinte: COULEURS_DE_LA_LUNE, poles: [70, 84] }),   // 4 096 pixels par degré au plus fin, zones vides transparentes, niveaux 0 à 10
    trek({ id: 'lroc-wac', nom: 'LROC WAC – Mosaïque globale', corps: 'Moon', produit: 'LRO_WAC_Mosaic_Global_303ppd_v02', format: 'jpg', dernier: 8, equipes: 'NASA/GSFC/Arizona State University – LRO LROC WAC', portail: 'moon', couleurs: LROC_SUR_KAGUYA, teinte: COULEURS_DE_LA_LUNE }),   // 100 m par pixel, sans trou, niveaux 0 à 8
  ),
  io: imagerie(trek({ id: 'galileo-voyager-io', nom: 'Galileo SSI et Voyager – Mosaïque globale', corps: 'Io', produit: 'Io_GalileoSSI_Voyager_Global_Mosaic_1km', format: 'png', dernier: 4, equipes: 'NASA/JPL/USGS – Galileo SSI et Voyager', portail: 'io' })),   // 1 km par pixel, niveaux 0 à 4
  europe: imagerie(trek({ id: 'galileo-voyager-europe', nom: 'Galileo SSI et Voyager – Mosaïque globale', corps: 'Europa', produit: 'Europa_Voyager_GalileoSSI_global_mosaic_500m', format: 'png', dernier: 5, equipes: 'NASA/JPL/USGS – Galileo SSI et Voyager', portail: 'europa' })),   // 500 m par pixel, niveaux 0 à 5
  ganymede: imagerie(trek({ id: 'galileo-voyager-ganymede', nom: 'Galileo SSI et Voyager – Mosaïque en couleurs', corps: 'Ganymede', produit: 'Ganymede_Voyager_GalileoSSI_Global_ClrMosaic_1435m', format: 'png', dernier: 4, equipes: 'NASA/JPL/USGS – Galileo SSI et Voyager', portail: 'ganymede' })),   // 1 435 m par pixel, niveaux 0 à 4
  callisto: imagerie(trek({ id: 'galileo-voyager-callisto', nom: 'Galileo SSI et Voyager – Mosaïque globale', corps: 'Callisto', produit: 'Callisto_Voyager_GalileoSSI_global_mosaic_1km', format: 'png', dernier: 5, equipes: 'NASA/JPL/USGS – Galileo SSI et Voyager', portail: null })),   // 1 km par pixel, niveaux 0 à 5
  encelade: imagerie(trek({ id: 'cassini-iss-encelade', nom: 'Cassini ISS – Mosaïque globale', corps: 'Enceladus', produit: 'Enceladus_Cassini_ISS_Global_Mosaic_100m_HPF', format: 'png', dernier: 5, equipes: 'NASA/JPL/Space Science Institute – Cassini ISS', portail: 'enceladus' })),   // 100 m par pixel, relief accentué, niveaux 0 à 5
  titan: imagerie(trek({ id: 'cassini-iss-titan', nom: 'Cassini ISS – Mosaïque globale', corps: 'Titan', produit: 'Titan_ISS_P19658_Mosaic_Global_4km', format: 'png', dernier: 3, equipes: 'NASA/JPL/Space Science Institute – Cassini ISS', portail: 'titan' })),   // 4 km par pixel, à travers la brume, niveaux 0 à 3
  venus: imagerie(   // Vénus : le radar à 75 m, puis à 2 km, puis la mosaïque colorisée dessous
    trek({ id: 'magellan-sar-75m', nom: 'Magellan SAR – Mosaïque à 75 m', corps: 'Venus', produit: 'Venus_Magellan_LeftLook_mosaic_global_75m', format: 'png', dernier: 10, equipes: 'NASA/JPL/USGS – Magellan SAR', portail: 'venus', teinte: COULEURS_DE_VENUS }),   // 75 m par pixel, 16 % de bandes vides, transparentes, niveaux 0 à 10
    trek({ id: 'magellan-sar-2km', nom: 'Magellan SAR – Mosaïque à 2 km', corps: 'Venus', produit: 'Venus_Magellan_C3-MDIR_Global_Mosaic_2025m', format: 'png', dernier: 5, equipes: 'NASA/JPL/USGS – Magellan SAR, mosaïque C3-MIDR', portail: 'venus', couleurs: C3_SUR_RADAR, teinte: COULEURS_DE_VENUS }),   // 2 025 m par pixel, 7 % de vides, niveaux 0 à 5
    trek({ id: 'magellan-sar-couleurs', nom: 'Magellan SAR – Mosaïque colorisée', corps: 'Venus', produit: 'Venus_Magellan_C3-MDIR_Colorized_Global_Mosaic_4641m', format: 'png', dernier: 4, equipes: 'NASA/JPL/USGS – Magellan SAR, mosaïque colorisée', portail: 'venus', couleurs: COULEURS_SUR_RADAR }),   // 4 641 m par pixel, sans trou, niveaux 0 à 4
  ),
};
