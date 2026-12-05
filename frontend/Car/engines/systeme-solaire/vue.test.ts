import assert from 'node:assert/strict';                                  // assertions strictes de Node
import { test } from 'node:test';                                         // lanceur de tests de Node
import type { Astre } from '@contrat/astres';                            // astre servi
import { publierLaVue, sAbonnerALaVue, vueEnCours } from './vue.ts';     // état testé

test('la vue ne prévient que lorsqu’elle change', () => {   // l'interface ne se redessine pas pour rien
  const noms = { fr: 'Terre', en: 'Earth' };                              // astre de référence
  let alertes = 0;                                                        // changements reçus
  const desabonner = sAbonnerALaVue(() => (alertes += 1));                // abonné comme la fenêtre Informations
  publierLaVue({ noms, distance: 31_449, globe: null });                  // première vue
  publierLaVue({ noms, distance: 31_449, globe: null });                  // même vue
  publierLaVue({ noms, distance: 31_450, globe: null });                  // un kilomètre de plus
  desabonner();                                                           // plus d'alerte
  publierLaVue({ noms, distance: 40_000, globe: null });                  // après le désabonnement
  assert.equal(alertes, 2);                                               // deux changements reçus
  assert.equal(vueEnCours().distance, 40_000);                            // la vue suit pourtant
});

test('le globe dessiné fait partie de la vue : son arrivée prévient l’interface, qui lit ses données', () => {   // EF-303, EF-307 : Données les cite, Informations nomme le relief
  const noms = { fr: 'Terre', en: 'Earth' };                              // astre de référence
  const terre: Astre = { id: 'terre', parent: 'soleil', noms, famille: 'planete-solide', rayons: [6378, 6378, 6357], sens: 'direct', gm: null, perivolume: null, trajet: null, rotation: null, couches: [], calques: [], relief: null, ombre: null, continents: null, atmosphere: null, modele: null };   // astre servi
  publierLaVue({ noms, distance: 6_500, globe: null });                   // globe pas encore dessiné
  let alertes = 0;                                                        // changements reçus
  const desabonner = sAbonnerALaVue(() => (alertes += 1));                // abonné comme la fenêtre Données
  publierLaVue({ noms, distance: 6_500, globe: terre });                  // le globe de la Terre est dessiné
  publierLaVue({ noms, distance: 6_500, globe: terre });                  // même vue
  desabonner();                                                           // plus d'alerte
  assert.equal(alertes, 1);                                               // un seul changement
  assert.equal(vueEnCours().globe, terre);                                // l'astre du globe est lu par l'interface
});
