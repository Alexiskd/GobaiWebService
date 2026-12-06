import type { Mer, Paquet, Source } from '@contrat/cartes';               // source servie : adresses, niveaux, emprise, couleurs, teinte, pôles, lecture de la mer, paquet
import { type Ellipsoid, GeographicTilingScheme, ImageryLayer, ImageryProvider, Rectangle, type Request, Resource, UrlTemplateImageryProvider, WebMercatorTilingScheme } from 'cesium'; // briques de CesiumJS
import { cadrageDeTuile, chargerTraits, tracerPays, type Reseau } from '../calques/traits.ts';   // pays, pour retirer la terre de la carte marine
import { planifier } from '../planification.ts';                         // dessin par tranches, entre deux images
import { carreau } from '../relief/terrarium.ts';                        // cadre d'une tuile de la grille géographique
import { adoucir, adresseDuBord, adresseDuPaquet, GARDE, TAILLE } from './bord.ts';   // image du bord, tuile d'un paquet et absences de donnée
import { classer, etendue, pixelsParKm, preparer, tracer, type Emprise } from './emprise.ts';   // place des tuiles et contour
import { aDeLaMer, peindre, profondeursEtirees, profondeursPalette } from './mer.ts';   // profondeurs et peinture de la carte marine
import { arretsAuxPoles, effaceeAuxPoles, regionDuMonde } from './retouche.ts';   // teinte et effacement vers les pôles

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

/** Vrai pour une ImageBitmap de CesiumJS : décodée tête en bas, prête pour la carte graphique ; les images et les toiles sont à l'endroit. */
function teteEnBas(image: ImageDeTuile): boolean {
  return typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap;   // ImageBitmap seulement là où elle existe
}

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
  const retournee = teteEnBas(image);                                     // CesiumJS décode ses ImageBitmap tête en bas, prêtes pour la carte graphique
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

/** Images du monde entier des teintes, chargées une fois pour toutes les couches qui s'en servent ; null si l'image manque. */
const teintes = new Map<string, Promise<ImageBitmap | null>>();

/** Image du monde entier d'une teinte, servie par le site et décodée à sa première demande. */
function lireTeinte(adresse: string): Promise<ImageBitmap | null> {
  const image = teintes.get(adresse) ?? fetch(adresse).then((reponse) => reponse.blob()).then((corps) => createImageBitmap(corps)).catch(() => null);   // déjà lue, ou lue maintenant ; manquée : les tuiles gardent leurs couleurs
  teintes.set(adresse, image);                                            // gardée pour les autres tuiles
  return image;                                                           // image à venir
}

/**
 * Retouche une tuile de la grille géographique (EF-402) : l'image du monde entier de sa teinte lui donne teinte et saturation en
 * gardant sa clarté ; ses trous restent transparents ; elle s'efface vers les pôles. Une tuile tête en bas garde son sens : la
 * teinte et le dégradé se retournent avec elle. Null sans dessin 2D.
 */
function retoucher(image: ImageDeTuile, monde: ImageBitmap | null, cadre: readonly number[], poles: readonly [number, number] | null): HTMLCanvasElement | null {
  const element = document.createElement('canvas');                       // tuile retouchée
  element.width = TAILLE;                                                 // côté d'une tuile
  element.height = TAILLE;                                                // de même en hauteur
  const pinceau = element.getContext('2d');                               // dessin de la tuile
  if (!pinceau) return null;                                              // pas de dessin 2D
  const bas = teteEnBas(image);                                           // tuile reçue tête en bas
  const sens = (): void => pinceau.setTransform(1, 0, 0, bas ? -1 : 1, 0, bas ? TAILLE : 0);   // repère de la tuile reçue
  pinceau.drawImage(image, 0, 0, TAILLE, TAILLE);                         // tuile reçue, dans son sens
  if (monde) {   // teinte chargée
    sens();                                                               // la teinte se pose dans le sens de la tuile
    pinceau.globalCompositeOperation = 'color';                           // teinte et saturation de l'image du monde, clarté de la tuile
    const [x, y, largeur, hauteur] = regionDuMonde(cadre, monde.width, monde.height);   // région de l'image sous la tuile
    pinceau.drawImage(monde, x, y, largeur, hauteur, 0, 0, TAILLE, TAILLE);   // teinte agrandie sur la tuile
    pinceau.setTransform(1, 0, 0, 1, 0, 0);                               // repère de la toile
    pinceau.globalCompositeOperation = 'destination-in';                  // la tuile retouchée ne reste que là où la tuile reçue existe
    pinceau.drawImage(image, 0, 0, TAILLE, TAILLE);                       // ses trous redeviennent transparents
  }
  if (poles) {   // effacée vers les pôles
    sens();                                                               // le dégradé se pose dans le sens de la tuile
    pinceau.globalCompositeOperation = 'destination-in';                  // l'opacité du dégradé s'applique à la tuile
    const degrade = pinceau.createLinearGradient(0, 0, 0, TAILLE);        // du nord au sud de la tuile
    for (const [place, opacite] of arretsAuxPoles(cadre[3], cadre[1], poles)) degrade.addColorStop(place, `rgba(0, 0, 0, ${opacite})`);   // opacité de chaque arrêt
    pinceau.fillStyle = degrade;                                          // pinceau du dégradé
    pinceau.fillRect(0, 0, TAILLE, TAILLE);                               // posé sur toute la tuile
  }
  return element;                                                         // tuile retouchée, dans le sens de la tuile reçue
}

/**
 * Imagerie d'une source du monde entier (EF-313) : ses premiers niveaux viennent de son paquet, servi par le site, sans dépendre de la
 * source ; au-delà, d'elle. Le paquet garde les tuiles telles que la source les sert : le globe ne voit aucune différence.
 */
