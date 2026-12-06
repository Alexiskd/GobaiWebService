import assert from 'node:assert/strict';                                          // assertions strictes de Node
import { join } from 'node:path';                                                 // dossier des paquets du dépôt
import { after, before, test } from 'node:test';                                  // lanceur de tests de Node
import { fuseauOuIlEst, observerPage, trouverChrome } from './chrome';            // Chrome sans écran, piloté par le test
import { medianeAutour, pixel, TUILE } from './png';                              // lecture d'une capture d'écran ; couleur de la tuile d'essai
import { lancerServeur, RACINE, type Serveur } from './serveur';                  // serveur compilé, démarré pour le test ; racine du dépôt
import { lancerSources } from './sources';                                         // fausses sources Horizons et USGS

const chrome = trouverChrome();                                                   // navigateur présent sur la machine, '' sinon
const sansChrome = chrome ? false : 'Google Chrome est absent de cette machine';  // la CI en a un ; ailleurs ces tests sont sautés
let serveur: Serveur;                                                             // site démarré comme en production, sources muettes

before(async () => {   // avant le test
  serveur = await lancerServeur();                                                // sans source : le Soleil, Vénus, la Terre et la Lune écrits en dur
});

after(async () => {   // après le test
  await serveur.arreter();                                                        // ne laisse aucun processus derrière
});

test('la scène cadre la Terre au centre de l’écran, de nuit comme de jour, console vide', { skip: sansChrome }, async () => {   // EF-101, EF-108, ENF-12, ENF-21
  const visites: [number, [number, number, number]][] = [[0, [5, 7, 13]], [12, [238, 242, 249]]];   // minuit sur le fond #05070D, midi sur le fond #EEF2F9
  for (const [heure, fond] of visites) {   // nuit, puis jour
    const vu = await observerPage(chrome, serveur.url, { fuseau: fuseauOuIlEst(heure), parcours: [{ ouvrir: '/' }, { capturer: true }] });   // écran d'ordinateur, 1280 × 720
    assert.deepEqual(vu.messages, []);                                            // rien en console, three.js compris (ENF-21)
    const centre = pixel(Buffer.from(String(vu.lus[0]), 'base64'), 640, 360);     // pixel du centre de l'écran
    const ecart = Math.hypot(...centre.map((valeur, k) => valeur - fond[k]));     // distance au fond de la page
    assert.ok(ecart > 60, `au centre, ${centre.join(', ')} : la Terre n'y est pas dessinée`);   // la Terre éclairée occupe le centre
  }
});

/** Vrai si le pixel a la teinte de la tuile d'essai, un vert franc, même assombri par la lumière du Soleil et voilé de bleu par l'atmosphère (EF-406). */
function teinteDeLaTuile([rouge, vert, bleu]: [number, number, number]): boolean {
  return vert > 80 && vert - rouge > 0.5 * (TUILE[1] - TUILE[0]) && vert - bleu > 0.25 * (TUILE[1] - TUILE[2]);   // le vert domine comme dans la tuile ; le voile relève le bleu
}

/** Ce que le test lit dans la page : la fenêtre Informations et les repères affichés. */
interface Lecture {
  nom: string;          // astre de référence écrit dans la fenêtre
  distance: string;     // ligne de la distance
  relief: string;       // ligne du relief, sous le filet
  reperes: string[];    // astres dont le repère est affiché
  chargement: string;   // affichage de l'écran de chargement : « none » une fois effacé
}

