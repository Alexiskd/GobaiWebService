import type { Mer, Source } from '@contrat/cartes';                       // source servie : adresses, niveaux, emprise, couleurs, lecture de la mer
import { type Ellipsoid, GeographicTilingScheme, ImageryLayer, Rectangle, type Request, Resource, UrlTemplateImageryProvider, WebMercatorTilingScheme } from 'cesium'; // briques de CesiumJS
import { cadrageDeTuile, chargerTraits, tracerPays, type Reseau } from '../calques/traits.ts';   // pays, pour retirer la terre de la carte marine
import { planifier } from '../planification.ts';                         // dessin par tranches, entre deux images
import { adoucir, adresseDuBord, GARDE, TAILLE } from './bord.ts';      // image du bord et absences de donnée
import { classer, etendue, pixelsParKm, preparer, tracer, type Emprise } from './emprise.ts';   // place des tuiles et contour
import { aDeLaMer, peindre, profondeursEtirees, profondeursPalette } from './mer.ts';   // profondeurs et peinture de la carte marine

/** Image d'une tuile, telle que CesiumJS la reçoit d'une source : image, toile ou ImageBitmap. */
type ImageDeTuile = NonNullable<Awaited<ReturnType<UrlTemplateImageryProvider['requestImage']>>>;

/** Découpages des tuiles de CesiumJS, un par grille servie (EF-401). */
export interface Grilles {
  'web-mercator': WebMercatorTilingScheme;      // une tuile au premier niveau
  geographique: GeographicTilingScheme;         // deux tuiles au premier niveau, comme NASA Trek
}

/** Découpages posés sur l'ellipsoïde d'un astre ; sans astre, sur celui de CesiumJS : les adresses des tuiles ne dépendent que de leurs numéros. */
export function creerGrilles(ellipsoide?: Ellipsoid): Grilles {
  return { 'web-mercator': new WebMercatorTilingScheme({ ellipsoid: ellipsoide }), geographique: new GeographicTilingScheme({ ellipsoid: ellipsoide }) };   // les deux grilles du contrat
}

/** Largeur du fondu au bord de l'emprise, en km : la source s'efface sur cette distance avant la fin de sa marge extérieure. */
const FONDU = 0.5;

/** Paliers du fondu au bord de l'emprise : assez pour qu'aucune marche ne se voie. */
const PALIERS = 8;

/** Image rendue pour une tuile hors de l'emprise : CesiumJS la tient pour chargée et n'y dessine rien, sans requête. */
const VIDE = document.createElement('canvas');
VIDE.width = 1;                                                           // un pixel transparent suffit
VIDE.height = 1;                                                          // de même en hauteur

/** Une tuile manquée garde l'image de son parent, sans rien écrire en console (ENF-21) : CesiumJS n'écrit que si personne n'écoute. */
function ignorer(): void {}

/** Limiteur de débit : vrai si une image de plus peut partir maintenant, sans dépasser le nombre permis par seconde. */
function limiteur(debit: number | null): () => boolean {
  const departs: number[] = [];                                           // instants des départs de la dernière seconde
  return () => {   // à chaque demande
    if (debit === null) return true;                                      // service sans limite
    const maintenant = performance.now();                                 // instant de la demande
    while (departs.length > 0 && maintenant - departs[0] >= 1000) departs.shift();   // départs de plus d'une seconde oubliés
    if (departs.length >= debit) return false;                            // débit atteint : CesiumJS redemandera à l'image suivante
    departs.push(maintenant);                                             // départ compté
    return true;                                                          // l'image peut partir
  };
}

/**
 * Découpe une image du bord : ne garde que l'intérieur du contour élargi de la marge extérieure, la source s'effaçant en fondu
 * à la fin de sa marge. Quand le blanc marque l'absence de donnée, il devient transparent et les photos s'effacent en fondu
 * à son approche, vu sur l'image élargie de sa bande de garde. Les limites suivent les contours et les photos, jamais le découpage
 * des tuiles (EF-308).
 */
