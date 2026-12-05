/**
 * Lecture des tuiles vectorielles (Mapbox Vector Tile, version 2) : un message Protocol Buffers par tuile, fait de calques,
 * eux-mêmes faits d'objets aux propriétés partagées et à la géométrie codée en commandes. Seuls les calques demandés sont lus ;
 * les autres sont sautés d'un bond, sans être décodés.
 */

/** Un objet d'un calque : ses propriétés et ses lignes, en unités de la tuile (de 0 à l'étendue du calque). */
export interface Objet {
  proprietes: Record<string, string | number | boolean>;   // propriétés de l'objet : classe, nom, etc.
  lignes: number[][];                                       // chaque ligne : x, y, x, y… à la suite
  cadre: [number, number, number, number];                  // [x min, y min, x max, y max] de toutes ses lignes
}

/** Un calque lu : son étendue et ses objets. */
export interface CalqueLu {
  etendue: number;                                          // unités de la tuile par côté (4096 d'habitude)
  objets: Objet[];                                          // objets du calque, dans l'ordre de la tuile
}

/** Types de champs de Protocol Buffers. */
const VARINT = 0;                                           // entier de longueur variable
const FIXE64 = 1;                                           // huit octets
const BLOC = 2;                                             // longueur, puis octets
const FIXE32 = 5;                                           // quatre octets

/** Décodeur des chaînes en UTF-8, partagé. */
const TEXTE = new TextDecoder();

/** Lecteur d'un message Protocol Buffers, d'un octet de début à un octet de fin. */
class Lecteur {
  readonly octets: Uint8Array;                              // octets de la tuile
  readonly fin: number;                                     // octet qui suit le message
  position: number;                                         // prochain octet lu

  constructor(octets: Uint8Array, debut: number, fin: number) {   // octets et bornes du message
    this.octets = octets;                                   // octets gardés
    this.fin = fin;                                         // fin gardée
    this.position = debut;                                  // lecture depuis le début
  }

  /** Entier de longueur variable, jusqu'à 2⁵³ : sept bits par octet, le bit fort annonçant la suite. */
  varint(): number {
    let valeur = 0;                                         // valeur lue
    let facteur = 1;                                        // poids des sept bits suivants
    for (;;) {   // octet après octet
      const octet = this.octets[this.position++];           // octet suivant
      valeur += (octet & 0x7f) * facteur;                   // ses sept bits de poids
      if (octet < 0x80) return valeur;                      // dernier octet de l'entier
      facteur *= 128;                                       // poids des sept bits d'après
    }
  }

  /** Fin d'un bloc qui commence ici : sa longueur est lue d'abord. */
  bloc(): number {
    const longueur = this.varint();                         // longueur du bloc
    return this.position + longueur;                        // octet qui suit le bloc
  }

  /** Saute un champ du type donné, sans le décoder. */
  sauter(type: number): void {
    if (type === VARINT) this.varint();                     // entier : lu pour rien
    else if (type === FIXE64) this.position += 8;           // huit octets
    else if (type === FIXE32) this.position += 4;           // quatre octets
    else if (type === BLOC) this.position = this.bloc();    // un bloc entier d'un bond
    else throw new Error(`type de champ inconnu : ${type}`);   // tuile abîmée
  }

  /** Chaîne en UTF-8 d'un bloc. */
  chaine(): string {
    const fin = this.bloc();                                // fin de la chaîne
    const texte = TEXTE.decode(this.octets.subarray(this.position, fin));   // décodage
    this.position = fin;                                    // après la chaîne
    return texte;                                           // chaîne lue
  }
}

