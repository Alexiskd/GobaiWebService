import { mkdir, writeFile } from 'node:fs/promises';                    // dossier et fichiers des paquets
import { join } from 'node:path';                                       // chemin d'un paquet
import { cle, ecrirePaquet } from './format';                           // forme d'un paquet
import { adresseChezLaSource, EMBARQUES } from './paquets';             // niveaux embarqués et adresse d'une tuile
import { sourcesEmbarquees } from './sources';                         // sources embarquées des cinq astres

/** Identité du programme auprès des sources, comme le demandent leurs règles d'usage. */
const AGENT = 'GobaiWebService (+https://www.gobaispace.com)';

/** Tuiles demandées en même temps à une source, au plus. */
const ENSEMBLE = 16;

/** Image reçue d'une source. */
interface Recue {
  octets: Buffer;                                 // image telle que la source la sert
  type: string;                                   // son type MIME
}

/** Télécharge une tuile, en trois essais espacés ; null si la source n'a rien à cet endroit ou ne répond pas. */
async function telecharger(adresse: string): Promise<Recue | null> {
  for (let essai = 1; essai <= 3; essai += 1) {   // trois essais au plus
    try {   // le réseau peut couper
      const reponse = await fetch(adresse, { headers: { 'User-Agent': AGENT } });   // tuile demandée
      const type = (reponse.headers.get('content-type') ?? '').split(';')[0];   // type de la réponse
      if (reponse.status === 404) return null;                          // aucune donnée à cet endroit : la tuile reste à la source
      if (reponse.ok && type.startsWith('image/')) return { octets: Buffer.from(await reponse.arrayBuffer()), type };   // image reçue
    } catch {   // coupure du réseau
      // nouvel essai après la pause
    }
    await new Promise((suite) => setTimeout(suite, 1000 * essai));      // pause de plus en plus longue
  }
  return null;                                                          // source muette : la tuile reste à la source
}

/**
 * Fabrique les paquets des cinq astres de EF-313 dans le dossier donné : chaque tuile embarquée est demandée à sa source, comme le
 * globe la demanderait, puis écrite dans le fichier de sa source. À lancer avec le réseau (npm run paquets), après le build.
 */
async function fabriquer(dossier: string): Promise<void> {
  await mkdir(dossier, { recursive: true });                            // dossier des paquets
  for (const [id, source] of sourcesEmbarquees()) {   // chaque source embarquée
    const demandes: [number, number, number][] = [];                    // tuiles à demander : niveau, colonne, rangée
    for (let z = 0; z <= EMBARQUES[id]; z += 1) {   // chaque niveau embarqué
      const colonnes = source.grille === 'geographique' ? 2 ** (z + 1) : 2 ** z;   // deux tuiles de large au niveau 0 en grille géographique
      for (let y = 0; y < 2 ** z; y += 1) for (let x = 0; x < colonnes; x += 1) demandes.push([z, x, y]);   // chaque tuile du niveau
    }
    const tuiles = new Map<string, Buffer>();                           // images reçues, dans l'ordre des demandes
    let type = '';                                                      // type des images de la source
    for (let debut = 0; debut < demandes.length; debut += ENSEMBLE) {   // par ensembles
      const ensemble = demandes.slice(debut, debut + ENSEMBLE);         // tuiles demandées ensemble
      const recues = await Promise.all(ensemble.map(([z, x, y]) => telecharger(adresseChezLaSource(source.tuiles, source.marine, z, x, y))));   // téléchargées en parallèle
      recues.forEach((recue, rang) => {   // chaque réponse
        if (!recue) return;                                             // tuile absente chez la source
        tuiles.set(cle(...ensemble[rang]), recue.octets);               // gardée à sa place
        type ||= recue.type;                                            // type de la première image
      });
    }
    const paquet = ecrirePaquet(type, tuiles);                          // fichier du paquet
    await writeFile(join(dossier, `${id}.paquet`), paquet);             // écrit dans le dossier
    console.log(`${id} : ${tuiles.size} tuiles sur ${demandes.length}, ${(paquet.length / 1e6).toFixed(1)} Mo`);   // compte rendu
  }
}

void fabriquer(process.argv[2] ?? join(__dirname, '..', '..', '..', 'paquets'));   // dossier donné, ou backend/paquets
