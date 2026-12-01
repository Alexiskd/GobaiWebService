/**
 * Nom de chaque astre en plusieurs langues (référencement : balise keywords et alternateName du JSON-LD).
 * Langues à écriture non latine (russe, chinois, japonais, arabe) : Soleil, planètes, Lune, Cérès et Pluton seulement.
 * Généré avec les mots-clés multilingues de seo/gobai-seo-keywords-fr-en.json : garder les deux en accord.
 */
export type SeoLanguage = 'fr' | 'en' | 'es' | 'de' | 'it' | 'pt' | 'ru' | 'zh' | 'ja' | 'ar';

export const BODY_NAMES_I18N: Readonly<Record<string, Partial<Record<SeoLanguage, string>>>> = Object.freeze({
  soleil: { fr: 'Soleil', en: 'Sun', es: 'Sol', de: 'Sonne', it: 'Sole', pt: 'Sol', ru: 'Солнце', zh: '太阳', ja: '太陽', ar: 'الشمس' },
  mercure: { fr: 'Mercure', en: 'Mercury', es: 'Mercurio', de: 'Merkur', it: 'Mercurio', pt: 'Mercúrio', ru: 'Меркурий', zh: '水星', ja: '水星', ar: 'عطارد' },
  venus: { fr: 'Vénus', en: 'Venus', es: 'Venus', de: 'Venus', it: 'Venere', pt: 'Vênus', ru: 'Венера', zh: '金星', ja: '金星', ar: 'الزهرة' },
  terre: { fr: 'Terre', en: 'Earth', es: 'Tierra', de: 'Erde', it: 'Terra', pt: 'Terra', ru: 'Земля', zh: '地球', ja: '地球', ar: 'الأرض' },
  lune: { fr: 'Lune', en: 'Moon', es: 'Luna', de: 'Mond', it: 'Luna', pt: 'Lua', ru: 'Луна', zh: '月球', ja: '月', ar: 'القمر' },
  mars: { fr: 'Mars', en: 'Mars', es: 'Marte', de: 'Mars', it: 'Marte', pt: 'Marte', ru: 'Марс', zh: '火星', ja: '火星', ar: 'المريخ' },
  phobos: { fr: 'Phobos', en: 'Phobos', es: 'Fobos', de: 'Phobos', it: 'Fobos', pt: 'Fobos' },
  deimos: { fr: 'Deimos', en: 'Deimos', es: 'Deimos', de: 'Deimos', it: 'Deimos', pt: 'Deimos' },
  ceres: { fr: 'Cérès', en: 'Ceres', es: 'Ceres', de: 'Ceres', it: 'Cerere', pt: 'Ceres', ru: 'Церера', zh: '谷神星', ja: 'ケレス', ar: 'سيريس' },
  jupiter: { fr: 'Jupiter', en: 'Jupiter', es: 'Júpiter', de: 'Jupiter', it: 'Giove', pt: 'Júpiter', ru: 'Юпитер', zh: '木星', ja: '木星', ar: 'المشتري' },
  saturne: { fr: 'Saturne', en: 'Saturn', es: 'Saturno', de: 'Saturn', it: 'Saturno', pt: 'Saturno', ru: 'Сатурн', zh: '土星', ja: '土星', ar: 'زحل' },
  uranus: { fr: 'Uranus', en: 'Uranus', es: 'Urano', de: 'Uranus', it: 'Urano', pt: 'Urano', ru: 'Уран', zh: '天王星', ja: '天王星', ar: 'أورانوس' },
  neptune: { fr: 'Neptune', en: 'Neptune', es: 'Neptuno', de: 'Neptun', it: 'Nettuno', pt: 'Netuno', ru: 'Нептун', zh: '海王星', ja: '海王星', ar: 'نبتون' },
  pluton: { fr: 'Pluton', en: 'Pluto', es: 'Plutón', de: 'Pluto', it: 'Plutone', pt: 'Plutão', ru: 'Плутон', zh: '冥王星', ja: '冥王星', ar: 'بلوتو' },
  io: { fr: 'Io', en: 'Io', es: 'Ío', de: 'Io', it: 'Io', pt: 'Io' },
  europe: { fr: 'Europe', en: 'Europa', es: 'Europa', de: 'Europa', it: 'Europa', pt: 'Europa' },
  ganymede: { fr: 'Ganymède', en: 'Ganymede', es: 'Ganimedes', de: 'Ganymed', it: 'Ganimede', pt: 'Ganimedes' },
  callisto: { fr: 'Callisto', en: 'Callisto', es: 'Calisto', de: 'Kallisto', it: 'Callisto', pt: 'Calisto' },
  mimas: { fr: 'Mimas', en: 'Mimas', es: 'Mimas', de: 'Mimas', it: 'Mimas', pt: 'Mimas' },
  encelade: { fr: 'Encelade', en: 'Enceladus', es: 'Encélado', de: 'Enceladus', it: 'Encelado', pt: 'Encélado' },
  tethys: { fr: 'Téthys', en: 'Tethys', es: 'Tetis', de: 'Tethys', it: 'Teti', pt: 'Tétis' },
  dione: { fr: 'Dioné', en: 'Dione', es: 'Dione', de: 'Dione', it: 'Dione', pt: 'Dione' },
  rhea: { fr: 'Rhéa', en: 'Rhea', es: 'Rea', de: 'Rhea', it: 'Rea', pt: 'Reia' },
  titan: { fr: 'Titan', en: 'Titan', es: 'Titán', de: 'Titan', it: 'Titano', pt: 'Titã' },
  japet: { fr: 'Japet', en: 'Iapetus', es: 'Jápeto', de: 'Iapetus', it: 'Giapeto', pt: 'Jápeto' },
  miranda: { fr: 'Miranda', en: 'Miranda', es: 'Miranda', de: 'Miranda', it: 'Miranda', pt: 'Miranda' },
  ariel: { fr: 'Ariel', en: 'Ariel', es: 'Ariel', de: 'Ariel', it: 'Ariel', pt: 'Ariel' },
  umbriel: { fr: 'Umbriel', en: 'Umbriel', es: 'Umbriel', de: 'Umbriel', it: 'Umbriel', pt: 'Umbriel' },
  titania: { fr: 'Titania', en: 'Titania', es: 'Titania', de: 'Titania', it: 'Titania', pt: 'Titânia' },
  oberon: { fr: 'Obéron', en: 'Oberon', es: 'Oberón', de: 'Oberon', it: 'Oberon', pt: 'Oberon' },
  triton: { fr: 'Triton', en: 'Triton', es: 'Tritón', de: 'Triton', it: 'Tritone', pt: 'Tritão' },
  charon: { fr: 'Charon', en: 'Charon', es: 'Caronte', de: 'Charon', it: 'Caronte', pt: 'Caronte' },
});
