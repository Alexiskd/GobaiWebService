/** Fenêtres de l'application (cahier des charges, 6.4). Chacune reste vide sous son titre jusqu'au lot qui la remplit. */
export const fenetres = ['astres', 'itineraire', 'informations', 'donnees', 'node', 'galerie'] as const;

/** Identifiant d'une fenêtre. C'est aussi son adresse : « /galerie » pour la Galerie (4.1). */
export type IdFenetre = (typeof fenetres)[number];

/** Fenêtres ouvertes par un bouton de la barre d'outils, dans l'ordre de la charte (p. 9) : Astres, Trajet, Infos. */
export const fenetresDeLaBarre = ['astres', 'itineraire', 'informations'] as const;

/** Fenêtres ouvertes par le menu, dans l'ordre retenu : Données, Node, Galerie. */
export const fenetresDuMenu = ['donnees', 'node', 'galerie'] as const;

/** Fenêtre désignée par une adresse du site ; aucune pour l'accueil ou pour une adresse qui n'est pas une fenêtre. */
export function fenetreDe(chemin: string): IdFenetre | null {
  const nom = chemin.replace(/^\/+|\/+$/g, '');                   // « /galerie/ » devient « galerie »
  return fenetres.find((fenetre) => fenetre === nom) ?? null;     // une fenêtre connue, ou aucune
}

/** Adresse d'une fenêtre ; celle de l'accueil quand aucune n'est ouverte. */
export function adresseDe(fenetre: IdFenetre | null): string {
  return fenetre ? `/${fenetre}` : '/';                           // « /galerie », ou « / »
}

let ouverte: IdFenetre | null = null;       // fenêtre ouverte : une seule à la fois
const abonnes = new Set<() => void>();      // composants à prévenir quand elle change

/** Fenêtre ouverte en ce moment, ou aucune. */
export function fenetreOuverte(): IdFenetre | null {
  return ouverte;                                                 // lue par les composants à chaque rendu
}

/** Abonne un composant aux changements de fenêtre ; rend de quoi le désabonner. */
export function sAbonner(abonne: () => void): () => void {
  abonnes.add(abonne);                                            // prévenu à chaque changement
  return () => {   // désabonnement
    abonnes.delete(abonne);                                       // le composant a quitté l'écran
  };
}

/** Change la fenêtre ouverte et prévient les composants, sans toucher à l'adresse. */
function montrer(fenetre: IdFenetre | null): void {
  ouverte = fenetre;                                              // nouvelle fenêtre, ou aucune
  for (const abonne of abonnes) abonne();                         // les composants se redessinent
}

/** Ouvre une fenêtre, ou les ferme toutes ; l'adresse suit, pour que chaque vue ait la sienne (4.1). */
export function ouvrir(fenetre: IdFenetre | null): void {
  if (fenetre === ouverte) return;                                // rien ne change
  history.pushState(null, '', adresseDe(fenetre));                // le bouton Précédent du navigateur reviendra à la vue d'avant
  montrer(fenetre);                                               // la fenêtre s'affiche
}

/** Ouvre la fenêtre si elle est fermée, la ferme si elle est ouverte. */
export function basculer(fenetre: IdFenetre): void {
  ouvrir(ouverte === fenetre ? null : fenetre);                   // un même bouton ouvre et ferme
}

/** Au démarrage : ouvre la fenêtre de l'adresse demandée, puis suit les boutons Précédent et Suivant du navigateur. */
export function suivreLAdresse(): void {
  montrer(fenetreDe(location.pathname));                          // « /galerie » ouvre la Galerie dès l'arrivée
  addEventListener('popstate', () => {   // Précédent ou Suivant
    montrer(fenetreDe(location.pathname));                        // la fenêtre suit l'adresse
  });
}
