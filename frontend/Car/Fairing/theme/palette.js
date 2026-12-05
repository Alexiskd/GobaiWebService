/**
 * Palette « Orbite » : la seule source des couleurs de l'application (charte graphique, p. 4 à 6).
 * Chaque clé est le nom du jeton CSS : `bg` devient `--color-bg`, et la classe Tailwind `bg-bg`.
 */
export const palette = {
  /** Thème nuit, le thème par défaut : un fond presque noir qui prolonge l'espace. */
  nuit: {
    bg: '#05070D',                       // Fond : la page et la scène
    panel: '#0A0F1C',                    // Panneau : fenêtres, bandeau, menus
    raised: '#111A2E',                   // Surélevé : tuiles, champs, lignes actives
    ink: '#F4F7FF',                      // Encre : titres et texte
    soft: '#9DAAC4',                     // Doux : texte secondaire
    faint: '#68758E',                    // Estompé : repères décoratifs
    primary: '#8BAEFF',                  // Primaire : action, sélection
    'primary-light': '#B5CAFF',          // Clair : survol du bouton plein
    'primary-dark': '#5E82D5',           // Sombre : appui, variante
    'on-primary': '#08152C',             // Sur primaire : texte posé sur le bleu
    or: '#E8C46A',                       // Or : le Soleil, les frontières, les sites de référence (charte p. 6)
    violet: '#B39AFF',                   // Violet : les satellites naturels (charte p. 6)
    edge: 'rgba(177, 199, 255, 0.17)',   // Bord de panneau
    rule: 'rgba(177, 199, 255, 0.14)',   // Filet de séparation
    hover: 'rgba(139, 174, 255, 0.10)',  // Survol : voile bleu à 10 %
    shadow: 'rgba(0, 0, 0, 0.5)',        // Ombre portée : noir à 50 %, relevé sur le dessin du bandeau (charte p. 4)
  },
  /** Thème jour : blanc gris, jamais blanc pur. Seules les couleurs qui changent avec le thème sont écrites ici. */
  jour: {
    bg: '#EEF2F9',                       // Fond
    panel: '#F9FBFF',                    // Panneau
    raised: '#E4EAF5',                   // Surélevé
    ink: '#10162A',                      // Encre
    soft: '#4A5672',                     // Doux
    faint: '#8B96A9',                    // Estompé
    primary: '#3D63C9',                  // Primaire : le bleu de la marque en version jour (charte p. 6)
    'on-primary': '#F9FBFF',             // Sur primaire : le panneau du jour, lisible à 5,3 : 1 sur ce bleu
    or: '#876510',                       // Or du jour, lisible à 5,2 : 1 sur le panneau
    violet: '#6B4FD0',                   // Violet du jour, lisible à 5,5 : 1 sur le panneau
    edge: 'rgba(74, 86, 114, 0.17)',     // Bord de panneau : le doux du jour à 17 %, relevé sur le dessin du bandeau (charte p. 4)
    rule: 'rgba(74, 86, 114, 0.14)',     // Filet de séparation : le doux du jour à 14 %
    hover: 'rgba(61, 99, 201, 0.10)',    // Survol : le bleu du jour à 10 %
    shadow: 'rgba(16, 22, 42, 0.16)',    // Ombre portée : l'encre du jour à 16 %, relevée sur le même dessin
  },
  /**
   * Cartographie (charte p. 6) : rues, frontières et littoraux en gris neutres, du plus important (blanc) au plus discret,
   * sans aucun bleu pour ne pas concurrencer l'imagerie. Les mêmes dans les deux thèmes : ils sont posés sur le globe.
   */
  carto: {
    g100: '#FFFFFF',                     // le trait le plus important
    g90: '#ECECEC',                      // gris 90
    g80: '#DCDCDC',                      // gris 80
    g70: '#CCCCCC',                      // gris 70
    g60: '#BDBDBD',                      // gris 60
    g50: '#A8A8A8',                      // gris 50
    g40: '#949494',                      // gris 40
    g30: '#7A7A7A',                      // le trait le plus discret
    nacre: '#EEEAE0',                    // Nacre : blanc légèrement chaud pour les traits discrets posés sur le globe
  },
  /** Les deux seules couleurs hors palette (charte p. 4) : elles ne changent pas avec le thème. */
  marque: {
    infinity: '#0000FF',                 // Signe ∞ devant le nom : bleu pur
    live: '#FF3B30',                     // Badge « En direct » : rouge
  },
};
