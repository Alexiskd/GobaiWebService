// Dispositions du clavier intégré (téléphone) : une par écriture, choisie d'après la langue de l'interface.
// Fonctions pures, sans React ni page web : testées dans clavier.layouts.test.js.

/** Découpe une chaîne en touches (une touche par caractère, signes combinants compris). */
const keys = (text) => Array.from(text);

/** Pages de chiffres et de signes, communes à toutes les langues. */
export const SYMBOLS = Object.freeze([
  // Première page : chiffres et ponctuation courante.
  [keys('1234567890'), keys('-/:;()€&@"'), keys('.,?!’\'')],
  // Seconde page : signes plus rares.
  [keys('[]{}#%^*+='), keys('_\\|~<>$£¥•'), keys('.,?!’\'')],
]);

/** Variantes accentuées des lettres latines (appui long). */
const LATIN_VARIANTS = Object.freeze({
  a: keys('àâäáãåæ'), c: keys('çćč'), e: keys('éèêëęė'), i: keys('îïíìį'), l: keys('ł'), n: keys('ñń'),
  o: keys('ôöóòõœø'), s: keys('ßśš'), u: keys('ùûüúū'), y: keys('ÿý'), z: keys('žźż'),
});

/**
 * Les dispositions. `rows` : les trois rangées de lettres ; `alt` : seconde page de lettres pour les écritures sans
 * majuscules (la touche ⇧ y mène) ; `cased` : l'écriture a des majuscules ; `variants` : lettres proches (appui long).
 */
export const LAYOUTS = Object.freeze({
  // Latin, disposition QWERTY (anglais, italien, portugais et les autres langues à alphabet latin).
  qwerty: { id: 'qwerty', script: 'Latn', cased: true, rows: [keys('qwertyuiop'), keys('asdfghjkl'), keys('zxcvbnm')], variants: LATIN_VARIANTS },
  // Latin, disposition AZERTY (français).
  azerty: { id: 'azerty', script: 'Latn', cased: true, rows: [keys('azertyuiop'), keys('qsdfghjklm'), keys('wxcvbn’')], variants: LATIN_VARIANTS },
  // Latin, disposition QWERTZ (allemand), avec ses lettres propres.
  qwertz: { id: 'qwertz', script: 'Latn', cased: true, rows: [keys('qwertzuiopü'), keys('asdfghjklöä'), keys('yxcvbnmß')], variants: LATIN_VARIANTS },
  // Latin, QWERTY avec le ñ (espagnol).
  qwertyEs: { id: 'qwertyEs', script: 'Latn', cased: true, rows: [keys('qwertyuiop'), keys('asdfghjklñ'), keys('zxcvbnm')], variants: LATIN_VARIANTS },
  // Cyrillique, disposition russe ЙЦУКЕН.
  cyrillic: { id: 'cyrillic', script: 'Cyrl', cased: true, rows: [keys('йцукенгшщзх'), keys('фывапролджэ'), keys('ячсмитьбю')], variants: { е: keys('ё'), ь: keys('ъ') } },
  // Cyrillique, disposition ukrainienne.
  cyrillicUk: { id: 'cyrillicUk', script: 'Cyrl', cased: true, rows: [keys('йцукенгшщзхї'), keys('фівапролджє'), keys('ячсмитьбю')], variants: { г: keys('ґ'), ь: keys('ʼ') } },
  // Grec.
  greek: { id: 'greek', script: 'Grek', cased: true, rows: [keys('ςερτυθιοπ'), keys('ασδφγηξκλ'), keys('ζχψωβνμ')], variants: { α: keys('ά'), ε: keys('έ'), η: keys('ή'), ι: keys('ίϊΐ'), ο: keys('ό'), υ: keys('ύϋΰ'), ω: keys('ώ') } },
  // Arabe (aussi persan et ourdou : leurs lettres propres sont en appui long).
  arabic: { id: 'arabic', script: 'Arab', cased: false, rows: [keys('ضصثقفغعهخحج'), keys('شسيبلاتنمكط'), keys('ذئءؤرىةوزظد')], variants: { ا: keys('أإآ'), ي: keys('یے'), ه: keys('ة'), ب: keys('پ'), ج: keys('چ'), ز: keys('ژ'), ك: keys('گک'), ف: keys('ڤ'), ت: keys('ٹ'), د: keys('ڈ'), ر: keys('ڑ'), ن: keys('ں') } },
  // Hébreu.
  hebrew: { id: 'hebrew', script: 'Hebr', cased: false, rows: [keys('קראטוןםפ'), keys('שדגכעיחלךף'), keys('זסבהנמצתץ')], variants: {} },
  // Devanagari (hindi) : consonnes sur la première page, voyelles et signes sur la seconde.
  devanagari: {
    id: 'devanagari', script: 'Deva', cased: false,
    rows: [['क', 'ख', 'ग', 'घ', 'ङ', 'च', 'छ', 'ज', 'झ', 'ञ'], ['ट', 'ठ', 'ड', 'ढ', 'ण', 'त', 'थ', 'द', 'ध', 'न'], ['प', 'फ', 'ब', 'भ', 'म', 'य', 'र', 'ल', 'व']],
    alt: [['श', 'ष', 'स', 'ह', 'ा', 'ि', 'ी', 'ु', 'ू', 'े'], ['ै', 'ो', 'ौ', 'ं', 'ः', '्', 'ृ', 'ँ', '़', '।'], ['अ', 'आ', 'इ', 'ई', 'उ', 'ऊ', 'ए', 'ऐ', 'ओ']],
    variants: { ओ: ['औ'], ए: ['ऋ'] },
  },
});

