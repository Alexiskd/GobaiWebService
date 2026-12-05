import type { fr } from './fr.ts';   // le français sert de modèle : mêmes clés dans chaque langue

/** Textes de l'interface en anglais, servis aussi à toute langue qui n'est pas traduite. */
export const en: typeof fr = {
  direct: 'Live',                    // badge du bandeau
  sujet: 'Live 3D solar system',     // sujet du site
  outils: 'Tools',                   // nom de la barre d'outils
  menu: 'Menu',                      // nom du bouton ⋯
  fermer: 'Close',                   // nom du bouton qui ferme une fenêtre
  distance: 'Distance',                     // distance de la caméra au centre de l'astre de référence (EF-106)
  relief: 'True relief',                    // seul niveau de relief, dans la fenêtre Informations (EF-1204)
  ombre: 'Shadow',                          // bouton d'état de la scène (6.5)
  telecharger: 'Download',                  // bouton de chaque fond de carte, dans la fenêtre Données (EF-207)
  chargement: 'Loading',                     // nom de la barre de l'écran de chargement, pour les lecteurs d'écran
  attribution: 'Data attribution',          // lien vers les sources des couches dessinées (EF-303)
  boutons: {   // libellés des boutons et des tuiles qui ouvrent une fenêtre
    astres: 'Bodies',                // ouvre la fenêtre des astres
    itineraire: 'Route',             // ouvre l'Itinéraire
    informations: 'Info',            // ouvre les Informations
    donnees: 'Data',                 // ouvre les Données
    node: 'Node',                    // ouvre Node
    galerie: 'Gallery',              // ouvre la Galerie
  },
  fenetres: {   // titres des fenêtres
    astres: 'Bodies',                // arbre des astres
    itineraire: 'Route',             // départ, arrivée, trajets
    informations: 'Information',     // fiche de l'astre suivi
    donnees: 'Data',                 // couches et fonds de carte
    node: 'Node',                    // sources, dépôts, paramètres
    galerie: 'Gallery',              // médias par famille d'astres
  },
  theme: {   // choix du thème, dans le menu
    titre: 'Theme',                  // titre du groupe
    auto: 'Auto',                    // suit l'heure locale
    jour: 'Day',                     // thème jour gardé
    nuit: 'Night',                   // thème nuit gardé
  },
};
