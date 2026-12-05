import type { Grille, Relief } from '@contrat/cartes';                   // relief servi avec l'astre, et grille de ses tuiles
import { type Ellipsoid, EllipsoidTerrainProvider, HeightmapTerrainData, type Request, Resource, type TerrainData } from 'cesium';   // briques de CesiumJS
import { planifier } from '../planification.ts';                         // travail par tranches entre deux images
import { altitudesTerrarium, carreau, echantillonner, TAILLE, tuilesDuCarreau } from './terrarium.ts';   // lecture des tuiles d'altitude

/** Points par côté d'un carreau de relief : 33 × 33 altitudes, bords compris, soit 32 intervalles. */
const COTE = 33;

/**
 * Niveaux d'écart entre un carreau et ses tuiles d'altitude, selon leur grille : une tuile de 256 pixels couvre 8 carreaux de large,
 * un pixel par intervalle. Une tuile Web Mercator a la largeur de deux tuiles géographiques du même niveau, d'où un niveau de moins.
 */
const ECARTS: Readonly<Record<Grille, number>> = { 'web-mercator': 2, geographique: 3 };

/** Tuiles d'altitude décodées gardées en mémoire, environ 6 Mo : chacune sert des dizaines de carreaux voisins. */
const GARDEES = 48;

/** Tuiles d'altitude en route en même temps, au plus : au-delà, CesiumJS redemande le carreau à l'image suivante. */
const EN_VOL = 8;

/** Erreur d'un carreau : il garde l'altitude de son parent, sans rien écrire en console (ENF-21). */
function ignorer(): void {}

/** Toile de lecture des tuiles d'altitude, partagée : les lectures se suivent, une par tranche. */
let toile: CanvasRenderingContext2D | null = null;

/** Altitudes d'une image Terrarium reçue, au mètre. */
function decoder(image: ImageBitmap | HTMLImageElement): Int16Array {
  if (!toile) {   // première lecture
    const element = document.createElement('canvas');                   // toile de la taille d'une tuile
    element.width = TAILLE;                                             // largeur
    element.height = TAILLE;                                            // hauteur
    toile = element.getContext('2d', { willReadFrequently: true });     // dessin en mémoire, lu pixel à pixel
  }
  if (!toile) throw new Error('dessin 2D indisponible');                // le carreau compte cette tuile comme la mer
  toile.drawImage(image, 0, 0);                                         // image posée telle quelle
  if ('close' in image) image.close();                                  // mémoire de l'image rendue aussitôt
  const altitudes = new Int16Array(TAILLE * TAILLE);                    // une altitude par pixel
  altitudesTerrarium(toile.getImageData(0, 0, TAILLE, TAILLE).data, altitudes);   // couleurs lues, altitudes calculées
  return altitudes;                                                     // tuile prête
}

/**
 * Relief d'un astre (EF-307, EF-1204) : la grille géographique de CesiumJS, avec la même finesse que le globe lisse, si bien que
 * les tuiles d'imagerie restent celles d'avant. Avant le premier niveau servi, chaque carreau reste lisse et rien n'est demandé ;
 * ensuite, ses altitudes sont lues sans exagération sur les tuiles Terrarium au pas de son maillage, un pixel par intervalle :
 * plus fines, elles ne serviraient pas. Un carreau dont les tuiles ne sont pas encore arrivées est redemandé par CesiumJS à
 * l'image suivante, sans attendre : la demande ne bloque jamais le dessin. Ses tuiles arrivées, il se lit aussitôt, en moins d'une
 * milliseconde, sans passer après les dessins de tuiles : rien ne s'affiche à son niveau tant qu'il manque.
 */
class ReliefTerrarium extends EllipsoidTerrainProvider {
  readonly #relief: Relief;                                             // source servie
  readonly #tuiles = new Map<string, Int16Array | null>();              // tuiles décodées, de la plus ancienne à la plus récente ; null : absente
  readonly #enVol = new Set<string>();                                  // tuiles demandées, pas encore arrivées