/** Disposition latine de chaque langue qui n'utilise pas le QWERTY simple. */
const LATIN_BY_LANG = Object.freeze({ fr: 'azerty', de: 'qwertz', es: 'qwertyEs', ca: 'qwertyEs', gl: 'qwertyEs', eu: 'qwertyEs' });
/** Disposition de chaque écriture (et, pour le cyrillique, de certaines langues). */
const BY_SCRIPT = Object.freeze({ Latn: 'qwerty', Cyrl: 'cyrillic', Grek: 'greek', Arab: 'arabic', Hebr: 'hebrew', Deva: 'devanagari' });

/** Écriture probable d'une langue (« ru » → « Cyrl »), d'après le navigateur ; « Latn » si elle est inconnue. */
export function scriptOf(lang) {
  // Intl.Locale complète le code de langue avec son écriture la plus probable.
  try { return new Intl.Locale(String(lang || 'fr')).maximize().script || 'Latn'; } catch { return 'Latn'; }
// Fin de scriptOf.
}

/**
 * Disposition d'une langue (code « fr », « pt-BR », « ar »…), ou null quand le clavier intégré ne sait pas écrire
 * cette langue (chinois, japonais, coréen, thaï… : il faudrait un moteur de composition ; le clavier du téléphone
 * reste alors utilisé). `script` : écriture de la langue, calculée par scriptOf si elle est absente.
 */
export function layoutFor(lang, script = scriptOf(lang)) {
  // Code de langue seul, en minuscules (« pt-BR » → « pt »).
  const base = String(lang || 'fr').split(/[-_]/)[0].toLowerCase();
  // Latin : la disposition du pays, sinon le QWERTY.
  if (script === 'Latn') return LAYOUTS[LATIN_BY_LANG[base] ?? 'qwerty'];
  // Ukrainien : sa propre disposition cyrillique.
  if (script === 'Cyrl' && base === 'uk') return LAYOUTS.cyrillicUk;
  // Autres écritures connues, sinon aucune disposition.
  return LAYOUTS[BY_SCRIPT[script]] ?? null;
// Fin de layoutFor.
}

/** Disposition latine d'appoint d'une langue à autre écriture (touche 🌐) : AZERTY pour le français, sinon QWERTY. */
export const latinFallback = (lang) => layoutFor(lang, 'Latn');

/**
 * Rangées à afficher. `page` : 'letters', 'symbols' (chiffres) ou 'symbols2' (signes rares) ; `shift` : majuscules
 * (écriture à majuscules) ou seconde page de lettres (écriture sans majuscules).
 */
export function rowsOf(layout, page = 'letters', shift = false) {
  // Pages de chiffres et de signes.
  if (page === 'symbols') return SYMBOLS[0];
  if (page === 'symbols2') return SYMBOLS[1];
  // Seconde page de lettres d'une écriture sans majuscules.
  if (!layout.cased) return shift && layout.alt ? layout.alt : layout.rows;
  // Majuscules ou minuscules.
  return shift ? layout.rows.map((row) => row.map(upperKey)) : layout.rows;
// Fin de rowsOf.
}

/** Majuscule d'une touche ; le ß et l'apostrophe restent tels quels (leur « majuscule » ferait deux lettres). */
export function upperKey(key) {
  const up = key.toLocaleUpperCase();
  return Array.from(up).length === 1 ? up : key;
// Fin de upperKey.
}

/** Variantes d'une touche (appui long), dans la casse de la touche ; liste vide s'il n'y en a pas. */
export function variantsOf(layout, key) {
  // Variantes de la lettre minuscule.
  const lower = key.toLocaleLowerCase();
  const list = layout.variants?.[lower] ?? layout.variants?.[key] ?? [];
  // Touche en majuscule : variantes en majuscules.
  return key !== lower ? list.map(upperKey) : list;
// Fin de variantsOf.
}

/** La touche ⇧ sert-elle à quelque chose ? (majuscules, ou seconde page de lettres). */
export const hasShift = (layout) => Boolean(layout.cased || layout.alt);
