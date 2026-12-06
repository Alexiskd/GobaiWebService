# Go白ناन्टех · Gobai Web Service

Système solaire 3D en direct, à l'échelle 1:1, en ligne sur [www.gobaispace.com](https://www.gobaispace.com).

Le projet est rebâti de zéro à partir de son cahier des charges et de sa charte graphique, en 13 lots.
Le journal des décisions et des questions ouvertes est dans [`docs/decisions.md`](docs/decisions.md).

## Organisation

| Dossier | Rôle |
| --- | --- |
| `backend/` | Serveur NestJS : API unique sous `/api/v1`, et service du frontend compilé |
| `backend/paquets/` | Paquets de tuiles hébergés dans le projet (EF-313) : un fichier par source, ses premiers niveaux ; refaits par `npm run paquets --workspace backend`, avec le réseau |
| `backend/src/contrat/` | Formes échangées entre le serveur et le frontend, écrites une seule fois |
| `backend/src/astres/` | Domaine Astres : `catalogue/` (annexe B, astres écrits en dur, rotation des astres cartographiés, atmosphères des planètes solides, modèles 3D de Phobos et Deimos), `sources/` (listings Horizons et USGS, cache disque), `calcul/` (calcul képlérien, rotation des astres, listing servi sous `/api/v1/astres`) |
| `backend/src/cartes/` | Domaine Cartes : relief, ombre (lumières de la nuit et nuages) et noms des continents de chaque astre, emprises des pays, servis avec le listing ; frontières et littoraux de World Atlas, servis sous `/api/v1/cartes/traits` ; `paquets/`, paquets de tuiles servis sous `/api/v1/cartes/paquets` et leur fabrication ; `couches/`, couches de carte et calques de chaque astre, table de priorité de leurs sources, carte marine, mosaïques de NASA Trek des autres astres solides et de l'USGS des satellites que Trek ne publie pas ; `altitudes/`, relief des astres de NASA Trek réencodé en Terrarium et gardé dans BP, servi sous `/api/v1/cartes/relief` |
| `frontend/Car/` | Sources du frontend (React, Vite) |
| `frontend/Car/Fairing/` | Interface : `theme/` (palette Orbite, seule source des couleurs, thèmes jour et nuit, typographie), `kit/` (classes `g-` et icônes), `hud/` (éléments posés devant la scène), `fenetres/` (fenêtres et leurs adresses), `langues/` (textes en français et en anglais), `chargement/` (écran de chargement) |
| `frontend/Car/engines/` | Moteurs de rendu : `render-quality/` (budgets, cadence, mesures et paliers thermiques), `systeme-solaire/` (scène three.js, WebGPU ou WebGL 2, astre cadré selon l'adresse, bouton Ombre, atmosphères de Vénus, de la Terre et de Mars, modèles de Phobos et Deimos), `astre-solide/` (globe CesiumJS, le même pour tous les astres solides, sans Cesium ion : `imagerie/`, fusion des sources de chaque couche dans leur grille de tuiles, carte marine, teinte et fondu aux pôles, lumières de la nuit ou nuit noire, nuages et carte du monde téléchargée ; `calques/`, frontières, littoraux, rues et routes ; `relief/`, altitudes Terrarium posées au zoom, dans les deux grilles ; noms des continents) |
| `frontend/Car/Computing/` | Adaptateurs client de l'API |
| `frontend/public/` | Logo, icônes, manifeste, fichiers de validation ; `textures/` : images importées dans le projet, comme les nuages de la Terre et les couleurs de la Lune et de Vénus ; `modeles/` : modèles 3D de Phobos et de Deimos |
| `docs/` | Décisions prises au fil des lots |

## Commandes

Depuis la racine du dépôt, avec Node 24 :

```bash
npm run build   # installe les dépendances, compile le frontend (Vite) puis le backend
npm start       # démarre le serveur : http://localhost:3001
npm test        # tests unitaires, puis tests du site démarré (console de Chrome comprise)
```

## Déploiement sur Render

Un seul web service, `gobai-space`, déployé depuis la branche `main`.

| Réglage | Valeur |
| --- | --- |
| Build Command | `npm run build` |
| Start Command | `npm start` |
| Health Check Path | `/api/v1/health` |
| Version de Node | lue dans `.node-version` |

Variables d'environnement (aucune clé dans le dépôt) :

| Variable | Rôle | Valeur par défaut |
| --- | --- | --- |
| `PORT` | Port d'écoute, fourni par Render | `3001` |
| `VISITEURS_MAX` | Visiteurs simultanés acceptés ; au-delà, la page d'attente répond | `300` |
| `RENDER_GIT_COMMIT` | Commit déployé, fourni par Render : il sert de version du site | empreinte de la page |
| `CACHE_ASTRES` | Dossier du cache disque des listings d'astres | `backend/cache` |
| `HORIZONS_URL`, `USGS_URL` | Adresses des listings des orbites et des paramètres physiques ; les tests les remplacent par de fausses sources | API Horizons du JPL, table des rayons de l'USGS |
| `DATABASE_URL` | Adresse de BP, la base Render du projet : relief des astres de NASA Trek, celui de la Lune préchargé | aucune : relief gardé en mémoire seulement |

À chaque redéploiement, les pages déjà ouvertes se rechargent d'elles-mêmes.

## Méthode

Un lot, une branche, une pull request. Chaque PR cite les exigences qu'elle traite (EF-…, ENF-…),
passe la CI (build, tests, console vide) et n'entre dans `main` qu'avec l'accord du porteur du projet.
