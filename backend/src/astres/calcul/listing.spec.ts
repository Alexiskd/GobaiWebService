import assert from 'node:assert/strict';                  // assertions strictes de Node
import { test } from 'node:test';                         // lanceur de tests de Node
import type { OrbiteLue } from '../sources/horizons';     // forme du listing des orbites
import type { Physique } from '../sources/usgs';          // forme du listing des paramètres physiques
import { assembler, POINTS } from './listing';            // fonction testée

/** GM du Soleil, en km³/s², tel que Horizons le compte. */
const GM_SOLEIL = 132_712_440_041.279_42;

/** Instant des essais : 5 décembre 2026 à midi UTC. */
const MAINTENANT = Date.UTC(2026, 11, 5, 12);

/** Orbite lue d'essai : cercle de rayon a autour du parent, un tour par jour. */
function lue(a: number, kgm: number, gm: number | null = null): OrbiteLue {
  return { orbite: { epoque: MAINTENANT, a, e: 0, i: 0, noeud: 0, periastre: 0, anomalie: 0, mouvement: 360 / 86_400 }, kgm, gm }; // forme du listing
}

/** Taille d'essai : sphère de 100 km. */
const BOULE: Physique = { rayons: [100, 100, 100], sens: 'direct' };

/** Identifiants servis pour des listings donnés. */
function ids(orbites: [number, OrbiteLue][], physiques: number[]): string[] {
  return assembler(new Map(orbites), new Map(physiques.map((naif) => [naif, BOULE])), MAINTENANT).map((astre) => astre.id); // listing assemblé
}

test('sans aucune source, seuls les astres écrits en dur sont servis', () => {   // EF-103
  assert.deepEqual(ids([], []), ['soleil', 'venus', 'terre', 'lune']);   // dans l'ordre du catalogue
});

test('un astre attend sa taille, son orbite et son parent', () => {   // listing toujours cohérent
  assert.deepEqual(ids([[401, lue(9_378, 42_828.38)]], [401]), ['soleil', 'venus', 'terre', 'lune']);   // Phobos sans Mars
  assert.deepEqual(ids([[2_136_199, lue(1e10, GM_SOLEIL)]], []), ['soleil', 'venus', 'terre', 'lune']); // Éris sans taille
  assert.deepEqual(ids([], [499]), ['soleil', 'venus', 'terre', 'lune']);                               // Mars sans orbite
});

test('les masses se déduisent des GM képlériens, du Soleil jusqu’aux satellites', () => {   // GM et sphères d'influence
  const astres = assembler(                                     // Mars, Phobos et Cérès
    new Map([[499, lue(2.28e8, GM_SOLEIL + 42_828.37)], [401, lue(9_378, 42_828.37 + 0.000_7)], [2_000_001, lue(4.1e8, GM_SOLEIL, 62.6284)]]), // orbites lues
    new Map([[499, BOULE], [401, BOULE], [2_000_001, BOULE]]),  // trois tailles
    MAINTENANT,                                                 // instant des positions
  );
  const gm = (id: string) => astres.find((astre) => astre.id === id)?.gm ?? NaN;   // GM servi
  assert.ok(Math.abs(gm('mars') - 42_828.37) < 1e-3);           // GM képlérien moins celui du Soleil
  assert.ok(Math.abs(gm('phobos') - 0.000_7) < 1e-4);           // GM képlérien moins celui de Mars
  assert.equal(gm('ceres'), 62.6284);                           // GM de la fiche du petit corps
});

test('la sphère d’influence de la Lune mesure environ 66 000 km', () => {   // périvolume de Laplace
  const lune = assembler(new Map(), new Map(), MAINTENANT).find((astre) => astre.id === 'lune');   // Lune écrite en dur
  assert.ok(lune?.perivolume && Math.abs(lune.perivolume - 66_000) < 1_000, `${lune?.perivolume}`);  // valeur connue
});

test('chaque astre sert des positions, jamais d’éléments d’orbite', () => {   // EF-102
  const [soleil, , terre] = assembler(new Map(), new Map(), MAINTENANT);   // Soleil, Vénus, Terre
  assert.deepEqual(Object.keys(terre).sort(), ['atmosphere', 'calques', 'continents', 'couches', 'famille', 'gm', 'id', 'modele', 'noms', 'ombre', 'parent', 'perivolume', 'rayons', 'relief', 'rotation', 'sens', 'trajet']); // champs du contrat
  assert.equal(soleil.trajet, null);                            // le Soleil ne bouge pas
  assert.equal(terre.trajet?.debut, MAINTENANT);                // trajet calculé à partir de maintenant
  assert.equal(terre.trajet?.points.length, 3 * POINTS);        // une révolution en 128 positions
  assert.ok(Math.abs((terre.trajet?.periode ?? 0) / 86_400_000 - 365.26) < 0.01);   // année anomalistique
});

