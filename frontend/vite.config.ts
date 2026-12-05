import { cpSync, writeFileSync } from 'node:fs';                // écriture du fichier de jetons, copie des fichiers de CesiumJS
import { createRequire } from 'node:module';                    // résolution d'un paquet installé
import { dirname, join, resolve } from 'node:path';            // assemblage de chemins
import { fileURLToPath } from 'node:url';                       // chemin de fichier à partir d'une adresse
import tailwindcss from '@tailwindcss/vite';                    // Tailwind CSS v4 pour Vite
import { defineConfig, type Plugin } from 'vite';               // configuration typée de Vite
import { palette } from './Car/Fairing/theme/palette.js';       // palette Orbite, seule source des couleurs
import { amorce } from './Car/Fairing/theme/theme.ts';          // script qui pose le thème de l'heure
import { jetonsCss } from './Car/Fairing/theme/variables.js';   // traduction de la palette en jetons CSS

/** Chemin d'un fichier du frontend, à partir de ce dossier. */
function chemin(fichier: string): string {
  return fileURLToPath(new URL(fichier, import.meta.url));      // indépendant du dossier de travail
}

/** Dossier compilé de CesiumJS : ses Workers, ses Assets et ses bibliothèques tierces sont servis tels quels, à côté du site. */
const CESIUM = join(dirname(createRequire(import.meta.url).resolve('cesium/package.json')), 'Build', 'Cesium');

/** Copie dans le site compilé, sous « /cesium/ », les fichiers que CesiumJS charge lui-même pendant la visite. */
function cesium(): Plugin {
  let sortie = '';                                              // dossier du site compilé
  return {   // greffon Vite
    name: 'gobai-cesium',                                       // nom affiché par Vite en cas d'erreur
    apply: 'build',                                             // en développement, Vite sert ces fichiers depuis node_modules
    configResolved(config) {   // configuration connue
      sortie = resolve(config.root, config.build.outDir);       // dossier de sortie, chemin absolu
    },
    closeBundle() {   // fin du build
      for (const dossier of ['Workers', 'ThirdParty', 'Assets']) cpSync(join(CESIUM, dossier), join(sortie, 'cesium', dossier), { recursive: true });   // tâches de fond, décodeurs, données astronomiques
    },
  };
}

/** Branche la palette Orbite sur le build : jetons CSS, couleur de thème et thème de l'heure dans chaque page. */
function orbite(): Plugin {
  return {   // greffon Vite
    name: 'gobai-orbite',                                       // nom affiché par Vite en cas d'erreur
    buildStart() {   // au début de chaque build
      writeFileSync(chemin('./Car/Fairing/theme/orbite.css'), jetonsCss(palette));   // écrit les jetons avant la lecture de app.css
    },
    transformIndexHtml() {   // pour chaque page HTML
      return [   // balises ajoutées à l'en-tête, dans cet ordre
        { tag: 'meta', attrs: { name: 'theme-color', content: palette.nuit.bg }, injectTo: 'head' },   // barre du navigateur à la couleur du fond, nuit par défaut
        { tag: 'script', children: amorce(), injectTo: 'head' },                                       // thème de l'heure posé avant le premier affichage
      ];
    },
  };
}

export default defineConfig(({ command }) => ({   // configuration lue par Vite, selon le build ou le développement
  plugins: [orbite(), tailwindcss(), cesium()],                 // la palette d'abord, Tailwind ensuite, CesiumJS à la fin du build
  define: { CESIUM_BASE_URL: JSON.stringify(command === 'build' ? '/cesium/' : `/@fs${CESIUM}/`) },   // adresse d'où CesiumJS charge ses fichiers
  esbuild: { jsx: 'automatic' },                                // JSX de React compilé par Vite, sans greffon
  resolve: {   // résolution des imports
    alias: [{ find: /^three$/, replacement: 'three/webgpu' }],  // une seule copie de three.js : les extensions qui importent « three » reçoivent la version WebGPU
  },
  build: {   // réglages du build
    chunkSizeWarningLimit: 6000,                                // three.js et CesiumJS pèsent plusieurs mégaoctets et se chargent à part, après l'interface
    rollupOptions: {   // entrées du build
      input: { index: chemin('./index.html'), attente: chemin('./attente.html') },   // deux pages : l'application et la page d'attente
    },
  },
  server: {   // serveur de développement
    proxy: { '/api': 'http://localhost:3001' },                 // en développement, /api va au serveur NestJS
  },
}));
