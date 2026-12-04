/**
 * Contrat des astres : le listing servi par GET /api/v1/astres.
 * Tout le calcul képlérien reste au serveur (EF-102) : l'interface ne reçoit que des positions.
 */

/** Famille d'un astre : l'étoile, puis les quatre familles du catalogue (EF-201). */
export type Famille =
  | 'etoile'            // le Soleil
  | 'planete-solide'    // Mercure, Vénus, la Terre, Mars
  | 'planete-geante'    // Jupiter, Saturne, Uranus, Neptune
  | 'planete-naine'     // celles que décrivent les deux listings du serveur
  | 'satellite';        // satellites naturels

/** Positions d'un astre autour de son parent sur une révolution entière, à intervalles de temps égaux. */
export interface Trajet {
  debut: number;        // instant du premier point, en millisecondes depuis le 1er janvier 1970 (UTC)
  periode: number;      // durée d'une révolution, en millisecondes : les points se répètent ensuite
  echelle: number;      // kilomètres par unité des points
  points: number[];     // x, y, z entiers à la suite, repère écliptique J2000 centré sur le parent
}

/** Un astre du listing. */
export interface Astre {
  id: string;                         // identifiant stable, en minuscules sans accent : « terre », « io »
  noms: { fr: string; en: string };   // nom affiché, selon la langue
  famille: Famille;                   // famille du catalogue
  parent: string | null;              // astre autour duquel il tourne ; null pour le Soleil
  rayons: [number, number, number];   // demi-axes en km : deux équatoriaux, puis le polaire
  sens: 'direct' | 'retrograde';      // sens de rotation sur lui-même
  gm: number | null;                  // paramètre gravitationnel en km³/s², quand le listing le donne
  perivolume: number | null;          // rayon de la sphère d'influence en km ; null pour le Soleil
  trajet: Trajet | null;              // null pour le Soleil, immobile au centre du repère
}

/** Réponse de GET /api/v1/astres. */
export interface ListingDesAstres {
  astres: Astre[];      // ordre du catalogue : chaque parent avant ses satellites
}
