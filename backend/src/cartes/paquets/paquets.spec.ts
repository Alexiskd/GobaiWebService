import assert from 'node:assert/strict';                                  // assertions strictes de Node
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';        // paquets d'essai et paquets du dépôt
import { tmpdir } from 'node:os';                                         // dossier temporaire du système
import { join } from 'node:path';                                         // chemins
import { test } from 'node:test';                                         // lanceur de tests de Node
import type { ConfigService } from '../../socle/config/config.service';  // réglages réduits au dossier des paquets
import { couchesDe } from '../couches/couches';                           // sources servies avec le listing
import { ombreDe } from '../ombre';                                       // lumières de la nuit de la Terre
import { cle, ecrirePaquet, ENTETE, lireIndex, longueurDeLIndex } from './format';   // forme d'un paquet
import { adresseChezLaSource, EMBARQUES, paquetDe } from './paquets';     // niveaux embarqués et adresses
import { PaquetsService } from './paquets.service';                       // service testé
import { sourcesEmbarquees } from './sources';                            // sources embarquées

/** Dossier des paquets du dépôt, vu depuis backend/dist-tests/src/cartes/paquets où ce test est compilé. */
const PAQUETS = join(__dirname, '..', '..', '..', '..', 'paquets');

/** Premiers octets des images de chaque type servi par les sources embarquées. */
const SIGNATURES: Readonly<Record<string, Buffer>> = {
  'image/jpeg': Buffer.from([0xff, 0xd8, 0xff]),                         // JPEG
  'image/png': Buffer.from([0x89, 0x50, 0x4e, 0x47]),                    // PNG
};

/** Lit l'index d'un paquet entier, tenu en mémoire. */
function indexDe(octets: Buffer) {
  const longueur = longueurDeLIndex(octets.subarray(0, ENTETE));         // longueur annoncée
  assert.ok(longueur !== null, 'pas un paquet');                         // signature lue
  const index = lireIndex(octets.subarray(ENTETE, ENTETE + longueur));   // index en JSON
  assert.ok(index, 'index illisible');                                   // index lu
  return { index, debut: ENTETE + longueur };                            // index et début des images
}

test('un paquet garde chaque tuile à sa place, avec son type, et se reconnaît à sa signature', () => {   // EF-313
  const tuiles = new Map([[cle(0, 0, 0), { octets: Buffer.from('ab'), type: 'image/jpeg' }], [cle(1, 3, 1), { octets: Buffer.from('cde'), type: 'image/png' }]]);   // deux images d'essai, de deux types
  const octets = ecrirePaquet(tuiles);                                    // paquet écrit
  const { index, debut } = indexDe(octets);                               // relu
  for (const [nom, image] of tuiles) {   // chaque image
    const [place, longueur, type] = index.tuiles[nom];                    // sa place et son type
    assert.deepEqual({ octets: octets.subarray(debut + place, debut + place + longueur), type }, image, nom);   // lue telle qu'écrite
  }
  assert.equal(longueurDeLIndex(Buffer.from('PNG ou autre chose')), null);   // un autre fichier n'est pas un paquet
  assert.equal(lireIndex(Buffer.from('{abîmé')), null);                  // un index abîmé est écarté
});

test('une tuile est demandée à sa source comme le globe la demande, la carte marine avec sa bande de garde', () => {   // EF-313, EF-305
  assert.equal(adresseChezLaSource('https://s/{z}/{y}/{x}.jpg', false, 3, 5, 2), 'https://s/3/2/5.jpg');   // tuile numérotée
  const tour = 2 * Math.PI * 6_378_137;                                   // circonférence Web Mercator
  const bord = new URL(adresseChezLaSource('https://m/?b={ouest},{sud},{est},{nord}&t={cote}', true, 1, 0, 0));   // tuile au bord du monde
  assert.deepEqual([bord.searchParams.get('b'), bord.searchParams.get('t')], [`${-tour / 2},0,0,${tour / 2}`, '256']);   // sans bande de garde
  const cote = tour / 4;                                                  // côté d'une tuile au niveau 2
  const marge = (cote * 4) / 256;                                         // bande de garde de 4 pixels
  const dedans = new URL(adresseChezLaSource('https://m/?b={ouest},{sud},{est},{nord}&t={cote}', true, 2, 1, 1));   // tuile à l'intérieur
  assert.deepEqual([dedans.searchParams.get('b'), dedans.searchParams.get('t')], [`${cote - tour / 2 - marge},${tour / 2 - 2 * cote - marge},${2 * cote - tour / 2 + marge},${tour / 2 - cote + marge}`, '264']);   // élargie de 4 pixels
});

