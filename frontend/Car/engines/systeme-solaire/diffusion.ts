import type { Atmosphere } from '@contrat/astres';                         // atmosphère servie avec l'astre
import type { Point } from '../../Computing/astres.ts';                  // vecteur de l'espace

/** Marge de la coquille dessinée autour du haut de l'atmosphère : ses facettes, posées sous la sphère, passent toutes au-dessus du haut. */
const MARGE = 1.01;

/** Ce que le calcul de la diffusion reçoit d'une atmosphère, en km et par km. */
export interface Parametres {
  coquille: number;                       // rayon de la sphère dessinée, en km
  haut: number;                           // rayon du haut de l'atmosphère, en km
  reference: [number, number, number];    // demi-axes de la surface de référence : le sol, ou le sommet des nuages, en km
  rayleigh: [number, number, number];     // diffusion des molécules au niveau de référence, par km
  mie: [number, number, number];          // diffusion des particules, par km
  extinction: [number, number, number];   // extinction des particules, par km
  hauteurRayleigh: number;                // hauteur d'échelle des molécules, en km
  hauteurMie: number;                     // hauteur d'échelle des particules, en km
}

/** Paramètres du calcul tirés de l'atmosphère servie et des demi-axes de l'astre en km : les coefficients passent du mètre au kilomètre. */
export function parametres(atmosphere: Atmosphere, rayons: readonly [number, number, number]): Parametres {
  const dessus = atmosphere.nuages?.sommet ?? 0;                          // la diffusion se compte au-dessus des nuages, ou du sol
  const haut = Math.max(...rayons) + atmosphere.sommet;                   // sphère qui contient toute l'atmosphère
  const parKm = (valeurs: readonly number[]): [number, number, number] => [valeurs[0] * 1000, valeurs[1] * 1000, valeurs[2] * 1000];   // du mètre au kilomètre
  return {   // en km et par km
    coquille: haut * MARGE,                                               // un peu plus grande que le haut
    haut,                                                                 // haut de l'atmosphère
    reference: [rayons[0] + dessus, rayons[1] + dessus, rayons[2] + dessus],   // sol, ou sommet des nuages
    rayleigh: parKm(atmosphere.rayleigh),                                 // molécules
    mie: parKm(atmosphere.mie),                                           // particules
    extinction: parKm(atmosphere.mie.map((valeur, couleur) => valeur * atmosphere.extinctionMie[couleur])),   // particules qui diffusent ou absorbent
    hauteurRayleigh: atmosphere.hauteurRayleigh,                          // km
    hauteurMie: atmosphere.hauteurMie,                                    // km
  };
}

/**
 * Opacité de l'atmosphère selon l'altitude de la caméra au-dessus de l'astre, en km (EF-405) : entière de loin, réduite de près
 * à son opacité la plus faible, en fondu doux entre les deux altitudes ; sans réglage, entière à toute altitude.
 */
export function opaciteAuZoom(translucide: Atmosphere['translucide'], altitude: number): number {
  if (!translucide) return 1;                                             // entière à toute altitude
  const [loin, pres, minimum] = translucide;                              // altitudes du fondu et opacité de près
  const avance = Math.min(1, Math.max(0, (altitude - pres) / (loin - pres)));   // 0 de près, 1 de loin
  return minimum + (1 - minimum) * avance * avance * (3 - 2 * avance);    // fondu doux, sans à-coup (ENF-22)
}

/**
 * Direction d'où vient la lumière de l'atmosphère, vecteur unité dans le repère de l'astre : celle du Soleil quand l'ombre est
 * entière ; celle de la caméra quand le bouton Ombre l'a retirée, comme le Soleil de face qui éclaire alors les astres en entier ;
 * en fondu entre les deux (6.5, ENF-22).
 */
export function eclairage(versSoleil: Point, versCamera: Point, ombre: number): Point {
  const melange = versCamera.map((valeur, axe) => valeur + (versSoleil[axe] - valeur) * ombre);   // fondu des deux directions
  const longueur = Math.hypot(...melange);                                // nulle si elles sont opposées, à mi-fondu
  return longueur < 1e-6 ? versCamera : (melange.map((valeur) => valeur / longueur) as Point);   // vecteur unité ; à défaut, la caméra
}
