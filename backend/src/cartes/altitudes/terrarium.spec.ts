import assert from 'node:assert/strict';                                 // assertions strictes de Node
import { test } from 'node:test';                                        // lanceur de tests de Node
import { crc32, inflateSync } from 'node:zlib';                         // relecture du PNG écrit
import { pixel } from '../../../test/png';                               // lecture d'un pixel d'un PNG
import { ecrirePng } from './png';                                       // écriture testée
import { adresseExport, cadre, terrarium, tuileValide } from './terrarium';   // fonctions testées

test('la grille géographique : deux tuiles au premier niveau, puis 2^(z+1) × 2^z', () => {   // grille de NASA Trek
  assert.deepEqual(cadre(0, 0, 0), [-180, -90, 0, 90]);                  // hémisphère ouest
  assert.deepEqual(cadre(0, 1, 0), [0, -90, 180, 90]);                   // hémisphère est
  assert.deepEqual(cadre(2, 3, 1), [-45, 0, 0, 45]);                     // tuiles de 45°
  assert.ok(tuileValide(3, 15, 7, 0, 8) && tuileValide(0, 1, 0, 0, 8));  // dernières colonne et rangée
  assert.ok(!tuileValide(0, 2, 0, 0, 8) && !tuileValide(3, 16, 7, 0, 8) && !tuileValide(3, 0, 8, 0, 8));   // hors de la grille
  assert.ok(!tuileValide(9, 0, 0, 0, 8) && !tuileValide(-1, 0, 0, 0, 8) && !tuileValide(1.5, 0, 0, 0, 8));   // au-delà du dernier niveau, ou mal écrit
  assert.ok(!tuileValide(2, 0, 0, 3, 8) && tuileValide(3, 0, 0, 3, 8));  // avant le premier niveau servi, aucune tuile
});

test('la demande à l’ImageServer : le cadre de la tuile, 256 × 256 flottants en TIFF sans compression, la référence si elle est donnée', () => {   // exportImage
  const lune = new URL(adresseExport('https://trek.nasa.gov/moon/x/ImageServer', null, 2, 3, 1));   // sans référence
  assert.equal(lune.pathname, '/moon/x/ImageServer/exportImage');       // route d'export
  assert.deepEqual(Object.fromEntries(lune.searchParams), { bbox: '-45,0,0,45', size: '256,256', format: 'tiff', pixelType: 'F32', compression: 'None', interpolation: 'RSP_BilinearInterpolation', f: 'image' });   // paramètres
  const mercure = new URL(adresseExport('https://trek.nasa.gov/mercury/x/ImageServer', '19900', 0, 0, 0));   // avec référence
  assert.deepEqual([mercure.searchParams.get('bboxSR'), mercure.searchParams.get('imageSR')], ['19900', '19900']);   // écrite deux fois
});

test('Terrarium au mètre : rouge × 256 + vert − 32 768, bleu nul ; hors des bornes de l’astre, zéro', () => {   // lecture du globe
  const rvb = terrarium({ largeur: 6, hauteur: 1, valeurs: Float32Array.from([-9100, 0, 10_786.6, Number.NaN, 30_000, 0.4]) }, 12_000);   // six altitudes
  const lues = Array.from({ length: 6 }, (_, i) => rvb[3 * i] * 256 + rvb[3 * i + 1] + rvb[3 * i + 2] / 256 - 32_768);   // relues comme le globe
  assert.deepEqual(lues, [-9100, 0, 10_787, 0, 0, 0]);                   // au mètre ; sans donnée ou hors bornes : zéro
  assert.ok(rvb.every((_, i) => i % 3 !== 2 || rvb[i] === 0));           // bleu toujours nul
});

test('le PNG écrit est valide : signature, en-tête RVB 8 bits, sommes de contrôle, pixels relus', () => {   // écriture sans dépendance
  const rvb = Uint8Array.from([10, 20, 30, 250, 5, 0, 7, 8, 9, 0, 0, 0, 255, 255, 255, 1, 2, 3]);   // 3 × 2 pixels
  const png = ecrirePng(rvb, 3, 2);                                      // fichier écrit
  assert.deepEqual([...png.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);   // signature
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20), png[24], png[25]], [3, 2, 8, 2]);   // largeur, hauteur, 8 bits, RVB
  assert.equal(png.readUInt32BE(8 + 8 + 13), crc32(png.subarray(12, 12 + 4 + 13)));   // somme de contrôle de l'en-tête
  for (let y = 0; y < 2; y++) for (let x = 0; x < 3; x++) assert.deepEqual(pixel(png, x, y), [...rvb.subarray((y * 3 + x) * 3, (y * 3 + x) * 3 + 3)], `${x}, ${y}`);   // chaque pixel relu
  assert.equal(inflateSync(png.subarray(41, 41 + png.readUInt32BE(33))).length, 2 * (1 + 9));   // deux lignes filtrées de 9 octets
});
