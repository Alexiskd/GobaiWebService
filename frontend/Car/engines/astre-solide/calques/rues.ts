import { palette } from '../../../Fairing/theme/palette.js';                 // gris de la cartographie (charte p. 6)
import type { CalqueLu, Objet } from './mvt.ts';                             // calques lus d'une tuile vectorielle

/** Une voie dessinée : sa classe dans les tuiles d'OpenMapTiles, son gris, ses niveaux et sa largeur. */
export interface Voie {
  classe: string;                          // classe d'OpenMapTiles ; « pieton » pour les rues piétonnes, rangées parmi les chemins
  gris: keyof typeof palette.carto;        // gris de la charte : du blanc, la plus importante, au plus discret
  niveau: number;                          // premier niveau où la voie est dessinée
  nom: number;                             // premier niveau où son nom est écrit
  largeur: number;                         // largeur au niveau 14, en pixels
}

/** Voies dessinées, de la plus importante à la plus discrète (EF-306 ; charte p. 6 : du blanc au plus discret). */
export const VOIES: readonly Voie[] = [
  { classe: 'motorway', gris: 'g100', niveau: 8, nom: 12, largeur: 4 },     // autoroutes
  { classe: 'trunk', gris: 'g90', niveau: 8, nom: 12, largeur: 3.5 },       // voies rapides
  { classe: 'primary', gris: 'g80', niveau: 10, nom: 12, largeur: 3 },      // routes principales
  { classe: 'secondary', gris: 'g70', niveau: 10, nom: 13, largeur: 2.5 },  // routes secondaires
  { classe: 'tertiary', gris: 'g60', niveau: 12, nom: 13, largeur: 2 },     // routes de desserte
  { classe: 'minor', gris: 'g50', niveau: 13, nom: 14, largeur: 1.6 },      // rues
  { classe: 'service', gris: 'g40', niveau: 14, nom: 16, largeur: 1 },      // voies de service
  { classe: 'pieton', gris: 'g40', niveau: 15, nom: 16, largeur: 1 },       // rues piétonnes
];

/** Largeur la plus fine d'un trait, en pixels : en deçà, il disparaît au lissage. */
const FINE = 0.75;

/** Épaisseur du liseré sombre de chaque voie, en pixels de part et d'autre : les traits clairs restent lisibles sur toutes les photos. */
const LISERE = 0.75;

/** Opacité d'une voie en tunnel : elle passe sous la photo sans s'en détacher. */
const TUNNEL = 0.45;

/** Marge qu'un nom laisse au bord de la tuile et entre deux noms, en pixels : un nom n'est jamais coupé. */
const MARGE = 3;

/** Courbure tolérée sous un nom : la corde entre ses deux bouts fait au moins cette part de sa longueur. */
const DROIT = 0.95;

/** Police des noms : celle de toute l'interface (charte p. 7). */
export const POLICE = '"Google Sans Variable", "Google Sans", "Roboto", "Helvetica", "Arial", sans-serif';

/** Voie d'un objet du calque des routes, ou rien s'il n'est pas dessiné. */
export function voieDe(proprietes: Objet['proprietes']): Voie | undefined {
  const classe = proprietes.class === 'path' && proprietes.subclass === 'pedestrian' ? 'pieton' : proprietes.class;   // les rues piétonnes sont rangées parmi les chemins
  return VOIES.find((voie) => voie.classe === classe);                    // voie connue, ou rien
}

/** Largeur d'une voie à un niveau, en pixels : la largeur du niveau 14, multipliée par √2 à chaque niveau. */
export function largeur(voie: Voie, niveau: number): number {
  return Math.max(FINE, voie.largeur * 2 ** ((niveau - 14) / 2));          // jamais sous le trait le plus fin
}

/** Passage des unités d'une tuile vectorielle aux pixels de la tuile dessinée : pixel = unité × échelle + décalage. */
export interface Echelle {
  facteur: number;                         // pixels par unité
  dx: number;                              // décalage horizontal, en pixels
  dy: number;                              // décalage vertical, en pixels
}

