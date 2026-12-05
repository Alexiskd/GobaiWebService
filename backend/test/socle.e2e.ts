import assert from 'node:assert/strict';                                   // assertions strictes de Node
import { after, before, test } from 'node:test';                           // lanceur de tests de Node
import { lancerServeur, patienter, type Serveur } from './serveur';        // serveur compilé, démarré pour le test

let serveur: Serveur;                                                      // serveur partagé par les tests de ce fichier

before(async () => {   // avant tous les tests
  serveur = await lancerServeur();                                         // démarre le site comme en production
});

after(async () => {   // après tous les tests
  await serveur.arreter();                                                 // ne laisse aucun processus derrière
});

/** Lit la version annoncée par le flux « direct » ; la connexion reste ouverte jusqu'à la coupure. */
async function lireVersion(url: string, coupure: AbortSignal): Promise<string> {
  const reponse = await fetch(`${url}/api/v1/direct`, { signal: coupure });   // ouvre le flux
  const lecteur = reponse.body!.getReader();                                  // lecture au fil de l'eau
  let texte = '';                                                             // début du flux reçu
  for (;;) {   // lit jusqu'à trouver la version
    const { value, done } = await lecteur.read();                             // morceau suivant
    if (done) throw new Error('le flux « direct » s’est fermé');              // le serveur ne doit pas fermer
    texte += Buffer.from(value).toString();                                   // accumule le texte reçu
    const trouve = /event: version\n(?:id: .*\n)?data: (.*)\n/.exec(texte);   // évènement de version
    if (trouve) return trouve[1];                                             // version lue
  }
}

/** Redemande une adresse jusqu'à obtenir le statut attendu ; rend le dernier statut vu. */
async function attendreStatut(adresse: string, attendu: number): Promise<number> {
  let statut = 0;                                                             // dernier statut reçu
  for (let essai = 0; essai < 50 && statut !== attendu; essai += 1) {         // cinq secondes au plus
    statut = (await fetch(adresse)).status;                                   // nouvelle demande
    if (statut !== attendu) await patienter(100);                             // pause avant le prochain essai
  }
  return statut;                                                              // statut final
}

test('la santé répond sous /api/v1', async () => {   // route de santé (chapitre 10)
  const reponse = await fetch(`${serveur.url}/api/v1/health`);                // route interrogée par Render
  assert.equal(reponse.status, 200);                                          // le serveur est prêt
  const etat = (await reponse.json()) as { etat: string; version: string };   // corps de la réponse
  assert.equal(etat.etat, 'ok');                                              // état attendu
  assert.match(etat.version, /^[0-9a-f]{12}$/);                               // version sur douze caractères
});

test('une route inconnue de l’API rend 404, pas la page', async () => {   // l'API garde ses propres erreurs
  const reponse = await fetch(`${serveur.url}/api/v1/inconnu`);               // route absente
  assert.equal(reponse.status, 404);                                          // erreur franche
  assert.match(reponse.headers.get('content-type') ?? '', /json/);            // réponse de l'API, pas du frontend
});

test('l’accueil et chaque vue rendent l’application, version inscrite', async () => {   // une adresse par vue (4.1), version inscrite (ENF-23)
  for (const chemin of ['/', '/terre', '/jupiter/io']) {                      // accueil, un astre, un satellite
    const reponse = await fetch(`${serveur.url}${chemin}`);                   // demande de la vue
    assert.equal(reponse.status, 200);                                        // chaque vue a une adresse qui répond
    assert.equal(reponse.headers.get('cache-control'), 'no-cache');           // la page n'est jamais servie périmée
    const page = await reponse.text();                                        // page reçue
    assert.match(page, /<div id="racine">/);                                  // point de montage de l'interface
    assert.match(page, /<meta name="gobai-version" content="[0-9a-f]{12}"/);  // version inscrite par le serveur
    assert.match(page, /<meta name="theme-color" content="#05070D"/i);        // fond de la palette Orbite
  }
});

