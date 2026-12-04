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

/** Une source d'imagerie, en projection Web Mercator. */
export interface Source {
  id: string;                     // identifiant stable : « ign-orthophotos »
  nom: string;                    // nom de la source, le même dans toutes les langues
  tuiles: string;                 // adresse d'une tuile, avec {z}, {x} et {y}
  bord: string | null;            // adresse d'une image du bord de l'emprise, avec {westProjected}, {southProjected}, {eastProjected} et {northProjected} en mètres Web Mercator ; null : les tuiles servent aussi au bord
  debit: number | null;           // images du bord demandées par seconde, au plus, sous la limite du service ; null : sans limite
  blanc: boolean;                 // le blanc pur marque l'absence de donnée dans les images du bord : il devient transparent
  niveaux: [number, number];      // premier et dernier niveaux de zoom où la source est dessinée
  emprise: Zone[] | null;         // zones couvertes ; null : le monde entier
  marges: [number, number];       // en km : la bande du bord commence à cette distance à l'intérieur du contour et finit à cette distance à l'extérieur
  couleurs: Couleurs;             // réglage qui donne à la source la colorimétrie commune
  credit: string;                 // attribution demandée par la licence, telle que la source l'écrit
  lien: string;                   // page de la source
}

/** Une couche : un fond de carte présenté seul, fusion de ses sources (EF-301). */
export interface Couche {
  id: string;                     // identifiant stable : « imagerie »
  sources: Source[];              // de la plus prioritaire à la moins prioritaire ; la dernière couvre le monde entier
}
