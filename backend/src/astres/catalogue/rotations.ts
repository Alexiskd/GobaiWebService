import type { ElementsDeRotation, TermePeriodique } from '../calcul/rotation';   // pôle et méridien selon le modèle de l'UAI

/** Jours d'un siècle julien : les arguments des termes périodiques tournent en degrés par siècle. */
const SIECLE = 36_525;

/** Argument d'un terme périodique, donné en degrés à J2000, en degrés par siècle et, s'il y a lieu, par siècle au carré ; rendu en jours. */
function angle(depart: number, parSiecle: number, parSiecleCarre = 0): readonly number[] {
  return [depart, parSiecle / SIECLE, parSiecleCarre / SIECLE ** 2];  // degrés, puis par jour, puis par jour au carré
}

/** Terme périodique d'argument donné : ajouts à l'ascension droite, à la déclinaison et au méridien, en degrés. */
function terme(argument: readonly number[], alpha: number, delta: number, w: number): TermePeriodique {
  return { argument, alpha, delta, w };                           // un terme du modèle de l'UAI
}

/** Arguments du système de Mars, M1 à M10 (UAI 2015, PCK pck00011 de NAIF) : ceux de Phobos, puis ceux de Deimos. */
const M = [
  angle(190.726_466_43, 15_917.108_186_95), angle(21.468_924_7, 31_834.279_340_54), angle(332.860_827_93, 19_139.896_947_42),   // M1 à M3
  angle(394.932_564_37, 38_280.796_318_35), angle(189.632_715_6, 41_215_158.184_200_5, 12.711_923_222),   // M4, M5 : Phobos et son accélération
  angle(121.468_936_64, 660.228_034_74), angle(231.050_285_81, 660.991_235_4), angle(251.373_140_25, 1320.501_452_45),   // M6 à M8
  angle(217.986_359_55, 38_279.961_255_5), angle(196.197_294_02, 19_139.836_286_08),   // M9, M10 : Deimos
];

/** Arguments du système de Jupiter, J1 à J8 (UAI 2015). */
const J = [
  angle(73.32, 91_472.9), angle(24.62, 45_137.2), angle(283.9, 4850.7), angle(355.8, 1191.3),   // J1 à J4
  angle(119.9, 262.1), angle(229.8, 64.3), angle(352.25, 2382.6), angle(113.35, 6070),   // J5 à J8
];

/** Arguments du système de Saturne, S1 à S6 (UAI 2015). */
const S = [angle(353.32, 75_706.7), angle(28.72, 75_706.7), angle(177.4, -36_505.5), angle(300, -7225.9), angle(316.45, 506.2), angle(345.2, -1016.3)];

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
 * Rotation des astres dessinés avec leurs cartes ou leur modèle (EF-401, EF-407, EF-409, EF-202) : éléments du rapport du groupe
 * de travail de l'UAI sur les coordonnées cartographiques et les éléments de rotation (Archinal et al., 2018), tels que les reprend
 * le PCK pck00011 de NAIF. Les termes périodiques de quelques millièmes de degré de Mercure et de Mars sont laissés de côté ; ceux
 * des satellites, qui vont jusqu'à 45° pour Mimas, sont gardés. Ils orientent les cartes sur l'astre, et sa sphère ou son modèle
 * avec elles ; aucun listing ne les donne (EF-103).
 */
