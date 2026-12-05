import assert from 'node:assert/strict';                                  // assertions strictes de Node
import { test } from 'node:test';                                         // lanceur de tests de Node
import { LARGEUR, LECTURES, nomDuFichier, rangeesLues, reglerCouleurs } from './monde.ts';   // carte du monde téléchargée

test('la carte du monde fait 4 096 × 2 048 pixels ; chaque rangée lit la rangée Web Mercator de sa latitude, sauf aux pôles', () => {   // EF-207
  assert.equal(LARGEUR, 4096);                                            // seize tuiles de 256 pixels
  const rangees = rangeesLues('web-mercator', LARGEUR / 2, LARGEUR);      // une rangée Mercator par rangée de la carte
  assert.equal(rangees.length, 2048);                                     // carte deux fois plus large que haute
  const polaires = rangees.findIndex((rangee) => rangee >= 0);            // rangées au-delà de 85,05° nord
  assert.ok(polaires > 50 && polaires < 60, String(polaires));            // une petite calotte, sans donnée
  assert.ok(rangees[polaires] < 12, String(rangees[polaires]));          // la première rangée lue, dans le premier pas de Web Mercator, très étiré près du pôle
  assert.equal(rangees[polaires] + rangees[2047 - polaires], 4095);       // la même au sud, par symétrie
  assert.ok(rangees.slice(0, polaires).every((rangee) => rangee === -1) && rangees.slice(2048 - polaires).every((rangee) => rangee === -1));   // calottes transparentes, aux deux pôles
  assert.deepEqual([rangees[1023], rangees[1024]], [2047, 2048]);         // à l'équateur, les deux rangées du milieu
  assert.ok(rangees.slice(polaires, 2048 - polaires).every((rangee, j, suite) => j === 0 || rangee >= suite[j - 1]));   // du nord au sud, sans retour en arrière
  assert.equal(rangees[1074] - rangees[974], 100);                       // à l'équateur, les deux projections ont la même échelle
  assert.ok(Math.abs(rangees[1756] - rangees[1656] - 200) < 10);         // à 60° sud, Web Mercator s'étire deux fois : une rangée sur deux est sautée
});

test('en grille géographique, la carte lit seize tuiles sur huit au niveau 3, rangée pour rangée, pôles compris', () => {   // EF-207, EF-401
  const { niveau, rangees: nombre } = LECTURES.geographique;              // lecture de NASA Trek
  assert.deepEqual([2 ** (niveau + 1) * 256, 2 ** niveau * 256], [LARGEUR, LARGEUR / 2]);   // deux tuiles au premier niveau : la taille de la carte au niveau 3
  assert.equal(nombre, 2 ** niveau);                                      // toutes les rangées de ce niveau
  const rangees = rangeesLues('geographique', LARGEUR / 2, nombre * 256);  // une rangée lue par rangée de la carte
  assert.ok(rangees.every((rangee, j) => rangee === j));                  // la même rangée : la grille est déjà équirectangulaire
  assert.deepEqual([LECTURES['web-mercator'].niveau, LECTURES['web-mercator'].rangees * 256], [4, LARGEUR]);   // en Web Mercator, seize tuiles carrées sur seize
});

test('les couleurs de la carte sont réglées comme CesiumJS règle la couche : gamma, luminosité, contraste, saturation', () => {   // EF-304
  const pixel = (): Uint8ClampedArray => new Uint8ClampedArray([200, 100, 50, 128]);   // un pixel à demi transparent
  const neutre = pixel();                                                 // réglage neutre
  reglerCouleurs(neutre, { gamma: 1, luminosite: 1, contraste: 1, saturation: 1 });   // réglage neutre
  assert.deepEqual([...neutre], [200, 100, 50, 128]);                     // rien ne change
  const gris = pixel();                                                   // saturation nulle
  reglerCouleurs(gris, { gamma: 1, luminosite: 1, contraste: 1, saturation: 0 });   // couleurs retirées
  assert.deepEqual([...gris], [118, 118, 118, 128]);                      // la clarté seule, avec les poids de CesiumJS ; l'opacité reste
  const fonce = pixel();                                                  // gamma plus petit que 1
  reglerCouleurs(fonce, { gamma: 0.5, luminosite: 1, contraste: 1, saturation: 1 });   // gamma de 0,5
  assert.deepEqual([...fonce], [157, 39, 10, 128]);                       // chaque valeur au carré : les tons moyens foncent
  const terne = pixel();                                                  // contraste réduit de moitié, luminosité doublée
  reglerCouleurs(terne, { gamma: 1, luminosite: 2, contraste: 0.5, saturation: 1 });   // luminosité doublée, contraste de moitié
  assert.deepEqual([...terne], [255, 164, 114, 128]);                     // doublée, puis rapprochée du gris moyen ; bornée à 255
});

test('le fichier porte le nom de l’astre et de la couche, sans accent ni espace', () => {   // EF-207
  assert.equal(nomDuFichier('Terre', 'Imagerie'), 'terre-imagerie.png');  // la couche fusionnée de la Terre
  assert.equal(nomDuFichier('Mercure', 'Mosaïque MESSENGER – 2013'), 'mercure-mosaique-messenger-2013.png');   // accents et ponctuation retirés
  assert.equal(nomDuFichier('', '—'), 'carte.png');                       // rien de lisible : un nom par défaut
});
