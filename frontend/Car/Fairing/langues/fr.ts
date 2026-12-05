/** Textes de l'interface en français. Le nom de l'application n'y figure pas : il ne se traduit jamais (ENF-31). */
export const fr = {
  direct: 'En direct',                      // badge du bandeau, écrit en capitales par le style
  sujet: 'Système solaire 3D en direct',    // sujet du site, lu dans le bandeau par les moteurs de recherche et les lecteurs d'écran (ENF-61)
  outils: 'Outils',                         // nom de la barre d'outils, pour les lecteurs d'écran
  menu: 'Menu',                             // nom du bouton ⋯
  fermer: 'Fermer',                         // nom du bouton qui ferme une fenêtre
  distance: 'Distance',                     // distance de la caméra au centre de l'astre de référence (EF-106)
  relief: 'Relief réel',                    // seul niveau de relief, dans la fenêtre Informations (EF-1204)
  ombre: 'Ombre',                           // bouton d'état de la scène : active ou retire l'ombre des astres (6.5)
  telecharger: 'Télécharger',               // bouton de chaque fond de carte, dans la fenêtre Données (EF-207)
  chargement: 'Chargement',                  // nom de la barre de l'écran de chargement, pour les lecteurs d'écran
  attribution: 'Attribution des données',   // lien vers les sources des couches dessinées (EF-303)
  boutons: {   // libellés des boutons et des tuiles qui ouvrent une fenêtre (charte p. 9)
    astres: 'Astres',                       // ouvre la fenêtre des astres
    itineraire: 'Trajet',                   // ouvre l'Itinéraire
    informations: 'Infos',                  // ouvre les Informations
    donnees: 'Données',                     // ouvre les Données
    node: 'Node',                           // ouvre Node
    galerie: 'Galerie',                     // ouvre la Galerie
  },
  fenetres: {   // titres des fenêtres (cahier des charges, 6.4)
    astres: 'Astres',                       // arbre des astres
    itineraire: 'Itinéraire',               // départ, arrivée, trajets
    informations: 'Informations',           // fiche de l'astre suivi
    donnees: 'Données',                     // couches et fonds de carte
    node: 'Node',                           // sources, dépôts, paramètres
    galerie: 'Galerie',                     // médias par famille d'astres
  },
  theme: {   // choix du thème, dans le menu
    titre: 'Thème',                         // titre du groupe
    auto: 'Auto',                           // suit l'heure locale
    jour: 'Jour',                           // thème jour gardé
    nuit: 'Nuit',                           // thème nuit gardé
  },
};
