# Journal des décisions

Ce journal garde ce qui a été tranché pendant la reconstruction de GobaiWebService, et ce qui reste ouvert.
Il complète les deux documents de référence : le cahier des charges (v1.0, 4 décembre 2026) pour le fonctionnel,
la charte graphique (v1, décembre 2026) pour le visuel. Quand une décision change une exigence, elle est notée ici
puis reportée dans le cahier des charges (12.4).

## Règles de départ (4 décembre 2026)

- Le dépôt repart du README seul. L'ancien code n'est pas repris depuis l'historique.
- La colonne « État » du cahier des charges décrit l'ancienne version : elle est ignorée. Les priorités sont gardées.
- Le chapitre 13 (hors périmètre) liste ce qui ne doit jamais être recréé.
- Le cahier des charges fait foi pour le fonctionnel, la charte pour le visuel ; dans la charte, la palette Orbite tranche.
- Si les deux documents se contredisent, ou si un point n'est couvert par aucun, la question est posée. Rien n'est inventé.
- Les questions de l'annexe C sont posées avant le lot qu'elles concernent.
- Un lot, une branche, une pull request. Aucune fusion sans l'accord du porteur.

## Plan

13 lots dans l'ordre du porteur, découpés en 41 PR pour rester relisibles (cahier des charges, 15.1) :
socle (1), Fairing (3), système solaire (4), Terre (5), autres astres solides (5), géantes, anneaux et Soleil (4),
navigation et caméra (3), itinéraire et position (4), LiDAR (2), gravité (2), assistant, Galerie, Caractéristiques
et Node (4), dons, pages légales et référencement (3), recette (1).

Quatre ajustements à l'ordre de départ :

- render-quality et une caméra de base entrent au lot 3 ; le lot 7 garde les règles de caméra.
- Le catalogue (5.2) et l'écran de chargement (5.15) vont au lot 3.
- Les balises de base et les fichiers de validation sont posés dès le lot 1 ; le reste du référencement au lot 12.
- Les exigences « Souhaité » passent en dernière PR de leur lot.

Hors de cette reconstruction : la migration vers la stack GO- et les applications Android et iOS (lots M et N de la feuille de route).

## Décisions

| Date | Lot | Décision | Origine |
| --- | --- | --- | --- |
| 4 déc. 2026 | Tous | Le site est reconstruit en ligne : dès la fusion du lot 1, la page vide remplace l'ancienne version | « oui » du porteur à la proposition du plan |
| 4 déc. 2026 | Tous | Découpage en 41 PR ; pour un fichier nouveau, la PR donne son rôle et son nombre de lignes | « oui » du porteur |
| 4 déc. 2026 | Tous | Une CI GitHub rejoue le build et les tests, console de Chrome comprise, avant chaque question de fusion | « oui » du porteur |
| 4 déc. 2026 | 1 | Fichiers repris du commit `305a9b5` (PR n° 357) : `logo.png`, `logo.webp`, `icon-192.png`, `icon-512.png`, `icon-512-maskable.png`, `favicon-32.png`, `apple-touch-icon.png`, `google4bd76cc8f8a2d101.html`, `yandex_f7b553d45b571755.html` | Prompt de reconstruction, étendu par le « oui » du porteur |
| 4 déc. 2026 | 1 | TypeScript partout ; `palette.js` garde le nom cité par la charte | Charte p. 2 et 10 |
| 4 déc. 2026 | 1 | Manifeste en `#05070D` : la palette Orbite l'emporte sur les anciennes valeurs ; l'icône garde son fond `#0C0F20` | Charte p. 10, règle du prompt |
| 4 déc. 2026 | 1 | Les couleurs sont écrites une seule fois, dans `palette.js` ; les jetons CSS en sont tirés au build | Charte p. 10 |
| 4 déc. 2026 | 1 | Version du site : le commit déployé par Render ; les pages ouvertes se rechargent quand elle change, une seule fois par version | ENF-23 |
| 4 déc. 2026 | 1 | Le lien du manifeste reste relatif, les autres liens de `index.html` sont absolus : en adresse absolue, le navigateur refuse le manifeste hors de www.gobaispace.com et l'écrit dans la console | ENF-21 (Indispensable) passe avant ENF-62 (Important) ; à confirmer par le porteur |
| 4 déc. 2026 | 1 | Pas de `render.yaml` tant que le service gobai-space n'est pas visible : les commandes de build et de démarrage gardent leurs noms | Service Render introuvable depuis le connecteur |
| 4 déc. 2026 | 1 | Tests écrits avec le lanceur de Node, sans dépendance ; Chrome est piloté directement pour vérifier la console | ENF-21, ENF-52 |
| 4 déc. 2026 | 6, 4 | EF-501 et ENF-13 décrivent des corrections de l'ancienne version : ils sont lus comme « ne doit pas se produire » | Règle du prompt |

