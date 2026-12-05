import type { Atmosphere } from '../../contrat/astres';                    // forme servie

/**
 * Atmosphères des planètes solides (EF-406), reprises de l'ancienne version : coefficients au niveau de référence, ordres de
 * grandeur tirés de la pression, de la température et de la charge en poussière typiques. La Terre : valeurs de référence de la
 * littérature, air au niveau de la mer ; ses nuages sont dessinés par CesiumJS (EF-311). Vénus : seule la partie au-dessus des
 * nuages d'acide sulfurique se voit de l'espace ; ces nuages couvrent toute la planète, blanc crème à l'œil nu, et le voile devient
 * translucide au zoom pour laisser voir le sol (EF-405). Mars : CO₂ très ténu, presque sans Rayleigh ; la poussière domine et
 * absorbe le bleu, d'où le voile ocre. Mercure n'a qu'une exosphère, invisible : aucune atmosphère dessinée.
 */
export const atmospheres: Readonly<Record<string, Atmosphere>> = {
  terre: {   // la Terre
    sommet: 100,                                                          // ligne de Kármán
    rayleigh: [5.8e-6, 13.5e-6, 33.1e-6],                                 // air au niveau de la mer : le bleu diffuse le plus
    hauteurRayleigh: 8,                                                   // km
    mie: [21e-6, 21e-6, 21e-6],                                           // aérosols bas, gris
    extinctionMie: [1.1, 1.1, 1.1],                                       // absorbent un dixième de plus qu'ils ne diffusent
    hauteurMie: 1.2,                                                      // km : près du sol
    asymetrie: 0.76,                                                      // tournés vers l'avant
    nuages: null,                                                         // dessinés par CesiumJS
    translucide: null,                                                    // entière à toute altitude
  },
  venus: {   // Vénus
    sommet: 100,                                                          // haute atmosphère
    rayleigh: [7.3e-7, 1.7e-6, 4.1e-6],                                   // CO₂ au sommet des nuages
    hauteurRayleigh: 5,                                                   // km
    mie: [3.2e-5, 3.1e-5, 2.9e-5],                                        // brume d'acide sulfurique, jaunâtre
    extinctionMie: [1.05, 1.1, 1.35],                                     // le bleu absorbé : la teinte jaune
    hauteurMie: 4,                                                        // km
    asymetrie: 0.7,                                                       // tournée vers l'avant
    nuages: { sommet: 70, couleur: [0.95, 0.9, 0.8] },                    // sommet des nuages vers 70 km, blanc crème
    translucide: [6000, 1500, 0.3],                                       // entière au-dessus de 6 000 km, à 30 % sous 1 500 km
  },
  mars: {   // Mars
    sommet: 80,                                                           // haute atmosphère
    rayleigh: [1.2e-7, 2.7e-7, 6.6e-7],                                   // CO₂ très ténu
    hauteurRayleigh: 11.1,                                                // km
    mie: [4.5e-5, 4.2e-5, 3.8e-5],                                        // poussière en suspension
    extinctionMie: [1.04, 1.3, 2.1],                                      // le bleu absorbé : le voile ocre
    hauteurMie: 11.1,                                                     // km : mêlée à l'air
    asymetrie: 0.76,                                                      // tournée vers l'avant
    nuages: null,                                                         // aucune couche opaque
    translucide: null,                                                    // entière à toute altitude
  },
};
