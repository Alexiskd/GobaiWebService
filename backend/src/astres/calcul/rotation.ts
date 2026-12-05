import type { Rotation } from '../../contrat/astres';   // forme servie
import { siecles } from './temps';                      // temps compté depuis J2000

/** Un vecteur de l'espace. */
type Vecteur = [number, number, number];

/** Obliquité de l'écliptique J2000, en degrés : celle du repère écliptique de Horizons (84 381,448″). */
const OBLIQUITE = 84_381.448 / 3600;

/** Un terme périodique du modèle de l'UAI : son argument E, et ce qu'il ajoute au pôle et au méridien. */
export interface TermePeriodique {
  argument: readonly number[];  // E : degrés à J2000, puis degrés par jour, puis degrés par jour au carré s'il y a lieu
  alpha: number;                // ajout à l'ascension droite du pôle, en degrés, fois sin E
  delta: number;                // ajout à la déclinaison du pôle, en degrés, fois cos E
  w: number;                    // ajout au méridien d'origine, en degrés, fois sin E
}

/** Éléments de rotation de l'UAI : chaque grandeur à J2000, puis sa variation, et les termes périodiques qui comptent. */
export interface ElementsDeRotation {
  alpha: [number, number];      // ascension droite du pôle nord : degrés, puis degrés par siècle
  delta: [number, number];      // déclinaison du pôle nord : degrés, puis degrés par siècle
  w: readonly number[];         // méridien d'origine W : degrés, puis degrés par jour, puis degrés par jour au carré s'il y a lieu (Phobos)
  periodiques?: readonly TermePeriodique[];   // termes périodiques, calculés à l'instant servi
}

/** Valeur d'un polynôme de coefficients donnés, du terme constant au plus haut degré. */
function polynome(coefficients: readonly number[], x: number): number {
  return coefficients.reduceRight((somme, coefficient) => somme * x + coefficient, 0);   // méthode de Horner
}

/** Degrés en radians. */
function radians(degres: number): number {
  return (degres * Math.PI) / 180;                                // demi-tour en π
}

/** Produit vectoriel a × b. */
function croix(a: Vecteur, b: Vecteur): Vecteur {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];   // perpendiculaire aux deux
}

/** Vecteur du repère équatorial J2000 exprimé dans le repère écliptique J2000 : rotation de l'obliquité autour de l'équinoxe. */
function versEcliptique([x, y, z]: Vecteur): Vecteur {
  const cos = Math.cos(radians(OBLIQUITE));                       // cosinus de l'obliquité
  const sin = Math.sin(radians(OBLIQUITE));                       // sinus de l'obliquité
  return [x, cos * y + sin * z, -sin * y + cos * z];              // l'axe de l'équinoxe ne bouge pas
}

/**
 * Rotation servie à l'instant donné, selon le modèle de l'UAI (Archinal et al., 2018) : le pôle nord,
 * le méridien d'origine à cet instant et la vitesse de rotation. W se compte sur l'équateur de l'astre,
 * vers l'est, depuis son nœud ascendant sur l'équateur céleste, placé à l'ascension droite du pôle plus 90°.
 * Les termes périodiques sont pris à l'instant servi : ceux de la Lune bougent de moins d'un dixième de degré par jour.
 */
export function rotation({ alpha, delta, w, periodiques = [] }: ElementsDeRotation, instant: number): Rotation {
  const T = siecles(instant);                                     // siècles depuis J2000 (TT)
  const jours = T * 36_525;                                       // jours depuis J2000
  const ajout = { alpha: 0, delta: 0, w: 0 };                     // somme des termes périodiques, en degrés
  for (const terme of periodiques) {   // chaque terme
    const E = radians(polynome(terme.argument, jours));            // argument à l'instant
    ajout.alpha += terme.alpha * Math.sin(E);                     // pôle, en ascension droite
    ajout.delta += terme.delta * Math.cos(E);                     // pôle, en déclinaison
    ajout.w += terme.w * Math.sin(E);                             // méridien
  }
  const a = radians(alpha[0] + alpha[1] * T + ajout.alpha);       // ascension droite du pôle
  const d = radians(delta[0] + delta[1] * T + ajout.delta);       // déclinaison du pôle
  const W = radians((polynome(w, jours) + ajout.w) % 360);        // méridien d'origine
  const pole: Vecteur = [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)];   // pôle nord, repère équatorial
  const noeud: Vecteur = [-Math.sin(a), Math.cos(a), 0];          // nœud ascendant, à α + 90° sur l'équateur céleste
  const est = croix(pole, noeud);                                 // 90° plus à l'est sur l'équateur de l'astre
  const meridien = noeud.map((n, k) => n * Math.cos(W) + est[k] * Math.sin(W)) as Vecteur;   // méridien d'origine à l'instant
  return { debut: instant, pole: versEcliptique(pole), meridien: versEcliptique(meridien), vitesse: w[1] + 2 * (w[2] ?? 0) * jours };   // dans le repère des orbites, vitesse du méridien à l'instant
}