/** Échelle d'une tuile de niveau donné, dessinée à partir d'une tuile vectorielle d'un niveau inférieur ou égal (agrandie au-delà du niveau 14). */
export function echelle(x: number, y: number, niveau: number, niveauDonnees: number, etendue: number, taille: number): Echelle {
  const fois = 2 ** (niveau - niveauDonnees);                              // tuiles dessinées par côté de la tuile des données
  return { facteur: (taille * fois) / etendue, dx: -(x % fois) * taille, dy: -(y % fois) * taille };   // agrandissement, puis place de la tuile dans celle des données
}

/** Place d'un nom le long d'une ligne en pixels : son milieu et son angle, ou rien si la ligne est trop courte ou trop courbe. */
export function placer(ligne: number[], longueurTexte: number): { x: number; y: number; angle: number } | null {
  const points = ligne.length / 2;                                         // nombre de points
  const cumul = new Float64Array(points);                                  // longueur parcourue jusqu'à chaque point
  for (let i = 1; i < points; i++) cumul[i] = cumul[i - 1] + Math.hypot(ligne[2 * i] - ligne[2 * i - 2], ligne[2 * i + 1] - ligne[2 * i - 1]);   // longueurs cumulées
  const total = cumul[points - 1];                                         // longueur de la ligne
  const point = (distance: number): [number, number] => {   // point à une distance du début
    let i = 1;                                                             // segment cherché
    while (i < points - 1 && cumul[i] < distance) i++;                     // segment qui contient la distance
    const t = cumul[i] > cumul[i - 1] ? (distance - cumul[i - 1]) / (cumul[i] - cumul[i - 1]) : 0;   // place sur le segment
    return [ligne[2 * i - 2] + t * (ligne[2 * i] - ligne[2 * i - 2]), ligne[2 * i - 1] + t * (ligne[2 * i + 1] - ligne[2 * i - 1])];   // point interpolé
  };
  for (const part of [0.5, 0.35, 0.65]) {   // le milieu d'abord, puis de part et d'autre
    const debut = total * part - longueurTexte / 2;                        // début du nom
    const fin = total * part + longueurTexte / 2;                          // fin du nom
    if (debut < 0 || fin > total) continue;                                // le nom déborde de la ligne
    const [ax, ay] = point(debut);                                         // premier bout
    const [bx, by] = point(fin);                                           // second bout
    if (Math.hypot(bx - ax, by - ay) < longueurTexte * DROIT) continue;    // ligne trop courbe sous le nom
    let angle = Math.atan2(by - ay, bx - ax);                              // direction du nom
    if (angle > Math.PI / 2) angle -= Math.PI;                             // jamais à l'envers
    else if (angle < -Math.PI / 2) angle += Math.PI;                       // de même dans l'autre sens
    const [x, y] = point(total * part);                                    // milieu du nom
    return { x, y, angle };                                                // place trouvée
  }
  return null;                                                             // aucune place
}

/** Cadre droit d'un nom tourné : [gauche, haut, droite, bas], élargi de la marge. */
export function cadreDuNom(x: number, y: number, angle: number, longueur: number, hauteur: number): [number, number, number, number] {
  const demiLargeur = (Math.abs(Math.cos(angle)) * longueur + Math.abs(Math.sin(angle)) * hauteur) / 2 + MARGE;   // demi-largeur du cadre
  const demiHauteur = (Math.abs(Math.sin(angle)) * longueur + Math.abs(Math.cos(angle)) * hauteur) / 2 + MARGE;   // demi-hauteur du cadre
  return [x - demiLargeur, y - demiHauteur, x + demiLargeur, y + demiHauteur];   // cadre
}

