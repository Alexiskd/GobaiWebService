import type { ElementsDeRotation, TermePeriodique } from '../calcul/rotation';   // pôle et méridien selon le modèle de l'UAI

/**
 * Termes périodiques de la Lune (UAI 2015) : argument E1 à E13 en degrés et degrés par jour, puis ajouts à l'ascension droite, à
 * la déclinaison et au méridien. E1, le nœud de l'orbite lunaire, déplace le pôle de près de 4° et le méridien de 3,6°.
 */
const LUNE: readonly TermePeriodique[] = [
  { argument: [125.045, -0.052_992_1], alpha: -3.8787, delta: 1.5419, w: 3.561 },   // E1
  { argument: [250.089, -0.105_984_2], alpha: -0.1204, delta: 0.0239, w: 0.1208 },  // E2
  { argument: [260.008, 13.012_000_9], alpha: 0.07, delta: -0.0278, w: -0.0642 },   // E3
  { argument: [176.625, 13.340_715_4], alpha: -0.0172, delta: 0.0068, w: 0.0158 },  // E4
  { argument: [357.529, 0.985_600_3], alpha: 0, delta: 0, w: 0.0252 },              // E5
  { argument: [311.589, 26.405_708_4], alpha: 0.0072, delta: -0.0029, w: -0.0066 }, // E6
  { argument: [134.963, 13.064_993], alpha: 0, delta: 0.0009, w: -0.0047 },         // E7
  { argument: [276.617, 0.328_714_6], alpha: 0, delta: 0, w: -0.0046 },             // E8
  { argument: [34.226, 1.748_487_7], alpha: 0, delta: 0, w: 0.0028 },               // E9
  { argument: [15.134, -0.158_976_3], alpha: -0.0052, delta: 0.0008, w: 0.0052 },   // E10
  { argument: [119.743, 0.003_609_6], alpha: 0, delta: 0, w: 0.004 },               // E11
  { argument: [239.961, 0.164_357_3], alpha: 0, delta: 0, w: 0.0019 },              // E12
  { argument: [25.053, 12.959_008_8], alpha: 0.0043, delta: -0.0009, w: -0.0044 },  // E13
];

/**
 * Rotation des astres dessinés avec leurs cartes (EF-401, EF-409) : éléments du rapport du groupe de travail de l'UAI sur les
 * coordonnées cartographiques et les éléments de rotation (Archinal et al., 2018). Les termes périodiques de quelques centièmes
 * de degré sont laissés de côté ; ceux de la Lune, de plusieurs degrés, sont gardés. Ils orientent les cartes sur l'astre, et sa
 * sphère avec elles ; aucun listing ne les donne (EF-103).
 */
export const rotations: Readonly<Record<string, ElementsDeRotation>> = {
  mercure: { alpha: [281.0103, -0.0328], delta: [61.4155, -0.0049], w: [329.5988, 6.138_510_8] },   // UAI 2015
  venus: { alpha: [272.76, 0], delta: [67.16, 0], w: [160.2, -1.481_368_8] },                      // UAI 2015 : rotation rétrograde, un tour en 243 jours
  terre: { alpha: [0, -0.641], delta: [90, -0.557], w: [190.147, 360.985_623_5] },                 // UAI 2015 : pôle et méridien de Greenwich
  lune: { alpha: [269.9949, 0.0031], delta: [66.5392, 0.013], w: [38.3213, 13.176_358_15], periodiques: LUNE },   // UAI 2015, au cent-millième de degré près (terme en d², négligé)
  mars: { alpha: [317.68143, -0.1061], delta: [52.8865, -0.0609], w: [176.63, 350.891_982_26] },   // UAI 2009 : le modèle de 2015 en diffère de moins d'un centième de degré d'ici 2100
  ceres: { alpha: [291.418, 0], delta: [66.764, 0], w: [170.65, 952.1532] },                       // UAI 2015
};
