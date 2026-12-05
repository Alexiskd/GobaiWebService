import type { Zone } from '@contrat/cartes';                               // zones servies, en degrés

/** Place d'une tuile par rapport à l'emprise d'une source. */
export type Place = 'dedans' | 'bord' | 'dehors';

/** Cadre en degrés. */
export interface Cadre {
  ouest: number;        // longitude du bord ouest
  sud: number;          // latitude du bord sud
  est: number;          // longitude du bord est
  nord: number;         // latitude du bord nord
}

/** Anneau prêt aux calculs : ses points à plat (longitude, latitude, longitude…) et son cadre. */
interface Contour {
  points: Float64Array; // coordonnées à la suite, l'anneau refermé sur son premier point
  cadre: Cadre;         // pour écarter d'un coup un anneau lointain
}

/** Emprise d'une source, préparée une fois pour toutes ses tuiles. */
export type Emprise = readonly Contour[];

/** Kilomètres par degré de latitude. */
const KM_PAR_DEGRE = 111.32;

/** Circonférence de la projection Web Mercator à l'équateur, en km. */
const CIRCONFERENCE = 40_075.016_686;

/** Met les zones servies à plat, avec le cadre de chaque anneau : trous et contours extérieurs se traitent de même (règle pair-impair). */
export function preparer(zones: readonly Zone[]): Emprise {
  return zones.flat().map((anneau) => {   // chaque anneau, extérieur ou trou
    const points = new Float64Array(anneau.flat());               // longitude, latitude, longitude…
    const cadre = { ouest: Infinity, sud: Infinity, est: -Infinity, nord: -Infinity };   // cadre agrandi point après point
    for (const [x, y] of anneau) {   // chaque point
      cadre.ouest = Math.min(cadre.ouest, x);                     // plus à l'ouest
      cadre.sud = Math.min(cadre.sud, y);                         // plus au sud
      cadre.est = Math.max(cadre.est, x);                         // plus à l'est
      cadre.nord = Math.max(cadre.nord, y);                       // plus au nord
    }
    return { points, cadre };                                     // anneau prêt
  });
}

/** Latitude, en degrés, d'une ligne de tuiles Web Mercator (bord haut de la ligne y au niveau donné). */
function latitude(y: number, niveau: number): number {
  return (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / 2 ** niveau))) * 180) / Math.PI;   // projection inverse
}

/** Cadre d'une tuile Web Mercator, en degrés. */
export function cadreDeTuile(x: number, y: number, niveau: number): Cadre {
  const largeur = 360 / 2 ** niveau;                              // largeur d'une tuile en longitude
  return { ouest: x * largeur - 180, est: (x + 1) * largeur - 180, nord: latitude(y, niveau), sud: latitude(y + 1, niveau) };   // bords de la tuile
}

/** Cadre élargi d'une distance au sol, en km, dans les quatre directions. */
function elargir({ ouest, sud, est, nord }: Cadre, km: number): Cadre {
  const dLat = km / KM_PAR_DEGRE;                                 // degrés de latitude
  const dLon = km / (KM_PAR_DEGRE * Math.max(0.05, Math.cos((Math.max(Math.abs(sud), Math.abs(nord)) * Math.PI) / 180)));   // degrés de longitude, comptés à la latitude où ils sont le plus courts
  return { ouest: ouest - dLon, sud: sud - dLat, est: est + dLon, nord: nord + dLat };   // cadre élargi
}

/** Cadre de toute l'emprise, élargi d'une distance au sol en km : au-delà, la source n'a rien à dessiner. */
export function etendue(emprise: Emprise, km: number): Cadre {
  const tout = { ouest: Infinity, sud: Infinity, est: -Infinity, nord: -Infinity };   // cadre agrandi anneau après anneau
  for (const { cadre } of emprise) {   // chaque anneau
    tout.ouest = Math.min(tout.ouest, cadre.ouest);               // plus à l'ouest
    tout.sud = Math.min(tout.sud, cadre.sud);                     // plus au sud
    tout.est = Math.max(tout.est, cadre.est);                     // plus à l'est
    tout.nord = Math.max(tout.nord, cadre.nord);                  // plus au nord
  }
  return elargir(tout, km);                                       // avec la marge
}

/** Vrai si les deux cadres se touchent. */
function seTouchent(a: Cadre, b: Cadre): boolean {
  return a.ouest <= b.est && b.ouest <= a.est && a.sud <= b.nord && b.sud <= a.nord;   // recouvrement sur les deux axes
}