/** Points d'une ligne en pixels, les points trop proches retirés. */
function enPixels(ligne: number[], { facteur, dx, dy }: Echelle): number[] {
  const pixels: number[] = [];                                             // ligne en pixels
  for (let i = 0; i < ligne.length; i += 2) {   // chaque point
    const [x, y] = [ligne[i] * facteur + dx, ligne[i + 1] * facteur + dy];   // en pixels
    const n = pixels.length;                                               // points déjà posés
    if (n >= 2 && i < ligne.length - 2 && Math.abs(x - pixels[n - 2]) < 0.5 && Math.abs(y - pixels[n - 1]) < 0.5) continue;   // trop proche du précédent
    pixels.push(x, y);                                                     // point posé
  }
  return pixels;                                                           // ligne prête
}

/** Vrai si le cadre d'un objet, en unités, touche la tuile dessinée. */
function visible({ cadre }: Objet, { facteur, dx, dy }: Echelle, taille: number): boolean {
  const marge = 8;                                                         // un trait épais déborde un peu de son cadre
  return cadre[0] * facteur + dx < taille + marge && cadre[2] * facteur + dx > -marge && cadre[1] * facteur + dy < taille + marge && cadre[3] * facteur + dy > -marge;   // les cadres se touchent
}

/**
 * Dessine les rues et routes d'une tuile (EF-306) : chaque voie dans son gris, du plus discret dessous au plus important dessus,
 * sur un liseré sombre ; puis les noms, le long des voies, dans la police de l'interface, sur un halo sombre. Un nom n'est
 * écrit que s'il tient entier dans la tuile, sans en toucher un autre : aucun n'est coupé au bord.
 */
