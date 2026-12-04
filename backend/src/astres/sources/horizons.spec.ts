import assert from 'node:assert/strict';                          // assertions strictes de Node
import { test } from 'node:test';                                 // lanceur de tests de Node
import { TT_MOINS_UTC } from '../calcul/temps';                   // écart entre temps terrestre et UTC
import { commande, lireHorizons, requete } from './horizons';     // fonctions testées

/** Ligne des noms de colonnes, telle que Horizons l'écrit. */
const COLONNES = '            JDTDB,            Calendar Date (TDB),                     EC,                     QR,                     IN,                     OM,                      W,                     Tp,                      N,                     MA,                     TA,                      A,                     AD,                     PR,';

/** Réponse de Horizons réduite à ses lignes utiles, autour d'une ligne de valeurs. */
function reponse(entete: string[], valeurs: string): string {
  return JSON.stringify({ result: [...entete, COLONNES, '*****', '$$SOE', valeurs, '$$EOE'].join('\n') });   // même enveloppe JSON
}

/** Phobos autour de Mars, le 5 décembre 2026 à 0 h TDB. */
const PHOBOS = reponse(
  ['Target body name: Phobos (401)                    {source: mar099}', 'Keplerian GM    : 4.2828375566110859E+04 km^3/s^2'], // astre et GM
  '2461379.500000000, A.D. 2026-Dec-05 00:00:00.0000,  1.461187049351327E-02,  9.241784306920335E+03,  2.568181422170690E+01,  8.358613275633924E+01,  3.043307755136531E+02,  2.461379345690891E+06,  1.305466345820003E-02,  1.740487808336781E+02,  1.742192852677391E+02,  9.378826505195380E+03,  9.515868703470425E+03,  2.757635240101675E+04,', // valeurs
);

/** Cérès autour du Soleil : petit corps, sa fiche porte son GM. */
const CERES = reponse(
  ['   GM= 62.6284             RAD= 469.7              ROTPER= 9.07417', 'Keplerian GM    : 1.3271244004127939E+11 km^3/s^2'], // fiche et GM
  '2461379.500000000, A.D. 2026-Dec-05 00:00:00.0000,  7.986288273911017E-02,  3.808079533201264E+08,  1.058650729452026E+01,  8.024799089646612E+01,  7.309611603203824E+01,  2.461599032917288E+06,  2.479124053895434E-06,  3.129768573807989E+02,  3.058127625885031E+02,  4.138600064887443E+08,  4.469120596573621E+08,  1.452125799974931E+08,', // valeurs
);

/** Instant UTC du 5 décembre 2026 à 0 h TDB. */
const EPOQUE = Date.UTC(2026, 11, 5) - TT_MOINS_UTC;

test('lit les éléments osculateurs et le GM képlérien', () => {   // EF-102 et EF-103
  const lue = lireHorizons(PHOBOS);                                // réponse de Horizons
  assert.deepEqual(lue, {                                          // tout est repris tel quel
    orbite: {                                                      // éléments de Phobos
      epoque: EPOQUE,                                              // date des éléments, en UTC
      a: 9378.82650519538, e: 0.01461187049351327, i: 25.6818142217069, // taille, forme, inclinaison
      noeud: 83.58613275633924, periastre: 304.3307755136531,      // orientation
      anomalie: 174.0487808336781, mouvement: 0.01305466345820003, // position sur l'orbite et vitesse
    },
    kgm: 42828.375566110859,                                       // Mars et Phobos
    gm: null,                                                      // pas de fiche de petit corps
  });
});

test('lit le GM de la fiche d’un petit corps', () => {   // Cérès : le GM képlérien ne compte que le Soleil
  assert.equal(lireHorizons(CERES)?.gm, 62.6284);                  // GM de Cérès
  assert.equal(lireHorizons(CERES.replace('62.6284', 'n.a.'))?.gm, null);   // fiche sans masse, comme celle d'Éris
});

test('refuse une réponse sans éléments utilisables', () => {   // l'astre garde alors sa valeur précédente
  assert.equal(lireHorizons('panne'), null);                       // pas du JSON
  assert.equal(lireHorizons(JSON.stringify({ error: 'refus' })), null);   // erreur de Horizons
  assert.equal(lireHorizons(JSON.stringify({ result: 'No matches found.' })), null);   // astre inconnu
  assert.equal(lireHorizons(PHOBOS.replace('1.461187049351327E-02', '1.2')), null);    // orbite ouverte
});

test('désigne chaque astre et son centre comme Horizons l’attend', () => {   // requêtes du démarrage
  assert.equal(commande(2_000_001), '1;');                         // petit corps n° 1 : Cérès
  assert.equal(commande(999), '999');                              // corps principal : Pluton
  const adresse = new URL(requete('https://ssd.jpl.nasa.gov/api/horizons.api', 401, 499, EPOQUE));   // requête de Phobos
  assert.equal(adresse.searchParams.get('CENTER'), "'500@499'");   // centre de Mars
  assert.equal(adresse.searchParams.get('TLIST'), "'2461379.500000'");   // instant en jour julien TDB
  assert.equal(adresse.searchParams.get('OBJ_DATA'), "'NO'");      // aucune fiche pour un corps principal
});
