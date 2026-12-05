import type { Astre } from '@contrat/astres';                            // astre de la couche : son nom et ses calques
import type { Couche } from '@contrat/cartes';                          // couche téléchargée, avec ses sources
import type { ImageryProvider } from 'cesium';                           // sources de tuiles
import { langue } from '../../../Fairing/langues/langues.ts';           // langue des noms du fichier
import { planifier } from '../planification.ts';                         // dessin par tranches, entre deux images
import { LARGEUR, LECTURES, nomDuFichier, rangeesLues, reglerCouleurs } from './monde.ts';   // carte du monde : taille, tuiles lues, projection, couleurs, nom
import { creerCouche, creerGrilles } from './sources.ts';                // les mêmes sources que sur le globe, dans leur grille

/** Côté d'une tuile, en pixels. */
const TAILLE = 256;

/** Nombre de tuiles sur la largeur de la carte, quelle que soit la grille. */
const COLONNES = LARGEUR / TAILLE;

/** Attente avant de redemander une tuile qu'un service limite en débit, en millisecondes. */
const RELANCE = 200;

/** Image d'une tuile, telle qu'une source de CesiumJS la rend. */
type ImageDeTuile = NonNullable<Awaited<ReturnType<ImageryProvider['requestImage']>>>;

/** Toile de travail d'une taille donnée, avec son pinceau. */
function toile(largeur: number, hauteur: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const element = document.createElement('canvas');                       // toile
  element.width = largeur;                                                // largeur
  element.height = hauteur;                                               // hauteur
  const pinceau = element.getContext('2d', { willReadFrequently: true }); // dessin en mémoire, lu pixel à pixel
  if (!pinceau) throw new Error('dessin 2D indisponible');                // la carte ne peut pas être faite
  return [element, pinceau];                                              // toile prête
}

/** Une tuile d'une source : redemandée tant que le débit du service l'oblige à attendre ; null si elle manque. */
async function tuile(fournisseur: ImageryProvider, x: number, y: number, niveau: number): Promise<ImageDeTuile | null> {
  for (;;) {   // jusqu'à ce que la tuile parte
    const demande = fournisseur.requestImage(x, y, niveau);               // tuile demandée comme le fait CesiumJS
    if (demande) return demande.catch(() => null);                        // partie : son image, ou rien si elle échoue
    await new Promise((suite) => setTimeout(suite, RELANCE));             // débit atteint : nouvel essai un peu plus tard
  }
}

/**
 * Télécharge la carte du monde d'une couche (EF-207) : les mêmes tuiles que sur le globe, seize de large, ses sources fusionnées
 * dans l'ordre du globe et réglées sur sa colorimétrie, dans leur grille commune, puis reprojetées si besoin en une image
 * équirectangulaire de 4 096 × 2 048 pixels, enregistrée en PNG sous le nom de l'astre et de la couche. Une tuile qui manque laisse
 * un vide, comme les pôles en Web Mercator.
 */
