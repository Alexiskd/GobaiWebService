import { readFileSync } from 'node:fs';                         // lecture du fichier de World Atlas
import type { Anneau, Zone } from '../contrat/cartes';         // formes servies

/** Topologie de World Atlas (format TopoJSON) : des arcs quantifiés, partagés entre pays voisins, et chaque pays fait de ces arcs. */
export interface Topologie {
  transform: { scale: [number, number]; translate: [number, number] };   // passage des entiers aux degrés
  arcs: [number, number][][];                                             // arcs, chacun écrit en écarts au point précédent
  objects: { countries: { geometries: Pays[] } };                         // pays
}

/** Un pays de la topologie : un polygone ou plusieurs, chaque anneau donné par ses numéros d'arcs. */
export interface Pays {
  id?: string;                                          // code ISO 3166 numérique, absent pour quelques territoires disputés
  type: string;                                         // « Polygon » ou « MultiPolygon »
  arcs?: number[][] | number[][][];                     // anneaux d'un polygone, ou polygones d'un multipolygone
}

/** Écart toléré entre un contour et sa version simplifiée, en degrés : environ un kilomètre, absorbé par les marges des sources. */
const TOLERANCE = 0.01;

/** Décimales gardées dans les coordonnées servies : 0,001° fait une centaine de mètres. */
const PRECISION = 1e3;

/** Simplifie un anneau fermé par l'algorithme de Douglas et Peucker : garde les points qui s'écartent du tracé simplifié de plus de la tolérance. */
export function simplifier(anneau: Anneau, tolerance: number): Anneau {
  const garde = new Uint8Array(anneau.length);                   // 1 pour un point gardé
  garde[0] = 1;                                                  // premier point
  garde[anneau.length - 1] = 1;                                  // dernier point, le même sur un anneau fermé
  const pile: [number, number][] = [[0, anneau.length - 1]];     // portions encore à examiner, sans récursion
  while (pile.length > 0) {   // une portion à la fois
    const [debut, fin] = pile.pop()!;                            // portion examinée
    const [ax, ay] = anneau[debut];                              // son début
    const [bx, by] = anneau[fin];                                // sa fin
    const longueur = Math.hypot(bx - ax, by - ay);               // longueur de la corde ; nulle sur un anneau entier
    let ecart = -1;                                              // plus grand écart à la corde
    let loin = -1;                                               // point le plus écarté
    for (let i = debut + 1; i < fin; i++) {   // points intérieurs à la portion
      const [px, py] = anneau[i];                                // point examiné
      const d = longueur > 0 ? Math.abs((by - ay) * px - (bx - ax) * py + bx * ay - by * ax) / longueur : Math.hypot(px - ax, py - ay);   // distance à la corde, ou au point de départ si la corde est nulle
      if (d > ecart) {   // nouveau plus loin
        ecart = d;                                               // retenu
        loin = i;                                                // avec sa place
      }
    }
    if (ecart <= tolerance) continue;                            // la corde suffit : les points intérieurs tombent
    garde[loin] = 1;                                             // le point le plus écarté reste
    pile.push([debut, loin], [loin, fin]);                       // et chaque moitié est examinée à son tour
  }
  return anneau.filter((_, i) => garde[i] === 1);                // anneau simplifié, dans l'ordre
}

/** Arrondit un anneau aux décimales servies et retire les points devenus doublons. */
function arrondir(anneau: Anneau): Anneau {
  const arrondi: Anneau = [];                                    // anneau arrondi
  for (const [x, y] of anneau) {   // chaque point
    const point: [number, number] = [Math.round(x * PRECISION) / PRECISION, Math.round(y * PRECISION) / PRECISION];   // une centaine de mètres près
    const avant = arrondi[arrondi.length - 1];                   // point précédent
    if (!avant || avant[0] !== point[0] || avant[1] !== point[1]) arrondi.push(point);   // un doublon n'apporte rien
  }
  return arrondi;                                                // anneau prêt à servir
}

/** Vrai si tout le contour extérieur de la zone tient dans le cadre [ouest, sud, est, nord], en degrés. */
export function dansLeCadre([exterieur]: Zone, [ouest, sud, est, nord]: readonly [number, number, number, number]): boolean {
  return exterieur.every(([x, y]) => x >= ouest && x <= est && y >= sud && y <= nord);   // chaque point du contour
}

/** Arcs de la topologie en degrés : les écarts entiers sont cumulés, puis ramenés en longitude et latitude. */
export function arcsEnDegres(topologie: Topologie): Anneau[] {
  const { scale: [ex, ey], translate: [tx, ty] } = topologie.transform;   // passage des entiers aux degrés
  return topologie.arcs.map((arc) => {   // chaque arc, décodé
    let x = 0;                                                   // abscisse entière cumulée
    let y = 0;                                                   // ordonnée entière cumulée
    return arc.map(([dx, dy]): [number, number] => [(x += dx) * ex + tx, (y += dy) * ey + ty]);   // écarts cumulés, puis degrés
  });
}

/** Polygones d'un pays, chacun une liste d'anneaux faits de numéros d'arcs ; aucun pour un pays sans géométrie. */
export function polygonesDe(pays: Pays): number[][][] {
  if (!pays.arcs) return [];                                     // pays sans géométrie
  return (pays.type === 'Polygon' ? [pays.arcs] : pays.arcs) as number[][][];   // toujours une liste de polygones
}

/**
 * Contours des pays demandés, lus dans World Atlas (Natural Earth au 1:10 000 000, importé dans le projet) : simplifiés,
 * arrondis, chaque pays gardant les zones que son filtre accepte. La clé est le code ISO 3166 numérique.
 */
export function contours(topologie: Topologie, demandes: Readonly<Record<string, (zone: Zone) => boolean>>): Map<string, Zone[]> {
  const arcs = arcsEnDegres(topologie);                          // arcs en degrés
  const anneau = (numeros: number[]): Anneau => numeros.flatMap((numero, rang) => {   // arcs mis bout à bout
    const arc = numero >= 0 ? arcs[numero] : [...arcs[~numero]].reverse();   // un numéro négatif parcourt l'arc à l'envers
    return rang === 0 ? arc : arc.slice(1);                      // chaque arc reprend le dernier point du précédent
  });
  const resultat = new Map<string, Zone[]>();                    // contours par pays
  for (const pays of topologie.objects.countries.geometries) {   // chaque pays de la topologie
    const garder = pays.id ? demandes[pays.id] : undefined;      // filtre du pays, s'il est demandé
    if (!garder || !pays.arcs) continue;                         // pays non demandé
    const zones = polygonesDe(pays)   // zones du pays
      .map((polygone) => polygone.map((numeros) => arrondir(simplifier(anneau(numeros), TOLERANCE))).filter((a) => a.length >= 4))   // anneaux simplifiés ; un anneau réduit à moins de trois côtés disparaît
      .filter((zone) => zone.length > 0 && garder(zone));        // zone sans contour, ou écartée par le filtre
    resultat.set(pays.id!, zones);                               // zones gardées
  }
  return resultat;                                               // contours prêts à servir
}

/** Lit la topologie des pays de World Atlas, installée avec le serveur (paquet `world-atlas`, données de Natural Earth). */
export function lireWorldAtlas(): Topologie {
  return JSON.parse(readFileSync(require.resolve('world-atlas/countries-10m.json'), 'utf8')) as Topologie;   // pays au 1:10 000 000
}
