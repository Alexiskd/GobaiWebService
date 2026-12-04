import assert from 'node:assert/strict';                         // assertions strictes de Node
import { test } from 'node:test';                                // lanceur de tests de Node
import { en } from './en.ts';                                    // textes anglais
import { fr } from './fr.ts';                                    // textes français
import { choisirLangue, ecrireInstant } from './langues.ts';     // choix de la langue et écriture de la date

test('la langue suit le navigateur ; l’anglais sert pour toute autre langue', () => {   // ENF-31
  assert.equal(choisirLangue(['fr-FR', 'en']), 'fr');            // français préféré
  assert.equal(choisirLangue(['FR']), 'fr');                     // la casse ne compte pas
  assert.equal(choisirLangue(['en-GB']), 'en');                  // anglais préféré
  assert.equal(choisirLangue(['de-DE', 'fr']), 'fr');            // première langue traduite de la liste
  assert.equal(choisirLangue(['de', 'es']), 'en');               // aucune langue traduite : anglais
  assert.equal(choisirLangue([]), 'en');                         // navigateur sans préférence : anglais
});

test('chaque langue porte les mêmes textes, tous remplis', () => {   // aucune traduction oubliée
  assert.deepEqual(Object.keys(en), Object.keys(fr));            // mêmes clés, dans le même ordre
  for (const texte of [...Object.values(fr), ...Object.values(en)]) {   // chaque texte de chaque langue
    assert.ok(texte.trim().length > 0);                          // jamais vide
  }
});

test('la date du bandeau s’écrit comme dans la charte', () => {   // charte p. 4
  assert.equal(ecrireInstant(new Date(2026, 11, 4, 11, 20, 0), 'fr'), '4 déc. 2026 · 11:20:00');   // l'exemple de la charte
  assert.equal(ecrireInstant(new Date(2026, 11, 4, 0, 5, 9), 'en'), 'Dec 4, 2026 · 00:05:09');     // en anglais, minuit s'écrit 00 et non 24
});
