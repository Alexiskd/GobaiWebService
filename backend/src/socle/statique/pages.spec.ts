import assert from 'node:assert/strict';                                   // assertions strictes de Node
import { test } from 'node:test';                                          // lanceur de tests de Node
import { calculerVersion, estUneVue, inscrireVersion } from './pages';     // fonctions testées

test('une adresse sans extension est une vue de l’application', () => {   // vues de l'application
  assert.equal(estUneVue('/'), true);                                      // accueil
  assert.equal(estUneVue('/terre'), true);                                 // un astre
  assert.equal(estUneVue('/jupiter/io'), true);                            // un satellite dans son système
  assert.equal(estUneVue('/apiculture'), true);                            // commence comme « /api » sans être l'API
});

test('l’API et les fichiers ne sont pas des vues', () => {   // ce qui n'est pas une vue
  assert.equal(estUneVue('/api'), false);                                  // racine de l'API
  assert.equal(estUneVue('/api/v1/health'), false);                        // route de l'API
  assert.equal(estUneVue('/logo.png'), false);                             // fichier
  assert.equal(estUneVue('/sitemap.xml'), false);                          // fichier absent : il doit rendre 404
});

test('la version suit le commit, sinon le contenu de la page', () => {   // calcul de la version
  assert.equal(calculerVersion('0123456789abcdef', '<html>'), '0123456789ab');            // commit raccourci
  assert.match(calculerVersion('', '<html>'), /^[0-9a-f]{12}$/);                           // empreinte de la page
  assert.equal(calculerVersion('', '<html>'), calculerVersion('', '<html>'));              // stable pour une même page
  assert.notEqual(calculerVersion('', '<html>'), calculerVersion('', '<html lang>'));      // change avec la page
});

test('la version s’inscrit dans la balise prévue', () => {   // inscription dans la page
  const page = '<head><meta name="gobai-version" content="" /></head>';                    // balise vide, comme dans le fichier compilé
  assert.equal(inscrireVersion(page, 'abc'), '<head><meta name="gobai-version" content="abc" /></head>'); // version inscrite
  assert.equal(inscrireVersion('<head></head>', 'abc'), '<head></head>');                  // sans balise, rien ne change
});