/** Vrai si le segment touche le cadre (découpage de Liang et Barsky). */
function coupe(x0: number, y0: number, x1: number, y1: number, { ouest, sud, est, nord }: Cadre): boolean {
  const dx = x1 - x0;                                             // avancée en longitude
  const dy = y1 - y0;                                             // avancée en latitude
  let debut = 0;                                                  // part du segment où il entre dans le cadre
  let fin = 1;                                                    // part où il en sort
  for (const [p, q] of [[-dx, x0 - ouest], [dx, est - x0], [-dy, y0 - sud], [dy, nord - y0]]) {   // les quatre bords du cadre
    if (p === 0) {   // segment parallèle à ce bord
      if (q < 0) return false;                                    // et tout entier du mauvais côté
      continue;                                                   // sinon ce bord ne le coupe pas
    }
    const t = q / p;                                              // part du segment où il croise ce bord
    if (p < 0) debut = Math.max(debut, t);                        // il entre par ce bord
    else fin = Math.min(fin, t);                                  // il sort par ce bord
    if (debut > fin) return false;                                // il sort avant d'entrer : il passe à côté
  }
  return true;                                                    // une part du segment est dans le cadre
}

/** Vrai si un trait du contour touche le cadre. */
function touche(emprise: Emprise, cadre: Cadre): boolean {
  for (const { points, cadre: autour } of emprise) {   // chaque anneau
    if (!seTouchent(autour, cadre)) continue;                     // anneau lointain : écarté d'un coup
    for (let i = 2; i < points.length; i += 2) {   // chaque côté de l'anneau
      if (coupe(points[i - 2], points[i - 1], points[i], points[i + 1], cadre)) return true;   // ce côté passe dans le cadre
    }
  }
  return false;                                                   // aucun trait dans le cadre
}

/** Vrai si le point est dans l'emprise (règle pair-impair : un point dans un trou est dehors). */
export function contient(emprise: Emprise, lon: number, lat: number): boolean {
  let dedans = false;                                             // nombre impair de traversées : dedans
  for (const { points, cadre } of emprise) {   // chaque anneau
    if (lat < cadre.sud || lat > cadre.nord || lon > cadre.est) continue;   // un rayon vers l'est ne peut pas le traverser
    for (let i = 2; i < points.length; i += 2) {   // chaque côté
      const [x0, y0, x1, y1] = [points[i - 2], points[i - 1], points[i], points[i + 1]];   // ses deux bouts
      if (y0 > lat !== y1 > lat && lon < ((x1 - x0) * (lat - y0)) / (y1 - y0) + x0) dedans = !dedans;   // le rayon vers l'est traverse ce côté
    }
  }
  return dedans;                                                  // place du point
}

/**
 * Place d'une tuile : « dedans » si, élargie de la marge intérieure, elle tient tout entière dans le contour ; « dehors » si,
 * élargie de la marge extérieure, elle ne le touche pas ; « bord » sinon. Les marges sont en km.
 */
export function classer(emprise: Emprise, x: number, y: number, niveau: number, [interieur, exterieur]: readonly [number, number]): Place {
  const tuile = cadreDeTuile(x, y, niveau);                       // cadre de la tuile
  const centre = contient(emprise, (tuile.ouest + tuile.est) / 2, (tuile.sud + tuile.nord) / 2);   // centre de la tuile dans le contour
  if (!centre && !touche(emprise, elargir(tuile, exterieur))) return 'dehors';   // loin de tout contour
  if (centre && !touche(emprise, elargir(tuile, interieur))) return 'dedans';    // loin de tout bord, à l'intérieur
  return 'bord';                                                  // près d'un bord
}

/** Pixels de tuile par km au sol, au centre de la tuile. */
export function pixelsParKm(y: number, niveau: number, taille: number): number {
  const centre = (latitude(y, niveau) + latitude(y + 1, niveau)) / 2;   // latitude du centre
  return (taille * 2 ** niveau) / (CIRCONFERENCE * Math.cos((centre * Math.PI) / 180));   // le km au sol s'allonge vers les pôles sur la carte
}

/** Ce que le tracé demande à un contexte de dessin : un chemin fait de lignes. */
export interface Trace {
  moveTo(x: number, y: number): void;    // début d'un anneau
  lineTo(x: number, y: number): void;    // côté suivant
  closePath(): void;                     // anneau refermé
}

/** Trace dans le chemin du contexte les anneaux proches de la tuile, en pixels de la tuile : de quoi découper le bord. */
export function tracer(emprise: Emprise, x: number, y: number, niveau: number, taille: number, marge: number, chemin: Trace): void {
  const proche = elargir(cadreDeTuile(x, y, niveau), marge);      // anneaux plus loin que la marge : sans effet sur la tuile
  const n = 2 ** niveau;                                          // tuiles par côté du monde, à ce niveau
  for (const { points, cadre } of emprise) {   // chaque anneau
    if (!seTouchent(cadre, proche)) continue;                     // trop loin pour compter
    for (let i = 0; i < points.length; i += 2) {   // chaque point de l'anneau
      const px = (((points[i] + 180) / 360) * n - x) * taille;    // abscisse en pixels de la tuile
      const phi = (points[i + 1] * Math.PI) / 180;                // latitude en radians
      const py = (((1 - Math.asinh(Math.tan(phi)) / Math.PI) / 2) * n - y) * taille;   // ordonnée en pixels de la tuile, vers le bas
      if (i === 0) chemin.moveTo(px, py);                         // début de l'anneau
      else chemin.lineTo(px, py);                                 // côté suivant
    }
    chemin.closePath();                                           // anneau refermé
  }
}
