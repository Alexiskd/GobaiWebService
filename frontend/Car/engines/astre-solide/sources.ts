import type { Source } from '@contrat/cartes';                            // source servie : adresses, niveaux, emprise, couleurs
import { ImageryLayer, Rectangle, type Request, UrlTemplateImageryProvider, type WebMercatorTilingScheme } from 'cesium'; // briques de CesiumJS
import { classer, etendue, pixelsParKm, preparer, tracer, type Emprise } from './emprise.ts';   // place des tuiles et contour

/** Image d'une tuile, telle que CesiumJS la reçoit d'une source : image, toile ou ImageBitmap. */
type ImageDeTuile = NonNullable<Awaited<ReturnType<UrlTemplateImageryProvider['requestImage']>>>;

/** Côté d'une tuile, en pixels. */
const TAILLE = 256;

/** Valeur au-dessus de laquelle un pixel est le blanc d'une absence de donnée, sur ses trois couleurs (0 à 255). */
const BLANC = 250;

/** Valeur au-dessus de laquelle un pixel clair, voisin d'une absence de donnée, en est la frange : le service l'a mêlé au blanc en rééchantillonnant. */
const CLAIR = 200;

/** Largeur de la frange retirée autour des absences de donnée, en pixels. */
const FRANGE = 2;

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

/** Rend transparent le blanc qui marque l'absence de donnée, avec sa frange de pixels clairs. */
function retirerLeBlanc(data: Uint8ClampedArray): void {
  const vide = new Uint8Array(TAILLE * TAILLE);                         // 1 pour un pixel sans donnée
  for (let p = 0; p < vide.length; p++) if (data[4 * p] >= BLANC && data[4 * p + 1] >= BLANC && data[4 * p + 2] >= BLANC) vide[p] = 1;   // blanc pur
  for (let passe = 0; passe < FRANGE; passe++) {   // la frange, un pixel de plus à chaque passe
    const avant = vide.slice();                                           // état de la passe précédente
    for (let p = 0; p < vide.length; p++) {   // chaque pixel
      if (avant[p] || Math.min(data[4 * p], data[4 * p + 1], data[4 * p + 2]) < CLAIR) continue;   // déjà vide, ou trop sombre pour être une frange
      const x = p % TAILLE;                                               // colonne du pixel
      if ((x > 0 && avant[p - 1]) || (x < TAILLE - 1 && avant[p + 1]) || avant[p - TAILLE] || avant[p + TAILLE]) vide[p] = 1;   // touche le vide : frange
    }
  }
  for (let p = 0; p < vide.length; p++) if (vide[p]) data[4 * p + 3] = 0;   // vide : transparent
}

/**
 * Découpe une image du bord : ne garde que l'intérieur du contour élargi de la marge extérieure, la source s'effaçant en fondu
 * à la fin de sa marge, et rend transparent le blanc qui marque l'absence de donnée. La limite suit le contour, jamais
 * le découpage des tuiles (EF-308).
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
  contexte.drawImage(image, 0, 0, TAILLE, TAILLE);                        // image découpée
  if (blanc) {   // le blanc pur marque l'absence de donnée
    const pixels = contexte.getImageData(0, 0, TAILLE, TAILLE);           // pixels de la tuile
    retirerLeBlanc(pixels.data);                                          // absence de donnée et sa frange : transparentes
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
