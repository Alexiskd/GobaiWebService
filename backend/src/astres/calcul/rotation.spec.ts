import assert from 'node:assert/strict';                     // assertions strictes de Node
import { test } from 'node:test';                            // lanceur de tests de Node
import { ecritsEnDur } from '../catalogue/ecrits-en-dur';    // éléments de rotation de la Terre
import { rotation } from './rotation';                       // fonction testée
import { instantDu } from './temps';                         // instant d'un jour julien

/** Obliquité du repère écliptique J2000, en radians. */
const OBLIQUITE = ((84_381.448 / 3600) * Math.PI) / 180;

/** Ascension droite, en degrés de 0 à 360, d'un vecteur donné dans le repère écliptique J2000. */
function ascensionDroite([x, y, z]: number[]): number {
  const yEquateur = Math.cos(OBLIQUITE) * y - Math.sin(OBLIQUITE) * z;   // retour au repère équatorial
  return ((Math.atan2(yEquateur, x) * 180) / Math.PI + 360) % 360;       // angle compté depuis l'équinoxe
}

/** Éléments de rotation de la Terre écrits en dur. */
const TERRE = ecritsEnDur.terre.rotation;

test('à J2000, le pôle de la Terre est incliné de l’obliquité et son méridien d’origine est à 280,147° d’ascension droite', () => {   // UAI 2015
  assert.ok(TERRE);                                                       // la Terre a ses éléments de rotation
  const { pole, meridien } = rotation(TERRE, instantDu(2_451_545));       // 1er janvier 2000 à 12 h TT
  assert.ok(Math.abs(pole[0]) < 1e-12 && Math.abs(pole[1] - Math.sin(OBLIQUITE)) < 1e-12 && Math.abs(pole[2] - Math.cos(OBLIQUITE)) < 1e-12);   // pôle céleste vu de l'écliptique
  assert.ok(Math.abs(ascensionDroite(meridien) - 280.147) < 1e-9);        // 90° + W₀
});

test('le pôle et le méridien sont des vecteurs unité perpendiculaires', () => {   // repère de l'astre bien formé
  assert.ok(TERRE);                                                       // la Terre a ses éléments de rotation
  const { pole, meridien, vitesse } = rotation(TERRE, Date.UTC(2026, 11, 4, 21));   // un instant de 2026
  assert.ok(Math.abs(Math.hypot(...pole) - 1) < 1e-12);                   // pôle unité
  assert.ok(Math.abs(Math.hypot(...meridien) - 1) < 1e-12);               // méridien unité
  assert.ok(Math.abs(pole[0] * meridien[0] + pole[1] * meridien[1] + pole[2] * meridien[2]) < 1e-12);   // perpendiculaires
  assert.equal(vitesse, 360.985_623_5);                                   // un jour sidéral par tour
});

test('le méridien de Greenwich suit l’angle de rotation de la Terre à moins de 0,15°', () => {   // contrôle indépendant (UAI 2000)
  assert.ok(TERRE);                                                       // la Terre a ses éléments de rotation
  const instant = Date.UTC(2026, 11, 4, 21);                              // 4 décembre 2026, 21 h UTC
  const jours = instant / 86_400_000 + 2_440_587.5 - 2_451_545;           // jours depuis J2000 (UT1, pris égal à UTC à la seconde près)
  const angle = (360 * (0.779_057_273_264 + 1.002_737_811_911_354_48 * jours)) % 360;   // angle de rotation de la Terre
  const ecart = ((ascensionDroite(rotation(TERRE, instant).meridien) - angle + 540) % 360) - 180;   // écart signé, en degrés
  assert.ok(Math.abs(ecart) < 0.15, `${ecart}`);                          // une dizaine de kilomètres à l'équateur
});