test('l’écran de chargement s’efface ; la fenêtre Informations donne la distance au centre de la Terre et son seul niveau de relief ; le Soleil et Vénus, hors de son périvolume, ne sont pas repérés', { skip: sansChrome }, async () => {   // EF-1503, EF-105, EF-106, EF-206, EF-1204
  const lire = "JSON.stringify({ nom: document.querySelector('aside .t-h4')?.textContent ?? '', distance: document.querySelector('aside .t-body2')?.textContent ?? '', relief: document.querySelector('aside li')?.textContent ?? '', reperes: [...document.querySelectorAll('[data-astre]')].filter((repere) => !repere.hidden).map((repere) => repere.dataset.astre), chargement: getComputedStyle(document.querySelector('[role=progressbar]').parentElement.parentElement).display })"; // lecture de la page
  const vu = await observerPage(chrome, serveur.url, { fuseau: fuseauOuIlEst(0), langues: 'fr-FR,fr', parcours: [{ ouvrir: '/informations' }, { lire }] });   // fenêtre ouverte dès l'arrivée
  assert.deepEqual(vu.messages, []);                                              // console vide
  const page = JSON.parse(String(vu.lus[0])) as Lecture;                          // lecture de la page
  assert.equal(page.chargement, 'none');                                          // l'écran de chargement s'est effacé à la première image (EF-1503)
  assert.equal(page.nom, 'Terre');                                                // la caméra est dans l'influence de la Terre
  const kilometres = Number(/^Distance · ([\d\s\u202f\u00a0]+) km$/.exec(page.distance)?.[1].replace(/\D/g, ''));   // « Distance · 31 449 km »
  assert.ok(kilometres > 25_000 && kilometres < 40_000, page.distance);           // la Terre cadrée à environ cinq rayons de son centre
  assert.equal(page.relief, 'Relief réel');                                       // un seul niveau de relief, le relief réel (EF-1204)
  assert.ok(page.reperes.every((id) => id === 'lune'), page.reperes.join(', '));  // seule la Lune peut être repérée : la Terre se voit, le Soleil et Vénus sont hors de la scène
});

/** Ce que le test lit dans la page : le lien d'attribution, la fenêtre ouverte et l'adresse. */
interface Attribution {
  lien: string | null;  // texte du lien d'attribution, ou null s'il est caché
  fenetre: string;      // texte de la fenêtre ouverte
  chemin: string;       // adresse de la page
}

test('CesiumJS dessine la Terre avec sa couche fusionnée, ses calques et son relief ; le lien d’attribution ouvre la fenêtre Données, qui télécharge le fond de carte et cite chaque source ; console vide', { skip: sansChrome }, async () => {   // EF-204, EF-207, EF-301, EF-303, EF-305, EF-306, EF-307, EF-310, EF-312, ENF-21
  const lire = "JSON.stringify({ lien: (() => { const lien = document.querySelector('a[href=\"/donnees\"]'); return lien && !lien.hidden ? lien.textContent : null; })(), fenetre: document.querySelector('aside')?.textContent ?? '', chemin: location.pathname })"; // lecture de la page
  const vu = await observerPage(chrome, serveur.url, { fuseau: fuseauOuIlEst(0), langues: 'fr-FR,fr', parcours: [{ ouvrir: '/' }, { molette: -100, fois: 40 }, { attendre: 4000 }, { capturer: true }, { lire }, { cliquer: 'a[href="/donnees"]' }, { lire }] });   // descente sous les nuages, tuiles, puis clic sur le lien
  assert.deepEqual(vu.messages, []);                                              // rien en console, CesiumJS compris (ENF-21)
  const centre = medianeAutour(Buffer.from(String(vu.lus[0]), 'base64'), 640, 360);   // couleur du centre de l'écran, hors des traits des frontières et des littoraux
  assert.ok(teinteDeLaTuile(centre), `au centre, ${centre.join(', ')} : la couche de la Terre n'y est pas dessinée`);   // la tuile servie couvre le globe
  const avant = JSON.parse(String(vu.lus[1])) as Attribution;                     // page avant le clic
  assert.equal(avant.lien, 'Attribution des données');                            // lien visible, dans la langue de la visite
  const apres = JSON.parse(String(vu.lus[2])) as Attribution;                     // page après le clic
  assert.equal(apres.chemin, '/donnees');                                         // la fenêtre Données a son adresse
  assert.match(apres.fenetre, /^Données\s*Imagerie\s*Télécharger/);               // le fond de carte de la Terre, avec son bouton de téléchargement (EF-207)
  assert.match(apres.fenetre, /IGN – Orthophotographies.*Licence Ouverte Etalab 2\.0/);   // la source la plus prioritaire et son attribution
  assert.match(apres.fenetre, /© swisstopo.*CC-BY 4\.0 scne\.es.*CC BY 4\.0.*CC0/);       // les sources des pays voisins, dans l'ordre
  assert.match(apres.fenetre, /GEBCO_2026 Grid.*ETOPO 2022 15 Arc-Second.*Sentinel-2 cloudless 2016.*EOX IT Services GmbH/);   // la carte marine, de près puis de loin, puis la source du monde entier
  assert.match(apres.fenetre, /EOX IT Services GmbH.*Made with Natural Earth.*OpenFreeMap © OpenMapTiles Data from OpenStreetMap/);   // puis les calques : frontières et littoraux, une fois, puis les rues
  assert.match(apres.fenetre, /OpenStreetMap.*Terrain Tiles – AWS Open Data.*ArcticDEM terrain data.*U\.S\. Geological Survey\./);   // puis le relief, avec chaque jeu de données exigé (EF-307)
  assert.match(apres.fenetre, /U\.S\. Geological Survey\..*Global Imagery Browse Services.*Natural Earth III clouds.*Made with Natural Earth\./);   // puis les lumières de la nuit, les nuages et les noms des continents (EF-310, EF-312)
});