/** Valeur d'une propriété : chaîne, nombre ou booléen, selon le champ rempli. */
function valeur(lecteur: Lecteur): string | number | boolean {
  const fin = lecteur.bloc();                               // fin du message Value
  let resultat: string | number | boolean = '';             // valeur, vide si le message l'est
  const vue = new DataView(lecteur.octets.buffer, lecteur.octets.byteOffset);   // lecture des nombres à virgule
  while (lecteur.position < fin) {   // chaque champ
    const cle = lecteur.varint();                           // numéro et type du champ
    const champ = cle >> 3;                                 // numéro
    if (champ === 1) resultat = lecteur.chaine();           // chaîne
    else if (champ === 2) { resultat = vue.getFloat32(lecteur.position, true); lecteur.position += 4; }   // nombre sur quatre octets
    else if (champ === 3) { resultat = vue.getFloat64(lecteur.position, true); lecteur.position += 8; }   // nombre sur huit octets
    else if (champ === 4 || champ === 5) resultat = lecteur.varint();   // entier positif
    else if (champ === 6) { const n = lecteur.varint(); resultat = n % 2 === 1 ? -(n + 1) / 2 : n / 2; }   // entier signé en zigzag
    else if (champ === 7) resultat = lecteur.varint() !== 0;   // booléen
    else lecteur.sauter(cle & 7);                           // champ inconnu
  }
  return resultat;                                          // valeur lue
}

/** Lignes d'une géométrie : MoveTo commence une ligne, LineTo la prolonge, ClosePath la referme ; les coordonnées sont des écarts en zigzag. */
export function lignes(commandes: number[]): number[][] {
  const resultat: number[][] = [];                          // lignes lues
  let x = 0;                                                // position courante, en unités de la tuile
  let y = 0;                                                // de même en ordonnée
  let ligne: number[] = [];                                 // ligne en cours
  for (let i = 0; i < commandes.length;) {   // une commande à la fois
    const commande = commandes[i] & 7;                      // MoveTo (1), LineTo (2) ou ClosePath (7)
    const nombre = commandes[i++] >> 3;                     // répétitions
    if (commande === 7) {   // ClosePath : retour au premier point
      if (ligne.length >= 2) ligne.push(ligne[0], ligne[1]);   // anneau refermé
      continue;                                             // commande sans coordonnées
    }
    for (let n = 0; n < nombre; n++) {   // chaque point de la commande
      const dx = commandes[i++];                            // écart en zigzag
      const dy = commandes[i++];                            // de même en ordonnée
      x += (dx >>> 1) ^ -(dx & 1);                          // écart décodé
      y += (dy >>> 1) ^ -(dy & 1);                          // de même en ordonnée
      if (commande === 1) {   // MoveTo : une nouvelle ligne
        if (ligne.length >= 4) resultat.push(ligne);        // la précédente, si elle a au moins deux points
        ligne = [];                                         // ligne neuve
      }
      ligne.push(x, y);                                     // point ajouté
    }
  }
  if (ligne.length >= 4) resultat.push(ligne);              // dernière ligne
  return resultat;                                          // lignes de l'objet
}

