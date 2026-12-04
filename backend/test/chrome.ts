import { spawn, spawnSync } from 'node:child_process';   // lance Google Chrome
import { mkdtempSync, rmSync } from 'node:fs';           // profil jetable du navigateur
import { tmpdir } from 'node:os';                        // dossier temporaire du système
import { join } from 'node:path';                        // assemblage de chemins
import { patienter } from './serveur';                   // pause entre deux étapes

/** Conditions d'une visite : ce que le test règle avant d'ouvrir la page. */
export interface Visite {
  lecture: string;                                // expression évaluée dans la page à la fin de la visite
  fuseau?: string;                                // fuseau horaire de la page : il fixe son heure locale
  langues?: string;                               // langues du navigateur, par ordre de préférence
  ecran?: { largeur: number; hauteur: number };   // écran de téléphone ; sans lui, la fenêtre d'ordinateur de Chrome
}

/** Ce que Chrome a vu en ouvrant une page. */
export interface Observation {
  messages: string[];   // tout ce qui est arrivé dans la console
  lu: unknown;          // valeur de l'expression lue dans la page
}

/** Message du protocole de pilotage de Chrome (DevTools), réduit à ce que le test lit. */
interface MessageChrome {
  id?: number;                                    // numéro de la commande à laquelle Chrome répond
  method?: string;                                // nom de l'évènement annoncé par Chrome
  params?: {   // détail de l'évènement
    type?: string;                                                               // niveau d'un appel à console.*
    args?: { value?: unknown }[];                                                // ce que la page a écrit dans la console
    exceptionDetails?: { text?: string; exception?: { description?: string } };  // erreur JavaScript non rattrapée
    entry?: { level?: string; text?: string; url?: string };                     // entrée du journal du navigateur
  };
  result?: {   // réponse à une commande
    result?: { value?: unknown };                 // valeur rendue par une expression évaluée
    userAgent?: string;                           // identité du navigateur
  };
}

