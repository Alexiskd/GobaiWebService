/**
 * Contrat des astres : le listing servi par GET /api/v1/astres.
 * Tout le calcul képlérien reste au serveur (EF-102) : l'interface ne reçoit que des positions.
 */

import type { Calque, Continents, Couche, Ombre, Relief } from './cartes';   // couches de carte, calques, relief, ombre et continents d'un astre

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

/** Rotation d'un astre sur lui-même (modèle de l'UAI) : l'interface oriente l'astre sans aucun calcul d'éphéméride. */
export interface Rotation {
  debut: number;                          // instant de la position du méridien, en millisecondes depuis le 1er janvier 1970 (UTC)
  pole: [number, number, number];         // pôle nord, vecteur unité du repère écliptique J2000
  meridien: [number, number, number];     // méridien d'origine à l'équateur à l'instant « debut », vecteur unité du même repère
  vitesse: number;                        // rotation sidérale autour du pôle, en degrés par jour
}

/** Couche de nuages opaque d'une atmosphère : de loin, elle cache le sol (Vénus). */
export interface Nuages {
  sommet: number;                           // altitude du sommet des nuages, en km : la diffusion se compte au-dessus
  couleur: [number, number, number];        // couleur des nuages éclairés de face, de 0 à 1 (sRGB) : la teinte vue à l'œil nu (EF-406)
}

/**
 * Atmosphère d'une planète solide, dessinée par three.js sur son globe (EF-406) : la lumière du Soleil diffusée par les molécules
 * (Rayleigh, qui bleuit) et par les particules (Mie, voile clair tourné vers l'avant), dont la densité décroît avec l'altitude.
 */
export interface Atmosphere {
  sommet: number;                           // altitude du haut de l'atmosphère dessinée, en km
  rayleigh: [number, number, number];       // diffusion des molécules au niveau de référence, pour le rouge, le vert et le bleu, en m⁻¹
  hauteurRayleigh: number;                  // hauteur d'échelle des molécules, en km
  mie: [number, number, number];            // diffusion des particules au niveau de référence, en m⁻¹
  extinctionMie: [number, number, number];  // extinction des particules rapportée à leur diffusion : au-delà de 1, elles absorbent aussi
  hauteurMie: number;                       // hauteur d'échelle des particules, en km
  asymetrie: number;                        // diffusion des particules vers l'avant, de 0 à 1
  nuages: Nuages | null;                    // couche de nuages opaque, ou aucune
  translucide: [number, number, number] | null;   // au zoom (EF-405) : entière au-dessus de la 1re altitude de la caméra (km), à la 3e opacité sous la 2e ; null : entière à toute altitude
}

/** Modèle 3D d'un astre de forme irrégulière, dessiné à la place de sa sphère (EF-202). */
export interface Modele {
  nom: string;                              // nom de la source, le même dans toutes les langues
  adresse: string;                          // adresse du fichier glTF binaire servi par le site : un maillage, en km, dans le repère de l'astre (x au méridien d'origine, z au pôle nord)
  credit: string;                           // attribution demandée par la source
  lien: string;                             // page de la source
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
  rotation: Rotation | null;          // orientation sur lui-même ; null tant que le serveur ne la connaît pas
  couches: Couche[];                  // couches de carte, la première étant le fond par défaut (EF-204) ; aucune pour un astre sans carte
  calques: Calque[];                  // traits posés sur le fond (EF-306), montrés selon l'altitude ; aucun pour un astre sans carte
  relief: Relief | null;              // altitudes posées sur le globe au zoom (EF-307) ; null : globe lisse
  ombre: Ombre | null;                // fondu de l'ombre au zoom, lumières de la nuit et nuages, dessinés par CesiumJS (EF-310, EF-311) ; null : aucun, la nuit du globe reste noire à toute altitude, comme celle de sa sphère (EF-409)
  continents: Continents | null;      // noms des continents, à leur centre (EF-312) ; null : aucun
  atmosphere: Atmosphere | null;      // atmosphère dessinée par three.js sur le globe (EF-406) ; null : aucune
  modele: Modele | null;              // modèle 3D dessiné à la place de la sphère (EF-202) ; null : sa sphère
}

/** Réponse de GET /api/v1/astres. */
export interface ListingDesAstres {
  astres: Astre[];      // ordre du catalogue : chaque parent avant ses satellites
}
