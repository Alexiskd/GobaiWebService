import assert from 'node:assert/strict';                                  // assertions strictes de Node
import { test } from 'node:test';                                         // lanceur de tests de Node
import { publierLaVue, SANS_CALQUE, SANS_COUCHE, sAbonnerALaVue, vueEnCours } from './vue.ts';   // état testé

test('la vue ne prévient que lorsqu’elle change', () => {   // l'interface ne se redessine pas pour rien
  const noms = { fr: 'Terre', en: 'Earth' };                              // astre de référence
  let alertes = 0;                                                        // changements reçus
  const desabonner = sAbonnerALaVue(() => (alertes += 1));                // abonné comme la fenêtre Informations
  publierLaVue({ noms, distance: 31_449, couches: SANS_COUCHE, calques: SANS_CALQUE });         // première vue
  publierLaVue({ noms, distance: 31_449, couches: SANS_COUCHE, calques: SANS_CALQUE });         // même vue
  publierLaVue({ noms, distance: 31_450, couches: SANS_COUCHE, calques: SANS_CALQUE });         // un kilomètre de plus
  desabonner();                                                           // plus d'alerte
  publierLaVue({ noms, distance: 40_000, couches: SANS_COUCHE, calques: SANS_CALQUE });         // après le désabonnement
  assert.equal(alertes, 2);                                               // deux changements reçus
  assert.equal(vueEnCours().distance, 40_000);                            // la vue suit pourtant
});
