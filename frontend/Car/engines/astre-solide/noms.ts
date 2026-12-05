import type { Continents, Lieu } from '@contrat/cartes';                  // noms des continents servis
import type { Point } from '../../Computing/astres.ts';                 // point de l'espace, en km
import { langue } from '../../Fairing/langues/langues.ts';              // langue des noms
import { palette } from '../../Fairing/theme/palette.js';               // blanc de la cartographie et noir de la palette
import { fondu } from './calques/fondus.ts';                             // fondus selon une grandeur
import type { Pose } from './globe.ts';                                  // pose de la caméra dans le repère de l'astre

/** Rayon du globe à l'écran, en pixels : noms entiers au-dessus du premier, effacés sous le second. Plus petit, ils couvriraient le globe. */
const PLACE: readonly [number, number] = [150, 100];

/** Cosinus de l'angle entre la verticale d'un lieu et la direction de la caméra : nom entier au-dessus du premier, effacé sous le second. Un nom long ne déborde pas du globe. */
const HORIZON: readonly [number, number] = [0.5, 0.25];

/** Nom placé à l'écran : son centre, en pixels depuis le coin haut gauche, et son opacité. */
export interface NomPlace {
  x: number;            // abscisse du centre
  y: number;            // ordonnée du centre
  opacite: number;      // de 0, effacé, à 1
}

/** Point d'un lieu sur l'ellipsoïde de l'astre (demi-axes en km) et sa verticale, dans le repère de l'astre : méridien d'origine, est, pôle. */
export function pointDuLieu({ longitude, latitude }: Pick<Lieu, 'longitude' | 'latitude'>, [a, b, c]: readonly number[]): { point: Point; verticale: Point } {
  const lon = (longitude * Math.PI) / 180;                                // longitude, en radians
  const lat = (latitude * Math.PI) / 180;                                 // latitude géodésique, en radians
  const verticale: Point = [Math.cos(lat) * Math.cos(lon), Math.cos(lat) * Math.sin(lon), Math.sin(lat)];   // perpendiculaire au sol en ce lieu
  const etire: Point = [a * a * verticale[0], b * b * verticale[1], c * c * verticale[2]];   // la verticale étirée par les demi-axes
  const echelle = Math.sqrt(verticale[0] * etire[0] + verticale[1] * etire[1] + verticale[2] * etire[2]);   // ramène ce point sur l'ellipsoïde
  return { point: [etire[0] / echelle, etire[1] / echelle, etire[2] / echelle], verticale };   // le lieu au niveau zéro, et sa verticale
}

/** Produit scalaire de deux vecteurs. */
function scalaire(u: Point, v: Point): number {
  return u[0] * v[0] + u[1] * v[1] + u[2] * v[2];                          // somme des produits
}

/**
 * Place les noms des lieux à l'écran, vus de la caméra (EF-312) : chacun au centre de son lieu. Un nom passé derrière l'astre ou
 * hors de l'écran est caché (null) ; il s'efface en fondu vers l'horizon, quand la caméra descend sous les altitudes données,
 * et quand le globe devient trop petit à l'écran pour le porter.
 */
export function placerNoms(lieux: readonly Lieu[], rayons: readonly number[], pose: Pose, largeur: number, hauteur: number, altitude: number, disparition: readonly [number, number]): (NomPlace | null)[] {
  const { position, regard, haut, ouverture, proportions } = pose;      // caméra, en km
  const tangente = Math.tan(ouverture / 2);                               // écart vu au bord haut de l'image, par unité de distance
  const rayonEcran = (Math.max(...rayons) / Math.hypot(...position)) * (hauteur / 2 / tangente);   // rayon du globe à l'écran, en pixels
  const commune = (1 - fondu(altitude, disparition)) * (1 - fondu(rayonEcran, PLACE));   // opacité de tous les noms : altitude et taille du globe
  if (commune <= 0) return lieux.map(() => null);                         // tous effacés
  const droite: Point = [regard[1] * haut[2] - regard[2] * haut[1], regard[2] * haut[0] - regard[0] * haut[2], regard[0] * haut[1] - regard[1] * haut[0]];   // droite de l'image
  return lieux.map((lieu) => {   // chaque nom
    const { point, verticale } = pointDuLieu(lieu, rayons);              // lieu sur l'astre
    const vers: Point = [point[0] - position[0], point[1] - position[1], point[2] - position[2]];   // de la caméra au lieu
    const face = -scalaire(vers, verticale) / Math.hypot(...vers);        // 1 vu d'aplomb, 0 à l'horizon, négatif derrière l'astre
    const profondeur = scalaire(vers, regard);                            // distance le long du regard
    if (face <= 0 || profondeur <= 0) return null;                        // derrière l'astre ou derrière la caméra
    const x = ((scalaire(vers, droite) / (profondeur * tangente * proportions) + 1) / 2) * largeur;   // abscisse à l'écran
    const y = ((1 - scalaire(vers, haut) / (profondeur * tangente)) / 2) * hauteur;   // ordonnée à l'écran, vers le bas
    const opacite = commune * (1 - fondu(face, HORIZON));                 // effacé en douceur vers l'horizon
    if (opacite <= 0 || x < 0 || x > largeur || y < 0 || y > hauteur) return null;   // trop près de l'horizon, ou hors de l'écran
    return { x, y, opacite };                                             // nom placé
  });
}