  constructor(relief: Relief, ellipsoide: Ellipsoid) {   // source et astre
    super({ ellipsoid: ellipsoide });                                   // grille géographique posée sur l'astre, finesse du globe lisse
    this.#relief = relief;                                              // source gardée
    this.errorEvent.addEventListener(ignorer);                          // CesiumJS n'écrit que si personne n'écoute
  }

  requestTileGeometry(x: number, y: number, niveau: number, requete?: Request): Promise<TerrainData> | undefined {   // un carreau demandé par CesiumJS
    const { niveaux: [premier, dernier], grille } = this.#relief;       // niveaux et grille des tuiles d'altitude
    const z = Math.min(niveau - ECARTS[grille], dernier);               // tuiles au pas du maillage ; au-delà des données, agrandies
    if (z < premier) return super.requestTileGeometry(x, y, niveau, requete);   // relief pas encore visible : carreau lisse
    const cadre = carreau(x, y, niveau);                                // cadre du carreau, en degrés
    const [x0, x1, y0, y1] = tuilesDuCarreau(cadre, z, grille);         // tuiles qui le couvrent
    const lues = new Map<number, Int16Array | null>();                  // ses tuiles, sous une clé numérique : lues pixel après pixel
    let pret = true;                                                    // toutes ses tuiles sont arrivées
    for (let tx = x0; tx <= x1; tx++) {   // chaque colonne
      for (let ty = y0; ty <= y1; ty++) {   // chaque rangée
        const tuile = this.#tuile(z, tx, ty);                           // tuile arrivée, ou demandée
        if (tuile === undefined) pret = false;                          // pas encore là
        else lues.set(tx * 2 ** z + ty, tuile);                         // gardée pour ce carreau
      }
    }
    if (!pret) return undefined;                                        // CesiumJS redemandera le carreau ; son parent reste dessiné
    const hauteurs = new Float32Array(COTE * COTE);                     // altitudes du carreau
    echantillonner(cadre, z, grille, COTE, (tx, ty) => lues.get(tx * 2 ** z + ty) ?? null, this.#relief.plancher, hauteurs);   // lues sur ses tuiles
    return Promise.resolve(new HeightmapTerrainData({ buffer: hauteurs, width: COTE, height: COTE }));   // carreau prêt pour CesiumJS
  }

  /** Tuile d'altitude décodée ; null si elle manque ; undefined tant qu'elle n'est pas arrivée, sa demande partant d'ici. */
  #tuile(z: number, x: number, y: number): Int16Array | null | undefined {
    const cle = `${z}/${x}/${y}`;                                       // nom de la tuile
    const gardee = this.#tuiles.get(cle);                               // déjà décodée ?
    if (gardee !== undefined) {   // en mémoire
      this.#tuiles.delete(cle);                                         // retirée…
      this.#tuiles.set(cle, gardee);                                    // …puis remise à la fin : la plus récente
      return gardee;                                                    // altitudes, ou absence
    }
    if (this.#enVol.has(cle) || this.#enVol.size >= EN_VOL) return undefined;   // déjà en route, ou trop de demandes à la fois
    const adresse = this.#relief.tuiles.replace('{z}', String(z)).replace('{x}', String(x)).replace('{y}', String(y));   // adresse de la tuile
    const image = new Resource({ url: adresse }).fetchImage({ preferImageBitmap: true, skipColorSpaceConversion: true });   // couleurs reçues telles quelles
    if (!image) return undefined;                                       // demande refusée : elle repartira
    this.#enVol.add(cle);                                               // en route
    image.then((recue) => planifier(() => decoder(recue))).catch(() => null).then((altitudes) => {   // décodée entre deux images ; perdue : la mer
      this.#enVol.delete(cle);                                          // arrivée
      this.#tuiles.set(cle, altitudes);                                 // gardée
      if (this.#tuiles.size > GARDEES) this.#tuiles.delete(this.#tuiles.keys().next().value ?? '');   // la plus ancienne oubliée
    });
    return undefined;                                                   // pas encore là
  }
}

/** Relief posé sous l'imagerie d'un astre : CesiumJS le demande carreau par carreau, selon la caméra (EF-309). */
export function creerRelief(relief: Relief, ellipsoide: Ellipsoid): EllipsoidTerrainProvider {
  return new ReliefTerrarium(relief, ellipsoide);                       // relief prêt
}
