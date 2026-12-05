import assert from 'node:assert/strict';                                 // assertions strictes de Node
import { test } from 'node:test';                                        // lanceur de tests de Node
import { tiffDEssai } from '../../../test/tiff';                         // TIFF de flottants d'essai
import { lireTiff } from './tiff';                                       // fonction testée

test('un TIFF en tuiles, petit-boutiste, se lit pixel pour pixel, les débords du bord écartés', () => {   // réponse d'exportImage
  const lu = lireTiff(tiffDEssai(5, 3, (x, y) => 100 * y + x + 0.5, { tuile: 2 }));   // 3 × 2 tuiles de 2 × 2
  assert.deepEqual([lu.largeur, lu.hauteur], [5, 3]);                   // dimensions
  assert.deepEqual([...lu.valeurs], [0.5, 1.5, 2.5, 3.5, 4.5, 100.5, 101.5, 102.5, 103.5, 104.5, 200.5, 201.5, 202.5, 203.5, 204.5]);   // ligne après ligne
});

test('un TIFF en bandes, gros-boutiste, se lit de même', () => {   // l'autre disposition et l'autre ordre d'octets
  const lu = lireTiff(tiffDEssai(3, 2, (x, y) => -9100 + 10 * y + x, { petit: false }));   // deux bandes d'une ligne
  assert.deepEqual([...lu.valeurs], [-9100, -9099, -9098, -9090, -9089, -9088]);   // altitudes lues
});

test('tout autre fichier est refusé', () => {   // la source a répondu autre chose qu'une image
  assert.throws(() => lireTiff(new TextEncoder().encode('{"error":{"code":500}}')), /en-tête/);   // une erreur JSON d'ArcGIS
  const entiers = tiffDEssai(2, 2, () => 1);                             // TIFF valide…
  new DataView(entiers.buffer).setUint16(8 + 2 + 12 * 5 + 8, 1, true);   // …dont le format devient entier
  assert.throws(() => lireTiff(entiers), /flottants/);                   // refusé
});
