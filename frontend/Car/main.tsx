import { StrictMode } from 'react';                      // contrôles supplémentaires de React en développement
import { createRoot } from 'react-dom/client';           // point de montage de React
import './Fairing/theme/app.css';                        // styles : Tailwind et jetons de la palette Orbite
import { suivreLeDirect } from './Computing/direct';     // lien permanent avec le serveur
import { Fairing } from './Fairing/Fairing';             // interface de l'application

const racine = document.getElementById('racine');        // conteneur prévu dans index.html
if (racine) {   // la page contient bien le conteneur
  createRoot(racine).render(                             // dessine l'interface dans le conteneur
    <StrictMode>
      <Fairing />
    </StrictMode>,
  );
}
suivreLeDirect();                                        // compte ce visiteur et recharge la page après un redéploiement
