import { spawn, spawnSync } from 'node:child_process';   // lance Google Chrome
import { mkdtempSync, rmSync } from 'node:fs';           // profil jetable du navigateur
import { tmpdir } from 'node:os';                        // dossier temporaire du système
import { join } from 'node:path';                        // assemblage de chemins
import { pngUni } from './png';                          // tuile d'essai
import { patienter } from './serveur';                   // pause entre deux étapes

/** Couleur de la tuile servie à la place de toute source extérieure : un vert franc, que rien d'autre ne dessine. */
export const TUILE: [number, number, number] = [40, 200, 90];

/** Cette tuile, en PNG encodé en base64, prête à être servie. */
const TUILE_PNG = pngUni(TUILE).toString('base64');

/** Un geste du test dans le site, comme le ferait un visiteur. */
export type Geste =
  | { ouvrir: string }      // charge une adresse du site, par exemple « /galerie »
  | { cliquer: string }     // clique au centre de l'élément désigné par ce sélecteur CSS
  | { taper: 'Escape' }     // appuie sur une touche du clavier
  | { lire: string }        // évalue une expression dans la page ; sa valeur rejoint le rapport
  | { attendre: number }    // laisse la page travailler ce nombre de millisecondes, le temps que des tuiles arrivent
  | { molette: number; fois: number }   // tourne la molette au centre de l'écran, autant de fois, de ce nombre de pixels (négatif : zoom avant)
  | { capturer: true };     // photographie l'écran ; l'image PNG, en base64, rejoint le rapport

/** Une visite : ses conditions, réglées avant d'ouvrir le site, puis ses gestes. */
export interface Visite {
  parcours: Geste[];                              // gestes du test, dans l'ordre
  fuseau?: string;                                // fuseau horaire de la page : il fixe son heure locale
  horloge?: number;                               // instant où part l'horloge de la page, en ms depuis 1970 ; sans lui, l'heure réelle
  langues?: string;                               // langues du navigateur, par ordre de préférence
  ecran?: { largeur: number; hauteur: number };   // écran de téléphone ; sans lui, un écran d'ordinateur de 1280 × 720
}

/**
 * Script posé dans la page avant le site : son horloge part de l'instant donné, puis avance au rythme réel. La scène place le Soleil,
 * et donc la face de la Terre vue à l'ouverture, d'après l'heure : un test qui en dépend la fixe.
 */
function horlogeDeLaPage(instant: number): string {
  return `(() => { const ecart = ${instant} - Date.now(); const Vraie = Date; globalThis.Date = class extends Vraie { constructor(...valeurs) { if (valeurs.length === 0) super(Vraie.now() + ecart); else super(...valeurs); } static now() { return Vraie.now() + ecart; } }; })();`;   // Date et Date.now décalés ensemble ; les dates écrites restent exactes
}

/** Ce que Chrome a vu pendant une visite. */
export interface Observation {
  messages: string[];   // tout ce qui est arrivé dans la console
  lus: unknown[];       // valeur de chaque lecture, dans l'ordre du parcours
}

/**
 * Temps laissé à la page après chaque geste, en millisecondes : chargement d'une adresse, puis fondu de 150 ms d'un clic ou d'une touche.
 * Sans carte graphique, la scène est dessinée par le processeur et ralentit la page : les pauses en tiennent compte.
 */
const PAUSES = { ouvrir: 4000, geste: 1000 };

/**
 * Promesse évaluée dans la page : deux images dessinées, puis la fin des transitions en cours (le point « En direct », qui pulse sans fin, n'est pas attendu),
 * puis deux images encore. Sans carte graphique, les deux moteurs de la scène ralentissent la page : un fondu de 150 ms peut alors durer bien plus.
 */
const FIN_DES_FONDUS = 'new Promise((fin) => { const deuxImages = (suite) => requestAnimationFrame(() => requestAnimationFrame(suite)); deuxImages(() => Promise.all(document.getAnimations().filter((animation) => animation.playState === "running" && animation.effect?.getTiming().iterations !== Infinity).map((animation) => animation.finished.catch(() => undefined))).then(() => deuxImages(fin))); })';

