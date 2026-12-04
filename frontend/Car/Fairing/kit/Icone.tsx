/** Icônes du kit (charte p. 9) : au trait, dans un carré de 1 em, de la couleur du texte qui les porte. */

/** Trois points : le menu. */
export function IconeMenu() {
  return (
    // carré de 1 em, ignoré des lecteurs d'écran : le bouton porte déjà son nom
    <svg viewBox="0 0 16 16" fill="currentColor" aria-hidden="true" className="size-[1em]">
      {/* point de gauche */}
      <circle cx="2.5" cy="8" r="1.4" />
      {/* point du milieu */}
      <circle cx="8" cy="8" r="1.4" />
      {/* point de droite */}
      <circle cx="13.5" cy="8" r="1.4" />
    </svg>
  );
}

/** Croix : fermer une fenêtre. */
export function IconeFermer() {
  return (
    // deux traits croisés, aux bouts arrondis
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true" className="size-[1em]">
      {/* les deux diagonales */}
      <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
    </svg>
  );
}

/** Coche : le choix en cours dans un menu. */
export function IconeCoche() {
  return (
    // un trait en deux segments, aux angles arrondis
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-[1em]">
      {/* la coche */}
      <path d="M3 8.5l3.2 3.2L13 4.8" />
    </svg>
  );
}
