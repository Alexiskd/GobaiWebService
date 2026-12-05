import assert from 'node:assert/strict';      // assertions strictes de Node
import { test } from 'node:test';             // lanceur de tests de Node
import type { Zone } from '../../contrat/cartes';   // zones servies
import { calquesDe, couchesDe } from './couches';   // tables testées

/** Sources de l'imagerie de la Terre, dans l'ordre servi. */
function sources() {
  return couchesDe('terre')[0].sources;       // première couche de la Terre
}

/** Vrai si le point [longitude, latitude] est dans les zones (règle pair-impair). */
function dans(zones: Zone[] | null, [lon, lat]: [number, number]): boolean {
  let dedans = false;                         // nombre impair de traversées : dedans
  for (const anneau of (zones ?? []).flat()) {   // chaque anneau, trous compris
    for (let i = 1; i < anneau.length; i++) {   // chaque côté
      const [[x0, y0], [x1, y1]] = [anneau[i - 1], anneau[i]];   // ses deux bouts
      if (y0 > lat !== y1 > lat && lon < ((x1 - x0) * (lat - y0)) / (y1 - y0) + x0) dedans = !dedans;   // un rayon vers l'est le traverse
    }
  }
  return dedans;                              // place du point
}

test('la Terre présente une seule couche : les orthophotos de la France, puis des voisins, puis la carte marine, puis Sentinel-2 sur le monde', () => {   // EF-301, EF-302, EF-305, EF-204
  const couches = couchesDe('terre');         // couches de la Terre
  assert.deepEqual(couches.map((couche) => couche.id), ['imagerie']);   // une seule couche fusionnée
  assert.deepEqual(couches[0]?.noms, { fr: 'Imagerie', en: 'Imagery' });   // nommée dans la fenêtre Données, dans chaque langue
  assert.deepEqual(sources().map((source) => source.id), ['ign-orthophotos', 'swisstopo-swissimage', 'pnoa-maxima-actualidad', 'pdok-luchtfoto', 'geoportail-lu-ortho', 'gebco', 'etopo-2022', 'sentinel-2-2016']);   // ordre de priorité
  const monde = sources().at(-1);             // la dernière source
  assert.equal(monde?.emprise, null);         // couvre le monde entier
  assert.match(monde?.credit ?? '', /EOX IT Services GmbH/);   // attribution exigée par la licence de Sentinel-2 cloudless 2016
});

