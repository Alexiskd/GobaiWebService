import type { Traits } from '@contrat/cartes';                              // traits servis

/** Côté d'une case de l'index, en degrés : chaque trait est rangé dans les cases que son cadre touche. */
const CASE = 10;

/** Cases par rangée de l'index (360° de longitude). */
const COLONNES = 360 / CASE;

/** Latitude au-delà de laquelle la projection Web Mercator ne dessine plus rien, en degrés. */
const LIMITE = 85.0511287798;

/** Écart minimal entre deux points dessinés, en pixels : en deçà, le point est sauté sans que le trait change. */
const ECART = 0.5;

/** Traits prêts à dessiner : chaque arc et chaque pays en degrés, avec leur cadre, rangés dans un index par cases. */
export interface Reseau {
  arcs: Float64Array[];                    // chaque arc : longitude, latitude, longitude, latitude…
  frontiere: Uint8Array;                   // 1 pour un arc partagé par deux pays, 0 pour un littoral
  pays: Float64Array[][];                  // chaque polygone : ses anneaux, en degrés
  cadresArcs: Float64Array;                // [ouest, sud, est, nord] de chaque arc, à la suite
  cadresPays: Float64Array;                // de même pour chaque polygone
  casesArcs: Map<number, number[]>;        // arcs rangés par case
  casesPays: Map<number, number[]>;        // polygones rangés par case
}

/** Cadre d'une suite de points en degrés : [ouest, sud, est, nord]. */
function cadreDe(points: Float64Array, cadres: Float64Array, rang: number): void {
  let [ouest, sud, est, nord] = [Infinity, Infinity, -Infinity, -Infinity];   // cadre vide
  for (let i = 0; i < points.length; i += 2) {   // chaque point
    ouest = Math.min(ouest, points[i]);                                       // bord ouest
    est = Math.max(est, points[i]);                                           // bord est
    sud = Math.min(sud, points[i + 1]);                                       // bord sud
    nord = Math.max(nord, points[i + 1]);                                     // bord nord
  }
  cadres.set([ouest, sud, est, nord], rang * 4);                              // cadre rangé
}

/** Numéros des cases qu'un cadre touche. */
function cases(ouest: number, sud: number, est: number, nord: number): number[] {
  const numeros: number[] = [];                                               // cases touchées
  const [c0, c1] = [Math.floor((ouest + 180) / CASE), Math.floor((est + 180) / CASE)];   // colonnes
  const [r0, r1] = [Math.floor((sud + 90) / CASE), Math.floor((nord + 90) / CASE)];      // rangées
  for (let r = Math.max(0, r0); r <= Math.min(180 / CASE - 1, r1); r++) {   // chaque rangée
    for (let c = Math.max(0, c0); c <= Math.min(COLONNES - 1, c1); c++) numeros.push(r * COLONNES + c);   // chaque colonne
  }
  return numeros;                                                             // cases du cadre
}

/** Range chaque élément dans les cases que son cadre touche. */
function indexer(cadres: Float64Array): Map<number, number[]> {
  const index = new Map<number, number[]>();                                  // éléments par case
  for (let rang = 0; rang < cadres.length / 4; rang++) {   // chaque élément
    for (const numero of cases(cadres[rang * 4], cadres[rang * 4 + 1], cadres[rang * 4 + 2], cadres[rang * 4 + 3])) {   // chaque case touchée
      const liste = index.get(numero);                                        // éléments déjà rangés
      if (liste) liste.push(rang);                                            // ajouté
      else index.set(numero, [rang]);                                         // première entrée de la case
    }
  }
  return index;                                                               // index prêt
}