export const rotations: Readonly<Record<string, ElementsDeRotation>> = {
  mercure: { alpha: [281.0103, -0.0328], delta: [61.4155, -0.0049], w: [329.5988, 6.138_510_8] },   // UAI 2015
  venus: { alpha: [272.76, 0], delta: [67.16, 0], w: [160.2, -1.481_368_8] },                      // UAI 2015 : rotation rétrograde, un tour en 243 jours
  terre: { alpha: [0, -0.641], delta: [90, -0.557], w: [190.147, 360.985_623_5] },                 // UAI 2015 : pôle et méridien de Greenwich
  lune: { alpha: [269.9949, 0.0031], delta: [66.5392, 0.013], w: [38.3213, 13.176_358_15], periodiques: LUNE },   // UAI 2015, au cent-millième de degré près (terme en d², négligé)
  mars: { alpha: [317.68143, -0.1061], delta: [52.8865, -0.0609], w: [176.63, 350.891_982_26] },   // UAI 2009 : le modèle de 2015 en diffère de moins d'un centième de degré d'ici 2100
  ceres: { alpha: [291.418, 0], delta: [66.764, 0], w: [170.65, 952.1532] },                       // UAI 2015
  phobos: {   // UAI 2015 : le grand axe tourné vers Mars, rotation qui accélère avec l'orbite qui se resserre
    alpha: [317.670_716_57, -0.108_443_26], delta: [52.886_272_66, -0.061_347_06], w: [35.187_744_4, 1128.844_759_28, 9.536_137_031_212_154e-9],   // pôle et méridien
    periodiques: [terme(M[0], -1.784_283_99, -1.075_165_37, 1.424_217_69), terme(M[1], 0.022_128_24, 0.006_686_26, -0.022_737_83), terme(M[2], -0.010_282_51, -0.006_487_4, 0.004_107_11), terme(M[3], -0.004_755_95, 0.002_815_76, 0.006_319_64), terme(M[4], 0, 0, -1.143)],   // libration
  },
  deimos: {   // UAI 2015
    alpha: [316.657_058_08, -0.105_180_14], delta: [53.509_920_33, -0.059_790_94], w: [79.399_329_54, 285.161_888_99],   // pôle et méridien
    periodiques: [terme(M[5], 3.092_177_26, 1.839_360_04, -2.739_548_29), terme(M[6], 0.229_806_37, 0.143_253_2, -0.399_686_06), terme(M[7], 0.064_186_55, 0.019_114_09, -0.065_632_59), terme(M[8], 0.025_335_37, -0.014_825_9, -0.029_129_4), terme(M[9], 0.007_786_95, 0.001_924_3, 0.016_991_6)],   // libration
  },
  io: { alpha: [268.05, -0.009], delta: [64.5, 0.003], w: [200.39, 203.488_953_8], periodiques: [terme(J[2], 0.094, 0.04, -0.085), terme(J[3], 0.024, 0.011, -0.022)] },   // UAI 2015
  europe: { alpha: [268.08, -0.009], delta: [64.51, 0.003], w: [36.022, 101.374_723_5], periodiques: [terme(J[3], 1.086, 0.468, -0.98), terme(J[4], 0.06, 0.026, -0.054), terme(J[5], 0.015, 0.007, -0.014), terme(J[6], 0.009, 0.002, -0.008)] },   // UAI 2015
  ganymede: { alpha: [268.2, -0.009], delta: [64.57, 0.003], w: [44.064, 50.317_608_1], periodiques: [terme(J[3], -0.037, -0.016, 0.033), terme(J[4], 0.431, 0.186, -0.389), terme(J[5], 0.091, 0.039, -0.082)] },   // UAI 2015
  callisto: { alpha: [268.72, -0.009], delta: [64.83, 0.003], w: [259.51, 21.571_071_5], periodiques: [terme(J[4], -0.068, -0.029, 0.061), terme(J[5], 0.59, 0.254, -0.533), terme(J[7], 0.01, -0.004, -0.009)] },   // UAI 2015
  mimas: { alpha: [40.66, -0.036], delta: [83.52, -0.004], w: [333.46, 381.994_555], periodiques: [terme(S[2], 13.56, -1.53, -13.48), terme(S[4], 0, 0, -44.85)] },   // UAI 2015 : la plus forte libration
  encelade: { alpha: [40.66, -0.036], delta: [83.52, -0.004], w: [6.32, 262.731_899_6] },        // UAI 2015
  tethys: { alpha: [40.66, -0.036], delta: [83.52, -0.004], w: [8.95, 190.697_908_5], periodiques: [terme(S[3], 9.66, -1.09, -9.6), terme(S[4], 0, 0, 2.23)] },   // UAI 2015
  dione: { alpha: [40.66, -0.036], delta: [83.52, -0.004], w: [357.6, 131.534_931_6] },          // UAI 2015
  rhea: { alpha: [40.38, -0.036], delta: [83.55, -0.004], w: [235.16, 79.690_047_8], periodiques: [terme(S[5], 3.1, -0.35, -3.08)] },   // UAI 2015
  titan: { alpha: [39.4827, 0], delta: [83.4279, 0], w: [186.5855, 22.576_976_8] },             // UAI 2015
  japet: { alpha: [318.16, -3.949], delta: [75.03, -1.143], w: [355.2, 4.537_957_2] },           // UAI 2015 : pôle qui tourne vite
};
