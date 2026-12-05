import type { ElementsDeRotation } from '../calcul/rotation';   // pôle et méridien selon le modèle de l'UAI

/**
 * Rotation des astres dessinés avec leurs cartes (EF-401, EF-409) : éléments du rapport du groupe de travail de l'UAI sur les
 * coordonnées cartographiques et les éléments de rotation (Archinal et al., 2018), sans leurs termes périodiques, de quelques
 * centièmes de degré. Ils orientent les cartes sur l'astre, et sa sphère avec elles ; aucun listing ne les donne (EF-103).
 */
export const rotations: Readonly<Record<string, ElementsDeRotation>> = {
  mercure: { alpha: [281.0103, -0.0328], delta: [61.4155, -0.0049], w: [329.5988, 6.138_510_8] },   // UAI 2015
  terre: { alpha: [0, -0.641], delta: [90, -0.557], w: [190.147, 360.985_623_5] },                 // UAI 2015 : pôle et méridien de Greenwich
  mars: { alpha: [317.68143, -0.1061], delta: [52.8865, -0.0609], w: [176.63, 350.891_982_26] },   // UAI 2009 : le modèle de 2015 en diffère de moins d'un centième de degré d'ici 2100
  ceres: { alpha: [291.418, 0], delta: [66.764, 0], w: [170.65, 952.1532] },                       // UAI 2015
};