/**
 * Promesse évaluée dans la page : deux images dessinées. Chrome sans carte graphique laisse parfois les deux toiles WebGL vides dans
 * une capture, alors que la scène vient de dessiner (mesuré : une image 2 ms avant) ; une seconde capture, deux images plus tard, les montre.
 */
const DEUX_IMAGES = 'new Promise((fin) => requestAnimationFrame(() => requestAnimationFrame(fin)))';

/**
 * Promesse évaluée dans la page : la fin du chargement. L'écran de chargement attend les premières tuiles du globe (EF-308) ;
 * tant qu'il couvre la page, un clic n'atteint pas l'interface. Dix secondes au plus : un test lent échoue sur sa propre assertion.
 */
const FIN_DU_CHARGEMENT = 'new Promise((fin) => { const debut = performance.now(); const voir = () => { const barre = document.querySelector("[role=progressbar]"); if (!barre || getComputedStyle(barre.parentElement.parentElement).display === "none" || performance.now() - debut > 10000) fin(); else setTimeout(voir, 100); }; voir(); })';

/** Message du protocole de pilotage de Chrome (DevTools), réduit à ce que le test lit. */
interface MessageChrome {
  id?: number;                                    // numéro de la commande à laquelle Chrome répond
  method?: string;                                // nom de l'évènement annoncé par Chrome
  params?: {   // détail de l'évènement
    type?: string;                                                               // niveau d'un appel à console.*
    args?: { value?: unknown }[];                                                // ce que la page a écrit dans la console
    exceptionDetails?: { text?: string; exception?: { description?: string } };  // erreur JavaScript non rattrapée
    entry?: { level?: string; text?: string; url?: string };                     // entrée du journal du navigateur
    requestId?: string;                                                          // requête retenue par le test
    request?: { url: string };                                                   // adresse de cette requête
  };
  result?: {   // réponse à une commande
    result?: { value?: unknown };                 // valeur rendue par une expression évaluée
    userAgent?: string;                           // identité du navigateur
    data?: string;                                // image de l'écran, en base64
  };
}

/** Fuseau horaire où il est, en ce moment, l'heure demandée : la page y lit son heure locale. */
export function fuseauOuIlEst(heure: number): string {
  const avance = ((heure - new Date().getUTCHours() + 36) % 24) - 12;   // écart avec l'heure universelle, de −12 à +11
  if (avance === 0) return 'Etc/GMT';                                   // heure universelle
  return `Etc/GMT${avance > 0 ? '-' : '+'}${Math.abs(avance)}`;         // le signe de ces fuseaux est inversé : « Etc/GMT-5 » a cinq heures d'avance
}