/** Cherche Google Chrome sur la machine ; rend '' s'il est absent. */
export function trouverChrome(): string {
  for (const nom of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {   // noms possibles du navigateur selon la machine
    if (spawnSync(nom, ['--version'], { stdio: 'ignore' }).status === 0) return nom;   // premier navigateur qui répond
  }
  return '';                                                                           // aucun navigateur : le test sera sauté
}

/** Ouvre l'adresse dans Chrome sans écran, aux conditions de la visite, puis rapporte la console et ce que le test lit dans la page. */
export async function observerPage(chrome: string, adresse: string, visite: Visite, attente = 3000): Promise<Observation> {
  const profil = mkdtempSync(join(tmpdir(), 'gobai-chrome-'));                         // profil neuf à chaque essai
  const options = ['--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage', '--remote-debugging-port=0', `--user-data-dir=${profil}`, 'about:blank']; // sans écran, pilotable
  const navigateur = spawn(chrome, options, { stdio: ['ignore', 'ignore', 'pipe'], detached: true }); // Chrome annonce son port de pilotage sur la sortie d'erreur ; il reçoit son propre groupe de processus
  try {   // tout ce qui suit se termine par l'arrêt de Chrome
    const port = await new Promise<string>((resoudre, rejeter) => {   // attend que Chrome annonce son port
      let journal = '';                                                                // sortie d'erreur lue jusqu'ici
      navigateur.stderr.on('data', (morceau: Buffer) => {   // à chaque texte écrit par Chrome
        journal += morceau.toString();                                                 // accumule la sortie
        const trouve = /DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)\//.exec(journal); // ligne qui donne le port
        if (trouve) resoudre(trouve[1]);                                               // port de pilotage connu
      });
      navigateur.once('exit', () => rejeter(new Error('Chrome s’est arrêté avant de répondre'))); // démarrage raté
    });
    const ouverture = await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' }); // ouvre un onglet vide
    const onglet = (await ouverture.json()) as { webSocketDebuggerUrl: string };       // adresse de pilotage de l'onglet
    const canal = new WebSocket(onglet.webSocketDebuggerUrl);                          // canal de pilotage
    await new Promise<void>((resoudre, rejeter) => {   // attend l'ouverture du canal
      canal.addEventListener('open', () => resoudre());                                // canal prêt
      canal.addEventListener('error', () => rejeter(new Error('canal de pilotage refusé'))); // canal refusé
    });
    const origine = new URL(adresse).origin;                                           // origine du site observé
    const messages: string[] = [];                                                     // console de la page
    const attentes = new Map<number, (reponse: MessageChrome) => void>();              // commandes en attente de réponse
    let numero = 0;                                                                    // numéro de la dernière commande
    canal.addEventListener('message', (evenement) => {   // à chaque message envoyé par Chrome
      const recu = JSON.parse(String(evenement.data)) as MessageChrome;                // message de Chrome
      if (recu.id !== undefined) attentes.get(recu.id)?.(recu);                        // réponse à une commande
      if (recu.method === 'Runtime.consoleAPICalled') messages.push(`console.${recu.params?.type} : ${recu.params?.args?.[0]?.value}`); // appel à console.*
      const erreur = recu.method === 'Runtime.exceptionThrown' ? recu.params?.exceptionDetails : undefined; // erreur JavaScript non rattrapée
      if (erreur) messages.push(`erreur : ${erreur.exception?.description ?? erreur.text}`); // gardée avec son détail
      const entree = recu.method === 'Log.entryAdded' ? recu.params?.entry : undefined; // entrée du journal du navigateur
      const duSite = !entree?.url || entree.url.startsWith(origine);                   // les fichiers d'un autre site ne dépendent pas de ce build
      if (entree && entree.level !== 'verbose' && duSite) messages.push(`${entree.level} : ${entree.text} ${entree.url ?? ''}`); // requête échouée, avertissement
    });
    const envoyer = (methode: string, parametres: object = {}): Promise<MessageChrome> =>   // envoie une commande et attend sa réponse
      new Promise((resoudre) => {   // résolue à l'arrivée de la réponse
        numero += 1;                                                                   // nouveau numéro de commande
        attentes.set(numero, resoudre);                                                // la réponse portera ce numéro
        canal.send(JSON.stringify({ id: numero, method: methode, params: parametres })); // envoi de la commande
      });
    await envoyer('Runtime.enable');                                                   // écoute la console et les erreurs
    await envoyer('Log.enable');                                                       // écoute le journal du navigateur
    if (visite.fuseau) await envoyer('Emulation.setTimezoneOverride', { timezoneId: visite.fuseau }); // heure locale choisie par le test
    if (visite.langues) {   // langues choisies par le test
      const agent = (await envoyer('Browser.getVersion')).result?.userAgent ?? '';     // identité du navigateur, gardée telle quelle
      await envoyer('Emulation.setUserAgentOverride', { userAgent: agent, acceptLanguage: visite.langues }); // langues annoncées à la page
    }
    if (visite.ecran) {   // écran de téléphone
      await envoyer('Emulation.setDeviceMetricsOverride', { width: visite.ecran.largeur, height: visite.ecran.hauteur, deviceScaleFactor: 3, mobile: true }); // taille et densité d'un téléphone
    }
    await envoyer('Page.navigate', { url: adresse });                                  // ouvre la page à observer
    await patienter(attente);                                                          // laisse la page se dessiner
    const lu = (await envoyer('Runtime.evaluate', { expression: visite.lecture, returnByValue: true })).result?.result?.value; // valeur lue dans la page
    canal.close();                                                                     // fin du pilotage
    return { messages, lu };                                                           // rapport du test
  } finally {   // nettoyage, que l'observation ait réussi ou non
    const fin = new Promise<void>((resoudre) => navigateur.once('exit', () => resoudre())); // fin réelle du navigateur
    if (navigateur.exitCode === null) {   // Chrome tourne encore
      navigateur.kill();                                                               // demande à Chrome de s'arrêter, même après un échec
      await fin;                                                                       // attend la fin du processus principal
    }
    try {   // arrêt du groupe de processus
      if (navigateur.pid) process.kill(-navigateur.pid, 'SIGKILL');                    // arrête aussi les processus fils encore en vie
    } catch {   // groupe déjà arrêté
      // le groupe a déjà disparu : rien à arrêter
    }
    await patienter(200);                                                              // laisse le système fermer leurs fichiers
    try {   // effacement du profil
      rmSync(profil, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 }); // efface le profil jetable
    } catch {   // effacement impossible
      // un profil temporaire resté sur le disque ne change pas le résultat du test
    }
  }
}