/** Nom de continent affiché : son texte et le centre de son cadre, en pixels. */
interface NomAffiche {
  texte: string;        // nom, tel qu'il est écrit dans la page
  x: number;            // abscisse du centre
  y: number;            // ordonnée du centre
}

test('les noms des continents se posent sur la Terre, au centre de leur continent, puis s’effacent quand la caméra descend', { skip: sansChrome }, async () => {   // EF-312
  const lire = "JSON.stringify([...document.querySelectorAll('div[aria-hidden=\"true\"] > span.t-overline')].filter((nom) => !nom.hidden && Number(getComputedStyle(nom).opacity) > 0.5).map((nom) => { const cadre = nom.getBoundingClientRect(); return { texte: nom.textContent, x: cadre.left + cadre.width / 2, y: cadre.top + cadre.height / 2 }; }))";   // noms bien visibles
  const midi = new Date().setUTCHours(12, 0, 0, 0);                               // midi UTC du jour de l'essai : la caméra s'ouvre au-dessus de l'Afrique ou de l'Amérique du Sud
  const vu = await observerPage(chrome, serveur.url, { fuseau: fuseauOuIlEst(0), horloge: midi, langues: 'fr-FR,fr', parcours: [{ ouvrir: '/' }, { lire }, { molette: -1000, fois: 40 }, { attendre: 2000 }, { lire }] });   // à l'ouverture, puis au sol ; à toute heure de l'essai, et non face au Pacifique entre 23 h et 2 h UTC
  assert.deepEqual(vu.messages, []);                                              // console vide
  const loin = JSON.parse(String(vu.lus[0])) as NomAffiche[];                     // noms vus à l'ouverture
  assert.ok(loin.length > 0, 'aucun nom de continent sur la Terre cadrée');       // la face visible porte au moins un continent
  for (const { texte, x, y } of loin) {   // chaque nom affiché
    assert.ok(['Afrique', 'Amérique du Nord', 'Amérique du Sud', 'Antarctique', 'Asie', 'Europe', 'Océanie'].includes(texte), texte);   // un continent, en français
    assert.ok(Math.hypot(x - 640, y - 360) < 180, `${texte} en ${Math.round(x)}, ${Math.round(y)} : hors de la Terre`);   // sur la Terre, qui fait 180 px de rayon
  }
  assert.deepEqual(JSON.parse(String(vu.lus[1])), []);                            // au sol, plus aucun nom de continent
});

