import type { Source } from '@contrat/cartes';                            // source servie : adresses, niveaux, emprise, couleurs
import { ImageryLayer, Rectangle, type Request, Resource, UrlTemplateImageryProvider, type WebMercatorTilingScheme } from 'cesium'; // briques de CesiumJS
import { adoucir, adresseDuBord, GARDE, TAILLE } from './bord.ts';      // image du bord et absences de donnée
import { classer, etendue, pixelsParKm, preparer, tracer, type Emprise } from './emprise.ts';   // place des tuiles et contour

/** Image d'une tuile, telle que CesiumJS la reçoit d'une source : image, toile ou ImageBitmap. */
type ImageDeTuile = NonNullable<Awaited<ReturnType<UrlTemplateImageryProvider['requestImage']>>>;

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

/**
 * Couche de CesiumJS pour une source (EF-301) : bornée à son emprise si elle en a une, dessinée à partir de son premier niveau,
 * réglée sur la colorimétrie commune (EF-304, EF-308). Ses erreurs de tuiles restent silencieuses. Le globe règle l'opacité
 * des sources de pays selon l'altitude de la caméra.
 */
export function creerCouche(source: Source, decoupage: WebMercatorTilingScheme): ImageryLayer {
  const { couleurs, niveaux, emprise } = source;                          // réglages servis
  const fournisseur = emprise   // d'où viennent les tuiles
    ? new Imagerie(source, preparer(emprise), decoupage)                  // source d'un pays
    : new UrlTemplateImageryProvider({ url: source.tuiles, tilingScheme: decoupage, maximumLevel: niveaux[1] });   // source du monde entier : au-delà de son dernier niveau, CesiumJS agrandit ce niveau
  fournisseur.errorEvent.addEventListener(ignorer);                       // console vide, même sans réseau
  return new ImageryLayer(fournisseur, {   // couche réglée
    show: !emprise,                                                       // une source de pays attend que la caméra descende
    gamma: couleurs.gamma,                                                // tons
    brightness: couleurs.luminosite,                                      // luminosité
    contrast: couleurs.contraste,                                         // contraste
    saturation: couleurs.saturation,                                      // couleurs
  });
}