async function decouper(image: ImageDeTuile, emprise: Emprise, x: number, y: number, niveau: number, marge: number, garde: number | null): Promise<ImageDeTuile> {
  const toile = document.createElement('canvas');                         // tuile découpée
  toile.width = TAILLE;                                                   // côté d'une tuile
  toile.height = TAILLE;                                                  // de même en hauteur
  const contexte = toile.getContext('2d');                                // dessin de la tuile
  const cote = TAILLE + 2 * (garde ?? 0);                                 // côté de l'image reçue, bande de garde comprise
  const travail = document.createElement('canvas');                       // image reçue, adoucie
  travail.width = cote;                                                   // côté de l'image reçue
  travail.height = cote;                                                  // de même en hauteur
  const pinceau = travail.getContext('2d', { willReadFrequently: true });   // dessin en mémoire : la lecture des pixels reste rapide, sans avertissement
  if (!contexte || !pinceau) return image;                                // pas de dessin 2D : l'image passe entière
  pinceau.drawImage(image, 0, 0, cote, cote);                             // image reçue
  if (garde !== null) {   // le blanc marque l'absence de donnée
    const pixels = pinceau.getImageData(0, 0, cote, cote);                // pixels de l'image
    adoucir(pixels.data, cote, garde);                                    // vide transparent, photos en fondu à son approche
    pinceau.putImageData(pixels, 0, 0);                                   // image adoucie
  }
  const retournee = typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap;   // CesiumJS décode ses ImageBitmap tête en bas, prêtes pour la carte graphique
  if (retournee) contexte.setTransform(1, 0, 0, -1, 0, TAILLE);           // le contour se retourne avec elles
  contexte.beginPath();                                                   // contour de l'emprise
  tracer(emprise, x, y, niveau, TAILLE, marge, contexte);                 // anneaux proches de la tuile
  contexte.fill('evenodd');                                               // intérieur du contour, trous exceptés
  const parKm = pixelsParKm(y, niveau, TAILLE);                           // échelle de la tuile
  contexte.lineJoin = 'round';                                            // élargissement régulier, même aux angles
  contexte.lineWidth = 2 * (marge - FONDU) * parKm;                       // trait de part et d'autre du contour : la marge, moins le fondu
  contexte.stroke();                                                      // cœur du masque, opaque
  contexte.globalCompositeOperation = 'lighter';                          // les traits du fondu s'additionnent
  contexte.globalAlpha = 1 / PALIERS;                                     // chacun en porte une part
  for (let palier = 1; palier <= PALIERS; palier++) {   // traits de plus en plus larges : l'opacité baisse vers l'extérieur
    contexte.lineWidth = 2 * (marge - FONDU + (FONDU * palier) / PALIERS) * parKm;   // largeur du palier
    contexte.stroke();                                                    // un palier du fondu
  }
  contexte.globalAlpha = 1;                                               // l'image se pose entière
  contexte.setTransform(1, 0, 0, 1, 0, 0);                                // et sans retournement
  contexte.globalCompositeOperation = 'source-in';                       // l'image ne reste que dans le masque
  contexte.drawImage(travail, garde ?? 0, garde ?? 0, TAILLE, TAILLE, 0, 0, TAILLE, TAILLE);   // la tuile, sans sa bande de garde
  return retournee ? createImageBitmap(toile) : toile;                    // même sens que l'image reçue
}

/**
 * Imagerie d'une source bornée à son emprise : une tuile tout entière dedans est demandée telle quelle, une tuile du bord passe
 * par l'adresse du bord quand la source en a une, puis est découpée ; une tuile dehors ne coûte aucune requête.
 */
class Imagerie extends UrlTemplateImageryProvider {
  readonly #source: Source;                                               // source servie
  readonly #emprise: Emprise;                                             // contour préparé
  readonly #partir: () => boolean;                                        // débit des images du bord

  constructor(source: Source, emprise: Emprise, decoupage: WebMercatorTilingScheme) {   // source, contour préparé et grille des tuiles
    const { ouest, sud, est, nord } = etendue(emprise, source.marges[1]);   // rien à dessiner au-delà
    super({ url: source.tuiles, tilingScheme: decoupage, maximumLevel: source.niveaux[1], hasAlphaChannel: true, rectangle: Rectangle.fromDegrees(ouest, sud, est, nord) });   // tuiles de la source
    this.#source = source;                                                // source gardée
    this.#emprise = emprise;                                              // contour gardé
    this.#partir = limiteur(source.debit);                                // débit permis par le service du bord
  }