/** Prépare les traits servis : arcs décodés en degrés, anneaux des pays mis bout à bout, cadres et index. */
export function preparer({ echelle, arcs, frontieres, pays }: Traits): Reseau {
  const decodes = arcs.map((code) => {   // chaque arc, codé en entiers
    const points = new Float64Array(code.length);                             // longitude, latitude à la suite
    let x = 0;                                                                // abscisse entière cumulée
    let y = 0;                                                                // ordonnée entière cumulée
    for (let i = 0; i < code.length; i += 2) {   // chaque point
      points[i] = (x += code[i]) * echelle;                                   // longitude
      points[i + 1] = (y += code[i + 1]) * echelle;                           // latitude
    }
    return points;                                                            // arc en degrés
  });
  const frontiere = new Uint8Array(arcs.length);                              // nature de chaque arc
  for (const numero of frontieres) frontiere[numero] = 1;                     // arcs partagés
  const anneau = (numeros: number[]) => {   // arcs d'un anneau mis bout à bout
    const morceaux = numeros.map((numero) => {   // chaque arc
      const arc = decodes[numero >= 0 ? numero : ~numero];                    // arc décodé
      if (numero >= 0) return arc;                                            // dans son sens
      const envers = new Float64Array(arc.length);                            // arc parcouru à l'envers
      for (let i = 0; i < arc.length; i += 2) envers.set([arc[arc.length - 2 - i], arc[arc.length - 1 - i]], i);   // points dans l'ordre inverse
      return envers;                                                          // arc retourné
    });
    const points = new Float64Array(morceaux.reduce((n, m) => n + m.length, 0));   // anneau complet
    let rang = 0;                                                             // prochaine place
    for (const morceau of morceaux) { points.set(morceau, rang); rang += morceau.length; }   // arcs à la suite
    return points;                                                            // anneau en degrés
  };
  const polygones = pays.map((polygone) => polygone.map(anneau));             // chaque pays, ses anneaux
  const cadresArcs = new Float64Array(decodes.length * 4);                    // cadres des arcs
  decodes.forEach((arc, rang) => cadreDe(arc, cadresArcs, rang));             // un cadre par arc
  const cadresPays = new Float64Array(polygones.length * 4);                  // cadres des polygones
  polygones.forEach(([exterieur], rang) => cadreDe(exterieur ?? new Float64Array(0), cadresPays, rang));   // le contour extérieur suffit
  return { arcs: decodes, frontiere, pays: polygones, cadresArcs, cadresPays, casesArcs: indexer(cadresArcs), casesPays: indexer(cadresPays) };   // réseau prêt
}

/** Éléments dont le cadre touche celui demandé, chacun une fois. */
export function proches(index: Map<number, number[]>, cadres: Float64Array, ouest: number, sud: number, est: number, nord: number): number[] {
  const vus = new Set<number>();                                              // éléments déjà retenus
  for (const numero of cases(ouest, sud, est, nord)) {   // chaque case du cadre
    for (const rang of index.get(numero) ?? []) {   // chaque élément de la case
      if (vus.has(rang)) continue;                                            // déjà retenu
      const [o, s, e, n] = cadres.subarray(rang * 4, rang * 4 + 4);           // son cadre
      if (o <= est && e >= ouest && s <= nord && n >= sud) vus.add(rang);     // les cadres se touchent
    }
  }
  return [...vus];                                                            // éléments proches
}

/** Passage des degrés aux pixels d'un cadre Web Mercator : x vers l'est, y vers le sud. */
export interface Cadrage {
  x: (longitude: number) => number;        // abscisse en pixels
  y: (latitude: number) => number;         // ordonnée en pixels
  degres: [number, number, number, number];   // cadre couvert, [ouest, sud, est, nord] en degrés
}

/** Cadrage d'une tuile (colonne, rangée, niveau) dessinée sur un côté donné, élargie d'une bande de garde en pixels. */
export function cadrageDeTuile(x: number, y: number, niveau: number, taille: number, garde = 0): Cadrage {
  const monde = 2 ** niveau * taille;                                         // côté du monde en pixels à ce niveau
  const versY = (latitude: number) => {   // latitude vers ordonnée du monde
    const phi = (Math.max(-LIMITE, Math.min(LIMITE, latitude)) * Math.PI) / 180;   // latitude bornée, en radians
    return (0.5 - Math.log(Math.tan(Math.PI / 4 + phi / 2)) / (2 * Math.PI)) * monde;   // Web Mercator
  };
  const latitude = (pixel: number) => (Math.atan(Math.sinh(Math.PI * (1 - (2 * pixel) / monde))) * 180) / Math.PI;   // ordonnée du monde vers latitude
  const [x0, y0] = [x * taille - garde, y * taille - garde];                  // coin de l'image dans le monde
  return {   // cadrage de la tuile
    x: (longitude) => ((longitude + 180) / 360) * monde - x0,                 // abscisse dans l'image
    y: (lat) => versY(lat) - y0,                                              // ordonnée dans l'image
    degres: [(x0 / monde) * 360 - 180, latitude(y0 + taille + 2 * garde), ((x0 + taille + 2 * garde) / monde) * 360 - 180, latitude(y0)],   // cadre en degrés
  };
}

