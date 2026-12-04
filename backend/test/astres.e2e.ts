import assert from 'node:assert/strict';                              // assertions strictes de Node
import { mkdtemp, readdir } from 'node:fs/promises';                  // dossiers de cache des essais
import { tmpdir } from 'node:os';                                     // dossier temporaire du système
import { join } from 'node:path';                                     // assemblage de chemins
import { test } from 'node:test';                                     // lanceur de tests de Node
import { catalogue } from '../src/astres/catalogue/catalogue';        // astres attendus
import type { ListingDesAstres } from '../src/contrat/astres';         // forme de la réponse
import { lancerServeur, SOURCES_MUETTES } from './serveur';           // serveur compilé, démarré pour le test
import { lancerSources, SANS_TAILLE } from './sources';               // fausses sources Horizons et USGS

/** Démarre le serveur avec les réglages donnés, lit son listing, puis l'arrête. */
async function lireListing(variables: Record<string, string>): Promise<ListingDesAstres> {
  const serveur = await lancerServeur(variables);                     // serveur compilé
  try {                                                               // le serveur est arrêté même si la lecture échoue
    const reponse = await fetch(`${serveur.url}/api/v1/astres`);      // route du listing
    assert.equal(reponse.status, 200);                                // le listing répond toujours
    return (await reponse.json()) as ListingDesAstres;                // listing servi
  } finally {                                                         // dans tous les cas
    await serveur.arreter();                                          // aucun processus ne reste
  }
}

/** Nouveau dossier de cache, vide. */
function cacheVide(): Promise<string> {
  return mkdtemp(join(tmpdir(), 'gobai-cache-'));                     // un dossier par essai
}

test('le listing réunit les deux sources, puis le cache disque le garde quand elles se taisent', async () => {   // EF-103 et 8.2
  const sources = await lancerSources();                              // fausses sources locales
  const cache = await cacheVide();                                    // cache vide au départ
  try {                                                               // les sources sont arrêtées dans tous les cas
    const avant = Date.now();                                         // borne basse des instants servis
    const lu = await lireListing({ HORIZONS_URL: `${sources.url}/horizons.api`, USGS_URL: `${sources.url}/usgs.csv`, CACHE_ASTRES: cache }); // premier démarrage
    const attendus = catalogue.map(({ id }) => id).filter((id) => !SANS_TAILLE.includes(id));   // tout le catalogue décrit par les deux sources
    assert.deepEqual(lu.astres.map(({ id }) => id), attendus);        // planètes naines selon le listing : Cérès et Pluton
    for (const { id, trajet } of lu.astres.slice(1)) {                // tout astre sauf le Soleil
      assert.equal(trajet?.points.length, 3 * 128, id);               // une révolution en 128 positions
      assert.ok((trajet?.debut ?? 0) >= avant, id);                   // calculée à partir de la demande
    }
    assert.deepEqual((await readdir(cache)).sort(), ['horizons.json', 'usgs.json']);   // les deux listings sont gardés
    const garde = await lireListing({ ...SOURCES_MUETTES, CACHE_ASTRES: cache });       // redémarrage sans source
    assert.deepEqual(garde.astres.map(({ id }) => id), attendus);     // mêmes astres, lus dans le cache
  } finally {                                                         // dans tous les cas
    await sources.arreter();                                          // ferme les fausses sources
  }
});

test('sans source ni cache, le Soleil, Vénus, la Terre et la Lune restent servis', async () => {   // éléments écrits en dur
  const lu = await lireListing({ ...SOURCES_MUETTES, CACHE_ASTRES: await cacheVide() });   // aucune donnée extérieure
  assert.deepEqual(lu.astres.map(({ id }) => id), ['soleil', 'venus', 'terre', 'lune']);   // ordre du catalogue
  assert.equal(lu.astres.find(({ id }) => id === 'lune')?.parent, 'terre');                // la Lune tourne autour de la Terre
});
