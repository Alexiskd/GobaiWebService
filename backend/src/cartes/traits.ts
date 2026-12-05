import { gzipSync } from 'node:zlib';                                    // compression de la réponse, faite une fois
import type { Anneau, Traits } from '../contrat/cartes';               // forme servie
import { arcsEnDegres, lireWorldAtlas, polygonesDe, simplifier, type Topologie } from './emprises';   // arcs de World Atlas

/** Écart toléré entre un trait et sa version simplifiée, en degrés : environ un kilomètre, moins d'un pixel tant que les traits sont montrés. */
const TOLERANCE = 0.01;

/** Degrés par unité des coordonnées servies : 0,001° fait une centaine de mètres. */
const ECHELLE = 0.001;

/** Code un arc en entiers : son premier point, puis l'écart de chaque point au précédent ; un point retombé sur le précédent disparaît. */
function coder(arc: Anneau): number[] {
  const code: number[] = [];                                            // entiers à la suite
  let x = 0;                                                            // abscisse entière du point précédent
  let y = 0;                                                            // ordonnée entière du point précédent
  for (const [longitude, latitude] of arc) {   // chaque point de l'arc
    const ix = Math.round(longitude / ECHELLE);                         // abscisse entière
    const iy = Math.round(latitude / ECHELLE);                          // ordonnée entière
    if (code.length > 0 && ix === x && iy === y) continue;              // doublon après arrondi
    code.push(ix - x, iy - y);                                          // écart au point précédent ; le premier part de zéro
    x = ix;                                                             // point retenu
    y = iy;                                                             // de même en ordonnée
  }
  return code;                                                          // arc codé
}

/**
 * Traits de World Atlas (Natural Earth au 1:10 000 000, importé dans le projet) : chaque arc simplifié et codé en entiers,
 * les arcs partagés par deux pays marqués comme frontières, les autres étant des littoraux, et les polygones des pays,
 * qui disent où est la terre (EF-305, EF-306).
 */
export function traits(topologie: Topologie): Traits {
  const usage = new Uint8Array(topologie.arcs.length);                  // nombre de pays bordés par chaque arc
  const pays: number[][][] = [];                                        // polygones de tous les pays
  for (const geometrie of topologie.objects.countries.geometries) {   // chaque pays
    for (const polygone of polygonesDe(geometrie)) {   // chacun de ses polygones
      for (const anneau of polygone) for (const numero of anneau) usage[numero >= 0 ? numero : ~numero]++;   // un numéro négatif désigne l'arc parcouru à l'envers
      pays.push(polygone);                                              // polygone gardé tel quel : les numéros d'arcs ne changent pas
    }
  }
  const arcs = arcsEnDegres(topologie).map((arc) => coder(simplifier(arc, TOLERANCE)));   // extrémités gardées : les anneaux restent fermés
  const frontieres = [...usage.keys()].filter((numero) => usage[numero] >= 2);   // arc commun à deux pays
  return { echelle: ECHELLE, arcs, frontieres, pays };                  // traits prêts à servir
}

/** Réponse servie, sous ses deux formes : construite à la première demande, pour que le démarrage reste rapide. */
let reponse: { brute: Buffer; compressee: Buffer } | null = null;

/** Traits de la Terre en JSON, bruts et compressés par gzip : un peu plus d'un mégaoctet, moins de la moitié une fois compressés. */
export function traitsServis(): { brute: Buffer; compressee: Buffer } {
  if (!reponse) {   // première demande
    const brute = Buffer.from(JSON.stringify(traits(lireWorldAtlas())));   // JSON compact
    reponse = { brute, compressee: gzipSync(brute) };                   // compressé une fois pour toutes
  }
  return reponse;                                                       // même réponse à chaque demande
}
