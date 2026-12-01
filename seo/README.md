# Référencement technique

## Déjà intégré au dépôt

- Canonicalisation HTTP vers `https://www.gobaispace.com` (301, `backend/src/common/canonical-url.ts`) : pages d'astres ramenées à leur slug, slash final retiré ; la casse des autres chemins est gardée (fichiers Vite).
- Contenu `#seo` gardé dans le DOM après le montage de React (rendu inerte), pour que Google l'indexe après exécution du JavaScript ; aucune liste de mots-clés dans le texte.
- Pages des astres pré-générées par `frontend/scripts/generate-seo-pages.mjs` après compilation backend.
- Sitemap construit depuis `BODY_PAGES` et `WINDOW_PAGES` (source backend), avec `lastmod` issu du dernier commit Git lorsque disponible.
- GEO (assistants IA) : `robots.txt`, `/llms.txt` et `/llms-full.txt` sont générés depuis le code (`backend/src/common/ai-bots.ts`, `renderLlms` dans `body-pages.ts`), au build et par le serveur : plus de fichier à tenir à jour à la main. Tous les robots IA connus (ClaudeBot, Claude-SearchBot, Claude-User, GPTBot, OAI-SearchBot, ChatGPT-User, PerplexityBot, Perplexity-User, Google-Extended, Applebot-Extended, Meta, Amazonbot, DuckAssistBot, MistralAI-User, CCBot, Cohere) sont autorisés hors `/api/`.
- Mots-clés IA : catégories `intelligence_artificielle` / `artificial_intelligence` du catalogue (`seo/gobai-seo-keywords-fr-en.json`), rattachées à l'accueil ; `llms.txt` contient une section « Intelligence artificielle » et la liste des domaines (gobaispace.com, .fr, .store, .info).
- Multilingue : noms des astres en 10 langues (`backend/src/services/core/data/body-names-i18n.ts`, alternateName du JSON-LD) et mots-clés 3D/IA en espagnol, allemand, italien, portugais, russe, chinois, japonais et arabe (catégorie `noms_multilingues` du catalogue) ; une expression par langue est ajoutée à la balise keywords de chaque page.
- Chaque page existe en Markdown (`/mars.md`, `/index.md` pour l'accueil), annoncé dans l'en-tête HTTP `Link` ; un client qui envoie `Accept: text/markdown` reçoit le Markdown à l'adresse de la page (même contenu, autre format : pas de cloaking).
- Visites des robots IA tracées dans les journaux de Render : chercher `[GEO]` (ex. `[GEO] ClaudeBot (Anthropic, entraînement) GET /mars`).
- `seo/baseline.md` sert de fiche de mesure initiale ; renseigner les vraies mesures.
- IndexNow : définir `INDEXNOW_KEY` dans Render (8 à 128 caractères, lettres, chiffres, tirets). Le serveur sert `/<clé>.txt` et soumet toutes les pages du sitemap une minute après chaque démarrage en production (`backend/src/common/indexnow.ts`). Le workflow GitHub reste pour un envoi manuel (secret `INDEXNOW_KEY` requis).

## Commandes

```bash
npm run build
npm run seo:indexnow
```

## Contrôles après déploiement

```bash
curl -I https://gobai-space.onrender.com/jupiter
curl -I https://www.gobaispace.com/Jupiter/
curl -A Googlebot https://www.gobaispace.com/jupiter
curl https://www.gobaispace.com/robots.txt
curl https://www.gobaispace.com/llms.txt
curl -H 'Accept: text/markdown' https://www.gobaispace.com/jupiter
curl -I -A ClaudeBot https://www.gobaispace.com/jupiter
curl https://www.gobaispace.com/sitemap.xml
```

Les mesures Search Console, PageSpeed, l'indexation réelle, la validation Rich Results et les backlinks ne peuvent pas être fabriqués par le build : les relever dans les outils propriétaires et les consigner dans `baseline.md` puis dans un journal hebdomadaire.
