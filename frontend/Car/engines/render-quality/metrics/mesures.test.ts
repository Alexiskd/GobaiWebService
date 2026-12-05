import assert from 'node:assert/strict';                                  // assertions strictes de Node
import { test } from 'node:test';                                         // lanceur de tests de Node
import { Mesures } from './mesures.ts';                                   // classe testée

/** Images dessinées toutes les « pas » millisecondes pendant la durée donnée ; rend les charges des fenêtres fermées. */
function dessiner(mesures: Mesures, pas: number, duree: number, vise: number, depart = 0): number[] {
  const charges: number[] = [];                                           // charges rendues
  for (let instant = depart; instant <= depart + duree; instant += pas) {   // une image par pas
    const charge = mesures.image(instant, vise);                          // image notée
    if (charge !== null) charges.push(charge);                            // fenêtre fermée
  }
  return charges;                                                         // une charge toutes les deux secondes
}

test('des images à l’heure donnent une charge de 1, des images en retard davantage', () => {   // 9.7 (Mesures)
  assert.deepEqual(dessiner(new Mesures(), 20, 2000, 20).map((c) => Math.round(c * 100) / 100), [1]);   // 50 images par seconde, 50 visées
  assert.deepEqual(dessiner(new Mesures(), 40, 2000, 20).map((c) => Math.round(c * 100) / 100), [2]);   // deux fois trop lentes
});

test('le temps GPU compte quand il dépasse la cadence', () => {   // ENF-04 : temps GPU réel
  const mesures = new Mesures();                                          // nouvelle mesure
  for (let k = 0; k < 10; k += 1) mesures.tempsGpu(30, 20);               // le GPU prend une fois et demie le temps visé
  assert.deepEqual(dessiner(mesures, 20, 2000, 20), [1.5]);               // la charge vient du GPU
});

test('une pause de l’onglet n’est pas comptée comme une image lente', () => {   // onglet caché, puis revenu
  const mesures = new Mesures();                                          // nouvelle mesure
  dessiner(mesures, 20, 1000, 20);                                        // une seconde d'images
  assert.deepEqual(dessiner(mesures, 20, 1100, 20, 60_000).map((c) => Math.round(c * 100) / 100), [1]);   // une minute plus tard : la pause est ignorée
});