export async function telechargerCouche(astre: Astre, couche: Couche): Promise<void> {
  const grille = couche.sources[0]?.grille ?? 'web-mercator';             // grille commune aux sources de la couche
  const { niveau: lu, rangees: nombre } = LECTURES[grille];               // niveau lu et rangées de tuiles dans cette grille
  const grilles = creerGrilles();                                         // grilles des tuiles : leurs adresses ne dépendent que de leurs numéros
  const traits = astre.calques.find((calque) => calque.id !== 'rues')?.adresse ?? null;   // pays, qui retirent la terre de la carte marine
  const sources = [...couche.sources].reverse().filter(({ niveaux }) => niveaux[0] <= lu).map((source) => {   // de dessous à dessus, celles que le globe dessine à ce niveau
    const niveau = Math.min(lu, source.niveaux[1]);                       // au-delà de son dernier niveau, la source est agrandie, comme sur le globe
    return { couleurs: source.couleurs, niveau, agrandi: 2 ** (lu - niveau), fournisseur: creerCouche(source, grilles, traits).imageryProvider };   // réglage, niveau lu, agrandissement et tuiles
  });
  const hauteur = LARGEUR / 2;                                            // carte deux fois plus large que haute
  const sortie = new ImageData(LARGEUR, hauteur);                         // carte équirectangulaire
  const rangees = rangeesLues(grille, hauteur, nombre * TAILLE);          // rangée des tuiles lue pour chacune de ses rangées
  const [, bande] = toile(LARGEUR, TAILLE);                               // une rangée de tuiles
  const [travail, tuileReglee] = toile(TAILLE, TAILLE);                   // une tuile, le temps de régler ses couleurs
  let j = 0;                                                              // prochaine rangée de la carte à remplir
  for (let rangee = 0; rangee < nombre; rangee++) {   // du nord au sud, une rangée de tuiles à la fois : la mémoire reste petite
    bande.clearRect(0, 0, LARGEUR, TAILLE);                               // rangée vide
    const lots = await Promise.all(sources.map(({ fournisseur, niveau, agrandi }) => Promise.all(Array.from({ length: COLONNES / agrandi }, (_, x) => tuile(fournisseur, x, Math.floor(rangee / agrandi), niveau)))));   // la rangée de tuiles de chaque source, demandées ensemble
    for (const [rang, images] of lots.entries()) {   // de dessous à dessus
      const { couleurs, agrandi } = sources[rang];                        // réglage de la source et agrandissement de ses tuiles
      const hauteurLue = TAILLE / agrandi;                                // pixels de sa tuile dans cette rangée
      await Promise.all(images.map((image, x) => image && planifier(() => {   // chaque tuile arrivée, posée entre deux images de la scène ; une tuile manquée laisse un vide
        tuileReglee.clearRect(0, 0, TAILLE, TAILLE);                      // tuile vide
        const retournee = typeof ImageBitmap !== 'undefined' && image instanceof ImageBitmap;   // CesiumJS décode ses ImageBitmap tête en bas, prêtes pour la carte graphique
        tuileReglee.setTransform(1, 0, 0, retournee ? -1 : 1, 0, retournee ? TAILLE : 0);   // remise à l'endroit
        tuileReglee.drawImage(image, 0, 0, TAILLE, TAILLE);               // tuile de la source
        tuileReglee.setTransform(1, 0, 0, 1, 0, 0);                       // repère ordinaire
        const pixels = tuileReglee.getImageData(0, 0, TAILLE, TAILLE);    // ses pixels
        reglerCouleurs(pixels.data, couleurs);                            // couleurs du globe (EF-304)
        tuileReglee.putImageData(pixels, 0, 0);                           // tuile réglée
        bande.drawImage(travail, 0, (rangee % agrandi) * hauteurLue, TAILLE, hauteurLue, x * TAILLE * agrandi, 0, TAILLE * agrandi, TAILLE);   // posée sur les sources de dessous
      })));
    }
    const lue = bande.getImageData(0, 0, LARGEUR, TAILLE).data;           // rangée de tuiles fusionnée
    for (; j < hauteur && rangees[j] < (rangee + 1) * TAILLE; j++) {   // rangées de la carte qui tombent dans cette rangée de tuiles
      if (rangees[j] < 0) continue;                                       // au-delà de Web Mercator : la rangée reste transparente
      const ligne = rangees[j] - rangee * TAILLE;                         // rangée de pixels lue
      sortie.data.set(lue.subarray(ligne * LARGEUR * 4, (ligne + 1) * LARGEUR * 4), j * LARGEUR * 4);   // recopiée : les longitudes sont les mêmes
    }
  }
  const [carte, pinceau] = toile(LARGEUR, hauteur);                       // carte finale
  pinceau.putImageData(sortie, 0, 0);                                     // ses pixels
  const fichier = await new Promise<Blob | null>((rendre) => carte.toBlob(rendre, 'image/png'));   // encodée en PNG par le navigateur
  if (!fichier) throw new Error('image impossible à écrire');             // rien à enregistrer
  const adresse = URL.createObjectURL(fichier);                           // adresse locale du fichier
  const lien = document.createElement('a');                               // lien de téléchargement, invisible
  lien.href = adresse;                                                    // vers le fichier
  lien.download = nomDuFichier(astre.noms[langue], couche.noms[langue]);  // « terre-imagerie.png »
  document.body.append(lien);                                             // dans la page, le temps du clic
  lien.click();                                                           // le navigateur enregistre le fichier
  lien.remove();                                                          // lien retiré
  setTimeout(() => URL.revokeObjectURL(adresse), 60_000);                 // adresse libérée après une minute
}