test('chaque adresse est en HTTPS, sans clé, avec ses coordonnées ; un service du bord a son débit', () => {   // chapitre 8 : sources sans clé
  const cadre = ['{ouest}', '{sud}', '{est}', '{nord}', '{cote}'];   // cadre et côté d'une image
  for (const source of sources()) {   // chaque source
    assert.match(source.tuiles, /^https:\/\//, source.id);            // jamais de contenu mixte
    for (const marque of source.mer ? cadre : ['{z}', '{x}', '{y}']) assert.ok(source.tuiles.includes(marque), `${source.id} ${marque}`);   // cadre pour la carte marine ; niveau, colonne, rangée pour une photo
    for (const adresse of [source.tuiles, source.bord ?? '']) assert.doesNotMatch(adresse, /key|token/i, source.id);   // aucune clé
    if (source.bord) for (const bord of cadre) assert.ok(source.bord.includes(bord), `${source.id} ${bord}`);   // cadre et côté de l'image
    if (!source.mer) assert.equal(source.bord === null, source.debit === null, source.id);   // une limite de débit pour chaque service du bord
    assert.ok(source.niveaux[0] <= source.niveaux[1] && source.niveaux[1] <= 21, source.id);   // niveaux dans l'ordre
    assert.ok(source.marges.every((marge) => marge >= 0), source.id);   // marges en km
  }
});

test('les réglages de couleur gardent le noir et le blanc, sans jamais saturer ; les terres de Sentinel-2 sont désaturées', () => {   // EF-304 : glace blanche, terres désaturées
  for (const { id, couleurs: { gamma, luminosite, contraste, saturation } } of sources()) {   // chaque source
    assert.ok((luminosite - 0.5) * contraste + 0.5 >= 0.99, id);       // le blanc reste blanc
    assert.ok(0.5 - 0.5 * contraste <= 0.01, id);                       // le noir reste noir
    assert.ok(gamma > 0 && saturation > 0 && saturation <= 1, id);     // réglages valables, jamais plus saturés que la photo
  }
  assert.ok((sources().at(-1)?.couleurs.saturation ?? 1) < 1);         // le monde, désaturé
});

test('chaque emprise couvre son pays, et lui seul', () => {   // EF-302 : chaque source sur son pays
  const [ign, suisse, espagne, paysBas, luxembourg] = sources().map((source) => source.emprise);   // emprises dans l'ordre servi
  const villes: [Zone[] | null, [number, number], boolean][] = [   // emprise, point, attendu
    [ign, [2.35, 48.86], true], [ign, [9.15, 42.31], true], [ign, [55.47, -21.13], true], [ign, [-61.66, 16.1], true],   // Paris, Corte, Cilaos, Basse-Terre
    [ign, [-52.33, 4.93], false], [ign, [4.35, 50.85], false], [ign, [6.14, 46.2], false],   // Cayenne, Bruxelles, Genève
    [suisse, [7.45, 46.95], true], [suisse, [2.35, 48.86], false],                         // Berne, Paris
    [espagne, [-3.7, 40.42], true], [espagne, [-15.6, 27.96], true], [espagne, [-9.14, 38.72], false],   // Madrid, Grande Canarie, Lisbonne
    [paysBas, [4.9, 52.37], true], [paysBas, [-68.27, 12.15], false],                     // Amsterdam, Kralendijk
    [luxembourg, [6.13, 49.61], true], [luxembourg, [6.18, 49.12], false],                // Luxembourg, Metz
  ];
  for (const [zones, point, attendu] of villes) assert.equal(dans(zones, point), attendu, point.join(', '));   // chaque ville à sa place
});

test('les emprises restent légères dans le listing', () => {   // ENF-05 : le listing reste rapide à servir
  assert.ok(JSON.stringify(sources()).length < 80_000);                // contours simplifiés au kilomètre
});

test('la carte marine : ETOPO 2022 vue de l’espace, puis GEBCO au zoom, peintes avec la même rampe', () => {   // EF-305, EF-304
  const [gebco, etopo] = sources().filter((source) => source.mer);   // sources de la carte marine, dans l'ordre servi
  assert.deepEqual([gebco.id, etopo.id], ['gebco', 'etopo-2022']);   // GEBCO, plus prioritaire, couvre ETOPO dès qu'elle est dessinée
  assert.equal(etopo.niveaux[0], 0);                                   // ETOPO dès la vue de l'espace
  assert.equal(etopo.niveaux[1] + 1, gebco.niveaux[0]);                // GEBCO prend le relais au niveau suivant
  assert.deepEqual(gebco.mer?.rampe, etopo.mer?.rampe);                // une seule rampe : la relève ne se voit pas
  const croissante = (profondeurs: number[]) => profondeurs.every((p, i) => i === 0 || p > profondeurs[i - 1]);   // de la plus profonde à la moins profonde
  assert.ok(croissante(etopo.mer?.rampe.map(([p]) => p) ?? []));       // rampe dans l'ordre
  assert.ok(croissante(gebco.mer?.palette.map(([, , , p]) => p) ?? []));   // palette dans l'ordre
  assert.equal(gebco.mer?.palette.at(-1)?.[3], 0);                     // la palette finit au niveau de la mer
  assert.deepEqual(etopo.mer?.etirements, [11_000, 2_000, 255]);       // océan, talus, plateau
  assert.match(decodeURIComponent(etopo.tuiles), /"Statistics":\[\[-255,0,/);   // la bande du plateau est demandée au service
});

test('les calques de la Terre : littoraux et frontières de loin, rues et routes de près, sans interrupteur', () => {   // EF-306 ; 4.1
  const calques = calquesDe('terre');         // calques de la Terre
  assert.deepEqual(calques.map((calque) => calque.id), ['littoraux', 'frontieres', 'rues']);   // de dessous à dessus
  for (const { id, adresse, apparition, disparition, niveaux } of calques) {   // chaque calque
    assert.match(adresse, /^(https:\/\/|\/api\/v1\/)/, id);              // source en HTTPS, ou servie par le serveur
    for (const fondu of [apparition, disparition]) if (fondu) assert.ok(fondu[0] > fondu[1] && fondu[1] > 0, id);   // altitudes du fondu, de haut en bas
    assert.ok(niveaux[0] <= niveaux[1], id);  // niveaux dans l'ordre
  }
  const [littoraux, frontieres, rues] = calques;   // calques dans l'ordre servi
  assert.ok((littoraux.disparition?.[1] ?? 0) >= (frontieres.disparition?.[0] ?? Infinity));   // les littoraux sont partis quand les frontières commencent à partir
  assert.ok((rues.apparition?.[0] ?? 0) > (frontieres.disparition?.[1] ?? Infinity));   // les rues arrivent avant que les frontières soient parties
  assert.match(rues.credit, /OpenStreetMap/);   // attribution d'OpenStreetMap
});

test('un astre sans carte n’a aucune couche ni aucun calque, et les tables ne se modifient pas de l’extérieur', () => {   // EF-203 s'appuiera sur ce vide
  assert.deepEqual(couchesDe('makemake'), []);   // aucune sonde n'a cartographié Makémaké
  assert.deepEqual(calquesDe('makemake'), []);   // ni de calque
  couchesDe('terre').pop();                   // un appelant vide sa copie
  calquesDe('terre').pop();                   // de même pour les calques
  assert.equal(couchesDe('terre').length, 1); // la table reste entière
  assert.equal(calquesDe('terre').length, 3); // de même pour les calques
});

test('chaque source dit sa grille : celles d’une couche partagent la leur, Web Mercator pour une emprise ou une carte marine, géographique pour une retouche', () => {   // EF-401, EF-402 ; carte du monde téléchargée (EF-207)
  for (const id of ['terre', 'lune', 'mercure', 'venus', 'mars', 'ceres', 'io', 'europe', 'ganymede', 'callisto', 'mimas', 'encelade', 'tethys', 'dione', 'rhea', 'titan', 'japet']) {   // chaque astre cartographié
    for (const { id: couche, sources: liste } of couchesDe(id)) {   // chaque couche
      assert.equal(new Set(liste.map((source) => source.grille)).size, 1, `${id} ${couche}`);   // une seule grille par couche
      for (const source of liste) if (source.emprise || source.mer) assert.equal(source.grille, 'web-mercator', source.id);   // contours et carte marine comptés en Web Mercator
      for (const source of liste) if (source.teinte || source.poles) assert.equal(source.grille, 'geographique', source.id);   // teinte et pôles comptés en longitude et latitude
    }
  }
  assert.ok(sources().every((source) => source.grille === 'web-mercator'));   // la Terre entière en Web Mercator
});

test('Mercure, Mars et Cérès ont chacun leur mosaïque de NASA Trek, entière, ouverte et sans clé', () => {   // EF-401, EF-204 ; chapitre 8
  for (const id of ['mercure', 'mars', 'ceres']) {   // chaque astre cartographié par Trek
    const couches = couchesDe(id);                                     // ses couches
    assert.deepEqual(couches.map((couche) => [couche.id, couche.noms.fr, couche.noms.en]), [['imagerie', 'Imagerie', 'Imagery']], id);   // un fond, nommé comme celui de la Terre
    const [source] = couches[0].sources;                               // sa seule source
    assert.equal(couches[0].sources.length, 1, id);                    // une mosaïque
    assert.equal(source.grille, 'geographique', id);                   // deux tuiles au premier niveau
    assert.match(source.tuiles, /^https:\/\/trek\.nasa\.gov\/tiles\/\w+\/EQ\/\w+\/1\.0\.0\/default\/default028mm\/\{z\}\/\{y\}\/\{x\}\.jpg$/, id);   // WMTS de Trek, sans clé
    assert.deepEqual([source.niveaux[0], source.emprise, source.bord, source.mer], [0, null, null, null], id);   // tout l'astre, dès la vue de l'espace
    assert.deepEqual(source.couleurs, { gamma: 1, luminosite: 1, contraste: 1, saturation: 1 }, id);   // telle quelle
    assert.deepEqual([source.teinte, source.poles], [null, null], id); // ses propres couleurs, jusqu'aux pôles
    assert.match(source.credit, /NASA Solar System Treks$/, id);       // le service cité après les équipes
    assert.match(source.lien, /^https:\/\/trek\.nasa\.gov\/\w+\/$/, id);   // portail de l'astre
  }
  assert.deepEqual(couchesDe('jupiter'), []);                           // une géante n'a pas de carte au lot 5
});

test('la Lune : Kaguya, effacée vers les pôles, sur LROC accordée à elle, les deux en couleurs du CGI Moon Kit', () => {   // EF-402
  const couches = couchesDe('lune');                                    // couches de la Lune
  assert.deepEqual(couches.map((couche) => [couche.id, couche.noms.fr]), [['imagerie', 'Imagerie']]);   // un fond, nommé comme celui de la Terre
  const [kaguya, lroc] = couches[0].sources;                            // par ordre de priorité
  assert.deepEqual(couches[0].sources.map((source) => source.id), ['kaguya-tc', 'lroc-wac']);   // Kaguya dessus, LROC dessous
  assert.match(kaguya.tuiles, /^https:\/\/trek\.nasa\.gov\/tiles\/Moon\/EQ\/Kaguya_\w+\/1\.0\.0\/default\/default028mm\/\{z\}\/\{y\}\/\{x\}\.png$/);   // PNG : ses zones vides sont transparentes
  assert.match(lroc.tuiles, /^https:\/\/trek\.nasa\.gov\/tiles\/Moon\/EQ\/LRO_WAC_\w+\/1\.0\.0\/default\/default028mm\/\{z\}\/\{y\}\/\{x\}\.jpg$/);   // JPEG, sans trou
  assert.deepEqual([kaguya.niveaux, lroc.niveaux], [[0, 10], [0, 8]]);   // niveaux servis par Trek
  assert.deepEqual([kaguya.poles, lroc.poles], [[70, 84], null]);      // Kaguya s'efface de 70° à 84°, LROC va jusqu'aux pôles
  assert.deepEqual(kaguya.couleurs, { gamma: 1, luminosite: 1, contraste: 1, saturation: 1 });   // la référence, telle quelle
  assert.deepEqual(lroc.couleurs, { gamma: 1, luminosite: 0.83, contraste: 0.92, saturation: 1 });   // 0,76 × LROC + 0,04 : clarté et contraste de Kaguya
  for (const source of [kaguya, lroc]) {   // les deux mosaïques
    assert.match(source.teinte?.image ?? '', /^\/textures\/.+\.webp$/, source.id);   // carte en couleurs importée dans le projet (8.1)
    assert.match(source.teinte?.credit ?? '', /Scientific Visualization Studio/, source.id);   // attribution du studio de la NASA
    assert.match(source.credit, /Moon Trek, NASA Solar System Treks$/, source.id);   // les équipes, puis le service
  }
  assert.ok(sources().every((source) => source.teinte === null && source.poles === null));   // la Terre garde ses couleurs jusqu'aux pôles
});

test('les satellites de Jupiter, Encelade et Titan ont leur mosaïque de NASA Trek ; Callisto, sans portail, cite le service', () => {   // EF-407
  for (const id of ['io', 'europe', 'ganymede', 'callisto', 'encelade', 'titan']) {   // chaque satellite cartographié par Trek
    const [couche] = couchesDe(id);                                     // sa seule couche
    assert.deepEqual([couche.id, couche.sources.length], ['imagerie', 1], id);   // une mosaïque, nommée comme le fond de la Terre
    const [source] = couche.sources;                                    // sa source
    assert.match(source.tuiles, /^https:\/\/trek\.nasa\.gov\/tiles\/\w+\/EQ\/\w+\/1\.0\.0\/default\/default028mm\/\{z\}\/\{y\}\/\{x\}\.png$/, id);   // WMTS de Trek, sans clé
    assert.deepEqual([source.grille, source.niveaux[0], source.teinte, source.poles], ['geographique', 0, null, null], id);   // tout l'astre, ses propres couleurs
    assert.match(source.credit, /NASA Solar System Treks$/, id);       // le service cité après les équipes
  }
  assert.match(couchesDe('io')[0].sources[0].credit, / · Io Trek, NASA Solar System Treks$/);   // un portail cité
  assert.deepEqual([couchesDe('callisto')[0].sources[0].credit.endsWith(' · NASA Solar System Treks'), couchesDe('callisto')[0].sources[0].lien], [true, 'https://trek.nasa.gov/']);   // sans portail : le service seul
});

test('Mimas, Téthys, Dioné, Rhéa et Japet, absents de Trek, ont leur mosaïque de l’USGS, servie par WMS dans la grille géographique', () => {   // EF-407
  for (const id of ['mimas', 'tethys', 'dione', 'rhea', 'japet']) {   // chaque satellite cartographié par l'USGS
    const [source, ...autres] = couchesDe(id)[0].sources;               // sa seule source
    assert.equal(autres.length, 0, id);                                 // une mosaïque
    assert.match(source.tuiles, /^https:\/\/planetarymaps\.usgs\.gov\/cgi-bin\/mapserv\?map=\/maps\/saturn\/\w+_simp_cyl\.map&SERVICE=WMS&.*&SRS=EPSG:4326&BBOX=\{westDegrees\},\{southDegrees\},\{eastDegrees\},\{northDegrees\}&WIDTH=256&HEIGHT=256&FORMAT=image\/jpeg$/, id);   // une image de 256 pixels par tuile, cadre en degrés
    assert.doesNotMatch(source.tuiles, /key|token/i, id);              // aucune clé
    assert.deepEqual([source.grille, source.niveaux[0], source.teinte, source.poles], ['geographique', 0, null, null], id);   // tout l'astre, ses propres couleurs
    assert.match(source.credit, /^NASA\/JPL\/Space Science Institute – Cassini ISS.* · USGS Astrogeology Science Center$/, id);   // les équipes, puis le service
  }
});

test('Vénus : le radar de Magellan à 75 m, puis à 2 km, en couleurs de la mosaïque colorisée placée dessous ; les deux dernières accordées au radar', () => {   // EF-405
  const couches = couchesDe('venus');                                   // couches de Vénus
  assert.deepEqual(couches.map((couche) => [couche.id, couche.noms.fr]), [['imagerie', 'Imagerie']]);   // un fond, nommé comme celui de la Terre
  const [radar, c3, couleurs] = couches[0].sources;                     // par ordre de priorité
  assert.deepEqual(couches[0].sources.map((source) => source.id), ['magellan-sar-75m', 'magellan-sar-2km', 'magellan-sar-couleurs']);   // le radar le plus fin dessus, la mosaïque colorisée dessous
  for (const source of [radar, c3, couleurs]) {   // les trois mosaïques
    assert.match(source.tuiles, /^https:\/\/trek\.nasa\.gov\/tiles\/Venus\/EQ\/Venus_Magellan_[\w-]+\/1\.0\.0\/default\/default028mm\/\{z\}\/\{y\}\/\{x\}\.png$/, source.id);   // WMTS de Trek, PNG, sans clé
    assert.equal(source.poles, null, source.id);                        // jusqu'aux pôles
    assert.match(source.credit, /^NASA\/JPL\/USGS – Magellan SAR.* · Venus Trek, NASA Solar System Treks$/, source.id);   // les équipes, puis le service
  }
  assert.equal(new Set([radar, c3, couleurs].map((source) => source.credit)).size, 3);   // chacune citée à part dans Données
  assert.deepEqual([radar.niveaux, c3.niveaux, couleurs.niveaux], [[0, 10], [0, 5], [0, 4]]);   // niveaux servis par Trek
  for (const source of [radar, c3]) assert.equal(source.teinte?.image, '/textures/venus-couleurs.webp', source.id);   // couleurs importées dans le projet (8.1)
  assert.equal(radar.teinte?.credit, couleurs.credit);                  // tirées de la mosaïque colorisée, citée de même
  assert.equal(couleurs.teinte, null);                                  // la mosaïque colorisée garde ses couleurs
  const clarte = ({ luminosite, contraste }: { luminosite: number; contraste: number }, x: number) => 0.5 + (x * luminosite - 0.5) * contraste;   // clarté rendue par CesiumJS
  assert.ok(Math.abs(clarte(radar.couleurs, 0.4055) - 0.4055) < 1e-9);  // le radar, tel qu'il est publié
  assert.ok(Math.abs(clarte(c3.couleurs, 0.5078) - 0.4055) < 0.01);     // la mosaïque à 2 km ramenée à la clarté moyenne du radar
  assert.ok(Math.abs(clarte(couleurs.couleurs, 0.4501) - 0.4055) < 0.01);   // la mosaïque colorisée aussi
});