  requestImage(x: number, y: number, niveau: number, requete?: Request): Promise<ImageDeTuile> | undefined {   // une tuile demandée par CesiumJS
    const { niveaux, marges, blanc, bord } = this.#source;                // réglages de la source
    const place = niveau < niveaux[0] ? 'dehors' : classer(this.#emprise, x, y, niveau, marges);   // avant son premier niveau, la source n'est pas dessinée
    if (place === 'dehors') return Promise.resolve(VIDE);                 // rien à dessiner, rien à demander
    if (place === 'dedans') return super.requestImage(x, y, niveau, requete);   // tuile pleine, telle quelle
    if (!this.#partir()) return undefined;                                // débit atteint : CesiumJS redemandera
    const garde = bord ? GARDE : 0;                                       // l'image du bord déborde de la tuile ; une tuile, non
    const image: Promise<ImageDeTuile> | undefined = bord ? new Resource({ url: adresseDuBord(bord, x, y, niveau, garde), request: requete }).fetchImage({ preferImageBitmap: true, flipY: true }) : super.requestImage(x, y, niveau, requete);   // image du bord, décodée comme CesiumJS le fait
    return image?.then((recue) => decouper(recue, this.#emprise, x, y, niveau, marges[1], blanc ? garde : null));   // découpée au contour élargi, adoucie au bord des photos
  }
}

/** Bande de garde des images de la carte marine, en pixels : l'ombrage lisse sur deux pixels autour de chacun et regarde ses deux voisins. */
const GARDE_MER = 4;

/** Circonférence de la projection Web Mercator (EPSG:3857), en mètres. */
const TOUR = 2 * Math.PI * 6_378_137;

/** Toile de travail d'un côté donné, avec son pinceau ; la lecture des pixels reste rapide. */
function toile(cote: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const element = document.createElement('canvas');                       // toile
  element.width = cote;                                                   // largeur
  element.height = cote;                                                  // hauteur
  const pinceau = element.getContext('2d', { willReadFrequently: true });   // dessin en mémoire, lu pixel à pixel
  if (!pinceau) throw new Error('dessin 2D indisponible');                // la tuile garde l'image de son parent
  return [element, pinceau];                                              // toile prête
}

/**
 * Carte marine d'une source (EF-305) : chaque image, prise avec une bande de garde, donne la profondeur de ses pixels ;
 * la tuile est peinte avec la rampe servie, ombrée par le relief du fond. La terre en reste vide, même sous le niveau de la mer :
 * les pays de World Atlas la couvrent (mer Morte, dépression de Qattara, polders).
 */
class CarteMarine extends UrlTemplateImageryProvider {
  readonly #source: Source;                                               // source servie
  readonly #mer: Mer;                                                     // lecture de ses images
  readonly #terres: Promise<Reseau | null>;                               // pays de World Atlas, ou rien s'ils manquent
  readonly #partir: () => boolean;                                        // débit permis par le service
  readonly #memoire = new Map<number, number>();                          // couleurs de la palette déjà lues

  constructor(source: Source, mer: Mer, decoupage: WebMercatorTilingScheme, traits: string | null) {   // source, lecture, grille et adresse des traits
    super({ url: source.tuiles, tilingScheme: decoupage, maximumLevel: source.niveaux[1], hasAlphaChannel: true });   // au-delà du dernier niveau, CesiumJS agrandit ce niveau
    this.#source = source;                                                // source gardée
    this.#mer = mer;                                                      // lecture gardée
    this.#terres = traits ? chargerTraits(traits).catch(() => null) : Promise.resolve(null);   // sans traits, la terre se lit sur les profondeurs seules
    this.#partir = limiteur(source.debit);                                // débit permis
  }

  requestImage(x: number, y: number, niveau: number, requete?: Request): Promise<ImageDeTuile> | undefined {   // une tuile demandée par CesiumJS
    if (niveau < this.#source.niveaux[0]) return Promise.resolve(VIDE);   // avant son premier niveau, la source laisse la place
    if (!this.#partir()) return undefined;                                // débit atteint : CesiumJS redemandera
    const dernier = 2 ** niveau - 1;                                      // dernière colonne, et dernière rangée, de tuiles
    const garde = x === 0 || y === 0 || x === dernier || y === dernier ? 0 : GARDE_MER;   // au bord du monde, l'image n'en déborde pas : passé l'antiméridien, GEBCO rend des pavés
    const image = new Resource({ url: adresseDuBord(this.#source.tuiles, x, y, niveau, garde), request: requete }).fetchImage({ preferImageBitmap: false });   // image élargie de sa bande de garde, dans son sens
    return image && Promise.all([image, this.#terres]).then(([recue, terres]) => planifier(() => this.#peindre(recue, garde, terres, x, y, niveau)));   // peinte entre deux images
  }

  /** Peint une tuile à partir de son image : profondeurs, terre, puis couleurs ombrées. Une bande de garde absente reste vide. */
  #peindre(image: ImageDeTuile, garde: number, terres: Reseau | null, x: number, y: number, niveau: number): HTMLCanvasElement {
    const cote = TAILLE + 2 * GARDE_MER;                                  // côté de l'image élargie
    const [, pinceau] = toile(cote);                                      // toile de lecture
    pinceau.drawImage(image, GARDE_MER - garde, GARDE_MER - garde, TAILLE + 2 * garde, TAILLE + 2 * garde);   // image reçue, à sa place ; sans bande de garde, le tour reste transparent : sans donnée
    const profondeurs = new Float32Array(cote * cote);                    // profondeur de chaque pixel
    const pixels = pinceau.getImageData(0, 0, cote, cote).data;           // couleurs de l'image
    if (this.#mer.lecture === 'etirements') profondeursEtirees(pixels, this.#mer.etirements, profondeurs);   // trois bandes étirées
    else profondeursPalette(pixels, this.#mer.palette, profondeurs, this.#memoire);   // palette du service
    if (!aDeLaMer(profondeurs)) return VIDE;                              // terre et côte seulement : ni pays à tracer, ni rien à peindre
    const terre = new Uint8Array(cote * cote);                            // 1 sur la terre des pays
    if (terres) {   // pays connus
      pinceau.clearRect(0, 0, cote, cote);                                // toile vidée
      pinceau.beginPath();                                                // chemin neuf
      tracerPays(pinceau, terres, cadrageDeTuile(x, y, niveau, TAILLE, GARDE_MER));   // pays de l'image élargie
      pinceau.fill();                                                     // terre remplie ; les enclaves remplissent les trous de leur voisin
      const masque = pinceau.getImageData(0, 0, cote, cote).data;         // terre dessinée
      for (let p = 0; p < terre.length; p++) terre[p] = masque[p * 4 + 3] > 127 ? 1 : 0;   // terre là où la toile est couverte
    }
    const latitude = Math.atan(Math.sinh(Math.PI * (1 - (2 * (y + 0.5)) / 2 ** niveau)));   // latitude du milieu de la tuile, en radians
    const [sortie, contexte] = toile(TAILLE);                             // tuile peinte
    const peinture = contexte.createImageData(TAILLE, TAILLE);            // pixels de la tuile
    peindre(profondeurs, terre, cote, GARDE_MER, (TOUR / 2 ** niveau / TAILLE) * Math.cos(latitude), this.#mer.rampe, peinture.data);   // couleurs ombrées
    contexte.putImageData(peinture, 0, 0);                                // posées sur la toile
    return sortie;                                                        // dans son sens : CesiumJS retourne les toiles
  }
}

/**
 * Couche de CesiumJS pour une source (EF-301) : bornée à son emprise si elle en a une, peinte d'après ses profondeurs si elle
 * est une carte marine (EF-305), dessinée dans sa grille (EF-401) à partir de son premier niveau, réglée sur la colorimétrie
 * commune (EF-304, EF-308). Ses erreurs de tuiles restent silencieuses. Le globe règle l'opacité des sources de pays selon
 * l'altitude de la caméra.
 */
export function creerCouche(source: Source, grilles: Grilles, traits: string | null): ImageryLayer {
  const { couleurs, niveaux, emprise, mer } = source;                     // réglages servis
  const fournisseur = mer   // d'où viennent les tuiles
    ? new CarteMarine(source, mer, grilles['web-mercator'], traits)       // carte marine, toujours en Web Mercator
    : emprise   // sinon, une photo
      ? new Imagerie(source, preparer(emprise), grilles['web-mercator'])  // source d'un pays, toujours en Web Mercator
      : new UrlTemplateImageryProvider({ url: source.tuiles, tilingScheme: grilles[source.grille], maximumLevel: niveaux[1] });   // source de l'astre entier, dans sa grille : au-delà de son dernier niveau, CesiumJS agrandit ce niveau
  fournisseur.errorEvent.addEventListener(ignorer);                       // console vide, même sans réseau
  return new ImageryLayer(fournisseur, {   // couche réglée
    show: !emprise,                                                       // une source de pays attend que la caméra descende
    gamma: couleurs.gamma,                                                // tons
    brightness: couleurs.luminosite,                                      // luminosité
    contrast: couleurs.contraste,                                         // contraste
    saturation: couleurs.saturation,                                      // couleurs
  });
}
