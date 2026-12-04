import type { Source } from '@contrat/cartes';                            // source servie : adresses, niveaux, emprise, couleurs
import { ImageryLayer, Rectangle, type Request, UrlTemplateImageryProvider, type WebMercatorTilingScheme } from 'cesium'; // briques de CesiumJS
import { classer, etendue, pixelsParKm, preparer, tracer, type Emprise } from './emprise.ts';   // place des tuiles et contour

/** Image d'une tuile, telle que CesiumJS la reçoit d'une source : image, toile ou ImageBitmap. */
type ImageDeTuile = NonNullable<Awaited<ReturnType<UrlTemplateImageryProvider['requestImage']>>>;

/** Côté d'une tuile, en pixels. */
const TAILLE = 256;

/** Valeur au-dessus de laquelle un pixel est le blanc d'une absence de donnée, sur ses trois couleurs (0 à 255). */
const BLANC = 250;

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
 * Découpe une image du bord : ne garde que l'intérieur du contour élargi de la marge extérieure, et rend transparent
 * le blanc qui marque l'absence de donnée. La limite suit le contour, jamais le découpage des tuiles (EF-308).
 */
async function decouper(image: ImageDeTuile, emprise: Emprise, x: number, y: number, niveau: number, marge: number, blanc: boolean): Promise<ImageDeTuile> {
  const toile = document.createElement('canvas');                         // tuile découpée
  toile.width = TAILLE;                                                   // côté d'une tuile
  toile.height = TAILLE;                                                  // de même en hauteur
  const contexte = toile.getContext('2d', { willReadFrequently: true });   // dessin en mémoire : la lecture des pixels reste rapide, sans avertissement
  if (!contexte) return image;                                            // pas de dessin 2D : l'image passe entière
  const retournee = typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap;   // CesiumJS décode ses ImageBitmap tête en bas, prêtes pour la carte graphique
  if (retournee) contexte.setTransform(1, 0, 0, -1, 0, TAILLE);           // le contour se retourne avec elles
  contexte.beginPath();                                                   // contour de l'emprise
  tracer(emprise, x, y, niveau, TAILLE, marge, contexte);                 // anneaux proches de la tuile
  contexte.fill('evenodd');                                               // intérieur du contour, trous exceptés
  contexte.lineWidth = 2 * marge * pixelsParKm(y, niveau, TAILLE);        // trait de part et d'autre du contour : la marge extérieure
  contexte.lineJoin = 'round';                                            // élargissement régulier, même aux angles
  contexte.stroke();                                                      // contour élargi : le masque
  contexte.setTransform(1, 0, 0, 1, 0, 0);                                // l'image se pose sans retournement
  contexte.globalCompositeOperation = 'source-in';                       // l'image ne reste que dans le masque
  contexte.drawImage(image, 0, 0, TAILLE, TAILLE);                        // image découpée
  if (blanc) {   // le blanc pur marque l'absence de donnée
    const pixels = contexte.getImageData(0, 0, TAILLE, TAILLE);           // pixels de la tuile
    const { data } = pixels;                                              // rouge, vert, bleu et opacité à la suite
    for (let i = 0; i < data.length; i += 4) if (data[i] >= BLANC && data[i + 1] >= BLANC && data[i + 2] >= BLANC) data[i + 3] = 0;   // blanc : transparent
    contexte.putImageData(pixels, 0, 0);                                  // tuile nettoyée
  }
  return retournee ? createImageBitmap(toile) : toile;                    // même sens que l'image reçue
}

/**
 * Imagerie d'une source bornée à son emprise : une tuile tout entière dedans est demandée telle quelle, une tuile du bord passe
 * par l'adresse du bord quand la source en a une, puis est découpée ; une tuile dehors ne coûte aucune requête.
 */
class Imagerie extends UrlTemplateImageryProvider {
  readonly #source: Source;                                               // source servie
  readonly #emprise: Emprise;                                             // contour préparé
  readonly #bord: UrlTemplateImageryProvider | null;                      // images du bord, quand la source en a une adresse
  readonly #partir: () => boolean;                                        // débit des images du bord

  constructor(source: Source, emprise: Emprise, decoupage: WebMercatorTilingScheme) {   // source, contour préparé et grille des tuiles
    const { ouest, sud, est, nord } = etendue(emprise, source.marges[1]);   // rien à dessiner au-delà
    const options = { tilingScheme: decoupage, maximumLevel: source.niveaux[1], hasAlphaChannel: true, rectangle: Rectangle.fromDegrees(ouest, sud, est, nord) };   // mêmes tuiles pour les deux adresses
    super({ url: source.tuiles, ...options });                            // tuiles de la source
    this.#source = source;                                                // source gardée
    this.#emprise = emprise;                                              // contour gardé
    this.#bord = source.bord ? new UrlTemplateImageryProvider({ url: source.bord, ...options }) : null;   // adresse du bord
    this.#partir = limiteur(source.debit);                                // débit permis par le service du bord
  }

  requestImage(x: number, y: number, niveau: number, requete?: Request): Promise<ImageDeTuile> | undefined {   // une tuile demandée par CesiumJS
    const { niveaux, marges, blanc } = this.#source;                      // réglages de la source
    const place = niveau < niveaux[0] ? 'dehors' : classer(this.#emprise, x, y, niveau, marges);   // avant son premier niveau, la source n'est pas dessinée
    if (place === 'dehors') return Promise.resolve(VIDE);                 // rien à dessiner, rien à demander
    if (place === 'dedans') return super.requestImage(x, y, niveau, requete);   // tuile pleine, telle quelle
    if (!this.#partir()) return undefined;                                // débit atteint : CesiumJS redemandera
    const image = this.#bord ? this.#bord.requestImage(x, y, niveau, requete) : super.requestImage(x, y, niveau, requete);   // image du bord
    return image?.then((recue) => decouper(recue, this.#emprise, x, y, niveau, marges[1], blanc));   // découpée au contour élargi
  }
}

/**
 * Couche de CesiumJS pour une source (EF-301) : bornée à son emprise si elle en a une, dessinée à partir de son premier niveau,
 * réglée sur la colorimétrie commune (EF-304, EF-308). Ses erreurs de tuiles restent silencieuses.
 */
export function creerCouche(source: Source, decoupage: WebMercatorTilingScheme): ImageryLayer {
  const { couleurs, niveaux, emprise } = source;                          // réglages servis
  const fournisseur = emprise   // d'où viennent les tuiles
    ? new Imagerie(source, preparer(emprise), decoupage)                  // source d'un pays
    : new UrlTemplateImageryProvider({ url: source.tuiles, tilingScheme: decoupage, maximumLevel: niveaux[1] });   // source du monde entier : au-delà de son dernier niveau, CesiumJS agrandit ce niveau
  fournisseur.errorEvent.addEventListener(ignorer);                       // console vide, même sans réseau
  return new ImageryLayer(fournisseur, {   // couche réglée
    minimumTerrainLevel: emprise ? niveaux[0] : undefined,               // une source de pays n'apparaît qu'au zoom
    gamma: couleurs.gamma,                                                // tons
    brightness: couleurs.luminosite,                                      // luminosité
    contrast: couleurs.contraste,                                         // contraste
    saturation: couleurs.saturation,                                      // couleurs
  });
}
