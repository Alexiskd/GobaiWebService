import { writeFileSync } from 'node:fs';                        // écriture du fichier de jetons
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

export default defineConfig({   // configuration lue par Vite
  plugins: [orbite(), tailwindcss()],                           // la palette d'abord, Tailwind ensuite
  esbuild: { jsx: 'automatic' },                                // JSX de React compilé par Vite, sans greffon
  resolve: {   // résolution des imports
    alias: [{ find: /^three$/, replacement: 'three/webgpu' }],  // une seule copie de three.js : les extensions qui importent « three » reçoivent la version WebGPU
  },
  build: {   // réglages du build
    chunkSizeWarningLimit: 900,                                 // three.js pèse 836 ko et se charge à part, après l'interface
    rollupOptions: {   // entrées du build
      input: { index: chemin('./index.html'), attente: chemin('./attente.html') },   // deux pages : l'application et la page d'attente
    },
  },
  server: {   // serveur de développement
    proxy: { '/api': 'http://localhost:3001' },                 // en développement, /api va au serveur NestJS
  },
});
