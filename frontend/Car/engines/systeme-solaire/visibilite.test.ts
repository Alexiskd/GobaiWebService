import assert from 'node:assert/strict';                                  // assertions strictes de Node
import { test } from 'node:test';                                         // lanceur de tests de Node
import type { Astre } from '@contrat/astres';                             // forme du listing
import type { Point } from '../../Computing/astres.ts';                   // point de l'espace
import { affiches, cache, desencombrer, reference } from './visibilite.ts';   // fonctions testées

/** Astre d'essai, réduit à ce que les règles lisent. */
function astre(id: string, parent: string | null, perivolume: number | null): Astre {
  return { id, parent, perivolume, noms: { fr: id, en: id }, famille: 'satellite', rayons: [1, 1, 1], sens: 'direct', gm: null, trajet: null, rotation: null, couches: [], calques: [], relief: null, ombre: null, continents: null, atmosphere: null, modele: null }; // le reste ne sert pas ici
}

/** Le Soleil au centre, la Terre à 150 millions de km, la Lune à 384 400 km de la Terre, Vénus à 108 millions de km. */
const ASTRES = [astre('soleil', null, null), astre('venus', 'soleil', 616_000), astre('terre', 'soleil', 925_000), astre('lune', 'terre', 66_000)];
const PLACES = new Map<string, Point>([['soleil', [0, 0, 0]], ['venus', [-108e6, 0, 0]], ['terre', [150e6, 0, 0]], ['lune', [150e6 + 384_400, 0, 0]]]); // positions, en km

test('l’astre de référence est celui dont l’influence contient la caméra, la plus petite d’abord', () => {   // EF-106
  assert.equal(reference(ASTRES, PLACES, [0, 2e8, 0])?.id, 'soleil');                 // loin de tout : le Soleil
  assert.equal(reference(ASTRES, PLACES, [150e6 + 30_000, 0, 0])?.id, 'terre');        // près de la Terre
  assert.equal(reference(ASTRES, PLACES, [150e6 + 384_400 + 10_000, 0, 0])?.id, 'lune');   // près de la Lune, dans l'influence de la Terre aussi
});

test('au zoom sur un astre, seuls les astres de son périvolume restent affichés', () => {   // EF-206
  const terre = ASTRES[2];                                                // astre de référence
  assert.deepEqual([...affiches(ASTRES, PLACES, terre)].sort(), ['lune', 'terre']);    // le Soleil et Vénus sortent de la scène
  assert.equal(affiches(ASTRES, PLACES, ASTRES[0]).size, 4);              // autour du Soleil, tout reste
});

test('un astre derrière un autre est caché, pas un astre à côté', () => {   // EF-105
  const terre = [{ centre: [0, 0, 0] as Point, rayon: 6_378 }];           // la Terre comme obstacle
  assert.equal(cache([0, 0, 30_000], [0, 0, -384_400], terre), true);     // la Lune juste derrière la Terre
  assert.equal(cache([0, 0, 30_000], [10_000, 0, -384_400], terre), true);   // un peu de biais, toujours derrière
  assert.equal(cache([0, 0, 30_000], [384_400, 0, 0], terre), false);     // la Lune sur le côté
  assert.equal(cache([0, 0, 30_000], [0, 0, 20_000], terre), false);      // la cible devant la Terre
});

test('quand deux repères se chevauchent, seul le plus lourd reste', () => {   // satellites serrés autour de leur planète
  const places = [{ id: 'io', x: 100, y: 100, poids: 5_960 }, { id: 'jupiter', x: 105, y: 102, poids: 1.27e8 }, { id: 'mars', x: 300, y: 100, poids: 42_828 }];   // Io sur Jupiter, Mars à part
  assert.deepEqual([...desencombrer(places, 14)].sort(), ['jupiter', 'mars']);   // Io s'efface devant Jupiter
});
