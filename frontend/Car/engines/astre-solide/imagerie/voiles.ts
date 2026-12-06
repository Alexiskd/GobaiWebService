import type { Lumieres, Nuages } from '@contrat/cartes';                  // lumières de la nuit et nuages servis
import { type Ellipsoid, ImageryLayer, SingleTileImageryProvider, type WebMercatorTilingScheme } from 'cesium'; // briques de CesiumJS
import { Fournisseur } from './sources.ts';                              // imagerie dont les premiers niveaux viennent d'un paquet (EF-313)

/**
 * Clarté gardée par une image de nuit au plus fort du mélange de CesiumJS, près du terminateur : la couche de nuit y pèse 0,65 et
 * l'ombrage y garde 0,65 de la lumière ; sur la face de nuit, elle pèse 1 et l'ombrage garde 0,3. Les lumières en sont éclaircies
 * d'autant : elles ne brillent jamais plus que leur image, pas de bande claire au terminateur, et la face de nuit en garde 70 %.
 */
const MELANGE = 0.65 * 0.65;

/** Opacité des nuages sur la face de nuit, l'ombre entière : à peine visibles, ils laissent passer les lumières des villes. */
export const NUAGES_DE_NUIT = 0.15;

/** Une tuile manquée reste vide, sans rien écrire en console (ENF-21) : CesiumJS n'écrit que si personne n'écoute. */
function ignorer(): void {}

/**
 * Lumières de la nuit (EF-310) : CesiumJS les mêle à l'imagerie selon l'éclairage, sur la face de nuit seulement, et l'ombrage
 * les assombrit comme le reste : elles sont éclaircies pour ne jamais dépasser leur clarté propre. Le globe règle leur opacité.
 */
export function creerLumieres(lumieres: Lumieres, decoupage: WebMercatorTilingScheme): ImageryLayer {
  const fournisseur = new Fournisseur({ url: lumieres.tuiles, tilingScheme: decoupage, minimumLevel: lumieres.niveaux[0], maximumLevel: lumieres.niveaux[1] }, lumieres.paquet);   // premiers niveaux dans leur paquet ; au-delà du dernier niveau, CesiumJS agrandit ce niveau
  fournisseur.errorEvent.addEventListener(ignorer);                       // console vide, même sans réseau
  return new ImageryLayer(fournisseur, { dayAlpha: 0, nightAlpha: 1, brightness: 1 / MELANGE, show: false });   // invisibles de jour, à leur clarté de nuit ; cachées jusqu'à la première image
}

/** Image du monde entier, donnée telle quelle à CesiumJS comme son unique tuile. */
class ImageDuMonde extends SingleTileImageryProvider {
  readonly #toile: HTMLCanvasElement;                                     // image prête

  constructor(toile: HTMLCanvasElement, adresse: string, ellipsoide: Ellipsoid) {   // image, adresse d'origine et astre
    super({ url: adresse, tileWidth: toile.width, tileHeight: toile.height, ellipsoid: ellipsoide });   // le monde entier, en une tuile
    this.#toile = toile;                                                  // gardée pour CesiumJS
  }

  requestImage(): Promise<HTMLCanvasElement> {   // la tuile demandée par CesiumJS
    return Promise.resolve(this.#toile);                                  // toujours la même : rien à recharger
  }
}

/**
 * Nuit d'un astre sans lumières de la nuit (EF-409) : du noir posé sur sa face de nuit seulement, aussi noire que celle de sa sphère
 * three.js, éclairée par le seul Soleil ; CesiumJS y laisserait 0,3 de la lumière du jour. Le globe règle son opacité.
 */
export function creerNuit(ellipsoide: Ellipsoid): ImageryLayer {
  const toile = document.createElement('canvas');                         // un pixel noir et opaque, étiré sur tout le globe
  toile.width = 1;                                                        // un pixel suffit
  toile.height = 1;                                                       // de même en hauteur
  toile.getContext('2d')?.fillRect(0, 0, 1, 1);                           // noir : la couleur de départ du pinceau
  return new ImageryLayer(new ImageDuMonde(toile, 'nuit', ellipsoide), { dayAlpha: 0, nightAlpha: 1, show: false });   // une tuile pour tout le globe, jamais demandée au réseau ; invisible de jour, cachée jusqu'à la première image
}

/** Lit l'image des nuages : chaque pixel gris devient un nuage blanc, aussi opaque que le gris est clair. */
async function lireNuages(nuages: Nuages, ellipsoide: Ellipsoid): Promise<ImageDuMonde> {
  const image = await createImageBitmap(await (await fetch(nuages.image)).blob());   // image servie par le site, décodée
  const toile = document.createElement('canvas');                         // nuages prêts pour CesiumJS
  toile.width = image.width;                                              // taille de l'image
  toile.height = image.height;                                            // de même en hauteur
  const pinceau = toile.getContext('2d', { willReadFrequently: true });   // dessin en mémoire, lu pixel à pixel
  if (!pinceau) throw new Error('dessin 2D indisponible');                // les nuages restent absents, sans message
  pinceau.drawImage(image, 0, 0);                                         // image grise
  image.close();                                                          // image décodée libérée
  const pixels = pinceau.getImageData(0, 0, toile.width, toile.height);   // ses pixels
  const donnees = pixels.data;                                            // rouge, vert, bleu et opacité de chacun
  for (let p = 0; p < donnees.length; p += 4) {   // chaque pixel
    donnees[p + 3] = donnees[p];                                          // le gris devient l'opacité
    donnees[p] = donnees[p + 1] = donnees[p + 2] = 255;                   // et la couleur, du blanc
  }
  pinceau.putImageData(pixels, 0, 0);                                     // nuages blancs sur fond transparent
  return new ImageDuMonde(toile, nuages.image, ellipsoide);               // une tuile pour tout le globe
}

/** Nuages fixes (EF-310 ; chapitre 13 : pas de nuages en temps réel) : à peine visibles sur la face de nuit. Le globe règle leur opacité. */
export function creerNuages(nuages: Nuages, ellipsoide: Ellipsoid): ImageryLayer {
  const couche = ImageryLayer.fromProviderAsync(lireNuages(nuages, ellipsoide), { nightAlpha: NUAGES_DE_NUIT, show: false });   // posée tout de suite, dessinée quand l'image est prête
  couche.errorEvent.addEventListener(ignorer);                            // image absente : pas de nuages, console vide
  return couche;                                                          // couche réglée
}