/** Vrai pour un côté posé sur l'antiméridien ou sur un pôle, ou qui le traverse d'un bord du monde à l'autre : Natural Earth y coupe les terres, ce n'est pas une côte. */
function artificiel(x0: number, y0: number, x1: number, y1: number): boolean {
  const pose = (Math.abs(x0) >= 179.999 && Math.abs(x1) >= 179.999) || (Math.abs(y0) >= 89.99 && Math.abs(y1) >= 89.99);   // sur l'antiméridien ou un pôle
  return pose || Math.abs(x1 - x0) > 180;                                     // ou d'un bord du monde à l'autre
}

/** Trace dans le chemin courant les frontières, ou les littoraux, qui touchent le cadre ; les côtés artificiels sont sautés. */
export function tracerTraits(chemin: CanvasPath, reseau: Reseau, frontieres: boolean, cadrage: Cadrage, marge: number): void {
  const [ouest, sud, est, nord] = cadrage.degres;                             // cadre en degrés
  for (const rang of proches(reseau.casesArcs, reseau.cadresArcs, ouest - marge, sud - marge, est + marge, nord + marge)) {   // arcs proches
    if (reseau.frontiere[rang] !== (frontieres ? 1 : 0)) continue;            // pas de la nature demandée
    const arc = reseau.arcs[rang];                                            // points de l'arc
    let [px, py] = [Number.NaN, Number.NaN];                                  // dernier point posé
    for (let i = 0; i < arc.length; i += 2) {   // chaque point
      const [x, y] = [cadrage.x(arc[i]), cadrage.y(arc[i + 1])];              // en pixels
      const coupe = i === 0 || artificiel(arc[i - 2], arc[i - 1], arc[i], arc[i + 1]);   // début d'arc, ou côté à ne pas tracer
      if (coupe) { chemin.moveTo(x, y); [px, py] = [x, y]; continue; }        // le trait repart d'ici
      if (Math.abs(x - px) < ECART && Math.abs(y - py) < ECART && i < arc.length - 2) continue;   // point trop proche du précédent
      chemin.lineTo(x, y);                                                    // trait prolongé
      [px, py] = [x, y];                                                      // dernier point posé
    }
  }
}

/** Trace dans le chemin courant les anneaux des pays qui touchent le cadre : rempli, il couvre la terre. */
export function tracerPays(chemin: CanvasPath, reseau: Reseau, cadrage: Cadrage): void {
  const [ouest, sud, est, nord] = cadrage.degres;                             // cadre en degrés
  for (const rang of proches(reseau.casesPays, reseau.cadresPays, ouest, sud, est, nord)) {   // pays proches
    for (const anneau of reseau.pays[rang]) {   // chaque anneau du polygone
      let decalage = 0;                                                       // tours ajoutés à la longitude : un anneau qui passe l'antiméridien reste d'un seul tenant
      for (let i = 0; i < anneau.length; i += 2) {   // chaque point
        const saut = i > 0 ? anneau[i] - anneau[i - 2] : 0;                   // écart de longitude au point précédent
        if (saut > 180) decalage -= 360;                                      // passage de l'antiméridien vers l'ouest
        else if (saut < -180) decalage += 360;                                // de même vers l'est
        const [x, y] = [cadrage.x(anneau[i] + decalage), cadrage.y(anneau[i + 1])];   // en pixels
        if (i === 0) chemin.moveTo(x, y);                                     // début de l'anneau
        else chemin.lineTo(x, y);                                             // côté suivant
      }
      chemin.closePath();                                                     // anneau refermé
    }
  }
}

/** Promesses des traits, par adresse : chargés une fois pour tous les calques et toutes les tuiles. */
const charges = new Map<string, Promise<Reseau>>();

/** Charge et prépare les traits servis à une adresse ; la même promesse sert à chaque demande. */
export function chargerTraits(adresse: string): Promise<Reseau> {
  let promesse = charges.get(adresse);                                        // déjà demandés ?
  if (!promesse) {   // première demande
    promesse = fetch(adresse).then((reponse) => {   // traits du serveur
      if (!reponse.ok) throw new Error(`traits ${reponse.status}`);           // réponse refusée : les tuiles attendront
      return reponse.json() as Promise<Traits>;                               // JSON servi
    }).then(preparer);                                                        // prêts à dessiner
    promesse.catch(() => charges.delete(adresse));                            // échec : une prochaine demande réessaiera
    charges.set(adresse, promesse);                                           // gardée
  }
  return promesse;                                                            // traits prêts, ou en route
}
