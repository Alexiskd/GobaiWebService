/**
 * Contrat des cartes : les couches servies avec chaque astre (EF-301, EF-302).
 * Le navigateur charge les tuiles directement chez chaque source, sans clé (chapitre 8).
 */

/** Un anneau de contour : suite de points [longitude, latitude] en degrés, refermée sur son premier point. */
export type Anneau = [number, number][];

/** Une zone : son contour extérieur, puis ses trous. */
export type Zone = Anneau[];

/** Réglage des couleurs d'une source, appliqué par CesiumJS à chacune de ses tuiles (EF-304, EF-308). */
export interface Couleurs {
  gamma: number;                  // 1 : inchangé ; plus petit, les tons moyens foncent sans toucher au noir ni au blanc
  luminosite: number;             // multiplie chaque couleur ; 1 : inchangé
  contraste: number;              // écarte les tons du gris moyen ; 1 : inchangé
  saturation: number;             // 0 : gris ; 1 : inchangé
}

/**
 * Lecture d'une source de la carte marine (EF-305) : le navigateur tire de ses images la profondeur de chaque pixel,
 * puis la peint avec la rampe, ombrée par le relief du fond. La terre et les hauts-fonds restent à l'imagerie.
 */
export interface Mer {
  lecture: 'etirements' | 'palette';               // étirements : l'altitude étirée sur trois bandes (océan, talus, plateau) ; palette : couleurs du service, lues sur sa palette
  etirements: number[];                            // profondeur en m couverte par chaque bande, de la plus large à la plus fine : 0 à cette profondeur et au-delà, 255 au niveau de la mer ; vide pour une palette
  palette: [number, number, number, number][];     // [rouge, vert, bleu, profondeur en m] de la palette du service, de la plus profonde à la moins profonde ; vide pour les étirements
  rampe: [number, number, number, number][];       // [profondeur en m, rouge, vert, bleu] de la carte marine, de la plus profonde à la moins profonde
}

/** Grille des tuiles d'une source : Web Mercator (EPSG:3857), une tuile au premier niveau ; ou géographique, longitude et latitude à pas égaux, deux tuiles au premier niveau, comme NASA Trek. */
export type Grille = 'web-mercator' | 'geographique';

/** Couleurs du monde entier, posées sur les tuiles grises d'une source : leur clarté reste, la teinte et la saturation viennent de l'image (EF-402). */
export interface Teinte {
  nom: string;                    // nom de la source, le même dans toutes les langues
  image: string;                  // adresse de l'image équirectangulaire, importée dans le projet
  credit: string;                 // attribution demandée par la source
  lien: string;                   // page de la source
}

/** Une source d'imagerie, en tuiles de 256 pixels. */
export interface Source {
  id: string;                     // identifiant stable : « ign-orthophotos »
  nom: string;                    // nom de la source, le même dans toutes les langues
  grille: Grille;                 // découpage de ses tuiles ; Web Mercator pour une source qui a une emprise ou une carte marine
  tuiles: string;                 // adresse d'une tuile, avec {z}, {x} et {y}, ou pour un WMS de la grille géographique son cadre {westDegrees}, {southDegrees}, {eastDegrees}, {northDegrees}, que CesiumJS remplit ; pour la carte marine, son cadre {ouest}, {sud}, {est}, {nord} en mètres Web Mercator et son côté {cote} en pixels
  bord: string | null;            // adresse d'une image du bord de l'emprise, avec son cadre {ouest}, {sud}, {est}, {nord} en mètres Web Mercator et son côté {cote} en pixels ; null : les tuiles servent aussi au bord
  debit: number | null;           // images du bord demandées par seconde, au plus, sous la limite du service ; null : sans limite
  blanc: boolean;                 // le blanc pur marque l'absence de donnée dans les images du bord : il devient transparent
  niveaux: [number, number];      // premier et dernier niveaux de zoom où la source est dessinée
  emprise: Zone[] | null;         // zones couvertes ; null : le monde entier
  marges: [number, number];       // en km : la bande du bord commence à cette distance à l'intérieur du contour et finit à cette distance à l'extérieur
  couleurs: Couleurs;             // réglage qui donne à la source la colorimétrie commune
  teinte: Teinte | null;          // couleurs posées sur ses tuiles grises, en grille géographique ; null : ses propres couleurs
  poles: [number, number] | null; // latitudes en degrés où la source commence à s'effacer vers les pôles, puis a disparu, laissant voir celles de dessous ; null : entière partout
  mer: Mer | null;                // lecture des profondeurs d'une source de la carte marine ; null : une photo
  paquet: Paquet | null;          // premiers niveaux hébergés dans le projet (EF-313) ; null : toutes les tuiles chez la source
  credit: string;                 // attribution demandée par la licence, telle que la source l'écrit
  lien: string;                   // page de la source
}

/**
 * Paquet d'une source (EF-313) : ses premiers niveaux, hébergés dans le projet et servis par le site, sans dépendre de la source ;
 * au-delà, ses tuiles viennent d'elle. Une tuile de carte marine y garde sa bande de garde, comme chez la source.
 */
export interface Paquet {
  tuiles: string;                 // adresse d'une tuile sur le site, avec {z}, {x} et {y}
  dernier: number;                // dernier niveau du paquet
}