test('la Terre est servie avec sa rotation, son fond de carte, ses calques, son relief, son ombre et ses continents ; le Soleil, sans', () => {   // EF-204, EF-306, EF-307, EF-310, EF-312 ; lot 4
  const [soleil, , terre] = assembler(new Map(), new Map(), MAINTENANT);   // Soleil, Vénus, Terre
  assert.equal(terre.rotation?.debut, MAINTENANT);              // méridien donné à l'instant de la demande
  assert.equal(terre.couches[0]?.id, 'imagerie');               // premier fond de carte : l'imagerie fusionnée
  assert.deepEqual(terre.calques.map((calque) => calque.id), ['littoraux', 'frontieres', 'rues']);   // traits posés sur le fond
  assert.equal(terre.relief?.encodage, 'terrarium');            // relief posé au zoom
  assert.ok(terre.ombre?.lumieres && terre.ombre.nuages);      // ombre, lumières de la nuit et nuages
  assert.equal(terre.continents?.lieux.length, 7);              // noms des continents
  assert.equal(soleil.rotation, null);                          // pas encore de rotation pour le Soleil
  assert.deepEqual(soleil.couches, []);                         // ni de carte
  assert.deepEqual(soleil.calques, []);                         // ni de calque
  assert.equal(soleil.relief, null);                            // ni de relief
  assert.equal(soleil.ombre, null);                             // ni d'ombre
  assert.equal(soleil.continents, null);                        // ni de continent
});

test('Mercure, Mars et Cérès sont servis avec leur rotation et leur mosaïque, sans ombre propre ; tout astre qui a une carte a sa rotation', () => {   // EF-401, EF-409
  const astres = assembler(                                     // Mercure, Mars et Cérès
    new Map([[199, lue(5.79e7, GM_SOLEIL + 22_031.86)], [499, lue(2.28e8, GM_SOLEIL + 42_828.37)], [2_000_001, lue(4.1e8, GM_SOLEIL, 62.6284)]]), // orbites lues
    new Map([[199, BOULE], [499, BOULE], [2_000_001, BOULE]]),  // trois tailles
    MAINTENANT,                                                 // instant des positions
  );
  for (const id of ['mercure', 'mars', 'ceres']) {   // chaque astre cartographié par NASA Trek
    const astre = astres.find((candidat) => candidat.id === id);   // astre servi
    assert.equal(astre?.rotation?.debut, MAINTENANT, id);       // méridien donné à l'instant de la demande
    assert.equal(astre?.couches[0]?.id, 'imagerie', id);        // premier fond de carte : sa mosaïque
    assert.equal(astre?.ombre, null, id);                       // ni lumières de la nuit ni nuages : sa nuit reste noire
  }
  for (const astre of astres) if (astre.couches.length > 0) assert.ok(astre.rotation, astre.id);   // une carte se pose sur un astre qui tourne
});

test('Vénus est servie avec sa rotation, sa mosaïque et son atmosphère ; la Terre et Mars ont la leur, sans nuages opaques ; ni le Soleil, ni Mercure, ni la Lune', () => {   // EF-405, EF-406
  const astres = assembler(                                     // Mercure et Mars, avec les astres écrits en dur
    new Map([[199, lue(5.79e7, GM_SOLEIL + 22_031.86)], [499, lue(2.28e8, GM_SOLEIL + 42_828.37)]]),   // orbites lues
    new Map([[199, BOULE], [499, BOULE]]),                      // deux tailles
    MAINTENANT,                                                 // instant des positions
  );
  const astre = (id: string) => astres.find((candidat) => candidat.id === id);   // astre servi
  const venus = astre('venus');                                 // Vénus, écrite en dur
  assert.equal(venus?.rotation?.debut, MAINTENANT);             // méridien donné à l'instant de la demande
  assert.equal(venus?.couches[0]?.id, 'imagerie');              // fond de carte : la mosaïque de Magellan
  assert.equal(venus?.atmosphere?.nuages?.sommet, 70);          // nuages opaques, sommet vers 70 km
  assert.ok(venus?.atmosphere?.translucide);                    // translucide au zoom
  for (const id of ['terre', 'mars']) {   // les deux autres planètes solides qui ont une atmosphère
    assert.ok(astre(id)?.atmosphere, id);                       // dessinée sur leur globe
    assert.equal(astre(id)?.atmosphere?.nuages, null, id);      // sans couche opaque
    assert.equal(astre(id)?.atmosphere?.translucide, null, id); // entière à toute altitude
  }
  for (const id of ['soleil', 'mercure', 'lune']) assert.equal(astre(id)?.atmosphere, null, id);   // pas d'atmosphère dessinée
});

