import assert from 'node:assert/strict';                     // assertions strictes de Node
import { test } from 'node:test';                            // lanceur de tests de Node
import { rotations } from '../catalogue/rotations';          // éléments de rotation des astres cartographiés
import { rotation } from './rotation';                       // fonction testée
import { instantDu } from './temps';                         // instant d'un jour julien

/** Obliquité du repère écliptique J2000, en radians. */
const OBLIQUITE = ((84_381.448 / 3600) * Math.PI) / 180;

/** Ascension droite, en degrés de 0 à 360, d'un vecteur donné dans le repère écliptique J2000. */
function ascensionDroite([x, y, z]: number[]): number {
  const yEquateur = Math.cos(OBLIQUITE) * y - Math.sin(OBLIQUITE) * z;   // retour au repère équatorial
  return ((Math.atan2(yEquateur, x) * 180) / Math.PI + 360) % 360;       // angle compté depuis l'équinoxe
}

/** Déclinaison, en degrés, d'un vecteur unité donné dans le repère écliptique J2000. */
function declinaison([, y, z]: number[]): number {
  return (Math.asin(Math.sin(OBLIQUITE) * y + Math.cos(OBLIQUITE) * z) * 180) / Math.PI;   // hauteur au-dessus de l'équateur céleste
}

/** Éléments de rotation de la Terre. */
const TERRE = rotations.terre;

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

test('à J2000, le pôle de Mars est à 317,68° d’ascension droite et 52,89° de déclinaison, celui de Cérès à 291,42° et 66,76°, celui de Vénus à 272,76° et 67,16°', () => {   // UAI 2009 et 2015
  for (const [id, ascension, hauteur] of [['mars', 317.68143, 52.8865], ['ceres', 291.418, 66.764], ['venus', 272.76, 67.16]] as const) {   // chaque astre et son pôle
    const { pole } = rotation(rotations[id], instantDu(2_451_545));       // 1er janvier 2000 à 12 h TT
    assert.ok(Math.abs(ascensionDroite(pole) - ascension) < 1e-9, id);    // ascension droite du pôle
    assert.ok(Math.abs(declinaison(pole) - hauteur) < 1e-9, id);          // déclinaison du pôle
  }
});

test('Mercure fait un tour en 58,65 jours, Mars en 24 h 37 min, Cérès en 9 h 4 min', () => {   // périodes sidérales connues
  const periode = (id: string) => 360 / rotations[id].w[1];               // jours par tour
  assert.ok(Math.abs(periode('mercure') - 58.646) < 0.001);              // résonance 3:2 avec son année
  assert.ok(Math.abs(periode('mars') * 24 * 60 - (24 * 60 + 37.4)) < 0.1);   // jour sidéral martien
  assert.ok(Math.abs(periode('ceres') * 24 * 60 - (9 * 60 + 4.5)) < 0.1);    // 9,074 h
});

test('Vénus tourne à rebours, un tour en 243,02 jours', () => {   // UAI 2015 : pôle nord du côté nord de l'écliptique, méridien qui recule
  const periode = 360 / rotations.venus.w[1];                             // jours par tour, négatif à rebours
  assert.ok(periode < 0);                                                 // rotation rétrograde
  assert.ok(Math.abs(-periode - 243.0185) < 0.001);                       // jour sidéral de Vénus
});

test('à J2000, les termes périodiques placent le pôle de la Lune à 266,857° d’ascension droite et 65,641° de déclinaison', () => {   // UAI 2015, valeur connue
  const { pole } = rotation(rotations.lune, instantDu(2_451_545));        // 1er janvier 2000 à 12 h TT
  assert.ok(Math.abs(ascensionDroite(pole) - 266.857) < 0.001, `${ascensionDroite(pole)}`);   // 269,9949 − 3,13 par les termes
  assert.ok(Math.abs(declinaison(pole) - 65.641) < 0.001, `${declinaison(pole)}`);   // 66,5392 − 0,90
  assert.equal(rotation(rotations.lune, 0).vitesse, 13.176_358_15);       // un tour par mois sidéral
});
