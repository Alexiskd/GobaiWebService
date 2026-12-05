import assert from 'node:assert/strict';      // assertions strictes de Node
import { test } from 'node:test';             // lanceur de tests de Node
import { ombreDe } from './ombre';            // table testée

test('la Terre a son ombre, ses lumières de la nuit et des nuages fixes, effacés ensemble en descendant', () => {   // EF-310, EF-311 ; V4
  const ombre = ombreDe('terre');             // ombre de la Terre
  assert.ok(ombre);                           // servie
  const [haut, bas] = ombre.disparition;      // altitudes du fondu
  assert.ok(haut > bas && bas > 0, `${haut} ${bas}`);   // entière de loin, effacée de près
  assert.match(ombre.lumieres?.tuiles ?? '', /^https:\/\/.*\{z\}\/\{y\}\/\{x\}\.png$/);   // tuiles ouvertes, en HTTPS
  assert.doesNotMatch(ombre.lumieres?.tuiles ?? '', /key|token/i);   // aucune clé (8.1)
  assert.deepEqual(ombre.lumieres?.niveaux, [0, 8]);   // niveaux servis
  assert.match(ombre.nuages?.image ?? '', /^\/textures\/.+\.webp$/);   // image importée dans le projet (8.1)
});

test('les autres astres n’ont ni fondu de l’ombre, ni lumières de la nuit, ni nuages : leur nuit reste celle de leur sphère', () => {   // EF-409 ; 5.3 pour la Terre
  assert.equal(ombreDe('mars'), null);        // la nuit de Mars reste noire à toute altitude
  assert.equal(ombreDe('soleil'), null);      // le Soleil n'a pas d'ombre
});
