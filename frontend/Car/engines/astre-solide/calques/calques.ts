import type { Calque } from '@contrat/cartes';                              // calque servi
import { ImageryLayer, type Request, Resource, UrlTemplateImageryProvider, type WebMercatorTilingScheme } from 'cesium';   // briques de CesiumJS
import { palette } from '../../../Fairing/theme/palette.js';                 // gris de la cartographie et noir de la palette
import { planifier } from '../planification.ts';                           // dessin par tranches, entre deux images
import { lireTuile, type CalqueLu } from './mvt.ts';                        // lecture des tuiles vectorielles
import { dessinerRues, echelle, POLICE } from './rues.ts';                  // dessin des rues et de leurs noms
import { cadrageDeTuile, chargerTraits, tracerTraits } from './traits.ts';  // frontières et littoraux de World Atlas

/** Côté d'une tuile dessinée, en pixels. */
const TAILLE = 256;

/** Dernier niveau des rues : au-delà du dernier niveau des données, la même tuile vectorielle est redessinée plus fine, jusqu'ici. */
const DERNIER = 19;

/** Calques lus dans les tuiles d'OpenMapTiles : les tracés des voies et leurs noms. */
const ROUTES = new Set(['transportation', 'transportation_name']);

/** Tuiles vectorielles gardées en mémoire : une tuile du dernier niveau sert à toutes les tuiles plus fines qu'elle couvre. */
const GARDEES = 64;

/** Marge autour d'une tuile dans laquelle les traits sont cherchés, en degrés : un trait qui frôle le bord y est quand même. */
const MARGE = 0.01;

/** Image rendue pour une tuile sans trait : CesiumJS la tient pour chargée et n'y dessine rien, sans requête. */
const VIDE = document.createElement('canvas');
VIDE.width = 1;                                                             // un pixel transparent suffit
VIDE.height = 1;                                                            // de même en hauteur

/** Une tuile manquée garde l'image de son parent, sans rien écrire en console (ENF-21) : CesiumJS n'écrit que si personne n'écoute. */
function ignorer(): void {}

/** Toile d'une tuile, avec son pinceau. */
function toile(): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const element = document.createElement('canvas');                         // tuile
  element.width = TAILLE;                                                   // largeur
  element.height = TAILLE;                                                  // hauteur
  const pinceau = element.getContext('2d');                                 // dessin 2D
  if (!pinceau) throw new Error('dessin 2D indisponible');                  // la tuile garde l'image de son parent
  return [element, pinceau];                                                // toile prête
}

/**
 * Frontières ou littoraux de World Atlas (EF-306) : en gris clair sur un liseré sombre pour les frontières, en nacre, plus
 * discrets, pour les littoraux (charte p. 6). Les traits sont chargés une fois, puis chaque tuile trace ceux qui la touchent.
 */
class TraitsDuMonde extends UrlTemplateImageryProvider {
  readonly #calque: Calque;                                                 // calque servi

  constructor(calque: Calque, decoupage: WebMercatorTilingScheme) {   // calque et grille des tuiles
    super({ url: calque.adresse, tilingScheme: decoupage, maximumLevel: calque.niveaux[1], hasAlphaChannel: true });   // au-delà du dernier niveau, CesiumJS agrandit ce niveau
    this.#calque = calque;                                                  // calque gardé
  }

  requestImage(x: number, y: number, niveau: number): Promise<HTMLCanvasElement> {   // une tuile demandée par CesiumJS
    const frontieres = this.#calque.id === 'frontieres';                    // frontières, ou littoraux
    return chargerTraits(this.#calque.adresse).then((reseau) => planifier(() => {   // traits chargés, puis tuile dessinée entre deux images
      const [element, pinceau] = toile();                                   // tuile vierge
      pinceau.beginPath();                                                  // chemin neuf
      tracerTraits(pinceau, reseau, frontieres, cadrageDeTuile(x, y, niveau, TAILLE), MARGE);   // traits de la tuile
      pinceau.lineJoin = 'round';                                           // angles arrondis
      pinceau.lineCap = 'round';                                            // bouts arrondis
      if (frontieres) {   // frontières : un trait clair sur un liseré sombre
        pinceau.strokeStyle = palette.nuit.bg;                              // liseré, le noir de la palette
        pinceau.globalAlpha = 0.45;                                         // à demi
        pinceau.lineWidth = 2.75;                                           // de part et d'autre du trait
        pinceau.stroke();                                                   // liseré posé
        pinceau.globalAlpha = 1;                                            // trait entier
        pinceau.strokeStyle = palette.carto.g80;                            // gris clair
        pinceau.lineWidth = 1.25;                                           // trait fin
      } else {   // littoraux : un trait discret
        pinceau.strokeStyle = palette.carto.nacre;                          // nacre : les traits discrets posés sur le globe
        pinceau.globalAlpha = 0.55;                                         // discret sur la photo
        pinceau.lineWidth = 1;                                              // trait fin
      }
      pinceau.stroke();                                                     // trait posé
      return element;                                                       // tuile dessinée
    }));
  }
}

/** Promesse du chargement de la police des noms : une fois pour toutes les tuiles. */
let police: Promise<unknown> | null = null;

