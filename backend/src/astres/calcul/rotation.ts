import type { Rotation } from '../../contrat/astres';   // forme servie
import { siecles } from './temps';                      // temps compté depuis J2000

/** Un vecteur de l'espace. */
type Vecteur = [number, number, number];

/** Obliquité de l'écliptique J2000, en degrés : celle du repère écliptique de Horizons (84 381,448″). */
const OBLIQUITE = 84_381.448 / 3600;

/** Éléments de rotation de l'UAI : chaque grandeur à J2000, puis sa variation. */
export interface ElementsDeRotation {
  alpha: [number, number];      // ascension droite du pôle nord : degrés, puis degrés par siècle
  delta: [number, number];      // déclinaison du pôle nord : degrés, puis degrés par siècle
  w: [number, number];          // méridien d'origine W : degrés, puis degrés par jour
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
 */
export function rotation({ alpha, delta, w }: ElementsDeRotation, instant: number): Rotation {
  const T = siecles(instant);                                     // siècles depuis J2000 (TT)
  const a = radians(alpha[0] + alpha[1] * T);                     // ascension droite du pôle
  const d = radians(delta[0] + delta[1] * T);                     // déclinaison du pôle
  const W = radians((w[0] + w[1] * T * 36_525) % 360);            // méridien d'origine, jours comptés depuis J2000
  const pole: Vecteur = [Math.cos(d) * Math.cos(a), Math.cos(d) * Math.sin(a), Math.sin(d)];   // pôle nord, repère équatorial
  const noeud: Vecteur = [-Math.sin(a), Math.cos(a), 0];          // nœud ascendant, à α + 90° sur l'équateur céleste
  const est = croix(pole, noeud);                                 // 90° plus à l'est sur l'équateur de l'astre
  const meridien = noeud.map((n, k) => n * Math.cos(W) + est[k] * Math.sin(W)) as Vecteur;   // méridien d'origine à l'instant
  return { debut: instant, pole: versEcliptique(pole), meridien: versEcliptique(meridien), vitesse: w[1] };   // dans le repère des orbites
}
