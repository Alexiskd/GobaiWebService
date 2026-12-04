import type { fr } from './fr.ts';   // le français sert de modèle : mêmes clés dans chaque langue

/** Textes de l'interface en anglais, servis aussi à toute langue qui n'est pas traduite. */
export const en: typeof fr = {
  direct: 'Live',                    // badge du bandeau
  sujet: 'Live 3D solar system',     // sujet du site
};
