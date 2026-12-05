import assert from 'node:assert/strict';      // assertions strictes de Node
import { test } from 'node:test';             // lanceur de tests de Node
import type { Zone } from '../contrat/cartes';   // zones servies
import { couchesDe } from './couches';        // table testée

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

test('la Terre présente une seule couche : les orthophotos de la France, puis des voisins, puis Sentinel-2 sur le monde', () => {   // EF-301, EF-302, EF-204
  const couches = couchesDe('terre');         // couches de la Terre
  assert.deepEqual(couches.map((couche) => couche.id), ['imagerie']);   // une seule couche fusionnée
  assert.deepEqual(sources().map((source) => source.id), ['ign-orthophotos', 'swisstopo-swissimage', 'pnoa-maxima-actualidad', 'pdok-luchtfoto', 'geoportail-lu-ortho', 'sentinel-2-2016']);   // ordre de priorité
  const monde = sources().at(-1);             // la dernière source
  assert.equal(monde?.emprise, null);         // couvre le monde entier
  assert.match(monde?.credit ?? '', /EOX IT Services GmbH/);   // attribution exigée par la licence de Sentinel-2 cloudless 2016
});

test('chaque adresse est en HTTPS, sans clé, avec ses coordonnées ; un service du bord a son débit', () => {   // chapitre 8 : sources sans clé
  for (const source of sources()) {   // chaque source
    assert.match(source.tuiles, /^https:\/\//, source.id);            // jamais de contenu mixte
    for (const marque of ['{z}', '{x}', '{y}']) assert.ok(source.tuiles.includes(marque), `${source.id} ${marque}`);   // niveau, colonne, rangée
    for (const adresse of [source.tuiles, source.bord ?? '']) assert.doesNotMatch(adresse, /key|token/i, source.id);   // aucune clé
    if (source.bord) for (const bord of ['{ouest}', '{sud}', '{est}', '{nord}', '{cote}']) assert.ok(source.bord.includes(bord), `${source.id} ${bord}`);   // cadre et côté de l'image
    assert.equal(source.bord === null, source.debit === null, source.id);   // une limite de débit pour chaque service du bord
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

test('un astre sans carte n’a aucune couche, et la table ne se modifie pas de l’extérieur', () => {   // EF-203 s'appuiera sur ce vide
  assert.deepEqual(couchesDe('io'), []);      // pas encore de carte pour Io
  couchesDe('terre').pop();                   // un appelant vide sa copie
  assert.equal(couchesDe('terre').length, 1); // la table reste entière
});
