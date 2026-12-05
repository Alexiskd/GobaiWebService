import assert from 'node:assert/strict';                                  // assertions strictes de Node
import { test } from 'node:test';                                         // lanceur de tests de Node
import type { Relief } from '@contrat/cartes';                          // relief servi
import { publierLaVue, SANS_CALQUE, SANS_COUCHE, sAbonnerALaVue, vueEnCours } from './vue.ts';   // état testé

test('la vue ne prévient que lorsqu’elle change', () => {   // l'interface ne se redessine pas pour rien
  const noms = { fr: 'Terre', en: 'Earth' };                              // astre de référence
  let alertes = 0;                                                        // changements reçus
  const desabonner = sAbonnerALaVue(() => (alertes += 1));                // abonné comme la fenêtre Informations
  publierLaVue({ noms, distance: 31_449, couches: SANS_COUCHE, calques: SANS_CALQUE, relief: null });         // première vue
  publierLaVue({ noms, distance: 31_449, couches: SANS_COUCHE, calques: SANS_CALQUE, relief: null });         // même vue
  publierLaVue({ noms, distance: 31_450, couches: SANS_COUCHE, calques: SANS_CALQUE, relief: null });         // un kilomètre de plus
  desabonner();                                                           // plus d'alerte
  publierLaVue({ noms, distance: 40_000, couches: SANS_COUCHE, calques: SANS_CALQUE, relief: null });         // après le désabonnement
  assert.equal(alertes, 2);                                               // deux changements reçus
  assert.equal(vueEnCours().distance, 40_000);                            // la vue suit pourtant
});

test('le relief du globe dessiné fait partie de la vue : son arrivée prévient l’interface', () => {   // EF-307 : Données le cite, Informations le nomme
  const noms = { fr: 'Terre', en: 'Earth' };                              // astre de référence
  const relief: Relief = { nom: 'Terrain Tiles', tuiles: '', encodage: 'terrarium', niveaux: [7, 15], apparition: [150_000, 50_000], plancher: 0, credit: 'USGS', lien: '' };   // relief servi
  publierLaVue({ noms, distance: 6_500, couches: SANS_COUCHE, calques: SANS_CALQUE, relief: null });   // globe pas encore dessiné
  let alertes = 0;                                                        // changements reçus
  const desabonner = sAbonnerALaVue(() => (alertes += 1));                // abonné comme la fenêtre Données
  publierLaVue({ noms, distance: 6_500, couches: SANS_COUCHE, calques: SANS_CALQUE, relief });   // le globe et son relief sont dessinés
  publierLaVue({ noms, distance: 6_500, couches: SANS_COUCHE, calques: SANS_CALQUE, relief });   // même vue
  desabonner();                                                           // plus d'alerte
  assert.equal(alertes, 1);                                               // un seul changement
  assert.equal(vueEnCours().relief, relief);                              // le relief est lu par l'interface
});
