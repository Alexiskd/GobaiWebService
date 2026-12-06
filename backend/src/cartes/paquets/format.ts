/** Signature qui ouvre un fichier de paquet. */
const SIGNATURE = Buffer.from('GOBAIPQ1', 'ascii');

/** Taille de l'en-tête fixe : la signature, puis la longueur de l'index, en octets. */
export const ENTETE = SIGNATURE.length + 4;

/** Tuile d'un paquet : son image et le type que sa source lui donne, qui peut glisser une image PNG vide parmi ses JPEG. */
export interface Tuile {
  octets: Buffer;                                 // image telle que la source la sert
  type: string;                                   // son type MIME : « image/jpeg » ou « image/png »
}

/** Index d'un paquet : la place et le type de chaque tuile après l'index. */
export interface Index {
  tuiles: Record<string, [number, number, string]>;   // « z/x/y » → début et longueur de l'image en octets après l'index, et son type
}

/** Clé d'une tuile dans l'index. */
export function cle(z: number, x: number, y: number): string {
  return `${z}/${x}/${y}`;                                              // niveau, colonne, rangée
}

/**
 * Écrit un paquet (EF-313) : la signature, la longueur de l'index, l'index en JSON, puis les images bout à bout. Un seul fichier par
 * source : le dépôt garde un fichier, et non des milliers, et le serveur lit chaque tuile à sa place, sans charger le reste.
 */
export function ecrirePaquet(tuiles: ReadonlyMap<string, Tuile>): Buffer {
  const places: Index['tuiles'] = {};                                   // place et type de chaque image
  let debut = 0;                                                        // octet où commence l'image suivante
  for (const [nom, { octets, type }] of tuiles) {   // chaque tuile, dans l'ordre donné
    places[nom] = [debut, octets.length, type];                         // sa place et son type
    debut += octets.length;                                             // la suivante après elle
  }
  const index = Buffer.from(JSON.stringify({ tuiles: places } satisfies Index), 'utf8');   // index en JSON
  const longueur = Buffer.alloc(4);                                     // longueur de l'index
  longueur.writeUInt32LE(index.length);                                 // sur quatre octets
  return Buffer.concat([SIGNATURE, longueur, index, ...[...tuiles.values()].map((tuile) => tuile.octets)]);   // le fichier entier
}

/** Longueur de l'index d'un paquet, lue sur son en-tête fixe ; null si ce n'est pas un paquet. */
export function longueurDeLIndex(entete: Buffer): number | null {
  if (entete.length < ENTETE || !entete.subarray(0, SIGNATURE.length).equals(SIGNATURE)) return null;   // autre chose qu'un paquet
  return entete.readUInt32LE(SIGNATURE.length);                         // longueur annoncée
}

/** Index d'un paquet, lu sur ses octets ; null s'il est illisible. */
export function lireIndex(octets: Buffer): Index | null {
  try {   // un index abîmé ne doit pas arrêter le serveur
    const index = JSON.parse(octets.toString('utf8')) as Index;         // index en JSON
    return index?.tuiles && typeof index.tuiles === 'object' ? index : null;   // forme attendue
  } catch {   // JSON illisible
    return null;                                                        // paquet ignoré
  }
}
