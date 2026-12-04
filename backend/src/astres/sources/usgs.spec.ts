import assert from 'node:assert/strict';      // assertions strictes de Node
import { test } from 'node:test';             // lanceur de tests de Node
import { lireUsgs } from './usgs';            // lecteur testé

/** Extrait du listing USGS, tel que la source le sert. */
const CSV = [
  'Naif_id,Body,IAU2015_Mean,IAU2015_Semimajor,IAU2015_Axisb,IAU2015_Semiminor,rotation,origin_long_name,origin_lon_pos', // en-tête
  '299,Venus,6051800.00,6051800.00,6051800.00,6051800.00,Retrograde,Ariadne,0',     // sphère, rotation rétrograde
  '399,Earth,6371008.40,6378136.60,6378136.60,6356751.90,Direct,Greenwich,0',       // ellipsoïde aplati
  '401,Phobos,11080.00,13000.00,11400.00,9100.00,Direct,,',                        // trois demi-axes différents
  '2136199,Eris,,,,,,,',                                                           // ligne sans valeurs
].join('\r\n');                                                                    // fins de ligne Windows comprises

test('lit les demi-axes en km et le sens de rotation', () => {   // EF-103
  const physiques = lireUsgs(CSV);                                 // table par code NAIF
  assert.deepEqual(physiques.get(299), { rayons: [6051.8, 6051.8, 6051.8], sens: 'retrograde' });         // Vénus
  assert.deepEqual(physiques.get(399), { rayons: [6378.1366, 6378.1366, 6356.7519], sens: 'direct' });    // la Terre
  assert.deepEqual(physiques.get(401), { rayons: [13, 11.4, 9.1], sens: 'direct' });                     // Phobos
});

test('ignore les lignes incomplètes', () => {   // un astre sans taille n'entre pas dans le listing
  assert.equal(lireUsgs(CSV).has(2136199), false);                 // Éris n'a pas de taille dans ce listing
});

test('rend une table vide si les colonnes ont changé', () => {   // format inattendu : traité comme une panne
  assert.equal(lireUsgs(CSV.replace('IAU2015_Semimajor', 'Semimajor')).size, 0);   // colonne renommée
  assert.equal(lireUsgs('').size, 0);                              // réponse vide
});
