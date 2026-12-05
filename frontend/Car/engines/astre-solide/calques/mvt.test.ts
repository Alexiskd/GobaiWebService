import assert from 'node:assert/strict';                                    // assertions strictes de Node
import { test } from 'node:test';                                           // lanceur de tests de Node
import { lignes, lireTuile } from './mvt.ts';                               // lecture testée

/** Entier de longueur variable, en octets. */
function varint(valeur: number): number[] {
  const octets: number[] = [];                                              // octets écrits
  while (valeur >= 0x80) { octets.push((valeur % 128) | 0x80); valeur = Math.floor(valeur / 128); }   // sept bits, et la suite annoncée
  octets.push(valeur);                                                      // derniers bits
  return octets;                                                            // entier codé
}

/** Champ d'un message : sa clé, puis sa valeur (entier, ou bloc précédé de sa longueur). */
function champ(numero: number, valeur: number | number[]): number[] {
  if (typeof valeur === 'number') return [...varint(numero << 3), ...varint(valeur)];   // entier
  return [...varint((numero << 3) | 2), ...varint(valeur.length), ...valeur];          // bloc
}

/** Chaîne en UTF-8. */
const utf8 = (texte: string) => [...new TextEncoder().encode(texte)];

/** Entier en zigzag : les petits nombres négatifs restent courts. */
const zigzag = (n: number) => (n << 1) ^ (n >> 31);

/** Entiers tassés dans un bloc. */
const tasses = (entiers: number[]) => entiers.flatMap(varint);

/** Tuile d'essai : un calque de routes à deux objets, un calque de bâtiments, un calque de noms. */
function tuile(): Uint8Array {
  const route = [   // une route : MoveTo (10, 20), puis LineTo (+5, 0), (0, -3)
    ...champ(2, tasses([0, 0, 1, 1])),                                      // étiquettes : class = motorway, brunnel = tunnel
    ...champ(4, tasses([(1 << 3) | 1, zigzag(10), zigzag(20), (2 << 3) | 2, zigzag(5), zigzag(0), zigzag(0), zigzag(-3)])),   // géométrie
  ];
  const anneau = [   // un anneau refermé : MoveTo (0, 0), LineTo (4, 0), (0, 4), ClosePath
    ...champ(2, tasses([0, 2])),                                            // étiquettes : class = minor
    ...champ(4, tasses([(1 << 3) | 1, 0, 0, (2 << 3) | 2, zigzag(4), 0, 0, zigzag(4), (1 << 3) | 7])),   // géométrie
  ];
  const routes = [   // calque des routes
    ...champ(15, 2),                                                        // version
    ...champ(1, utf8('transportation')),                                    // nom, après la version : il est cherché où qu'il soit
    ...champ(2, route), ...champ(2, anneau),                                // deux objets
    ...champ(3, utf8('class')), ...champ(3, utf8('brunnel')),               // noms des propriétés
    ...champ(4, champ(1, utf8('motorway'))), ...champ(4, champ(1, utf8('tunnel'))), ...champ(4, champ(1, utf8('minor'))),   // valeurs
    ...champ(5, 4096),                                                      // étendue
  ];
  const batiments = [...champ(1, utf8('building')), ...champ(2, champ(4, tasses([(1 << 3) | 1, 2, 2])))];   // calque non demandé
  const noms = [   // calque des noms : un objet aux valeurs de chaque type
    ...champ(1, utf8('transportation_name')),                               // nom
    ...champ(2, champ(2, tasses([0, 0, 1, 1, 2, 2, 3, 3]))),                // un objet, quatre propriétés
    ...champ(3, utf8('name')), ...champ(3, utf8('rang')), ...champ(3, utf8('negatif')), ...champ(3, utf8('pont')),   // noms des propriétés
    ...champ(4, champ(1, utf8('Rue de Rivoli'))),                           // chaîne
    ...champ(4, champ(5, 300)),                                             // entier positif
    ...champ(4, champ(6, zigzag(-7))),                                      // entier signé
    ...champ(4, champ(7, 1)),                                               // booléen
    ...champ(5, 512),                                                       // étendue
  ];
  return new Uint8Array([...champ(3, routes), ...champ(3, batiments), ...champ(3, noms)]);   // la tuile, trois calques
}

test('seuls les calques demandés sont lus ; leurs objets gardent propriétés, lignes et cadre', () => {   // EF-306
  const calques = lireTuile(tuile(), new Set(['transportation', 'transportation_name']));   // routes et noms
  assert.deepEqual([...calques.keys()], ['transportation', 'transportation_name']);   // les bâtiments sont sautés
  const routes = calques.get('transportation')!;                            // calque des routes
  assert.equal(routes.etendue, 4096);                                       // étendue lue
  assert.deepEqual(routes.objets[0].proprietes, { class: 'motorway', brunnel: 'tunnel' });   // propriétés partagées
  assert.deepEqual(routes.objets[0].lignes, [[10, 20, 15, 20, 15, 17]]);    // écarts cumulés
  assert.deepEqual(routes.objets[0].cadre, [10, 17, 15, 20]);               // cadre de la ligne
  assert.deepEqual(routes.objets[1].lignes, [[0, 0, 4, 0, 4, 4, 0, 0]]);    // anneau refermé sur son premier point
  assert.deepEqual(calques.get('transportation_name')!.objets[0].proprietes, { name: 'Rue de Rivoli', rang: 300, negatif: -7, pont: true });   // chaque type de valeur
  assert.equal(calques.get('transportation_name')!.etendue, 512);           // étendue propre au calque
});

test('une géométrie à plusieurs MoveTo donne plusieurs lignes ; un point isolé n’en fait pas une', () => {   // lecture des commandes
  const commandes = [(1 << 3) | 1, zigzag(1), zigzag(1), (1 << 3) | 2, zigzag(2), 0, (1 << 3) | 1, zigzag(5), zigzag(5), (1 << 3) | 1, zigzag(1), 0, (1 << 3) | 2, 0, zigzag(1)];   // ligne, point isolé, ligne
  assert.deepEqual(lignes(commandes), [[1, 1, 3, 1], [9, 6, 9, 7]]);        // deux lignes ; le point (8, 6) seul est tombé
});