/** Une couche : un fond de carte présenté seul, fusion de ses sources (EF-301). */
export interface Couche {
  id: string;                     // identifiant stable : « imagerie »
  noms: { fr: string; en: string };   // nom affiché dans la fenêtre Données, selon la langue
  sources: Source[];              // de la plus prioritaire à la moins prioritaire, toutes dans la même grille ; la dernière couvre le monde entier
}

/**
 * Un calque : des traits posés sur le fond de carte (EF-306), montrés selon l'altitude de la caméra, sans interrupteur (4.1).
 * Les rues viennent de tuiles vectorielles ; les frontières et les littoraux, des traits servis par le serveur.
 */
export interface Calque {
  id: 'rues' | 'frontieres' | 'littoraux';   // nature des traits : elle fixe leur dessin
  nom: string;                    // nom de la source, le même dans toutes les langues
  adresse: string;                // rues : description des tuiles vectorielles (TileJSON) ; frontières et littoraux : traits servis par le serveur
  niveaux: [number, number];      // premier niveau de tuile dessiné et dernier niveau des données : au-delà, ce niveau est agrandi
  apparition: [number, number] | null;   // altitudes en m : invisible au-dessus de la première, entier sous la seconde ; null : visible de loin
  disparition: [number, number] | null;  // altitudes en m : entier au-dessus de la première, invisible sous la seconde ; null : visible de près
  credit: string;                 // attribution demandée par la licence
  lien: string;                   // page de la source
}

/**
 * Relief d'un astre (EF-307, EF-1204) : ses altitudes, en tuiles d'images Web Mercator, posées sur le globe au zoom seulement,
 * sans exagération. Il monte en fondu quand la caméra descend, sans interrupteur (4.1, ENF-22).
 */
export interface Relief {
  nom: string;                    // nom de la source, le même dans toutes les langues
  grille: Grille;                 // découpage de ses tuiles
  tuiles: string;                 // adresse d'une tuile, avec {z}, {x} et {y}
  encodage: 'terrarium';          // lecture des altitudes : rouge × 256 + vert + bleu / 256 − 32 768, en m
  niveaux: [number, number];      // premier niveau de tuile lu, quand le relief commence à monter, et dernier niveau des données : au-delà, il est agrandi
  apparition: [number, number];   // altitudes de la caméra en m : globe lisse au-dessus de la première, relief entier sous la seconde
  plancher: number | null;        // altitude la plus basse dessinée, en m : sur la Terre, la mer, posée au niveau zéro ; null : aucune
  credit: string;                 // attribution demandée par la licence, telle que la source l'écrit
  lien: string;                   // page de la source
}

/** Lumières de la nuit d'un astre (EF-310) : des tuiles d'images Web Mercator, posées sur sa face de nuit seulement. */
export interface Lumieres {
  nom: string;                    // nom de la source, le même dans toutes les langues
  tuiles: string;                 // adresse d'une tuile, avec {z}, {x} et {y}
  niveaux: [number, number];      // premier et dernier niveaux servis
  paquet: Paquet | null;          // premiers niveaux hébergés dans le projet (EF-313) ; null : toutes les tuiles chez la source
  credit: string;                 // attribution demandée par la source
  lien: string;                   // page de la source
}

/** Nuages fixes d'un astre (EF-310) : une image du monde entier, équirectangulaire, en gris ; la clarté de chaque pixel est l'opacité d'un nuage blanc. */
export interface Nuages {
  nom: string;                    // nom de la source, le même dans toutes les langues
  image: string;                  // adresse de l'image, importée dans le projet
  credit: string;                 // attribution demandée par la source
  lien: string;                   // page de la source
}

/**
 * Ombre d'un astre (EF-310, EF-311) : le jour et la nuit dessinés par CesiumJS, avec les lumières de la nuit et des nuages fixes.
 * Les trois s'effacent ensemble, en fondu, quand la caméra descend ; le bouton Ombre retire l'ombre et les lumières (6.5).
 */
export interface Ombre {
  disparition: [number, number];  // altitudes de la caméra en m : entière au-dessus de la première, effacée sous la seconde
  lumieres: Lumieres | null;      // lumières de la nuit, visibles sur la face de nuit seulement ; null : une nuit noire
  nuages: Nuages | null;          // nuages fixes ; null : aucun
}

/** Lieu nommé sur un astre, à son centre (EF-312). */
export interface Lieu {
  noms: { fr: string; en: string };   // nom affiché, selon la langue
  longitude: number;              // centre du lieu, en degrés
  latitude: number;               // de même
}

/** Noms des continents d'un astre (EF-312) : chacun au centre de son continent, écrit sans tuile, effacé en descendant. */
export interface Continents {
  lieux: Lieu[];                  // un lieu par continent
  disparition: [number, number];  // altitudes de la caméra en m : entiers au-dessus de la première, effacés sous la seconde
  nom: string;                    // nom de la source
  credit: string;                 // attribution demandée par la source
  lien: string;                   // page de la source
}

/** Traits de World Atlas servis par GET /api/v1/cartes/traits : frontières et littoraux, et les pays qu'ils bordent. */
export interface Traits {
  echelle: number;                // degrés par unité des coordonnées entières
  arcs: number[][];               // chaque arc : longitude et latitude de son premier point, puis les écarts au point précédent
  frontieres: number[];           // arcs partagés par deux pays ; les autres sont des littoraux
  pays: number[][][];             // polygones des pays, chacun fait d'anneaux, chaque anneau une suite d'arcs (~n : l'arc n parcouru à l'envers)
}
