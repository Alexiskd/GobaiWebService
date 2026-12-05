import assert from 'node:assert/strict';               // assertions strictes de Node
import { test } from 'node:test';                      // lanceur de tests de Node
import { position } from '../calcul/kepler';          // position sur l'orbite
import { instantDu } from '../calcul/temps';          // jour julien vers instant UTC
import { ecritsEnDur } from './ecrits-en-dur';        // éléments testés

/** Positions de référence lues dans Horizons (vecteurs géométriques, écliptique J2000, km), par jour julien TDB. */
const REFERENCES: Record<string, [number, [number, number, number]][]> = {
  terre: [                                             // barycentre Terre–Lune autour du Soleil
    [2461379.5, [4.439558008703748e7, 1.405963156073057e8, -9.030019995056093e3]],    // 5 décembre 2026
    [2461500.5, [-1.447874473144122e8, -3.774100304455534e7, 3.190806040855125e3]],   // 5 avril 2027
    [2461680.5, [1.482356422702727e8, 2.135251722464943e7, -2.219226733750664e3]],    // 2 octobre 2027
  ],
  venus: [                                             // Vénus autour du Soleil
    [2461379.5, [-1.435028391376786e7, 1.066165955969408e8, 2.293220448501058e6]],    // 5 décembre 2026
    [2461500.5, [4.111395463079206e7, -1.007643206676392e8, -3.757088197789945e6]],   // 5 avril 2027
    [2461680.5, [-8.137455861697599e7, -7.121382213986009e7, 3.716461521355297e6]],   // 2 octobre 2027
  ],
  lune: [                                              // la Lune autour de la Terre
    [2461379.5, [-3.496644810278852e5, -1.798729712902159e5, -3.110931859445779e4]],  // 5 décembre 2026
    [2461500.5, [3.861678095894685e5, -6.361029187932837e4, 1.841446477779574e4]],    // 5 avril 2027
    [2461680.5, [-3.126662371950624e5, -2.047984330122760e5, -3.302217931850255e4]],  // 2 octobre 2027
  ],
};

/** Écart toléré, en km : quelques milliers de km mesurés, l'orbite moyenne de la Lune ignorant ses perturbations. */
const TOLERANCES: Record<string, number> = { terre: 10_000, venus: 20_000, lune: 15_000 };

test('seuls le Soleil, Vénus, la Terre et la Lune sont écrits en dur', () => {   // EF-103
  assert.deepEqual(Object.keys(ecritsEnDur).sort(), ['lune', 'soleil', 'terre', 'venus']);   // quatre astres
  assert.equal(ecritsEnDur.soleil.orbite, null);       // le Soleil reste au centre du repère
});

test('les orbites écrites en dur suivent celles de Horizons', () => {   // positions réelles (EF-101)
  for (const [id, mesures] of Object.entries(REFERENCES)) {   // trois astres
    for (const [jour, attendue] of mesures) {          // trois dates chacun
      const instant = instantDu(jour);                 // jour julien TDB vers instant UTC
      const orbite = ecritsEnDur[id].orbite?.(instant);   // éléments du jour
      assert.ok(orbite, id);                           // tout astre comparé a une orbite
      const ecart = Math.hypot(...position(orbite, instant).map((valeur, k) => valeur - attendue[k]));   // distance en km
      assert.ok(ecart < TOLERANCES[id], `${id} au jour ${jour} : ${Math.round(ecart)} km d'écart`);      // message lisible
    }
  }
});
