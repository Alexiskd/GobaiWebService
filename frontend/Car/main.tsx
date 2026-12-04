import { StrictMode } from 'react';                                  // contrôles supplémentaires de React en développement
import { createRoot } from 'react-dom/client';                       // point de montage de React
import './Fairing/theme/app.css';                                    // styles : Tailwind, police, kit et jetons de la palette Orbite
import { suivreLeDirect } from './Computing/direct.ts';              // lien permanent avec le serveur
import { Fairing } from './Fairing/Fairing.tsx';                     // interface de l'application
import { suivreLAdresse } from './Fairing/fenetres/fenetres.ts';     // fenêtre de l'adresse demandée
import { langue } from './Fairing/langues/langues.ts';               // langue de la visite
import { suivreLeTheme } from './Fairing/theme/theme.ts';            // thème gardé, ou celui de l'heure locale

document.documentElement.lang = langue;                              // la page annonce la langue de l'interface, celle du navigateur (ENF-31)
suivreLeTheme();                                                     // thème choisi ou thème de l'heure, puis fondu à chaque changement
suivreLAdresse();                                                    // « /galerie » ouvre la Galerie ; Précédent et Suivant changent de vue (4.1)
const racine = document.getElementById('racine');                    // conteneur prévu dans index.html
if (racine) {   // la page contient bien le conteneur
  createRoot(racine).render(                                         // dessine l'interface dans le conteneur
    <StrictMode>
      <Fairing />
    </StrictMode>,
  );
}
suivreLeDirect();                                                    // compte ce visiteur et recharge la page après un redéploiement
