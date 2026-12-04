import assert from 'node:assert/strict';                   // assertions strictes de Node
import { test } from 'node:test';                          // lanceur de tests de Node
import { observerPage, trouverChrome } from './chrome';    // Chrome sans écran, piloté par le test
import { lancerServeur } from './serveur';                 // serveur compilé, démarré pour le test

test('la page s’ouvre dans Chrome : interface dessinée, fond Orbite, console vide', async (contexte) => {   // ENF-21, vérifié dans un vrai navigateur
  const chrome = trouverChrome();                          // navigateur présent sur la machine
  if (!chrome) {   // machine sans navigateur
    contexte.skip('Google Chrome est absent de cette machine');   // la CI en a un ; ailleurs le test est sauté
    return;                                                // rien d'autre à faire sans navigateur
  }
  const serveur = await lancerServeur();                   // démarre le site comme en production
  try {   // le serveur est arrêté quoi qu'il arrive
    const vu = await observerPage(chrome, `${serveur.url}/`);   // ouvre l'accueil et observe
    assert.equal(vu.rendu, true);                          // l'interface est bien dans la page
    assert.equal(vu.fond, 'rgb(5, 7, 13)');                // fond #05070D de la palette Orbite
    assert.deepEqual(vu.messages, []);                     // aucun message en console (ENF-21)
  } finally {   // nettoyage
    await serveur.arreter();                               // ne laisse aucun processus derrière
  }
});
