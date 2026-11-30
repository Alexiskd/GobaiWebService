// Point d'entrée de l'application Gobai en mode site statique.
// Rendu identique à three.js 0.128 (couleurs et lumières), avant tout autre import : voir legacyLook.js.
import './Engine/shared/lib/three/legacyLook.js';
// Importe la feuille de style de l'interface (Tailwind CSS, compilée au build) et celle des éléments du moteur 3D.
import './Fairing/theme/app.css';
import './Fairing/theme/scene.css';
import { createRoot } from 'react-dom/client';
import App from './Fairing/App.jsx';
import { hideSeoShell, setAppRoot, unmountApp } from './Engine/shared/lib/app/appRoot.jsx';
import { purgeStoredTiles } from './Engine/AstreSolideEngine/PerfEngine/storagePurge.jsx';
// Interface fixe sur téléphone : ni zoom de la page, ni décalage après le clavier.
import { installFixedViewport } from './Engine/shared/lib/device/fixedViewport.jsx';

// Nettoie les anciens caches incompatibles puis monte l'application côté navigateur.
purgeStoredTiles();
// Bloque le zoom de la page et remet l'interface en place après la fermeture du clavier.
installFixedViewport();
const root = setAppRoot(createRoot(document.getElementById('root')));
root.render(<App />);
hideSeoShell();

// Le service worker ne met en cache que les ressources statiques de cette version.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

// Arrête proprement le moteur WebGL à la fermeture de la page.
window.addEventListener('pagehide', unmountApp, { once: true });