/**
 * Rues et routes d'OpenFreeMap (EF-306) : l'adresse des tuiles vectorielles est lue dans leur description, chaque tuile est lue
 * puis dessinée entre deux images. Au-delà du dernier niveau des données, la tuile de ce niveau est redessinée plus fine :
 * les traits et les noms restent nets jusqu'au sol.
 */
class RuesDuMonde extends UrlTemplateImageryProvider {
  readonly #calque: Calque;                                                 // calque servi
  #gabarit: string | null = null;                                           // adresse des tuiles, avec {z}, {x} et {y}, une fois lue dans leur description
  readonly #tuiles = new Map<string, Promise<Map<string, CalqueLu>>>();     // tuiles lues, de la moins récemment demandée à la plus récente

  constructor(calque: Calque, decoupage: WebMercatorTilingScheme) {   // calque et grille des tuiles
    super({ url: calque.adresse, tilingScheme: decoupage, maximumLevel: DERNIER, hasAlphaChannel: true });   // tuiles dessinées jusqu'au niveau le plus fin
    this.#calque = calque;                                                  // calque gardé
    Resource.fetchJson({ url: calque.adresse })?.then((description) => {   // description des tuiles (TileJSON)
      this.#gabarit = (description as { tiles?: string[] }).tiles?.[0] ?? null;   // première adresse annoncée
    }).catch(ignorer);                                                      // description absente : aucune rue, en silence
  }

  /**
   * Tuile vectorielle lue, gardée en mémoire ; la plus ancienne part quand il y en a trop. Rien si CesiumJS repousse la requête
   * ou si l'adresse des tuiles n'est pas encore connue : la tuile sera redemandée à l'image suivante.
   */
  #lire(x: number, y: number, z: number, requete?: Request): Promise<Map<string, CalqueLu>> | undefined {
    const cle = `${z}/${x}/${y}`;                                           // clé de la tuile
    const gardee = this.#tuiles.get(cle);                                   // déjà lue ?
    if (gardee) {   // tuile en mémoire
      this.#tuiles.delete(cle);                                             // retirée…
      this.#tuiles.set(cle, gardee);                                        // …et remise à la place la plus récente
      return gardee;                                                        // même lecture
    }
    if (!this.#gabarit) return undefined;                                   // adresse des tuiles pas encore lue
    const octets = new Resource({ url: this.#gabarit.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y)), request: requete }).fetchArrayBuffer();   // tuile chez OpenFreeMap
    if (!octets) return undefined;                                          // requête repoussée par CesiumJS
    const lue = octets.then((tampon) => planifier(() => lireTuile(new Uint8Array(tampon ?? new ArrayBuffer(0)), ROUTES)));   // lue entre deux images
    lue.catch(() => this.#tuiles.delete(cle));                              // échec : la tuile sera redemandée
    this.#tuiles.set(cle, lue);                                             // gardée
    if (this.#tuiles.size > GARDEES) this.#tuiles.delete(this.#tuiles.keys().next().value!);   // la plus ancienne part
    return lue;                                                             // lecture en cours
  }

  requestImage(x: number, y: number, niveau: number, requete?: Request): Promise<HTMLCanvasElement> | undefined {   // une tuile demandée par CesiumJS
    const [premier, donnees] = this.#calque.niveaux;                        // premier niveau dessiné, dernier niveau des données
    if (niveau < premier) return Promise.resolve(VIDE);                     // trop loin : aucune rue
    const z = Math.min(niveau, donnees);                                    // niveau de la tuile vectorielle
    const fois = 2 ** (niveau - z);                                         // tuiles dessinées par côté de la tuile vectorielle
    const lue = this.#lire(Math.floor(x / fois), Math.floor(y / fois), z, fois === 1 ? requete : undefined);   // une tuile agrandie part sans la requête de CesiumJS : ses voisines l'attendent aussi
    police ??= document.fonts.load(`500 12px ${POLICE}`).catch(ignorer);    // police des noms chargée une fois
    return lue?.then((calques) => police!.then(() => planifier(() => {   // tuile lue et police prête : dessin entre deux images
      const [element, pinceau] = toile();                                   // tuile vierge
      dessinerRues(pinceau, calques, niveau, (etendue) => echelle(x, y, niveau, z, etendue, TAILLE), TAILLE);   // voies et noms
      return element;                                                       // tuile dessinée
    })));
  }
}

/**
 * Couche de CesiumJS pour un calque (EF-306) : frontières et littoraux de World Atlas, ou rues et routes d'OpenFreeMap.
 * Elle reste cachée tant que l'altitude ne la demande pas : le globe règle son opacité à chaque image (4.1).
 */
export function creerCalque(calque: Calque, decoupage: WebMercatorTilingScheme): ImageryLayer {
  const fournisseur = calque.id === 'rues' ? new RuesDuMonde(calque, decoupage) : new TraitsDuMonde(calque, decoupage);   // source des traits
  fournisseur.errorEvent.addEventListener(ignorer);                         // console vide, même sans réseau
  return new ImageryLayer(fournisseur, { show: false });                    // cachée jusqu'à la première image
}
