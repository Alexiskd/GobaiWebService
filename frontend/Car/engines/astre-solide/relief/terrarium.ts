import type { Grille } from '@contrat/cartes';                            // grille des tuiles d'altitude

/** Côté d'une tuile Terrarium, en pixels. */
export const TAILLE = 256;

/** Latitude la plus haute de la projection Web Mercator, en degrés : au-delà, la rangée du bord est reprise. */
const LIMITE = 85.0511287798;

/** Altitude d'une couleur Terrarium, en m : rouge × 256 + vert + bleu / 256 − 32 768. */
export function altitude(rouge: number, vert: number, bleu: number): number {
  return rouge * 256 + vert + bleu / 256 - 32_768;                      // trois octets, au 1/256 de mètre
}

/** Altitudes d'une tuile Terrarium, une par pixel, ligne après ligne, arrondies au mètre : deux octets par pixel suffisent. */
export function altitudesTerrarium(pixels: Uint8ClampedArray, sortie: Int16Array): void {
  for (let p = 0, o = 0; p < sortie.length; p++, o += 4) sortie[p] = Math.round(altitude(pixels[o], pixels[o + 1], pixels[o + 2]));   // rouge, vert, bleu ; l'opacité est ignorée
}

/** Cadre d'un carreau de la grille géographique de CesiumJS (deux carreaux au niveau 0), en degrés : [ouest, sud, est, nord]. */
export function carreau(x: number, y: number, niveau: number): [number, number, number, number] {
  const largeur = 180 / 2 ** niveau;                                     // côté d'un carreau, en degrés
  const ouest = x * largeur - 180;                                       // bord ouest
  const nord = 90 - y * largeur;                                         // bord nord
  return [ouest, nord - largeur, ouest + largeur, nord];                 // cadre du carreau
}

/** Place des pixels du monde dans une grille de tuiles, au niveau z : colonnes et rangées de tuiles, abscisse et ordonnée en pixels. */
interface Projection {
  colonnes(z: number): number;                                           // tuiles d'ouest en est
  rangees(z: number): number;                                            // tuiles du nord au sud
  abscisse(longitude: number, z: number): number;                        // de 0 à l'antiméridien ouest
  ordonnee(latitude: number, z: number): number;                         // de 0 au nord
}

/** Les deux grilles des tuiles d'altitude. */
const PROJECTIONS: Readonly<Record<Grille, Projection>> = {
  'web-mercator': {   // une tuile au niveau 0, latitudes étirées vers les pôles
    colonnes: (z) => 2 ** z,                                             // carré
    rangees: (z) => 2 ** z,                                              // de même
    abscisse: (longitude, z) => ((longitude + 180) / 360) * TAILLE * 2 ** z,   // longitudes à pas égaux
    ordonnee: (latitude, z) => {   // au-delà de 85°, celle du bord
      const phi = (Math.max(-LIMITE, Math.min(LIMITE, latitude)) * Math.PI) / 180;   // latitude bornée, en radians
      return (0.5 - Math.log(Math.tan(Math.PI / 4 + phi / 2)) / (2 * Math.PI)) * TAILLE * 2 ** z;   // de 0 au nord jusqu'au côté du monde au sud
    },
  },
  geographique: {   // deux tuiles au niveau 0, longitudes et latitudes à pas égaux, comme NASA Trek
    colonnes: (z) => 2 ** (z + 1),                                       // deux fois plus large que haut
    rangees: (z) => 2 ** z,                                              // de pôle à pôle
    abscisse: (longitude, z) => ((longitude + 180) / 360) * TAILLE * 2 ** (z + 1),   // longitudes à pas égaux
    ordonnee: (latitude, z) => ((90 - latitude) / 180) * TAILLE * 2 ** z,   // latitudes à pas égaux
  },
};

/** Tuiles Terrarium du niveau z qui couvrent un carreau : [première colonne, dernière colonne, première rangée, dernière rangée]. */
export function tuilesDuCarreau([ouest, sud, est, nord]: readonly number[], z: number, grille: Grille): [number, number, number, number] {
  const { colonnes, rangees, abscisse, ordonnee } = PROJECTIONS[grille]; // grille des tuiles
  const colonne = (pixel: number) => Math.min(colonnes(z) - 1, Math.max(0, Math.floor(pixel / TAILLE)));   // tuile d'une abscisse, dans le monde
  const rangee = (pixel: number) => Math.min(rangees(z) - 1, Math.max(0, Math.floor(pixel / TAILLE)));     // tuile d'une ordonnée, dans le monde
  return [colonne(abscisse(ouest, z)), colonne(abscisse(est, z) - 1e-6), rangee(ordonnee(nord, z)), rangee(ordonnee(sud, z) - 1e-6)];   // le bord est et le bord sud appartiennent aux tuiles qui les précèdent
}

/**
 * Altitudes d'un carreau (EF-307) : côté × côté points, du nord-ouest au sud-est, bords compris, lus en bilinéaire entre les
 * centres des pixels des tuiles Terrarium du niveau z. Les pixels lus restent dans les tuiles du carreau : au bord, celui du bord
 * est repris, et les jupes de CesiumJS couvrent l'écart avec le voisin. Une tuile absente compte pour 0 ; sous le plancher, le plancher.
 */
export function echantillonner(cadre: readonly number[], z: number, grille: Grille, cote: number, lire: (x: number, y: number) => Int16Array | null, plancher: number | null, sortie: Float32Array): void {
  const [ouest, sud, est, nord] = cadre;                                 // cadre du carreau
  const { abscisse, ordonnee } = PROJECTIONS[grille];                     // grille des tuiles
  const [x0, x1, y0, y1] = tuilesDuCarreau(cadre, z, grille);            // tuiles lues
  const pixel = (gx: number, gy: number): number => {   // altitude d'un pixel du monde, ramené dans les tuiles du carreau
    const px = Math.min((x1 + 1) * TAILLE - 1, Math.max(x0 * TAILLE, gx));   // colonne bornée
    const py = Math.min((y1 + 1) * TAILLE - 1, Math.max(y0 * TAILLE, gy));   // rangée bornée
    const tuile = lire(Math.floor(px / TAILLE), Math.floor(py / TAILLE));    // tuile de ce pixel
    return tuile ? tuile[(py % TAILLE) * TAILLE + (px % TAILLE)] : 0;    // son altitude, ou la mer
  };
  for (let j = 0; j < cote; j++) {   // chaque rangée de points, du nord au sud
    const gy = ordonnee(nord - (j * (nord - sud)) / (cote - 1), z) - 0.5;   // ordonnée du point, comptée entre les centres des pixels
    const py = Math.floor(gy);                                           // rangée de pixels au-dessus
    const fy = gy - py;                                                  // part de la rangée du dessous
    for (let i = 0; i < cote; i++) {   // chaque point de la rangée, d'ouest en est
      const gx = abscisse(ouest + (i * (est - ouest)) / (cote - 1), z) - 0.5;   // abscisse du point, de même
      const px = Math.floor(gx);                                         // colonne de pixels à gauche
      const fx = gx - px;                                                // part de la colonne de droite
      const haut = pixel(px, py) * (1 - fx) + pixel(px + 1, py) * fx;    // altitude entre les deux pixels du dessus
      const bas = pixel(px, py + 1) * (1 - fx) + pixel(px + 1, py + 1) * fx;   // entre les deux du dessous
      const valeur = haut * (1 - fy) + bas * fy;                         // altitude du point
      sortie[j * cote + i] = plancher !== null && valeur < plancher ? plancher : valeur;   // la mer reste à son niveau
    }
  }
}
