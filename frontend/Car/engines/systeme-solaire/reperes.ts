import type { Astre } from '@contrat/astres';                           // forme du listing
import { Vector3, type Mesh, type PerspectiveCamera } from 'three/webgpu';   // projection à l'écran
import type { Point } from '../../Computing/astres.ts';                 // point de l'espace, en km
import { langue } from '../../Fairing/langues/langues.ts';              // langue des noms
import { cache, desencombrer, type Obstacle, type Place } from './visibilite.ts';   // règles de visibilité

/** Rayon à l'écran, en pixels, au-delà duquel l'astre se voit lui-même : son repère s'efface. */
export const VISIBLE = 4;

/** Écart minimal entre deux repères, en pixels : en dessous, seul le plus lourd reste. */
const ESPACE = 14;

/** Couleur du point de chaque famille (charte p. 9 : satellites en violet, Soleil en or, les autres en bleu). */
const COULEURS: Record<Astre['famille'], string> = {
  etoile: 'bg-or',                                                       // le Soleil
  'planete-solide': 'bg-primary',                                        // planètes
  'planete-geante': 'bg-primary',                                        // planètes
  'planete-naine': 'bg-primary',                                         // planètes naines
  satellite: 'bg-violet',                                                // satellites naturels
};

/** Repères de la scène : un point et un nom pour chaque astre trop petit pour se voir (EF-105). */
export interface Reperes {
  mettreAJour(camera: PerspectiveCamera, corps: ReadonlyMap<string, Mesh>, montres: ReadonlySet<string>, hauteur: number): void; // place les repères de l'image
  retirer(): void;                                                       // retire les repères de la page
}

/** Crée les repères dans le conteneur de la scène, au-dessus de la toile. */
export function creerReperes(conteneur: HTMLElement, astres: readonly Astre[]): Reperes {
  const calque = document.createElement('div');                          // calque des repères
  calque.className = 'pointer-events-none absolute inset-0 overflow-hidden';   // les gestes traversent jusqu'à la toile
  calque.setAttribute('aria-hidden', 'true');                            // décor : les noms se lisent dans la fenêtre Astres
  const elements = new Map<string, HTMLElement>();                       // repère de chaque astre
  for (const { id, noms, famille } of astres) {   // un repère par astre
    const repere = document.createElement('div');                        // point et nom
    repere.dataset.astre = id;                                           // astre désigné
    repere.className = 'absolute top-0 left-0 flex items-center gap-1.5 will-change-transform';   // placé par une translation
    repere.hidden = true;                                                // caché jusqu'à la première image
    const point = document.createElement('span');                        // point de couleur
    point.className = `size-2 shrink-0 rounded-full ${COULEURS[famille]}`;   // 8 px, couleur de la famille
    const nom = document.createElement('span');                          // nom de l'astre
    nom.className = 't-caption whitespace-nowrap text-ink';              // petit texte, encre du thème
    nom.textContent = noms[langue];                                      // nom dans la langue de la visite
    repere.append(point, nom);                                           // point à gauche, nom à droite
    calque.append(repere);                                               // dans le calque
    elements.set(id, repere);                                            // retrouvé à chaque image
  }
  conteneur.append(calque);                                              // au-dessus de la toile
  const gm = new Map(astres.map(({ id, gm: poids }) => [id, poids ?? 0]));   // poids de chaque astre
  const rayons = new Map(astres.map(({ id, rayons: [a, b, c] }) => [id, Math.max(a, b, c)]));   // plus grand demi-axe
  const ecran = new Vector3();                                           // position projetée, réutilisée
  const monde = new Vector3();                                           // position d'un astre dans le repère de la caméra, réutilisée
  return {   // repères créés
    mettreAJour(camera, corps, montres, hauteur) {   // à chaque image dessinée
      const oeil: Point = [camera.position.x, camera.position.y, camera.position.z];   // position de la caméra
      const obstacles: (Obstacle & { id: string })[] = [...montres].map((id) => {   // astres affichés, seuls à pouvoir en cacher d'autres
        const mesh = corps.get(id);                                      // sphère de l'astre
        if (mesh) mesh.getWorldPosition(monde);                          // sa place dans le repère de la caméra, qui peut tourner avec la Terre
        return { id, centre: mesh ? [monde.x, monde.y, monde.z] : oeil, rayon: rayons.get(id) ?? 0 };   // sphère de l'astre
      });
      const echelle = hauteur / 2 / Math.tan((camera.fov * Math.PI) / 360);   // pixels par unité de tangente
      const places: Place[] = [];                                        // repères à placer
      for (const { id, centre, rayon } of obstacles) {   // chaque astre affiché
        const distance = Math.hypot(centre[0] - oeil[0], centre[1] - oeil[1], centre[2] - oeil[2]);   // distance à la caméra
        if ((rayon / distance) * echelle > VISIBLE) continue;            // l'astre se voit lui-même : pas de repère
        ecran.set(...centre).project(camera);                            // coordonnées normalisées de l'écran
        if (ecran.z > 1 || Math.abs(ecran.x) > 1.1 || Math.abs(ecran.y) > 1.1) continue;   // derrière la caméra ou hors de l'écran
        if (cache(oeil, centre, obstacles.filter((obstacle) => obstacle.id !== id))) continue;   // derrière un autre astre (EF-105)
        places.push({ id, x: ((ecran.x + 1) / 2) * camera.aspect * hauteur, y: ((1 - ecran.y) / 2) * hauteur, poids: gm.get(id) ?? 0 }); // en pixels
      }
      const gardes = desencombrer(places, ESPACE);                       // un seul repère par amas
      for (const { id, x, y } of places) {   // repères gardés
        const repere = elements.get(id);                                 // élément du repère
        if (!repere || !gardes.has(id)) continue;                        // retiré par le désencombrement
        repere.style.transform = `translate(${x - 4}px, ${y - 4}px)`;    // le centre du point sur l'astre
      }
      for (const [id, repere] of elements) {   // tous les repères
        const visible = gardes.has(id);                                  // gardé pour cette image
        if (repere.hidden === visible) repere.hidden = !visible;         // seuls les changements touchent la page
      }
    },
    retirer() {   // arrêt de la scène
      calque.remove();                                                   // repères retirés
    },
  };
}