export class Fournisseur extends UrlTemplateImageryProvider {
  readonly #paquet: Paquet | null;                                        // paquet de la source, ou aucun

  constructor(options: UrlTemplateImageryProvider.ConstructorOptions, paquet: Paquet | null) {   // réglages de CesiumJS et paquet servi
    super(options);                                                       // tuiles de la source
    this.#paquet = paquet;                                                // paquet gardé
  }

  requestImage(x: number, y: number, niveau: number, requete?: Request): Promise<ImageDeTuile> | undefined {   // une tuile demandée par CesiumJS
    const paquet = this.#paquet;                                          // paquet de la source
    if (!paquet || niveau > paquet.dernier) return super.requestImage(x, y, niveau, requete);   // au-delà du paquet : chez la source
    return ImageryProvider.loadImage(this, new Resource({ url: adresseDuPaquet(paquet, x, y, niveau), request: requete })) as Promise<ImageDeTuile> | undefined;   // dans le paquet, sur le site : une image JPEG ou PNG, jamais une texture compressée
  }
}

/**
 * Imagerie retouchée d'une source de la grille géographique (EF-402) : chaque tuile reçue prend les couleurs de sa teinte et
 * s'efface vers les pôles, laissant voir la source de dessous ; retouchée entre deux images. Une tuile tout entière au-delà de
 * l'effacement ne coûte aucune requête.
 */
class Retouche extends Fournisseur {
  readonly #poles: readonly [number, number] | null;                      // effacement vers les pôles, ou aucun
  readonly #teinte: Promise<ImageBitmap | null>;                          // image du monde entier de la teinte, ou rien

  constructor(source: Source, decoupage: GeographicTilingScheme) {   // source et grille géographique
    super({ url: source.tuiles, tilingScheme: decoupage, maximumLevel: source.niveaux[1], hasAlphaChannel: true }, source.paquet);   // au-delà du dernier niveau, CesiumJS agrandit ce niveau ; les premiers viennent du paquet
    this.#poles = source.poles;                                           // effacement gardé
    this.#teinte = source.teinte ? lireTeinte(source.teinte.image) : Promise.resolve(null);   // teinte chargée une fois
  }

  requestImage(x: number, y: number, niveau: number, requete?: Request): Promise<ImageDeTuile> | undefined {   // une tuile demandée par CesiumJS
    const cadre = carreau(x, y, niveau);                                  // cadre de la tuile, en degrés
    if (this.#poles && effaceeAuxPoles(cadre[3], cadre[1], this.#poles)) return Promise.resolve(VIDE);   // rien à dessiner, rien à demander
    const image = super.requestImage(x, y, niveau, requete);              // tuile de son paquet ou de la source
    return image && this.#retoucher(image, cadre);                        // retouchée à son arrivée
  }

  /** Tuile reçue, retouchée entre deux images, puis rendue dans son sens : une ImageBitmap tête en bas reste une ImageBitmap. */
  async #retoucher(image: Promise<ImageDeTuile>, cadre: readonly number[]): Promise<ImageDeTuile> {
    const [recue, monde] = await Promise.all([image, this.#teinte]);     // tuile et teinte arrivées
    const tuile = await planifier(() => retoucher(recue, monde, cadre, this.#poles));   // retouchée entre deux images
    if (!tuile) return recue;                                             // pas de dessin 2D : telle quelle
    return teteEnBas(recue) ? createImageBitmap(tuile) : tuile;           // même sens que la tuile reçue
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
    const { paquet } = this.#source;                                      // premiers niveaux servis par le site (EF-313)
    const adresse = paquet && niveau <= paquet.dernier ? adresseDuPaquet(paquet, x, y, niveau) : adresseDuBord(this.#source.tuiles, x, y, niveau, garde);   // le paquet garde la même bande de garde que la source
    const image = new Resource({ url: adresse, request: requete }).fetchImage({ preferImageBitmap: false });   // image élargie de sa bande de garde, dans son sens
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
 * est une carte marine (EF-305), retouchée si elle a une teinte ou s'efface vers les pôles (EF-402), dessinée dans sa grille
 * (EF-401) à partir de son premier niveau, réglée sur la colorimétrie commune (EF-304, EF-308). Ses erreurs de tuiles restent
 * silencieuses. Le globe règle l'opacité des sources de pays selon l'altitude de la caméra.
 */
export function creerCouche(source: Source, grilles: Grilles, traits: string | null): ImageryLayer {
  const { couleurs, niveaux, emprise, mer, teinte, poles } = source;      // réglages servis
  const fournisseur = mer   // d'où viennent les tuiles
    ? new CarteMarine(source, mer, grilles['web-mercator'], traits)       // carte marine, toujours en Web Mercator
    : emprise   // sinon, une photo
      ? new Imagerie(source, preparer(emprise), grilles['web-mercator'])  // source d'un pays, toujours en Web Mercator
      : teinte || poles   // sinon, une mosaïque de l'astre entier
        ? new Retouche(source, grilles.geographique)                      // retouchée, toujours en grille géographique
        : new Fournisseur({ url: source.tuiles, tilingScheme: grilles[source.grille], maximumLevel: niveaux[1] }, source.paquet);   // telle quelle, dans sa grille, ses premiers niveaux dans son paquet : au-delà de son dernier niveau, CesiumJS agrandit ce niveau
  fournisseur.errorEvent.addEventListener(ignorer);                       // console vide, même sans réseau
  return new ImageryLayer(fournisseur, {   // couche réglée
    show: !emprise,                                                       // une source de pays attend que la caméra descende
    gamma: couleurs.gamma,                                                // tons
    brightness: couleurs.luminosite,                                      // luminosité
    contrast: couleurs.contraste,                                         // contraste
    saturation: couleurs.saturation,                                      // couleurs
  });
}
