/**
 * Palette « Orbite » : la seule source des couleurs de l'application (charte graphique, p. 5).
 * Chaque clé est le nom du jeton CSS : `bg` devient `--color-bg`, et la classe Tailwind `bg-bg`.
 */
export const palette = {
  /** Thème nuit, le thème par défaut : un fond presque noir qui prolonge l'espace. */
  nuit: {
    bg: '#05070D',               // Fond : la page et la scène
    panel: '#0A0F1C',            // Panneau : fenêtres, bandeau, menus
    raised: '#111A2E',           // Surélevé : tuiles, champs, lignes actives
    ink: '#F4F7FF',              // Encre : titres et texte
    soft: '#9DAAC4',             // Doux : texte secondaire
    faint: '#68758E',            // Estompé : repères décoratifs
    primary: '#8BAEFF',          // Primaire : action, sélection
    'primary-light': '#B5CAFF',  // Clair : survol du bouton plein
    'primary-dark': '#5E82D5',   // Sombre : appui, variante
    'on-primary': '#08152C',     // Sur primaire : texte posé sur le bleu
  },
};