test('à la molette, la caméra descend jusqu’à 100 m du sol, où les tuiles couvrent tout l’écran', { skip: sansChrome }, async () => {   // EF-301 ; zoom continu (P3)
  const lire = "document.querySelector('aside .t-body2')?.textContent ?? ''";    // ligne de la distance
  const vu = await observerPage(chrome, serveur.url, { fuseau: fuseauOuIlEst(0), langues: 'fr-FR,fr', parcours: [{ ouvrir: '/informations' }, { molette: -1000, fois: 40 }, { attendre: 3000 }, { lire }, { capturer: true }] });   // zoom avant, cran après cran
  assert.deepEqual(vu.messages, []);                                              // console vide
  const kilometres = Number(/^Distance · ([\d\s\u202f\u00a0]+) km$/.exec(String(vu.lus[0]))?.[1].replace(/\D/g, ''));   // « Distance · 6 378 km »
  assert.ok(kilometres >= 6_356 && kilometres <= 6_379, String(vu.lus[0]));      // au sol : le rayon de la Terre, plus 100 m
  const image = Buffer.from(String(vu.lus[1]), 'base64');                         // écran au sol
  for (const [x, y] of [[40, 360], [640, 360], [1240, 360]]) {   // bord gauche, centre, bord droit
    const couleur = pixel(image, x, y);                                           // pixel lu
    assert.ok(teinteDeLaTuile(couleur), `en ${x}, ${y} : ${couleur.join(', ')}`); // la couche remplit l'écran, sans trou
  }
});

