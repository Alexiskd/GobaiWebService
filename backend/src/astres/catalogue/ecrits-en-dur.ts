import type { Orbite } from '../calcul/kepler';   // éléments képlériens
import type { ElementsDeRotation } from '../calcul/rotation';   // rotation sur lui-même
import { siecles } from '../calcul/temps';       // temps compté depuis J2000
import type { Physique } from '../sources/usgs';  // même forme que le listing USGS

/** Unité astronomique, en km (UAI 2012). */
const UA = 149_597_870.7;

/** Secondes dans un siècle julien. */
const SIECLE = 36_525 * 86_400;

/** Précession générale en longitude, en degrés par siècle : ramène l'équinoxe de la date à celui de J2000. */
const PRECESSION = 5029.0966 / 3600;

/** Éléments approchés d'une planète : demi-grand axe (UA), excentricité, inclinaison, longitudes moyenne, du périhélie et du nœud (degrés). */
type Approches = [a: number, e: number, i: number, L: number, perihelie: number, noeud: number];

/**
 * Orbite d'une planète par les éléments approchés du JPL (E. M. Standish, table 1, valable de 1800 à 2050) :
 * valeurs à J2000, plus leur variation par siècle.
 */
function approchee(valeurs: Approches, variations: Approches, instant: number): Orbite {
  const T = siecles(instant);                                     // siècles depuis J2000
  const [a, e, i, L, perihelie, noeud] = valeurs.map((valeur, k) => valeur + variations[k] * T); // éléments du jour
  return {                                                        // éléments képlériens du jour
    epoque: instant,                                              // éléments valables à cet instant
    a: a * UA,                                                    // demi-grand axe en km
    e, i, noeud,                                                  // excentricité, inclinaison, nœud
    periastre: perihelie - noeud,                                 // argument du périhélie
    anomalie: L - perihelie,                                      // anomalie moyenne
    mouvement: (variations[3] - variations[4]) / SIECLE,          // vitesse de l'anomalie moyenne, en degrés par seconde
  };
}

/**
 * Orbite moyenne de la Lune autour de la Terre (J. Meeus, Astronomical Algorithms, chapitre 47),
 * nœud ramené de l'équinoxe de la date à celui de J2000.
 */
function lune(instant: number): Orbite {
  const T = siecles(instant);                                     // siècles depuis J2000
  const longitude = 218.3164477 + 481267.88123421 * T;            // longitude moyenne
  const anomalie = 134.9633964 + 477198.8675055 * T;              // anomalie moyenne
  const noeud = 125.0445479 - 1934.1362891 * T;                   // nœud ascendant, qui recule en 18,6 ans
  return {                                                        // éléments moyens du jour
    epoque: instant,                                              // éléments valables à cet instant
    a: 384_400,                                                   // distance moyenne Terre–Lune, en km
    e: 0.0549,                                                    // excentricité moyenne
    i: 5.145396,                                                  // inclinaison sur l'écliptique
    noeud: noeud - PRECESSION * T,                                // nœud compté depuis l'équinoxe J2000
    periastre: longitude - anomalie - noeud,                      // argument du périgée, indépendant de l'équinoxe
    anomalie,                                                     // anomalie moyenne
    mouvement: 477198.8675055 / SIECLE,                           // mois anomalistique, en degrés par seconde
  };
}

/** Ce qu'un astre écrit en dur fournit sans aucun listing. */
export interface EcritEnDur extends Physique {
  gm: number;                                                     // paramètre gravitationnel, en km³/s² (DE440)
  orbite: ((instant: number) => Orbite) | null;                   // orbite à l'instant donné ; null pour le Soleil
  rotation?: ElementsDeRotation;                                  // rotation sur lui-même, pour un astre dessiné avec ses cartes
}

/** Les seuls astres écrits en dur (EF-103) : ils restent affichés même si aucune source ne répond. Tailles UAI 2015. */
export const ecritsEnDur: Readonly<Record<string, EcritEnDur>> = {
  soleil: { rayons: [695_700, 695_700, 695_700], sens: 'direct', gm: 132_712_440_041.279_42, orbite: null }, // centre du repère
  venus: {                                                        // planète au sens de rotation rétrograde
    rayons: [6051.8, 6051.8, 6051.8], sens: 'retrograde', gm: 324_858.592,  // taille et masse
    orbite: (instant) => approchee(                               // éléments approchés de Vénus
      [0.72333566, 0.00677672, 3.39467605, 181.9790995, 131.60246718, 76.67984255],  // valeurs à J2000
      [0.0000039, -0.00004107, -0.0007889, 58517.81538729, 0.00268329, -0.27769418], // variations par siècle
      instant),                                                   // instant demandé
  },
  terre: {                                                        // la Terre, placée au barycentre Terre–Lune
    rayons: [6378.1366, 6378.1366, 6356.7519], sens: 'direct', gm: 398_600.435_507, // taille et masse
    orbite: (instant) => approchee(                               // éléments approchés du barycentre Terre–Lune
      [1.00000261, 0.01671123, -0.00001531, 100.46457166, 102.93768193, 0],  // valeurs à J2000
      [0.00000562, -0.00004392, -0.01294668, 35999.37244981, 0.32327364, 0], // variations par siècle
      instant),                                                   // instant demandé
    rotation: { alpha: [0, -0.641], delta: [90, -0.557], w: [190.147, 360.985_623_5] },   // UAI 2015 : pôle et méridien de Greenwich
  },
  lune: { rayons: [1737.4, 1737.4, 1737.4], sens: 'direct', gm: 4902.800_118, orbite: lune }, // orbite moyenne de Meeus
};
