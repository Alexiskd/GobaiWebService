import assert from 'node:assert/strict';                                  // assertions strictes de Node
import { test } from 'node:test';                                         // lanceur de tests de Node
import { cadreDeTuile, classer, contient, etendue, pixelsParKm, preparer, tracer } from './emprise.ts';   // géométrie testée

/** Emprise d'essai : un carré de 10° de côté, de 0 à 10° est et de 40 à 50° nord, percé d'un trou carré de 4° en son centre. */
const CARRE = preparer([[[[0, 40], [10, 40], [10, 50], [0, 50], [0, 40]], [[3, 43], [7, 43], [7, 47], [3, 47], [3, 43]]]]);

test('le cadre d’une tuile suit la projection Web Mercator', () => {   // grille des tuiles
  const monde = cadreDeTuile(0, 0, 0);                                    // la tuile du niveau 0
  assert.deepEqual([monde.ouest, monde.est], [-180, 180]);                // tout le tour de la Terre
  assert.ok(Math.abs(monde.nord - 85.0511) < 1e-4 && Math.abs(monde.sud + 85.0511) < 1e-4);   // limites de la projection
  const tuile = cadreDeTuile(129, 88, 8);                                 // une tuile du niveau 8, en Europe
  assert.ok(Math.abs(tuile.ouest - 1.40625) < 1e-9 && Math.abs(tuile.est - 2.8125) < 1e-9);   // 1,406 25° de large
  assert.ok(Math.abs(tuile.nord - 48.92) < 0.01 && Math.abs(tuile.sud - 47.99) < 0.01, JSON.stringify(tuile));   // une ligne de tuiles
});

test('un point dans le trou est dehors, un point du carré dedans', () => {   // règle pair-impair
  assert.equal(contient(CARRE, 1, 41), true);                             // coin du carré
  assert.equal(contient(CARRE, 5, 48), true);                             // entre le trou et le bord nord
  assert.equal(contient(CARRE, 5, 45), false);                            // dans le trou
  assert.equal(contient(CARRE, 11, 45), false);                           // à l'est du carré
  assert.equal(contient(CARRE, -1, 45), false);                           // à l'ouest du carré
});

test('une tuile est dedans, au bord ou dehors selon le contour et les marges', () => {   // EF-301 : chaque source à sa place
  assert.equal(classer(CARRE, 129, 88, 8, [10, 10]), 'dedans');          // à une centaine de km de tout bord
  assert.equal(classer(CARRE, 128, 88, 8, [10, 10]), 'bord');            // posée sur le bord ouest
  assert.equal(classer(CARRE, 113, 88, 8, [10, 10]), 'dehors');          // à 20° à l'ouest
  assert.equal(classer(CARRE, 131, 92, 8, [10, 50]), 'dehors');          // au milieu du trou, à plus de 50 km de ses bords
});

test('la marge intérieure protège les tuiles pleines, la marge extérieure prolonge le bord', () => {   // jamais de tuile vide demandée
  assert.equal(classer(CARRE, 129, 88, 8, [50, 10]), 'dedans');          // le bord ouest est à 103 km
  assert.equal(classer(CARRE, 129, 88, 8, [150, 10]), 'bord');           // à moins de 150 km : tuile du bord
  assert.equal(classer(CARRE, 126, 88, 8, [10, 50]), 'dehors');          // à 104 km à l'ouest du carré
  assert.equal(classer(CARRE, 126, 88, 8, [10, 150]), 'bord');           // dans la marge extérieure
});

test('le contour se trace en pixels de la tuile, et seulement près d’elle', () => {   // découpage du bord
  const appels: string[] = [];                                            // ordres de dessin reçus
  const chemin = {   // contexte de dessin d'essai
    moveTo: (x: number, y: number) => appels.push(`M${x.toFixed(2)},${y.toFixed(2)}`),   // début d'anneau
    lineTo: (x: number, y: number) => appels.push(`L${x.toFixed(2)},${y.toFixed(2)}`),   // côté
    closePath: () => appels.push('Z'),                                    // anneau refermé
  };
  tracer(CARRE, 0, 0, 0, 256, 0, chemin);                                 // le monde entier en une tuile
  assert.equal(appels.filter((appel) => appel.startsWith('M')).length, 2);   // le contour et le trou
  assert.equal(appels.filter((appel) => appel === 'Z').length, 2);        // deux anneaux refermés
  assert.equal(appels[0], 'M128.00,96.92');                               // 0° est, 40° nord
  appels.length = 0;                                                      // nouvel essai
  tracer(CARRE, 113, 88, 8, 256, 10, chemin);                             // tuile à 20° du carré
  assert.deepEqual(appels, []);                                           // rien à tracer
});

test('l’étendue d’une emprise et l’échelle d’une tuile', () => {   // cadre du fournisseur et largeur du trait
  const cadre = etendue(CARRE, 111.32);                                   // un degré de latitude de marge
  assert.ok(Math.abs(cadre.sud - 39) < 1e-9 && Math.abs(cadre.nord - 51) < 1e-9);   // un degré au nord et au sud
  assert.ok(Math.abs(cadre.ouest + 1.5557) < 1e-3, String(cadre.ouest));   // un degré de longitude est plus court à 50° nord
  assert.ok(Math.abs(pixelsParKm(0, 0, 256) - 256 / 40_075.016_686) < 1e-12);   // au niveau 0, centré sur l'équateur
});