test('l’adresse /lune cadre la Lune, dont les tuiles prennent les couleurs du CGI Moon Kit ; la fenêtre Données cite Kaguya, LROC, la carte en couleurs et le relief LOLA ; console vide', { skip: sansChrome }, async () => {   // 4.1, EF-402, EF-403, EF-409, EF-303, ENF-21
  const lire = "JSON.stringify({ lien: (() => { const lien = document.querySelector('a[href=\"/donnees\"]'); return lien && !lien.hidden ? lien.textContent : null; })(), fenetre: document.querySelector('aside')?.textContent ?? '', chemin: location.pathname })"; // lecture de la page
  const vu = await observerPage(chrome, serveur.url, { fuseau: fuseauOuIlEst(0), langues: 'fr-FR,fr', parcours: [{ ouvrir: '/lune' }, { attendre: 2000 }, { capturer: true }, { lire }, { cliquer: 'a[href="/donnees"]' }, { lire }] });   // la Lune, écrite en dur, à l'ouverture, puis le lien d'attribution
  assert.deepEqual(vu.messages, []);                                            // rien en console, CesiumJS compris (ENF-21)
  const centre = medianeAutour(Buffer.from(String(vu.lus[0]), 'base64'), 640, 360);   // couleur du centre de l'écran, côté jour
  const ecart = Math.max(...centre) - Math.min(...centre);                      // saturation apparente
  assert.ok(Math.max(...centre) > 60 && ecart < 45, `au centre, ${centre.join(', ')} : la tuile d'essai, verte, n'y prend pas les couleurs de la Lune`);   // clarté de la tuile, teinte de la carte du CGI Moon Kit
  const avant = JSON.parse(String(vu.lus[1])) as Attribution;                   // page avant le clic
  assert.deepEqual([avant.lien, avant.chemin], ['Attribution des données', '/lune']);   // un globe est dessiné, à l'adresse de la Lune
  const apres = JSON.parse(String(vu.lus[2])) as Attribution;                   // page après le clic
  assert.match(apres.fenetre, /^Données\s*Imagerie\s*Télécharger\s*Kaguya TC – Mosaïque globale\s*JAXA\/SELENE – Kaguya Terrain Camera · Moon Trek, NASA Solar System Treks\s*LROC WAC – Mosaïque globale\s*NASA\/GSFC\/Arizona State University – LRO LROC WAC · Moon Trek, NASA Solar System Treks\s*CGI Moon Kit – Couleurs de la Lune\s*NASA's Scientific Visualization Studio – CGI Moon Kit\s*LRO LOLA – Modèle numérique de terrain\s*NASA\/GSFC – LRO LOLA · Moon Trek, NASA Solar System Treks/);   // les deux mosaïques, par ordre de priorité, leur teinte, puis le relief
});

test('les adresses /io et /mimas cadrent Io et Mimas, que CesiumJS dessine avec leur mosaïque de NASA Trek et de l’USGS, Mimas à sa forme triaxiale ; la fenêtre Données les cite ; console vide', { skip: sansChrome }, async () => {   // EF-407, EF-204, EF-303, ENF-21
  const sources = await lancerSources();                                          // les satellites, décrits par de fausses sources, Mimas à sa vraie forme
  const avecSatellites = await lancerServeur({ HORIZONS_URL: `${sources.url}/horizons.api`, USGS_URL: `${sources.url}/usgs.csv` });   // site qui sert Io et Mimas
  try {   // le site et les sources sont arrêtés dans tous les cas
    const lire = "JSON.stringify({ lien: (() => { const lien = document.querySelector('a[href=\"/donnees\"]'); return lien && !lien.hidden ? lien.textContent : null; })(), fenetre: document.querySelector('aside')?.textContent ?? '', chemin: location.pathname })"; // lecture de la page
    for (const [chemin, cite] of [['/io', /^Données\s*Imagerie\s*Télécharger\s*Galileo SSI et Voyager – Mosaïque globale\s*NASA\/JPL\/USGS – Galileo SSI et Voyager · Io Trek, NASA Solar System Treks/], ['/mimas', /^Données\s*Imagerie\s*Télécharger\s*Cassini ISS – Mosaïque globale\s*NASA\/JPL\/Space Science Institute – Cassini ISS · USGS Astrogeology Science Center/]] as const) {   // un satellite de Jupiter, un satellite de Saturne
      const vu = await observerPage(chrome, avecSatellites.url, { fuseau: fuseauOuIlEst(0), langues: 'fr-FR,fr', parcours: [{ ouvrir: chemin }, { attendre: 2000 }, { capturer: true }, { lire }, { cliquer: 'a[href="/donnees"]' }, { lire }] });   // le satellite à l'ouverture, puis le lien d'attribution
      assert.deepEqual(vu.messages, [], chemin);                                  // rien en console, CesiumJS compris (ENF-21)
      const centre = medianeAutour(Buffer.from(String(vu.lus[0]), 'base64'), 640, 360);   // couleur du centre de l'écran, côté jour
      assert.ok(teinteDeLaTuile(centre), `${chemin} : au centre, ${centre.join(', ')}, la mosaïque n'est pas dessinée`);   // la tuile servie couvre le globe
      assert.equal((JSON.parse(String(vu.lus[1])) as Attribution).lien, 'Attribution des données', chemin);   // un globe est dessiné
      assert.match((JSON.parse(String(vu.lus[2])) as Attribution).fenetre, cite, chemin);   // la mosaïque et son attribution
    }
  } finally {   // dans tous les cas
    await avecSatellites.arreter();                                               // aucun processus ne reste
    await sources.arreter();                                                      // ferme les fausses sources
  }
});

test('l’adresse /phobos cadre Phobos, dessiné par son modèle 3D de la NASA, que la fenêtre Données cite ; console vide', { skip: sansChrome }, async () => {   // EF-202, EF-303, ENF-21
  const sources = await lancerSources();                                          // Phobos et Mars, décrits par de fausses sources
  const avecPhobos = await lancerServeur({ HORIZONS_URL: `${sources.url}/horizons.api`, USGS_URL: `${sources.url}/usgs.csv` });   // site qui sert Phobos
  try {   // le site et les sources sont arrêtés dans tous les cas
    const lire = "JSON.stringify({ lien: (() => { const lien = document.querySelector('a[href=\"/donnees\"]'); return lien && !lien.hidden ? lien.textContent : null; })(), fenetre: document.querySelector('aside')?.textContent ?? '', chemin: location.pathname })"; // lecture de la page
    const vu = await observerPage(chrome, avecPhobos.url, { fuseau: fuseauOuIlEst(0), langues: 'fr-FR,fr', parcours: [{ ouvrir: '/phobos' }, { attendre: 3000 }, { capturer: true }, { lire }, { cliquer: 'a[href="/donnees"]' }, { lire }] });   // Phobos à l'ouverture, puis le lien d'attribution
    assert.deepEqual(vu.messages, []);                                            // rien en console, le chargement du modèle compris (ENF-21)
    const centre = medianeAutour(Buffer.from(String(vu.lus[0]), 'base64'), 640, 360);   // couleur du centre de l'écran, côté jour
    assert.ok(Math.max(...centre) > 40 && !teinteDeLaTuile(centre), `au centre, ${centre.join(', ')} : le modèle de Phobos n'y est pas dessiné`);   // sa texture grise, éclairée, et non une tuile
    assert.deepEqual([(JSON.parse(String(vu.lus[1])) as Attribution).lien, (JSON.parse(String(vu.lus[1])) as Attribution).chemin], ['Attribution des données', '/phobos']);   // le modèle est dessiné, à l'adresse de Phobos
    assert.match((JSON.parse(String(vu.lus[2])) as Attribution).fenetre, /^Données\s*Phobos – Modèle 3D de la NASA\s*NASA\/JPL-Caltech/);   // le modèle et son crédit
  } finally {   // dans tous les cas
    await avecPhobos.arreter();                                                   // aucun processus ne reste
    await sources.arreter();                                                      // ferme les fausses sources
  }
});

test('l’adresse /venus cadre Vénus, couverte de ses nuages blanc crème ; la fenêtre Données cite ses trois mosaïques de Magellan ; console vide', { skip: sansChrome }, async () => {   // EF-405, EF-406, EF-204, EF-303, ENF-21
  const lire = "JSON.stringify({ lien: (() => { const lien = document.querySelector('a[href=\"/donnees\"]'); return lien && !lien.hidden ? lien.textContent : null; })(), fenetre: document.querySelector('aside')?.textContent ?? '', chemin: location.pathname })"; // lecture de la page
  const vu = await observerPage(chrome, serveur.url, { fuseau: fuseauOuIlEst(0), langues: 'fr-FR,fr', parcours: [{ ouvrir: '/venus' }, { attendre: 2000 }, { capturer: true }, { lire }, { cliquer: 'a[href="/donnees"]' }, { lire }] });   // Vénus, écrite en dur, à l'ouverture, puis le lien d'attribution
  assert.deepEqual(vu.messages, []);                                            // rien en console, CesiumJS et l'atmosphère compris (ENF-21)
  const [rouge, vert, bleu] = medianeAutour(Buffer.from(String(vu.lus[0]), 'base64'), 640, 360);   // couleur du centre de l'écran, côté jour
  assert.ok(rouge > 170 && vert > 160 && bleu > 120 && rouge > bleu && vert - rouge < 20, `au centre, ${rouge}, ${vert}, ${bleu} : les nuages de Vénus n'y cachent pas le sol`);   // blanc crème, et non la tuile d'essai, verte
  const avant = JSON.parse(String(vu.lus[1])) as Attribution;                   // page avant le clic
  assert.deepEqual([avant.lien, avant.chemin], ['Attribution des données', '/venus']);   // un globe est dessiné, à l'adresse de Vénus
  const apres = JSON.parse(String(vu.lus[2])) as Attribution;                   // page après le clic
  assert.match(apres.fenetre, /^Données\s*Imagerie\s*Télécharger\s*Magellan SAR – Mosaïque à 75 m\s*NASA\/JPL\/USGS – Magellan SAR · Venus Trek, NASA Solar System Treks\s*Magellan SAR – Mosaïque à 2 km\s*NASA\/JPL\/USGS – Magellan SAR, mosaïque C3-MIDR · Venus Trek, NASA Solar System Treks\s*Magellan SAR – Mosaïque colorisée\s*NASA\/JPL\/USGS – Magellan SAR, mosaïque colorisée · Venus Trek, NASA Solar System Treks/);   // le radar à 75 m, puis à 2 km, puis la mosaïque colorisée, qui donne aussi les couleurs
});

test('l’adresse /mars cadre Mars, que CesiumJS dessine avec sa mosaïque de NASA Trek ; la fenêtre Données la cite ; console vide', { skip: sansChrome }, async () => {   // 4.1, EF-401, EF-409, EF-204, EF-303, ENF-21
  const sources = await lancerSources();                                          // Mars et les autres astres, décrits par de fausses sources
  const avecMars = await lancerServeur({ HORIZONS_URL: `${sources.url}/horizons.api`, USGS_URL: `${sources.url}/usgs.csv` });   // site qui sert Mars
  try {   // le site et les sources sont arrêtés dans tous les cas
    const lire = "JSON.stringify({ lien: (() => { const lien = document.querySelector('a[href=\"/donnees\"]'); return lien && !lien.hidden ? lien.textContent : null; })(), fenetre: document.querySelector('aside')?.textContent ?? '', chemin: location.pathname })"; // lecture de la page
    const vu = await observerPage(chrome, avecMars.url, { fuseau: fuseauOuIlEst(0), langues: 'fr-FR,fr', parcours: [{ ouvrir: '/mars' }, { attendre: 2000 }, { capturer: true }, { lire }, { cliquer: 'a[href="/donnees"]' }, { lire }] });   // Mars à l'ouverture, puis le lien d'attribution
    assert.deepEqual(vu.messages, []);                                            // rien en console, CesiumJS compris (ENF-21)
    const centre = medianeAutour(Buffer.from(String(vu.lus[0]), 'base64'), 640, 360);   // couleur du centre de l'écran, côté jour
    assert.ok(teinteDeLaTuile(centre), `au centre, ${centre.join(', ')} : la mosaïque de Mars n'y est pas dessinée`);   // la tuile servie couvre le globe de Mars
    const avant = JSON.parse(String(vu.lus[1])) as Attribution;                   // page avant le clic
    assert.deepEqual([avant.lien, avant.chemin], ['Attribution des données', '/mars']);   // un globe est dessiné, à l'adresse de Mars
    const apres = JSON.parse(String(vu.lus[2])) as Attribution;                   // page après le clic
    assert.match(apres.fenetre, /^Données\s*Imagerie\s*Télécharger\s*Viking MDIM 2\.1 – Couleurs\s*NASA\/JPL-Caltech\/USGS – Viking MDIM 2\.1 · Mars Trek, NASA Solar System Treks/);   // le fond de Mars, sa seule source et son attribution
  } finally {   // dans tous les cas
    await avecMars.arreter();                                                     // aucun processus ne reste
    await sources.arreter();                                                      // ferme les fausses sources
  }
});

test('avec les paquets du dépôt, /mars s’ouvre sur les couleurs de Viking, servies par le site ; console vide', { skip: sansChrome }, async () => {   // EF-313
  const sources = await lancerSources();                                          // Mars et les autres astres, décrits par de fausses sources
  const avecPaquets = await lancerServeur({ HORIZONS_URL: `${sources.url}/horizons.api`, USGS_URL: `${sources.url}/usgs.csv`, PAQUETS: join(RACINE, 'backend', 'paquets') });   // site qui sert Mars, avec les vrais paquets
  try {   // le site et les sources sont arrêtés dans tous les cas
    const vu = await observerPage(chrome, avecPaquets.url, { fuseau: fuseauOuIlEst(0), langues: 'fr-FR,fr', parcours: [{ ouvrir: '/mars' }, { attendre: 2000 }, { capturer: true }] });   // Mars à l'ouverture : ses premiers niveaux
    assert.deepEqual(vu.messages, []);                                            // rien en console (ENF-21)
    const centre = medianeAutour(Buffer.from(String(vu.lus[0]), 'base64'), 640, 360);   // couleur du centre de l'écran, côté jour
    const [rouge, vert, bleu] = centre;                                           // ses trois couleurs
    assert.ok(rouge > vert && vert > bleu && rouge - bleu > 30 && !teinteDeLaTuile(centre), `au centre, ${centre.join(', ')} : les couleurs de Mars ne viennent pas de son paquet`);   // Viking, et non la tuile d'essai
  } finally {   // dans tous les cas
    await avecPaquets.arreter();                                                  // aucun processus ne reste
    await sources.arreter();                                                      // ferme les fausses sources
  }
});
