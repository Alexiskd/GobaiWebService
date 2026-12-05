import type { Astre } from '@contrat/astres';                           // forme du listing
import type { Point } from '../../Computing/astres.ts';                 // point de l'espace, en km

/** Distance entre deux points, en km. */
function ecart(a: Point, b: Point): number {
  return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);             // distance euclidienne
}

/**
 * Astre de référence de la caméra (EF-106) : l'astre « le plus lourd le plus proche », celui dont la sphère d'influence
 * (le périvolume) contient la caméra ; s'il y en a plusieurs, la plus petite ; s'il n'y en a aucune, le Soleil.
 */
export function reference(astres: readonly Astre[], places: ReadonlyMap<string, Point>, camera: Point): Astre | undefined {
  let retenu: Astre | undefined = astres.find(({ parent }) => parent === null);   // le Soleil, dont l'influence s'étend partout
  let rayon = Infinity;                                                  // rayon de l'influence retenue
  for (const astre of astres) {   // chaque astre qui a un périvolume
    const place = places.get(astre.id);                                  // sa position
    if (!place || astre.perivolume === null || astre.perivolume >= rayon) continue;   // pas de périvolume, ou plus grand que le retenu
    if (ecart(place, camera) < astre.perivolume) {   // la caméra est dans sa sphère d'influence
      retenu = astre;                                                    // astre plus local
      rayon = astre.perivolume;                                          // influence plus petite
    }
  }
  return retenu;                                                         // astre de référence
}

/** Astres affichés (EF-206) : l'astre de référence et ceux de son périvolume ; autour du Soleil, tous. */
export function affiches(astres: readonly Astre[], places: ReadonlyMap<string, Point>, centre: Astre): Set<string> {
  const origine = places.get(centre.id);                                 // position de l'astre de référence
  return new Set(astres.filter(({ id }) => {   // astres gardés
    const place = places.get(id);                                        // position de l'astre
    return id === centre.id || centre.perivolume === null || (!!place && !!origine && ecart(place, origine) < centre.perivolume); // dans l'influence de la référence
  }).map(({ id }) => id));                                               // leurs identifiants
}

/** Sphère qui peut cacher un autre astre. */
export interface Obstacle {
  centre: Point;                                                         // position, en km
  rayon: number;                                                         // plus grand demi-axe, en km
}

/** Dit si la cible est cachée par l'un des obstacles, vue depuis l'œil : un astre passé derrière un autre (EF-105). */
export function cache(oeil: Point, cible: Point, obstacles: readonly Obstacle[]): boolean {
  const longueur = ecart(cible, oeil);                                   // distance de l'œil à la cible
  const direction = [0, 1, 2].map((k) => (cible[k] - oeil[k]) / longueur);   // direction du regard
  return obstacles.some(({ centre, rayon }) => {   // un obstacle suffit
    const vers = [0, 1, 2].map((k) => centre[k] - oeil[k]);              // de l'œil au centre de l'obstacle
    const avance = vers[0] * direction[0] + vers[1] * direction[1] + vers[2] * direction[2];   // distance le long du regard
    if (avance <= 0 || avance >= longueur) return false;                 // derrière l'œil, ou derrière la cible
    const cote = Math.hypot(vers[0] - avance * direction[0], vers[1] - avance * direction[1], vers[2] - avance * direction[2]); // écart au regard
    return cote < rayon;                                                 // le regard traverse l'obstacle
  });
}

/** Repère placé à l'écran. */
export interface Place {
  id: string;                                                            // astre du repère
  x: number;                                                             // abscisse, en pixels
  y: number;                                                             // ordonnée, en pixels
  poids: number;                                                         // paramètre gravitationnel : le plus lourd passe devant
}

/** Repères gardés quand ils se chevauchent : du plus lourd au plus léger, un repère trop près d'un repère déjà gardé est retiré. */
export function desencombrer(places: readonly Place[], espace: number): Set<string> {
  const gardes: Place[] = [];                                            // repères gardés
  for (const place of [...places].sort((a, b) => b.poids - a.poids)) {   // du plus lourd au plus léger
    if (gardes.every(({ x, y }) => Math.hypot(place.x - x, place.y - y) >= espace)) gardes.push(place);   // assez loin de tous les autres
  }
  return new Set(gardes.map(({ id }) => id));                            // identifiants gardés
}