/** Cherche Google Chrome sur la machine ; rend '' s'il est absent. */
export function trouverChrome(): string {
  for (const nom of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {   // noms possibles du navigateur selon la machine
    if (spawnSync(nom, ['--version'], { stdio: 'ignore' }).status === 0) return nom;   // premier navigateur qui répond
  }
  return '';                                                                           // aucun navigateur : le test sera sauté
}

/** Visite le site dans Chrome sans écran : règle les conditions, joue le parcours, puis rapporte la console et ce que le test a lu. */
export async function observerPage(chrome: string, site: string, visite: Visite): Promise<Observation> {
  const profil = mkdtempSync(join(tmpdir(), 'gobai-chrome-'));                         // profil neuf à chaque essai
  const rendu = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']; // sans carte graphique : WebGL 2 dessiné par le processeur (SwiftShader)
  const options = ['--headless=new', '--no-sandbox', '--disable-dev-shm-usage', ...rendu, '--remote-debugging-port=0', `--user-data-dir=${profil}`, 'about:blank']; // sans écran, pilotable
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
      const duSite = !entree?.url || entree.url.startsWith(site);                      // les fichiers d'un autre site ne dépendent pas de ce build
      if (entree && entree.level !== 'verbose' && duSite) messages.push(`${entree.level} : ${entree.text} ${entree.url ?? ''}`); // requête échouée, avertissement
      if (recu.method === 'Fetch.requestPaused' && recu.params?.requestId && recu.params.request) {   // requête retenue avant son départ
        const reponse = recu.params.request.url.startsWith(site)                         // le site lui-même, ou une source extérieure
          ? { method: 'Fetch.continueRequest', params: { requestId: recu.params.requestId } }   // le site répond normalement
          : { method: 'Fetch.fulfillRequest', params: { requestId: recu.params.requestId, responseCode: 200, body: TUILE_PNG, responseHeaders: [{ name: 'Content-Type', value: 'image/png' }, { name: 'Access-Control-Allow-Origin', value: '*' }] } }; // une source de tuiles reçoit la tuile d'essai : le test ne dépend jamais du réseau
        numero += 1;                                                                   // nouveau numéro de commande
        canal.send(JSON.stringify({ id: numero, ...reponse }));                        // réponse sans attente : la page reprend aussitôt
      }
    });
    const envoyer = (methode: string, parametres: object = {}): Promise<MessageChrome> =>   // envoie une commande et attend sa réponse
      new Promise((resoudre) => {   // résolue à l'arrivée de la réponse
        numero += 1;                                                                   // nouveau numéro de commande
        attentes.set(numero, resoudre);                                                // la réponse portera ce numéro
        canal.send(JSON.stringify({ id: numero, method: methode, params: parametres })); // envoi de la commande
      });
    await envoyer('Runtime.enable');                                                   // écoute la console et les erreurs
    await envoyer('Log.enable');                                                       // écoute le journal du navigateur
    await envoyer('Page.enable');                                                      // pilote le chargement des pages
    await envoyer('Fetch.enable', { patterns: [{ urlPattern: '*' }] });                // retient chaque requête : celles qui sortent du site reçoivent la tuile d'essai
    await envoyer('Page.addScriptToEvaluateOnNewDocument', { source: 'delete Navigator.prototype.gpu;' }); // sans carte graphique, WebGPU n'a aucun adaptateur : la page se comporte comme dans un navigateur sans WebGPU
    if (visite.fuseau) await envoyer('Emulation.setTimezoneOverride', { timezoneId: visite.fuseau }); // heure locale choisie par le test
    if (visite.horloge !== undefined) await envoyer('Page.addScriptToEvaluateOnNewDocument', { source: horlogeDeLaPage(visite.horloge) });   // instant choisi par le test
    if (visite.langues) {   // langues choisies par le test
      const agent = (await envoyer('Browser.getVersion')).result?.userAgent ?? '';     // identité du navigateur, gardée telle quelle
      await envoyer('Emulation.setUserAgentOverride', { userAgent: agent, acceptLanguage: visite.langues }); // langues annoncées à la page
    }
    const ecran = visite.ecran                                                         // écran donné à la page
      ? { width: visite.ecran.largeur, height: visite.ecran.hauteur, deviceScaleFactor: 3, mobile: true }   // taille et densité d'un téléphone
      : { width: 1280, height: 720, deviceScaleFactor: 1, mobile: false };             // écran d'ordinateur, le même sur toutes les machines
    await envoyer('Emulation.setDeviceMetricsOverride', ecran);                        // la page se dessine à cette taille
    if (visite.ecran) await envoyer('Emulation.setTouchEmulationEnabled', { enabled: true });   // écran tactile : la page se sait touchée au doigt
    const evaluer = async (expression: string): Promise<unknown> =>   // évalue une expression dans la page
      (await envoyer('Runtime.evaluate', { expression, returnByValue: true })).result?.result?.value;   // sa valeur, copiée hors de la page
    const poser = async (pause: number): Promise<void> => {   // laisse la page répondre au geste
      await patienter(pause);                                                          // temps du chargement ou du fondu
      await envoyer('Runtime.evaluate', { expression: FIN_DU_CHARGEMENT, awaitPromise: true });   // l'écran de chargement s'est effacé
      await envoyer('Runtime.evaluate', { expression: FIN_DES_FONDUS, awaitPromise: true }); // puis la fin des fondus en cours : la page a fini de répondre, même ralentie par la scène
    };
    const lus: unknown[] = [];                                                         // lectures du parcours
    for (const geste of visite.parcours) {   // chaque geste, dans l'ordre
      if ('ouvrir' in geste) {   // charger une adresse
        await envoyer('Page.navigate', { url: `${site}${geste.ouvrir}` });             // ouvre la page
        await poser(PAUSES.ouvrir);                                                    // la laisse se dessiner, police comprise
      } else if ('cliquer' in geste) {   // cliquer sur un élément
        const centre = (await evaluer(`(() => { const cadre = document.querySelector(${JSON.stringify(geste.cliquer)}).getBoundingClientRect(); return { x: cadre.left + cadre.width / 2, y: cadre.top + cadre.height / 2 }; })()`)) as { x: number; y: number } | undefined; // centre de l'élément à l'écran
        if (!centre) throw new Error(`élément introuvable : ${geste.cliquer}`);        // le parcours s'arrête sur un message clair
        await envoyer('Input.dispatchMouseEvent', { type: 'mouseMoved', ...centre });  // la souris vient sur l'élément
        await envoyer('Input.dispatchMouseEvent', { type: 'mousePressed', ...centre, button: 'left', clickCount: 1 });    // bouton gauche enfoncé
        await envoyer('Input.dispatchMouseEvent', { type: 'mouseReleased', ...centre, button: 'left', clickCount: 1 });   // puis relâché
        await poser(PAUSES.geste);                                                     // laisse l'interface répondre
      } else if ('taper' in geste) {   // appuyer sur une touche
        const touche = { key: geste.taper, code: geste.taper, windowsVirtualKeyCode: 27 };   // Échap, seule touche des parcours
        await envoyer('Input.dispatchKeyEvent', { type: 'keyDown', ...touche });       // touche enfoncée
        await envoyer('Input.dispatchKeyEvent', { type: 'keyUp', ...touche });         // puis relâchée
        await poser(PAUSES.geste);                                                     // laisse l'interface répondre
      } else if ('attendre' in geste) {   // laisser la page travailler
        await poser(geste.attendre);                                                   // pause, puis deux images dessinées
      } else if ('molette' in geste) {   // tourner la molette
        const centre = { x: (visite.ecran?.largeur ?? 1280) / 2, y: (visite.ecran?.hauteur ?? 720) / 2 };   // centre de l'écran : l'astre cadré
        for (let cran = 0; cran < geste.fois; cran += 1) await envoyer('Input.dispatchMouseEvent', { type: 'mouseWheel', ...centre, deltaX: 0, deltaY: geste.molette });   // un cran après l'autre
        await poser(PAUSES.geste);                                                     // laisse la caméra répondre
      } else if ('capturer' in geste) {   // photographier l'écran
        const capturer = async (): Promise<string> => String((await envoyer('Page.captureScreenshot', { format: 'png' })).result?.data ?? '');   // image en PNG, en base 64
        const premiere = await capturer();                                             // première image
        await envoyer('Runtime.evaluate', { expression: DEUX_IMAGES, awaitPromise: true });   // deux images dessinées plus tard
        const seconde = await capturer();                                              // seconde image
        lus.push(seconde.length > premiere.length ? seconde : premiere);               // la plus riche : une toile laissée vide par la capture pèse bien moins
      } else {   // lire la page
        lus.push(await evaluer(geste.lire));                                           // valeur gardée pour le rapport
      }
    }
    canal.close();                                                                     // fin du pilotage
    return { messages, lus };                                                          // rapport du test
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
