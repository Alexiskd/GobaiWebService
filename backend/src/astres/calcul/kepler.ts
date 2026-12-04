import type { Trajet } from '../../contrat/astres';   // forme des positions servies

/** Éléments képlériens d'une orbite autour de l'astre parent, repère écliptique J2000 (EF-102). */
export interface Orbite {
  epoque: number;       // instant des éléments, en millisecondes depuis 1970 (UTC)
  a: number;            // demi-grand axe, en km
  e: number;            // excentricité, de 0 inclus à 1 exclu
  i: number;            // inclinaison sur l'écliptique, en degrés
  noeud: number;        // longitude du nœud ascendant, en degrés
  periastre: number;    // argument du périastre, en degrés
  anomalie: number;     // anomalie moyenne à l'époque, en degrés
  mouvement: number;    // mouvement moyen, en degrés par seconde
}

/** Plus grande valeur entière d'une coordonnée de trajet : six chiffres. */
const UNITES = 999_999;

/** Degrés vers radians. */
function radians(degres: number): number {
  return (degres * Math.PI) / 180;                               // un tour vaut 360° ou 2π
}

/** Anomalie excentrique E, solution de l'équation de Kepler E − e·sin E = M, par la méthode de Newton. */
export function excentrique(moyenne: number, e: number): number {
  const m = moyenne - 2 * Math.PI * Math.floor((moyenne + Math.PI) / (2 * Math.PI)); // ramenée entre −π et π
  let E = e < 0.8 ? m : Math.PI;                                 // départ classique selon l'excentricité
  for (let pas = 0; pas < 50; pas += 1) {                        // la convergence prend quelques pas
    const correction = (E - e * Math.sin(E) - m) / (1 - e * Math.cos(E)); // pas de Newton
    E -= correction;                                             // nouvelle estimation
    if (Math.abs(correction) < 1e-13) break;                     // précision de la machine atteinte
  }
  return E;                                                      // anomalie excentrique, en radians
}

/** Position d'un astre autour de son parent à l'instant donné, en km, repère écliptique J2000. */
export function position(orbite: Orbite, instant: number): [number, number, number] {
  const moyenne = radians(orbite.anomalie + (orbite.mouvement * (instant - orbite.epoque)) / 1000); // anomalie moyenne à l'instant
  const E = excentrique(moyenne, orbite.e);                      // anomalie excentrique
  const x = orbite.a * (Math.cos(E) - orbite.e);                 // abscisse dans le plan de l'orbite, vers le périastre
  const y = orbite.a * Math.sqrt(1 - orbite.e ** 2) * Math.sin(E); // ordonnée dans le plan de l'orbite
  const [cn, sn] = [Math.cos(radians(orbite.noeud)), Math.sin(radians(orbite.noeud))];         // nœud ascendant
  const [cp, sp] = [Math.cos(radians(orbite.periastre)), Math.sin(radians(orbite.periastre))]; // périastre
  const [ci, si] = [Math.cos(radians(orbite.i)), Math.sin(radians(orbite.i))];                 // inclinaison
  return [                                                      // coordonnées dans le repère de l'écliptique
    (cn * cp - sn * sp * ci) * x + (-cn * sp - sn * cp * ci) * y,   // trois rotations : périastre, inclinaison, nœud
    (sn * cp + cn * sp * ci) * x + (-sn * sp + cn * cp * ci) * y,   // même composition, axe y de l'écliptique
    sp * si * x + cp * si * y,                                      // hauteur au-dessus de l'écliptique
  ];
}

/** Trajet d'une révolution entière à partir de l'instant donné : n positions à intervalles de temps égaux. */
export function trajet(orbite: Orbite, debut: number, n: number): Trajet {
  const periode = 360_000 / orbite.mouvement;                    // un tour, en millisecondes
  const positions = Array.from({ length: n }, (_, k) => position(orbite, debut + (k * periode) / n)).flat(); // x, y, z à la suite
  const echelle = Math.max(...positions.map(Math.abs)) / UNITES; // la coordonnée la plus grande tient en six chiffres
  return { debut, periode, echelle, points: positions.map((valeur) => Math.round(valeur / echelle)) }; // entiers, plus courts à servir
}
