import assert from 'node:assert/strict';                                 // assertions strictes de Node
import { test } from 'node:test';                                        // lanceur de tests de Node
import { pixel } from '../../../test/png';                               // lecture d'un pixel d'un PNG
import type { Base } from './base';                                      // forme de BP
import { tiffDEssai } from '../../../test/tiff';                         // TIFF de flottants d'essai
import { TuilesDeRelief } from './tuiles';                               // fabrique testée

/** Fausse BP : un dictionnaire, et le compte des écritures. */
function fausseBase(depart: string[] = []): Base & { ecrites: string[] } {
  const tuiles = new Map<string, Buffer>(depart.map((cle) => [cle, Buffer.from('gardee')]));   // tuiles déjà gardées
  const ecrites: string[] = [];                                          // écritures, dans l'ordre
  return {   // base en mémoire
    ecrites,                                                             // pour les vérifications
    async lire(astre, z, x, y) { return tuiles.get(`${astre}/${z}/${x}/${y}`) ?? null; },   // tuile gardée
    async ecrire(astre, z, x, y, png) { ecrites.push(`${astre}/${z}/${x}/${y}`); tuiles.set(`${astre}/${z}/${x}/${y}`, png); },   // tuile gardée
    async presentes(astre, dernier) { return new Set([...tuiles.keys()].filter((cle) => cle.startsWith(`${astre}/`) && Number(cle.split('/')[1]) <= dernier).map((cle) => cle.slice(astre.length + 1))); },   // « z/x/y »
    async fermer() {},                                                   // rien à fermer
  };
}

/** Faux réseau : chaque demande reçoit 256 × 256 altitudes de 1 234,4 m, et l'adresse demandée est notée. */
function fauxReseau(): { demandes: string[]; telecharger: (adresse: string) => Promise<Uint8Array> } {
  const demandes: string[] = [];                                         // adresses demandées
  return { demandes, telecharger: async (adresse) => { demandes.push(adresse); return tiffDEssai(256, 256, () => 1234.4, { tuile: 128 }); } };   // réponse d'exportImage
}

test('une tuile est faite chez NASA Trek, réencodée en Terrarium, gardée dans BP puis en mémoire', async () => {   // EF-403
  const base = fausseBase();                                             // BP vide
  const reseau = fauxReseau();                                           // NASA Trek
  const tuiles = new TuilesDeRelief(base, reseau.telecharger);           // fabrique
  const png = await tuiles.tuile('lune', 2, 3, 1);                       // une tuile de la Lune
  assert.ok(png);                                                        // faite
  const [rouge, vert, bleu] = pixel(png, 100, 200);                      // un pixel
  assert.equal(rouge * 256 + vert + bleu / 256 - 32_768, 1234);          // altitude au mètre
  assert.match(reseau.demandes[0], /^https:\/\/trek\.nasa\.gov\/moon\/.*\/exportImage\?bbox=-45%2C0%2C0%2C45&/);   // cadre de la tuile demandé à LOLA
  assert.deepEqual(base.ecrites, ['lune/2/3/1']);                        // gardée dans BP
  assert.equal(await tuiles.tuile('lune', 2, 3, 1), png);                // puis servie de mémoire
  assert.equal(reseau.demandes.length, 1);                               // sans nouvelle demande
});

test('deux demandes simultanées font une seule tuile ; une tuile de BP n’est pas refaite', async () => {   // une demande par tuile
  const reseau = fauxReseau();                                           // NASA Trek
  const tuiles = new TuilesDeRelief(fausseBase(['mars/1/0/0']), reseau.telecharger);   // une tuile de Mars déjà gardée
  const [a, b] = await Promise.all([tuiles.tuile('mars', 1, 1, 0), tuiles.tuile('mars', 1, 1, 0)]);   // deux demandes à la fois
  assert.equal(a, b);                                                    // même tuile
  assert.equal(reseau.demandes.length, 1);                               // faite une fois
  assert.equal(String(await tuiles.tuile('mars', 1, 0, 0)), 'gardee');   // tuile de BP, telle quelle
  assert.equal(reseau.demandes.length, 1);                               // sans demande à NASA Trek
});

test('hors de la grille ou pour un astre sans relief : aucune tuile ni demande ; une source muette rejette, sans rien garder', async () => {   // bornes et erreurs
  const reseau = fauxReseau();                                           // NASA Trek
  const tuiles = new TuilesDeRelief(null, reseau.telecharger);           // sans BP
  assert.equal(await tuiles.tuile('lune', 9, 0, 0), null);               // au-delà du dernier niveau de LOLA
  assert.equal(await tuiles.tuile('mercure', 7, 0, 0), null);            // au-delà de celui de Mercure
  assert.equal(await tuiles.tuile('lune', 1, 4, 0), null);               // hors de la grille
  assert.equal(await tuiles.tuile('venus', 0, 0, 0), null);              // astre sans relief
  assert.equal(reseau.demandes.length, 0);                               // rien demandé
  let essais = 0;                                                        // demandes au réseau muet
  const muette = new TuilesDeRelief(null, async () => { essais++; throw new Error('504'); });   // NASA Trek injoignable
  await assert.rejects(muette.tuile('lune', 0, 0, 0));                   // la route répondra sans tuile
  await assert.rejects(muette.tuile('lune', 0, 0, 0));                   // redemandée, jamais gardée en échec
  assert.equal(essais, 2);                                               // deux essais
});

test('le préchargement fait dans BP les tuiles qui manquent, niveau après niveau ; sans BP, rien', async () => {   // 8.2 : prêt avant l'affichage
  const base = fausseBase(['lune/0/0/0', 'lune/1/2/1']);                 // deux tuiles déjà gardées
  const reseau = fauxReseau();                                           // NASA Trek
  await new TuilesDeRelief(base, reseau.telecharger).precharger('lune', 1);   // niveaux 0 et 1 : 2 + 8 tuiles
  assert.equal(base.ecrites.length, 8);                                  // les huit qui manquaient
  assert.ok(base.ecrites.indexOf('lune/0/1/0') < base.ecrites.indexOf('lune/1/0/0'));   // le niveau 0 d'abord
  assert.ok(!base.ecrites.includes('lune/1/2/1'));                       // la tuile gardée n'est pas refaite
  const sansBase = fauxReseau();                                         // autre réseau
  await new TuilesDeRelief(null, sansBase.telecharger).precharger('lune', 1);   // sans BP
  assert.equal(sansBase.demandes.length, 0);                             // rien demandé
});