/** Noms des continents posés sur le globe : placés à chaque image dessinée, cachés quand le globe ne l'est pas. */
export interface Noms {
  placer(pose: Pose, altitude: number, largeur: number, hauteur: number): void;   // place les noms vus de cette pose ; altitude de la caméra en km, écran en pixels
  cacher(): void;                                                          // cache tous les noms
  retirer(): void;                                                         // retire les noms de la page
}

/**
 * Crée les noms des continents dans le conteneur de la scène, au-dessus des toiles (EF-312) : écrits une fois, dans la langue
 * de la visite, en capitales, en blanc sur un halo sombre comme les noms des rues ; ensuite seulement déplacés, sans rechargement.
 */
export function creerNoms(conteneur: HTMLElement, { lieux, disparition }: Continents, rayons: readonly number[]): Noms {
  const calque = document.createElement('div');                          // calque des noms
  calque.className = 'pointer-events-none absolute inset-0 overflow-hidden';   // les gestes traversent jusqu'à la toile
  calque.setAttribute('aria-hidden', 'true');                            // décor posé sur le globe, comme une carte
  const elements = lieux.map(({ noms }) => {   // un nom par continent
    const nom = document.createElement('span');                          // nom du continent
    nom.className = 't-overline absolute top-0 left-0 whitespace-nowrap uppercase will-change-transform';   // surtitre en capitales, placé par une translation
    nom.style.color = palette.carto.g100;                                 // le blanc de la cartographie, le même dans les deux thèmes
    nom.style.textShadow = `0 0 2px ${palette.nuit.bg}, 0 0 4px ${palette.nuit.bg}`;   // halo sombre : lisible sur la mer comme sur la glace
    nom.textContent = noms[langue];                                       // nom dans la langue de la visite
    nom.hidden = true;                                                    // caché jusqu'à la première image
    calque.append(nom);                                                   // dans le calque
    return nom;                                                           // retrouvé à chaque image
  });
  conteneur.append(calque);                                              // au-dessus des toiles
  const cacher = (): void => {   // tous les noms cachés
    for (const nom of elements) if (!nom.hidden) nom.hidden = true;       // seuls les changements touchent la page
  };
  return {   // noms créés
    placer(pose, altitude, largeur, hauteur) {   // à chaque image où le globe est dessiné
      for (const [rang, place] of placerNoms(lieux, rayons, pose, largeur, hauteur, altitude * 1000, disparition).entries()) {   // chaque nom, à sa place
        const nom = elements[rang];                                       // élément du nom
        if (!place) {   // nom caché
          if (!nom.hidden) nom.hidden = true;                             // seuls les changements touchent la page
          continue;                                                       // nom suivant
        }
        nom.style.transform = `translate(${place.x}px, ${place.y}px) translate(-50%, -50%)`;   // le centre du nom sur le centre du continent
        nom.style.opacity = place.opacite.toFixed(2);                     // fondu
        if (nom.hidden) nom.hidden = false;                               // montré
      }
    },
    cacher,                                                               // globe caché ou arrêté
    retirer() {   // arrêt de la scène
      calque.remove();                                                    // noms retirés
    },
  };
}
