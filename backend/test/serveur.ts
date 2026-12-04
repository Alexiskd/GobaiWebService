import { spawn } from 'node:child_process';                  // lance le serveur comme le fait « npm start »
import { createServer, type AddressInfo } from 'node:net';   // sonde d'un port libre
import { tmpdir } from 'node:os';                            // dossier temporaire du système
import { join } from 'node:path';                            // assemblage de chemins

/** Racine du dépôt, vue depuis backend/dist-tests/test où ce fichier est compilé. */
export const RACINE = join(__dirname, '..', '..', '..');

/** Sources des astres muettes par défaut (port fermé) : un test ne dépend jamais du réseau. */
export const SOURCES_MUETTES = { HORIZONS_URL: 'http://127.0.0.1:9/horizons.api', USGS_URL: 'http://127.0.0.1:9/usgs.csv' };

/** Un serveur de test démarré : son adresse et de quoi l'arrêter. */
export interface Serveur {
  url: string;                    // adresse locale, sans barre finale
  arreter(): Promise<void>;       // arrête le serveur et attend sa fin
}

/** Demande au système un port libre. */
function portLibre(): Promise<number> {
  return new Promise((resoudre, rejeter) => {   // résolue avec le port trouvé
    const sonde = createServer();                                 // serveur jetable
    sonde.once('error', rejeter);                                 // port refusé : l'essai échoue
    sonde.listen(0, '127.0.0.1', () => {   // le port 0 laisse le système choisir
      const { port } = sonde.address() as AddressInfo;            // port choisi par le système
      sonde.close(() => resoudre(port));                          // la sonde libère le port avant de le rendre
    });
  });
}

/** Attend un court instant. */
export function patienter(millisecondes: number): Promise<void> {
  return new Promise((resoudre) => setTimeout(resoudre, millisecondes));   // minuterie simple
}

/** Démarre le serveur compilé (backend/dist/main.js) et attend que sa route de santé réponde. */
export async function lancerServeur(variables: Record<string, string> = {}): Promise<Serveur> {
  const port = await portLibre();                                 // un port par serveur de test
  const url = `http://127.0.0.1:${port}`;                         // adresse locale du serveur
  const processus = spawn(process.execPath, [join(RACINE, 'backend', 'dist', 'main.js')], {   // même commande que « npm start »
    cwd: RACINE,                                                  // même dossier de travail que sur Render
    env: { ...process.env, ...SOURCES_MUETTES, CACHE_ASTRES: join(tmpdir(), `gobai-cache-${port}`), ...variables, PORT: String(port) }, // réglages du test, cache à part
    stdio: ['ignore', 'ignore', 'pipe'],                          // seules les erreurs sont gardées
  });
  let erreurs = '';                                               // erreurs écrites par le serveur
  processus.stderr.on('data', (morceau: Buffer) => {   // à chaque erreur écrite par le serveur
    erreurs += morceau.toString();                                // gardées pour le message d'échec
  });
  const arreter = async (): Promise<void> => {   // arrêt propre du serveur
    if (processus.exitCode !== null) return;                      // déjà arrêté
    const fin = new Promise<void>((resoudre) => processus.once('exit', () => resoudre())); // fin du processus
    processus.kill();                                             // demande l'arrêt
    await fin;                                                    // attend qu'il soit effectif
  };
  for (let essai = 0; essai < 150; essai += 1) {                  // quinze secondes au plus
    if (processus.exitCode !== null) break;                       // le serveur s'est arrêté seul : inutile d'attendre
    try {   // le serveur peut ne pas encore écouter
      const reponse = await fetch(`${url}/api/v1/health`);        // route de santé
      if (reponse.ok) return { url, arreter };                    // le serveur est prêt
    } catch {   // connexion refusée
      // le serveur n'écoute pas encore : nouvel essai après la pause
    }
    await patienter(100);                                         // pause entre deux essais
  }
  await arreter();                                                // ne laisse aucun processus derrière
  throw new Error(`le serveur de test ne répond pas : ${erreurs}`); // échec lisible dans la CI
}