test('les sources du monde entier des cinq astres ont leur paquet, servi par le site ; les autres n’en ont pas', () => {   // EF-313, V10
  const ids = ['terre', 'lune', 'mars', 'mercure', 'venus'].flatMap((astre) => couchesDe(astre).flatMap((couche) => couche.sources.filter((source) => source.paquet).map((source) => source.id)));   // sources qui en ont un
  assert.deepEqual(ids.sort(), Object.keys(EMBARQUES).filter((id) => id !== 'black-marble').sort());   // toutes celles embarquées, et elles seules
  assert.deepEqual(ombreDe('terre')?.lumieres?.paquet, { tuiles: '/api/v1/cartes/paquets/black-marble/{z}/{x}/{y}', dernier: 4 });   // lumières de la nuit comprises
  assert.deepEqual(paquetDe('lroc-wac'), { tuiles: '/api/v1/cartes/paquets/lroc-wac/{z}/{x}/{y}', dernier: 3 });   // grille géographique : niveaux 0 à 3
  assert.equal(paquetDe('ign-orthophotos'), null);                       // une source de pays reste chez elle
  for (const astre of ['io', 'ceres', 'mimas']) for (const couche of couchesDe(astre)) for (const source of couche.sources) assert.equal(source.paquet, null, source.id);   // astres hors de EF-313
  const embarquees = sourcesEmbarquees();                                 // adresse de chaque source embarquée
  assert.deepEqual([...embarquees.keys()].sort(), Object.keys(EMBARQUES).sort());   // chacune retrouvée
  assert.deepEqual([embarquees.get('etopo-2022')?.marine, embarquees.get('sentinel-2-2016')?.grille, embarquees.get('kaguya-tc')?.grille], [true, 'web-mercator', 'geographique']);   // nature et grille
});

test('le service lit une tuile dans son paquet ; une tuile absente, un niveau de trop, un paquet manquant ou abîmé ne rendent rien', async () => {   // EF-313
  const dossier = mkdtempSync(join(tmpdir(), 'gobai-paquets-'));         // dossier d'essai
  writeFileSync(join(dossier, 'lroc-wac.paquet'), ecrirePaquet(new Map([[cle(2, 5, 1), { octets: Buffer.from('jpeg'), type: 'image/jpeg' }]])));   // une seule tuile
  writeFileSync(join(dossier, 'kaguya-tc.paquet'), 'abîmé');             // paquet illisible
  const service = new PaquetsService({ dossierPaquets: dossier } as ConfigService);   // service sur ce dossier
  assert.deepEqual(await service.tuile('lroc-wac', 2, 5, 1), { octets: Buffer.from('jpeg'), type: 'image/jpeg' });   // tuile lue à sa place
  assert.equal(await service.tuile('lroc-wac', 2, 4, 1), null);           // absente du paquet
  assert.equal(await service.tuile('lroc-wac', 4, 5, 1), null);           // au-delà du dernier niveau embarqué
  assert.equal(await service.tuile('kaguya-tc', 0, 0, 0), null);          // paquet abîmé
  assert.equal(await service.tuile('viking-mdim21-couleurs', 0, 0, 0), null);   // paquet manquant
  assert.equal(await service.tuile('ign-orthophotos', 0, 0, 0), null);    // source hors des paquets
  await service.onModuleDestroy();                                        // fichiers refermés
});

test('chaque paquet du dépôt couvre tous les niveaux embarqués de sa source, en images du type annoncé', () => {   // EF-313, V10
  for (const [id, source] of sourcesEmbarquees()) {   // chaque source embarquée
    const octets = readFileSync(join(PAQUETS, `${id}.paquet`));           // son paquet
    const { index, debut } = indexDe(octets);                             // son index
    for (const [nom, [place, longueur, type]] of Object.entries(index.tuiles)) {   // chaque tuile
      const image = octets.subarray(debut + place, debut + place + longueur);   // son image
      const signature = SIGNATURES[type];                                 // début des images de son type
      assert.ok(signature && image.subarray(0, signature.length).equals(signature), `${id} ${nom}`);   // une image, servie sous son vrai type
    }
    let attendues = 0;                                                    // tuiles de ses niveaux embarqués
    for (let z = 0; z <= EMBARQUES[id]; z += 1) attendues += (source.grille === 'geographique' ? 2 ** (z + 1) : 2 ** z) * 2 ** z;   // deux tuiles de large au niveau 0 en grille géographique
    assert.equal(Object.keys(index.tuiles).length, attendues, id);        // aucune tuile manquante
  }
});