test('les satellites de Jupiter et de Saturne sont servis avec leur rotation et leur mosaïque ; Phobos et Deimos avec leur rotation et leur modèle 3D', () => {   // EF-407, EF-202
  const astres = assembler(                                     // Mars et Phobos, Jupiter et Io, Saturne, Titan et Mimas
    new Map([[499, lue(2.28e8, GM_SOLEIL + 42_828.37)], [401, lue(9_378, 42_828.38)], [402, lue(23_460, 42_828.38)], [599, lue(7.78e8, GM_SOLEIL + 126_686_534)], [501, lue(421_800, 126_686_534 + 5_959.9)], [699, lue(1.43e9, GM_SOLEIL + 37_931_187)], [606, lue(1_221_870, 37_931_187 + 8_978.1)], [601, lue(185_540, 37_931_187 + 2.5)]]),   // orbites lues
    new Map([499, 401, 402, 599, 501, 699, 606, 601].map((naif) => [naif, BOULE])),   // tailles
    MAINTENANT,                                                 // instant des positions
  );
  const astre = (id: string) => astres.find((candidat) => candidat.id === id);   // astre servi
  for (const id of ['io', 'titan', 'mimas']) {   // un satellite de Jupiter, deux de Saturne
    assert.equal(astre(id)?.rotation?.debut, MAINTENANT, id);   // méridien donné à l'instant de la demande
    assert.equal(astre(id)?.couches[0]?.id, 'imagerie', id);    // fond de carte : sa mosaïque
    assert.equal(astre(id)?.modele, null, id);                  // dessiné sur sa sphère
  }
  for (const id of ['phobos', 'deimos']) {   // les deux satellites de Mars
    assert.ok(astre(id)?.rotation, id);                         // tournés vers Mars
    assert.deepEqual(astre(id)?.couches, [], id);               // sans fond de carte : leur modèle porte sa texture
    assert.equal(astre(id)?.modele?.adresse, `/modeles/${id}.glb`, id);   // modèle servi par le site
    assert.equal(astre(id)?.modele?.credit, 'NASA/JPL-Caltech', id);   // crédit de la NASA
  }
  for (const id of ['jupiter', 'saturne']) assert.deepEqual([astre(id)?.rotation, astre(id)?.couches, astre(id)?.modele], [null, [], null], id);   // les géantes au lot 6
});

test('la Lune montre toujours la même face à la Terre, à la libration près, tout au long d’un mois', () => {   // EF-409 : rotation et orbite d'accord
  for (let jour = 0; jour < 30; jour += 2) {   // un jour sur deux
    const instant = MAINTENANT + jour * 86_400_000;                  // instant de l'essai
    const lune = assembler(new Map(), new Map(), instant).find((astre) => astre.id === 'lune');   // Lune écrite en dur
    assert.ok(lune?.rotation && lune.trajet, `${jour}`);             // rotation et trajet servis
    const [x, y, z] = lune.trajet.points;                            // position à l'instant, autour de la Terre
    const vers = [-x, -y, -z].map((c) => c / Math.hypot(x, y, z));   // direction de la Terre, vue de la Lune
    const { pole, meridien } = lune.rotation;                        // repère de la Lune
    const est = [pole[1] * meridien[2] - pole[2] * meridien[1], pole[2] * meridien[0] - pole[0] * meridien[2], pole[0] * meridien[1] - pole[1] * meridien[0]];   // 90° à l'est du méridien
    const scalaire = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];   // produit scalaire
    const longitude = (Math.atan2(scalaire(vers, est), scalaire(vers, meridien)) * 180) / Math.PI;   // longitude du point sous la Terre
    const latitude = (Math.asin(scalaire(vers, pole)) * 180) / Math.PI;   // sa latitude
    assert.ok(Math.abs(longitude) < 12 && Math.abs(latitude) < 10, `jour ${jour} : ${longitude.toFixed(1)}°, ${latitude.toFixed(1)}°`);   // libration et orbite moyenne
  }
});