test('la page annonce le sujet du site, et ses liens de référencement sont en adresses absolues', async () => {   // ENF-61 et ENF-62
  const page = await (await fetch(`${serveur.url}/`)).text();                 // page d'accueil
  assert.match(page, /<title>[^<]*Système solaire 3D[^<]*<\/title>/);         // mot-clé visé (ENF-61)
  const liens = [...page.matchAll(/<link [^>]*href="([^"]+)"/g)].map((lien) => lien[1]); // tous les liens écrits dans la page
  assert.ok(liens.includes('/manifest.webmanifest'));                         // le manifeste reste sur l'origine de la page, sinon le navigateur le refuse
  const ecrits = liens.filter((lien) => !lien.startsWith('/assets/') && lien !== '/manifest.webmanifest'); // hors fichiers de Vite et manifeste
  assert.ok(ecrits.length >= 3);                                              // canonique, icône, icône Apple
  for (const lien of ecrits) {   // chaque lien de référencement
    assert.match(lien, /^https:\/\/www\.gobaispace\.com\//);                  // adresse absolue (ENF-62)
    const local = await fetch(`${serveur.url}${new URL(lien).pathname}`);     // le même chemin, demandé à ce build
    assert.equal(local.status, 200, lien);                                    // le fichier lié existe bien dans le site compilé
  }
});

test('les fichiers publics sont servis, les fichiers absents rendent 404', async () => {   // fichiers publics et ENF-65
  const logo = await fetch(`${serveur.url}/logo.png`);                        // emblème
  assert.equal(logo.status, 200);                                             // fichier présent
  assert.equal(logo.headers.get('content-type'), 'image/png');                // bon type de fichier
  const manifeste = await fetch(`${serveur.url}/manifest.webmanifest`);       // manifeste de l'application
  assert.equal(manifeste.status, 200);                                        // fichier présent
  const validation = await fetch(`${serveur.url}/google4bd76cc8f8a2d101.html`); // validation Google Search Console (ENF-65)
  assert.match(await validation.text(), /google-site-verification/);          // contenu attendu par Google
  assert.equal((await fetch(`${serveur.url}/absent.png`)).status, 404);       // un fichier absent n'est pas une vue
  assert.equal((await fetch(`${serveur.url}/sitemap.xml`)).status, 404);      // le sitemap arrive au lot 12 : d'ici là, 404 franc
});

test('les fichiers nommés par empreinte sont gardés un an', async () => {   // cache des fichiers compilés
  const page = await (await fetch(`${serveur.url}/`)).text();                 // page d'accueil
  const script = /src="(\/assets\/[^"]+\.js)"/.exec(page);                    // script compilé par Vite
  assert.ok(script);                                                          // la page charge bien un script
  const reponse = await fetch(`${serveur.url}${script[1]}`);                  // demande du script
  assert.equal(reponse.status, 200);                                          // fichier présent
  assert.match(reponse.headers.get('cache-control') ?? '', /immutable/);      // cache long, sans revalidation
});

test('le flux « direct » annonce la version inscrite dans la page', async () => {   // ENF-23 : même version dans la page et dans le flux
  const coupure = new AbortController();                                      // de quoi fermer le flux
  try {   // le flux est fermé quoi qu'il arrive
    const version = await lireVersion(serveur.url, coupure.signal);           // version annoncée par le flux
    const page = await (await fetch(`${serveur.url}/`)).text();               // page servie au même moment
    assert.ok(page.includes(`<meta name="gobai-version" content="${version}"`)); // mêmes versions : aucun rechargement inutile (ENF-23)
  } finally {   // nettoyage
    coupure.abort();                                                          // ferme le flux
  }
});

test('au-delà du plafond de visiteurs, la page d’attente répond', async () => {   // chapitre 10 : plafond et page d'attente
  const plein = await lancerServeur({ VISITEURS_MAX: '1' });                  // serveur à une seule place
  const coupure = new AbortController();                                      // de quoi faire partir le visiteur
  try {   // flux et serveur fermés quoi qu'il arrive
    await lireVersion(plein.url, coupure.signal);                             // un visiteur occupe la place
    const refus = await fetch(`${plein.url}/`);                               // un second visiteur arrive
    assert.equal(refus.status, 503);                                          // site complet
    assert.equal(refus.headers.get('retry-after'), '15');                     // revenir dans quinze secondes
    assert.match(await refus.text(), /http-equiv="refresh"/);                 // la page d'attente se recharge seule
    assert.equal((await fetch(`${plein.url}/api/v1/health`)).status, 200);    // la santé répond toujours : Render ne redémarre rien
    coupure.abort();                                                          // le premier visiteur s'en va
    assert.equal(await attendreStatut(`${plein.url}/`, 200), 200);            // la place libérée rouvre le site
  } finally {   // nettoyage
    coupure.abort();                                                          // ferme le flux, même après un échec
    await plein.arreter();                                                    // arrête ce serveur
  }
});