export function dessinerRues(contexte: CanvasRenderingContext2D, calques: Map<string, CalqueLu>, niveau: number, cadrage: (etendue: number) => Echelle, taille: number): void {
  const routes = calques.get('transportation');                            // tracés
  const sombre = palette.nuit.bg;                                          // le noir de la palette : liseré et halo
  if (routes) {   // des voies dans la tuile
    const mise = cadrage(routes.etendue);                                  // unités vers pixels
    const parVoie = new Map<Voie, { lignes: number[][]; tunnels: number[][] }>();   // lignes par voie, tunnels à part
    for (const objet of routes.objets) {   // chaque objet du calque
      const voie = voieDe(objet.proprietes);                               // sa voie
      if (!voie || niveau < voie.niveau || !visible(objet, mise, taille)) continue;   // pas dessinée ici
      const place = parVoie.get(voie) ?? { lignes: [], tunnels: [] };      // lignes de la voie
      const liste = objet.proprietes.brunnel === 'tunnel' ? place.tunnels : place.lignes;   // tunnel ou à l'air libre
      for (const ligne of objet.lignes) liste.push(enPixels(ligne, mise));  // lignes en pixels
      parVoie.set(voie, place);                                            // rangées
    }
    const ordre = [...VOIES].reverse().filter((voie) => parVoie.has(voie));   // du plus discret au plus important
    const tracer = (lignes: number[][]) => {   // un chemin pour toutes les lignes
      contexte.beginPath();                                                // chemin neuf
      for (const ligne of lignes) {   // chaque ligne
        contexte.moveTo(ligne[0], ligne[1]);                               // début
        for (let i = 2; i < ligne.length; i += 2) contexte.lineTo(ligne[i], ligne[i + 1]);   // points suivants
      }
    };
    contexte.lineCap = 'round';                                            // bouts arrondis : les tronçons se raccordent
    contexte.lineJoin = 'round';                                           // de même aux angles
    for (const tunnel of [true, false]) {   // les tunnels d'abord, dessous
      contexte.globalAlpha = tunnel ? TUNNEL : 1;                          // tunnels estompés
      for (const voie of ordre) {   // liserés, du plus discret au plus important
        const lignes = tunnel ? parVoie.get(voie)!.tunnels : parVoie.get(voie)!.lignes;   // lignes à tracer
        if (lignes.length === 0 || tunnel) continue;                       // les tunnels n'ont pas de liseré
        tracer(lignes);                                                    // chemin de la voie
        contexte.strokeStyle = sombre;                                     // liseré sombre
        contexte.lineWidth = largeur(voie, niveau) + 2 * LISERE;           // un peu plus large que la voie
        contexte.stroke();                                                 // liseré posé
      }
      for (const voie of ordre) {   // voies, du plus discret au plus important
        const lignes = tunnel ? parVoie.get(voie)!.tunnels : parVoie.get(voie)!.lignes;   // lignes à tracer
        if (lignes.length === 0) continue;                                 // rien de cette nature
        tracer(lignes);                                                    // chemin de la voie
        contexte.strokeStyle = palette.carto[voie.gris];                   // gris de la voie
        contexte.lineWidth = largeur(voie, niveau);                        // largeur à ce niveau
        contexte.stroke();                                                 // voie posée
      }
    }
    contexte.globalAlpha = 1;                                              // la suite se pose entière
  }
  const noms = calques.get('transportation_name');                         // noms des voies
  if (!noms) return;                                                       // aucun nom dans la tuile
  const mise = cadrage(noms.etendue);                                      // unités vers pixels
  const poses: [number, number, number, number][] = [];                    // cadres des noms écrits
  const ecrits = new Set<string>();                                        // noms déjà écrits dans la tuile : une fois chacun
  contexte.textAlign = 'center';                                           // le nom part de son milieu
  contexte.textBaseline = 'middle';                                        // de même en hauteur
  contexte.lineJoin = 'round';                                             // halo arrondi
  for (const voie of VOIES) {   // les noms des voies importantes d'abord : ils ont la place
    if (niveau < voie.nom) continue;                                       // trop tôt pour cette voie
    const corps = voie.largeur >= 3 ? 12 : 11;                             // corps du nom, en pixels
    contexte.font = `500 ${corps}px ${POLICE}`;                            // police de l'interface
    for (const objet of noms.objets) {   // chaque nom de voie
      const nom = String(objet.proprietes.name ?? objet.proprietes.ref ?? '');   // nom, ou numéro d'une autoroute
      if (!nom || ecrits.has(nom) || voieDe(objet.proprietes) !== voie || !visible(objet, mise, taille)) continue;   // pas ce nom ici
      const longueurTexte = contexte.measureText(nom).width;               // longueur du nom
      for (const ligne of objet.lignes) {   // chaque ligne qui porte le nom
        const place = placer(enPixels(ligne, mise), longueurTexte);       // place trouvée le long de la ligne
        if (!place) continue;                                              // ligne trop courte ou trop courbe
        const cadre = cadreDuNom(place.x, place.y, place.angle, longueurTexte, corps);   // cadre du nom
        const dedans = cadre[0] >= 0 && cadre[1] >= 0 && cadre[2] <= taille && cadre[3] <= taille;   // tient entier dans la tuile
        if (!dedans || poses.some((autre) => autre[0] < cadre[2] && autre[2] > cadre[0] && autre[1] < cadre[3] && autre[3] > cadre[1])) continue;   // coupé, ou sur un autre nom
        contexte.setTransform(1, 0, 0, 1, place.x, place.y);              // au milieu du nom
        contexte.rotate(place.angle);                                      // le long de la voie
        contexte.strokeStyle = sombre;                                     // halo sombre
        contexte.lineWidth = 3;                                            // de part et d'autre des lettres
        contexte.strokeText(nom, 0, 0);                                    // halo posé
        contexte.fillStyle = palette.carto.g100;                           // lettres blanches
        contexte.fillText(nom, 0, 0);                                      // nom écrit
        contexte.setTransform(1, 0, 0, 1, 0, 0);                           // retour au repère de la tuile
        poses.push(cadre);                                                 // place prise
        ecrits.add(nom);                                                   // nom écrit
        break;                                                             // une fois par nom
      }
    }
  }
}