/** Lit un calque : noms des propriétés, valeurs partagées, puis chaque objet. */
function calque(lecteur: Lecteur, fin: number): { nom: string; lu: CalqueLu } {
  let nom = '';                                             // nom du calque
  let etendue = 4096;                                       // étendue par défaut
  const cles: string[] = [];                                // noms des propriétés
  const valeurs: (string | number | boolean)[] = [];        // valeurs partagées
  const bruts: { etiquettes: number[]; geometrie: number[] }[] = [];   // objets lus, décodés après les noms et les valeurs
  while (lecteur.position < fin) {   // chaque champ du calque
    const cle = lecteur.varint();                           // numéro et type
    const champ = cle >> 3;                                 // numéro
    if (champ === 1) nom = lecteur.chaine();                // nom
    else if (champ === 3) cles.push(lecteur.chaine());      // nom d'une propriété
    else if (champ === 4) valeurs.push(valeur(lecteur));    // valeur partagée
    else if (champ === 5) etendue = lecteur.varint();       // étendue
    else if (champ === 2) {   // un objet
      const finObjet = lecteur.bloc();                      // fin de l'objet
      const brut = { etiquettes: [] as number[], geometrie: [] as number[] };   // ses champs utiles
      while (lecteur.position < finObjet) {   // chaque champ de l'objet
        const cleObjet = lecteur.varint();                  // numéro et type
        const champObjet = cleObjet >> 3;                   // numéro
        if (champObjet === 2 || champObjet === 4) {   // étiquettes ou géométrie, entiers tassés
          const liste = champObjet === 2 ? brut.etiquettes : brut.geometrie;   // liste remplie
          const finListe = lecteur.bloc();                  // fin des entiers tassés
          while (lecteur.position < finListe) liste.push(lecteur.varint());   // chaque entier
        } else lecteur.sauter(cleObjet & 7);                // identifiant, type : inutiles ici
      }
      bruts.push(brut);                                     // objet gardé
    } else lecteur.sauter(cle & 7);                         // version, champs inconnus
  }
  const objets = bruts.map(({ etiquettes, geometrie }): Objet => {   // chaque objet décodé
    const proprietes: Objet['proprietes'] = {};             // propriétés de l'objet
    for (let i = 0; i + 1 < etiquettes.length; i += 2) proprietes[cles[etiquettes[i]]] = valeurs[etiquettes[i + 1]];   // paires nom, valeur
    const traits = lignes(geometrie);                       // lignes de l'objet
    const cadre: Objet['cadre'] = [Infinity, Infinity, -Infinity, -Infinity];   // cadre vide
    for (const ligne of traits) {   // chaque ligne
      for (let i = 0; i < ligne.length; i += 2) {   // chaque point
        cadre[0] = Math.min(cadre[0], ligne[i]);            // bord gauche
        cadre[1] = Math.min(cadre[1], ligne[i + 1]);        // bord haut
        cadre[2] = Math.max(cadre[2], ligne[i]);            // bord droit
        cadre[3] = Math.max(cadre[3], ligne[i + 1]);        // bord bas
      }
    }
    return { proprietes, lignes: traits, cadre };           // objet prêt
  });
  return { nom, lu: { etendue, objets } };                  // calque lu
}

/** Lit dans une tuile les calques demandés ; les autres sont sautés sans être décodés. */
export function lireTuile(octets: Uint8Array, noms: ReadonlySet<string>): Map<string, CalqueLu> {
  const calques = new Map<string, CalqueLu>();              // calques lus, par nom
  const lecteur = new Lecteur(octets, 0, octets.length);    // la tuile entière
  while (lecteur.position < lecteur.fin) {   // chaque champ de la tuile
    const cle = lecteur.varint();                           // numéro et type
    if (cle >> 3 !== 3 || (cle & 7) !== BLOC) { lecteur.sauter(cle & 7); continue; }   // seuls les calques comptent
    const fin = lecteur.bloc();                             // fin du calque
    const debut = lecteur.position;                         // début du calque
    const nom = nomDuCalque(octets, debut, fin);            // nom lu d'abord, sans décoder le reste
    if (noms.has(nom)) calques.set(nom, calque(lecteur, fin).lu);   // calque demandé : décodé
    lecteur.position = fin;                                 // calque suivant
  }
  return calques;                                           // calques demandés présents dans la tuile
}

/** Nom d'un calque, lu sans décoder ses objets : le champ 1, où qu'il soit dans le calque. */
function nomDuCalque(octets: Uint8Array, debut: number, fin: number): string {
  const lecteur = new Lecteur(octets, debut, fin);          // le calque seul
  while (lecteur.position < fin) {   // chaque champ
    const cle = lecteur.varint();                           // numéro et type
    if (cle >> 3 === 1 && (cle & 7) === BLOC) return lecteur.chaine();   // le nom
    lecteur.sauter(cle & 7);                                // autre champ, sauté d'un bond
  }
  return '';                                                // calque sans nom
}
