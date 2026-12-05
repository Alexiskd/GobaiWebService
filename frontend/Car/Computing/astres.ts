import type { Astre, ListingDesAstres, Rotation, Trajet } from '@contrat/astres';   // forme du listing, écrite côté serveur

/** Un point de l'espace, en km. */
export type Point = [number, number, number];

/** Millisecondes dans un jour. */
const JOUR = 86_400_000;

/** Lit le listing des astres, une seule fois au démarrage (chapitre 2 : sobriété réseau). */
export async function lireLesAstres(): Promise<Astre[]> {
  const reponse = await fetch('/api/v1/astres');                          // route du domaine Astres
  if (!reponse.ok) throw new Error(`listing des astres : ${reponse.status}`);   // serveur indisponible
  return ((await reponse.json()) as ListingDesAstres).astres;              // astres dans l'ordre du catalogue
}

/** Point k du trajet, en km ; k peut sortir de la révolution, qui se répète. */
function point({ points, echelle }: Trajet, k: number): Point {
  const n = points.length / 3;                                             // positions par révolution
  const j = (((k % n) + n) % n) * 3;                                       // place du point, ramenée dans la révolution
  return [points[j] * echelle, points[j + 1] * echelle, points[j + 2] * echelle];   // entiers servis, remis en km
}

/** Interpolation de Catmull-Rom entre p1 (f = 0) et p2 (f = 1), avec leurs voisins p0 et p3. */
function catmullRom(p0: Point, p1: Point, p2: Point, p3: Point, f: number): Point {
  const f2 = f * f;                                                        // carré de la fraction
  const f3 = f2 * f;                                                       // cube de la fraction
  return [0, 1, 2].map((c) => 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * f + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * f2 + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * f3)) as Point; // courbe lisse passant par chaque position servie
}

/** Position d'un astre autour de son parent à l'instant donné : interpolation entre les positions calculées par le serveur (EF-102). */
export function positionRelative(trajet: Trajet, instant: number): Point {
  const n = trajet.points.length / 3;                                      // positions par révolution
  const tours = (instant - trajet.debut) / trajet.periode;                 // révolutions écoulées depuis le premier point
  const u = (tours - Math.floor(tours)) * n;                               // place dans la révolution, en nombre de positions
  const k = Math.floor(u);                                                 // position servie juste avant
  return catmullRom(point(trajet, k - 1), point(trajet, k), point(trajet, k + 1), point(trajet, k + 2), u - k); // entre elle et la suivante
}

/** Positions de tous les astres à l'instant donné, en km, centrées sur le Soleil : chaque parent est placé avant ses satellites. */
export function positions(astres: readonly Astre[], instant: number): Map<string, Point> {
  const places = new Map<string, Point>();                                 // positions par identifiant
  for (const { id, parent, trajet } of astres) {   // ordre du catalogue
    const centre = parent ? places.get(parent) : undefined;                // position du parent, déjà calculée
    const relative = trajet ? positionRelative(trajet, instant) : ([0, 0, 0] as Point);   // le Soleil reste au centre
    places.set(id, centre ? [centre[0] + relative[0], centre[1] + relative[1], centre[2] + relative[2]] : relative);   // position absolue
  }
  return places;                                                           // une position par astre
}

/** Tracé d'une orbite autour du parent : la révolution entière, « finesse » points entre deux positions servies, refermée sur son départ (EF-104). */
export function trace(trajet: Trajet, finesse: number): Float32Array {
  const n = trajet.points.length / 3;                                      // positions servies par révolution
  const sommets = new Float32Array((n * finesse + 1) * 3);                 // x, y, z de chaque point du tracé, plus le retour au départ
  for (let k = 0; k < n; k += 1) {   // chaque intervalle entre deux positions servies
    const voisins = [point(trajet, k - 1), point(trajet, k), point(trajet, k + 1), point(trajet, k + 2)] as const;   // quatre positions qui guident la courbe
    for (let s = 0; s < finesse; s += 1) sommets.set(catmullRom(...voisins, s / finesse), (k * finesse + s) * 3);   // points intermédiaires
  }
  sommets.set(sommets.subarray(0, 3), n * finesse * 3);                    // dernier point sur le premier : la boucle se ferme
  return sommets;                                                          // ligne continue, une révolution
}

/** Produit vectoriel a × b. */
function croix(a: Point, b: Point): Point {
  return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];   // perpendiculaire aux deux
}

/**
 * Demi-axes du globe d'un astre : CesiumJS ne dessine que des ellipsoïdes de révolution, sans quoi il écarte toutes leurs tuiles.
 * Les deux demi-axes équatoriaux d'un astre triaxial, comme Io ou Mimas, sont remplacés par leur moyenne ; le polaire reste.
 */
export function revolution([a, b, c]: readonly [number, number, number]): [number, number, number] {
  const equateur = (a + b) / 2;                                            // demi-axe équatorial moyen
  return [equateur, equateur, c];                                          // ellipsoïde de révolution autour du pôle
}

/**
 * Axes d'un astre à l'instant donné, dans le repère écliptique J2000 : le méridien d'origine à l'équateur, le méridien
 * 90° plus à l'est, puis le pôle nord. Le méridien servi tourne autour du pôle à la vitesse servie.
 */
export function axes({ debut, pole, meridien, vitesse }: Rotation, instant: number): [Point, Point, Point] {
  const angle = ((vitesse * (instant - debut)) / JOUR) * (Math.PI / 180);   // rotation depuis l'instant servi, en radians
  const est = croix(pole, meridien);                                       // 90° à l'est du méridien servi
  const origine = [0, 1, 2].map((k) => meridien[k] * Math.cos(angle) + est[k] * Math.sin(angle)) as Point;   // méridien d'origine à l'instant
  return [origine, croix(pole, origine), pole];                             // repère direct de l'astre
}
