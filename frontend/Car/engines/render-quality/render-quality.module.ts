import { RenderQuality } from './render-quality.service.ts';          // budgets, cadence et mesures

/** Navigateur qui donne la mémoire de l'appareil (Chrome). */
type NavigateurChrome = Navigator & { deviceMemory?: number };

/**
 * render-quality de cette visite (7.1) : chaque moteur lui demande ses budgets, aucun ne les fixe seul (7.4).
 * Le profil est « Auto » : il suit la gamme de l'appareil.
 */
export const renderQuality = new RenderQuality({
  tactile: matchMedia('(pointer: coarse)').matches,                     // téléphone ou tablette
  coeurs: navigator.hardwareConcurrency || 4,                           // quatre cœurs si le navigateur ne dit rien
  memoire: (navigator as NavigateurChrome).deviceMemory,                // donnée par Chrome seulement
});
