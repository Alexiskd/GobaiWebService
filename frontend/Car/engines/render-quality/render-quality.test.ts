import assert from 'node:assert/strict';                                  // assertions strictes de Node
import { test } from 'node:test';                                         // lanceur de tests de Node
import { RenderQuality } from './render-quality.service.ts';              // service testé

/** Instants des images dessinées par une boucle d'affichage à la fréquence donnée (Hz), pendant la durée donnée. */
function dessinees(qualite: RenderQuality, frequence: number, duree: number, enMouvement: boolean): number {
  let images = 0;                                                         // images retenues
  for (let k = 0; k < (frequence * duree) / 1000; k += 1) {   // chaque image proposée par le navigateur
    if (qualite.aDessiner((k * 1000) / frequence, enMouvement)) images += 1;   // retenue par la cadence
  }
  return images;                                                          // images dessinées
}

test('ordinateur : 60 images par seconde, même sur un écran à 144 Hz', () => {   // ENF-01
  assert.equal(dessinees(new RenderQuality({ tactile: false, coeurs: 8 }), 60, 1000, false), 60);    // écran à 60 Hz : toutes
  assert.ok(Math.abs(dessinees(new RenderQuality({ tactile: false, coeurs: 8 }), 144, 1000, false) - 60) <= 1);   // écran à 144 Hz : 60
});

test('téléphone : 30 images par seconde en mouvement, 20 au repos', () => {   // ENF-02, 9.7 (Repos)
  assert.equal(dessinees(new RenderQuality({ tactile: true, coeurs: 6 }), 60, 1000, true), 30);     // en mouvement
  assert.equal(dessinees(new RenderQuality({ tactile: true, coeurs: 6 }), 60, 1000, false), 20);    // au repos
});

test('la résolution suit l’écran, bornée par le profil puis par le palier thermique', () => {   // 9.7 (Budgets, Palier)
  const qualite = new RenderQuality({ tactile: true, coeurs: 6 });        // téléphone de haute gamme
  assert.equal(qualite.resolution(3), 2);                                 // écran ×3, profil haut : ×2
  let alertes = 0;                                                        // budgets changés
  qualite.sAbonner(() => (alertes += 1));                                 // la scène serait prévenue
  for (let instant = 0; instant <= 6200; instant += 100) qualite.dessinee(instant, true);   // images trois fois trop lentes, six secondes durant
  assert.equal(alertes, 1);                                               // un palier de plus
  assert.equal(qualite.resolution(3), 1.6);                               // 80 % de la résolution
  assert.equal(qualite.tuiles, 2.5);                                      // tuiles moins fines : 2 px d'erreur deviennent 2,5
  assert.equal(qualite.dessin, 6.4);                                      // 80 % du temps de dessin des tuiles
  assert.equal(qualite.atmosphere, 10);                                   // 80 % des 12 pas des atmosphères, arrondis
});

test('un téléphone de bas de gamme part sans lissage, à un pixel par pixel', () => {   // ENF-11
  const qualite = new RenderQuality({ tactile: true, coeurs: 8, memoire: 2 });   // 2 Go de mémoire
  assert.equal(qualite.lissage, false);                                   // pas de lissage
  assert.equal(qualite.resolution(2.75), 1);                              // un pixel par pixel CSS
});