## Valeurs provisoires

| Sujet | Valeur posée | À confirmer |
| --- | --- | --- |
| Plafond de visiteurs simultanés | 300, réglable par la variable `VISITEURS_MAX` | Le nombre voulu (chapitre 10) |
| Page d'attente | En français seulement | Les langues de l'interface (lot 2) |
| Manifeste | Affichage `standalone`, nom complet aussi en nom court | À l'usage sur téléphone |

## Questions ouvertes

### Avant ou pendant le lot 1

- Sur quel compte Render sont le service gobai-space et la base BP ? Ils n'apparaissent pas dans l'espace du connecteur.
- Les deux PDF de référence peuvent-ils être versionnés dans `docs/`, le dépôt étant public ?
- Deux anciennes PR restent ouvertes sur l'ancien code (n° 348 et n° 353) : à fermer ?

### Contradictions relevées, avec la lecture proposée

| Lot | Sujet | Les deux textes | Lecture proposée |
| --- | --- | --- | --- |
| 2 | Barre d'outils | EF-1301 veut Node et Données en boutons directs ; 6.2 et la charte (p. 8-9) montrent Astres, Trajet, Infos, Ombre et ⋯ | Suivre la charte (V2) |
| 2 | Assistant | EF-1000 le place dans un rail à gauche, toujours présent ; la charte (p. 9) veut les panneaux à droite et ne le dessine pas | À trancher |
| 2 | « En direct » | EF-107 l'affiche toujours ; la charte (p. 4) en thème nuit seulement | Suivre la charte |
| 2, 12 | « Système solaire 3D » dans le bandeau | Demandé par ENF-61 ; absent du bandeau de la charte | Titre lu par les moteurs et les lecteurs d'écran, sans texte de la couleur du fond |
| 3 | Distance affichée | « Astre le plus lourd le plus proche » (EF-106) ; « centre de l'astre le plus proche » (charte p. 7) | À trancher |
| 4 | Frontières | En or (charte p. 6 et 9) ; en gris (charte, Cartographie, et EF-306) | Gris sur le globe |
| 4 | Nuages | Gardés par EF-310 ; nuages en temps réel retirés au chapitre 13 | Nuages fixes |
| 5 | Satellites sans carte | Non affichés par défaut (EF-203) ; « présents » (annexe B) | Dans le catalogue et Paramètres, masqués par défaut |
| 9 | LiDAR en surfaces pleines | Option désactivée par défaut (EF-605) ; « aucun interrupteur de calque » (4.1) | À trancher |

### Annexe C et points manquants, par lot

- **Lot 2** : V2 ; place des boutons Rotation, Cadenas, Verrouillage, E = mc², Mème, Galerie et Don ; le bouton Ombre choisit-il aussi le thème ; langues de l'interface ; sons ; « 54 px avec l'astre visé » (charte p. 3).
- **Lot 3** : V5 ; secours si Horizons ou USGS ne répondent pas au démarrage ; vidéo Artemis II à fournir.
- **Lot 4** : V4, V6 ; licence de Sentinel-2 EOX à vérifier ; liste des sources par pays.
- **Lot 5** : V10 et lieu d'hébergement des packs ; BP en schéma neuf ou données gardées ; Phobos et Deimos affichés par défaut.
- **Lot 7** : V3, V7 ; aspect de la navball, absente de la charte.
- **Lot 8** : moteur d'itinéraire et recherche d'adresses (aucune source au chapitre 8) ; identifiants des partenaires de réservation.
- **Lot 10** : image du Mème à fournir.
- **Lot 11** : V8, V9 ; ce que l'assistant ne peut pas actionner ; envoi des médias de la Galerie.
- **Lot 12** : V13, V14 ; textes légaux et CGV ; forme de la fenêtre de don ; images de partage par astre ; adresse du sitemap dans `robots.txt`.
- V1, V11 et V12 sont réglés par les règles de départ.
