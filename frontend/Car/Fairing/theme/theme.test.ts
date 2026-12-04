import assert from 'node:assert/strict';        // assertions strictes de Node
import { readFileSync } from 'node:fs';         // lecture du manifeste
import { test } from 'node:test';               // lanceur de tests de Node
import { palette } from './palette.js';         // palette Orbite
import { jetonsCss } from './variables.js';     // traduction en jetons CSS

/** Luminance relative d'une couleur #RRGGBB, selon la formule des règles d'accessibilité (WCAG). */
function luminance(couleur: string): number {
  const canaux = [1, 3, 5].map((debut) => Number.parseInt(couleur.slice(debut, debut + 2), 16) / 255);   // rouge, vert, bleu entre 0 et 1
  const lineaires = canaux.map((canal) => (canal <= 0.03928 ? canal / 12.92 : ((canal + 0.055) / 1.055) ** 2.4)); // correction gamma
  return 0.2126 * lineaires[0] + 0.7152 * lineaires[1] + 0.0722 * lineaires[2];                          // poids de chaque canal pour l'œil
}

/** Contraste entre deux couleurs, de 1 (aucun) à 21 (noir sur blanc). */
function contraste(texte: string, fond: string): number {
  const [claire, sombre] = [luminance(texte), luminance(fond)].sort((a, b) => b - a);   // la plus claire d'abord
  return (claire + 0.05) / (sombre + 0.05);                                             // rapport défini par les règles d'accessibilité
}

test('chaque couleur de la palette devient un jeton CSS', () => {   // jetons CSS
  const css = jetonsCss(palette);                                           // bloc @theme écrit au build
  for (const [nom, valeur] of Object.entries(palette.nuit)) {   // chaque couleur de la palette
    assert.ok(css.includes(`--color-${nom}: ${valeur};`), `jeton ${nom}`);  // le jeton porte la valeur de la palette
  }
  assert.ok(css.includes('--color-*: initial;'));                           // aucune couleur hors palette
});

test('le texte tient au moins 4,5 : 1 sur son panneau', () => {   // accessibilité (ENF-32)
  assert.ok(contraste(palette.nuit.ink, palette.nuit.panel) >= 4.5);                    // encre sur panneau
  assert.ok(contraste(palette.nuit.soft, palette.nuit.panel) >= 4.5);                   // texte secondaire sur panneau
  assert.ok(contraste(palette.nuit['on-primary'], palette.nuit.primary) >= 4.5);        // texte posé sur le bleu
});

test('le manifeste reprend le fond de la palette', () => {   // une seule valeur de fond (charte p. 10)
  const fichier = new URL('../../../public/manifest.webmanifest', import.meta.url);     // manifeste servi tel quel
  const manifeste = JSON.parse(readFileSync(fichier, 'utf8')) as { background_color: string; theme_color: string }; // couleurs déclarées
  assert.equal(manifeste.background_color, palette.nuit.bg);                            // fond de lancement
  assert.equal(manifeste.theme_color, palette.nuit.bg);                                 // couleur de la barre du système
});
