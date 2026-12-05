import assert from 'node:assert/strict';                                  // assertions strictes de Node
import { test } from 'node:test';                                         // lanceur de tests de Node
import { astreDeLAdresse } from './adresse.ts';                           // fonction testée

/** Identifiants d'essai, dans l'ordre du listing. */
const IDS = ['soleil', 'mercure', 'terre', 'lune', 'mars', 'ceres'];

test('l’adresse d’un astre le cadre à l’ouverture ; l’accueil, une fenêtre ou une adresse inconnue cadrent la Terre', () => {   // 4.1, ENF-63, EF-108
  assert.equal(astreDeLAdresse('/mars', IDS), 'mars');                    // l'adresse du sitemap
  assert.equal(astreDeLAdresse('/Ceres/', IDS), 'ceres');                 // casse et barre finale sans effet
  assert.equal(astreDeLAdresse('/', IDS), 'terre');                       // l'accueil
  assert.equal(astreDeLAdresse('/galerie', IDS), 'terre');                // une fenêtre
  assert.equal(astreDeLAdresse('/pluton', IDS), 'terre');                 // un astre absent du listing
  assert.equal(astreDeLAdresse('/mars/phobos', IDS), 'terre');            // une adresse inconnue
});
