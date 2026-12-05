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
- Si les deux documents se contredisent, ou si un point n'est couvert par aucun, rien n'est inventé au-delà du nécessaire.
- Depuis le 4 décembre 2026 à 15 h, le porteur ne veut plus de question. Pour une contradiction, un point manquant ou une question de l'annexe C, la lecture qui invente le moins est retenue, notée dans ce journal avec son origine, et se change d'un mot du porteur.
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

Le lot 2 se découpe ainsi : thèmes, typographie, langues et bandeau ; puis kit, barre d'outils, menu ⋯ et fenêtres sur ordinateur ; puis téléphone.

Le lot 3 se découpe ainsi : serveur des astres ; render-quality et scène ; repères, distance et périvolume ; écran de chargement. render-quality entre avec la scène : seul, il n'aurait rien à régler.

Le lot 4 se découpe ainsi : globe CesiumJS ; couche unique ; carte marine et rues ; relief ; ombre.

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
| 4 déc. 2026 | 2 | Barre d'outils : Astres, Trajet, Infos, Ombre, puis ⋯. Données et Node en tête du menu ⋯ sur ordinateur, en tuiles sur téléphone | V2 ; charte p. 8 et 9 contre EF-1301 ; lecture proposée, retenue sans réponse |
| 4 déc. 2026 | 2 | Galerie, Rotation, Cadenas, Verrouillage, E = mc², Mème et Don : dans le menu ⋯ et la feuille Menu, dans cet ordre, après Données et Node | Point manquant ; lecture proposée, retenue sans réponse |
| 4 déc. 2026 | 2, 11 | Assistant : à la place prévue par le cahier (rail à gauche, bande du bas), dans le style de la charte ; construit au lot 11 | EF-1000 contre charte p. 9 ; lecture proposée, retenue sans réponse |
| 4 déc. 2026 | 2 | « En direct » : en thème nuit seulement ; au changement de thème, le badge se replie en fondu | Charte p. 4 et 9 contre EF-107 ; lecture proposée, retenue sans réponse |
| 4 déc. 2026 | 2, 12 | « Système solaire 3D » : dans le titre principal porté par le bandeau, lu par les moteurs de recherche et les lecteurs d'écran, sans être affiché | ENF-61 contre charte p. 4 ; lecture proposée, retenue sans réponse |
| 4 déc. 2026 | 2 | Thème : il suit l'heure locale, jour de 7 h à 19 h. Le choix gardé passera par une entrée « Thème » (Auto, Jour, Nuit) du menu ⋯. Le bouton Ombre ne change pas le thème | 6.1 ; point manquant ; lecture proposée, retenue sans réponse |
| 4 déc. 2026 | 2 | Langues : français et anglais ; l'anglais sert pour toute autre langue | ENF-31 ; point manquant ; lecture proposée, retenue sans réponse |
| 4 déc. 2026 | 2 | Les boutons qui ouvrent une fenêtre arrivent au lot 2, fenêtre vide sous son titre jusqu'au lot qui la remplit ; les boutons d'état et Don arrivent avec leur effet | Point manquant ; lecture proposée, retenue sans réponse |
| 4 déc. 2026 | 2 | Google Sans est servie par le site (paquet `@fontsource-variable/google-sans`, licence OFL). Elle couvre les graisses 400 à 700 : les graisses 730, 750 et 800 de la charte s'affichent en 700 | Charte p. 7 ; données ouvertes, aucun service tiers |
| 4 déc. 2026 | 2 | L'échelle typographique est écrite en rem : les pixels du tableau de la charte sont ces rem multipliés par 16 | Charte p. 7 (« 15 px (0,94 rem) ») |
| 4 déc. 2026 | 2 | Filets et ombre du thème jour, ombre du thème nuit, couleurs du badge : valeurs relevées sur le dessin du bandeau, le texte de la charte ne les donnant pas | Charte p. 4 |
| 4 déc. 2026 | 2 | Sur téléphone, aucun élément n'est sélectionnable au doigt : la règle vaut pour tout écran tactile | 6.1 |
| 4 déc. 2026 | 2 | Fenêtres : 320 px de large, en haut à droite, une seule à la fois. Elles se ferment par leur bouton de barre, par la touche Échap ou par un bouton Fermer, que la charte ne dessine pas mais qui reprend son bouton icône | Charte p. 8 et 9 ; point manquant |
| 4 déc. 2026 | 2, 12 | Adresses des fenêtres : `/astres`, `/itineraire`, `/informations`, `/donnees`, `/node`, `/galerie` | 4.1 ; ENF-63 pour Galerie et Node |
| 4 déc. 2026 | 2 | Barre d'outils : 46 px de haut, rayon de 14 px, boutons de 34 px au rayon de 9 px, relevés sur le dessin | Charte p. 8 |
| 4 déc. 2026 | 2 | Bleu du thème jour : primaire `#3D63C9` (le bleu des accents), texte posé dessus `#F9FBFF` (le panneau du jour, lisible à 5,3 : 1), survol au bleu du jour à 10 % | Charte p. 6 ; valeurs absentes du texte |
| 4 déc. 2026 | 2 | Le thème choisi est gardé dans le navigateur de l'utilisateur, sous la clé `gobai-theme` | 6.1 |
| 4 déc. 2026 | 2 | La barre d'outils et le menu ⋯ sont les composants accessibles de Base UI (`@base-ui/react`) | Socle technique du prompt |
| 4 déc. 2026 | 2 | Sous 768 px de large, la barre d'outils de l'ordinateur est masquée : le bouton ⋯ et la feuille Menu du téléphone la remplacent | Charte p. 9 |
| 4 déc. 2026 | 2 | Téléphone : le bouton ⋯ est sous le bandeau, à droite. La feuille Menu suit le dessin : tuiles de 62 px rangées par trois, poignée de 56 × 6 px. Elle se referme d'un glissement vers le bas, d'un toucher ailleurs ou par le choix d'une fenêtre | Charte p. 9 ; 6.3 |
| 4 déc. 2026 | 2 | Sur téléphone, le thème se choisit dans la feuille Menu, par trois tuiles | 6.3 : toutes les fonctions de l'ordinateur sont accessibles au doigt |
| 4 déc. 2026 | 2 | Sur téléphone, une fenêtre se pose en bas de l'écran, sur toute la largeur : la charte n'en dessine pas, et le haut est pris par le bandeau et le bouton ⋯ | Point manquant |
| 4 déc. 2026 | 2 | Sous le doigt, un bouton icône passe de 40 à 44 px | Charte p. 9 (cibles tactiles) ; ENF-33 |
| 4 déc. 2026 | 3 | Listing USGS : la table des rayons UAI 2015 de l'USGS Astrogeology (`naifcodes_radii_m_wAsteroids_IAU2015.csv`, dépôt GDAL_scripts de T. Hare, USGS), seule liste ouverte de l'USGS lisible par un programme. Elle donne les tailles et le sens de rotation, pas les périodes de rotation | EF-103 et chapitre 8 : « listing USGS », sans adresse |
| 4 déc. 2026 | 3 | Planètes naines (V5) : les cinq reconnues par l'UAI sont demandées ; une planète naine est servie quand les deux listings la décrivent. Aujourd'hui Cérès et Pluton : le listing USGS n'a pas de taille pour Éris, Hauméa et Makémaké | Annexe B : « selon le listing du serveur » ; V5 sans réponse |
| 4 déc. 2026 | 3 | Éléments écrits en dur : le Soleil au centre du repère ; la Terre (barycentre Terre–Lune) et Vénus par les éléments approchés du JPL (table 1, valable de 1800 à 2050) ; la Lune par ses éléments moyens (J. Meeus, chapitre 47). Leurs tailles (UAI 2015) et leurs masses sont écrites avec, pour qu'ils restent affichés sans aucune source | EF-103 |
| 4 déc. 2026 | 3 | Autres orbites : éléments osculateurs de Horizons à l'instant du démarrage, autour du centre du parent, dans l'écliptique J2000 | EF-102, EF-103 |
| 4 déc. 2026 | 3 | Masses : le GM képlérien du listing Horizons, moins celui de l'astre central ; pour un petit corps, le GM de sa fiche Horizons. Le listing USGS ne donne aucune masse | EF-106 et le périvolume demandent des masses ; point manquant |
| 4 déc. 2026 | 3 | Périvolume : sphère d'influence de Laplace, a × (m/M)^(2/5), calculée par le serveur | Glossaire : « volume d'influence d'un astre » |
| 4 déc. 2026 | 3 | Positions servies : pour chaque astre, 128 positions sur une révolution, à intervalles de temps égaux, à partir de l'instant de la demande ; l'interface interpole entre elles, sans calcul d'orbite | EF-102 |
| 4 déc. 2026 | 3 | Secours au démarrage : le cache disque sert tant qu'une source se tait, et la source est relue toutes les quinze minutes. Sans source ni cache, seuls les quatre astres écrits en dur sont servis | Annexe C, lot 3 ; 8.2 |
| 4 déc. 2026 | 3 | EF-203, EF-204 et EF-207 arrivent avec les premières couches (lot 4), EF-205 avec Paramètres (lot 11) ; EF-206 entre avec les repères (lot 3) | EF-203 : un astre sans couche n'est pas affiché ; appliqué avant les couches, il viderait la scène |
| 4 déc. 2026 | 3 | Rendu : three.js 0.187 et son WebGPURenderer. Le site choisit lui-même entre WebGPU et WebGL 2, pour que three.js n'écrive rien en console ; `?rendu=webgl` force WebGL 2 | ENF-12, ENF-21 ; 7.1 |
| 4 déc. 2026 | 3 | La toile de la scène est transparente : le fond de la page passe dessous, avec son fondu de thème | Charte p. 4 : le fond est « la page et la scène » |
| 4 déc. 2026 | 3 | Couleurs de la scène lues dans les jetons de la palette : orbites en bleu, Soleil en or (jeton `or` ajouté à la palette), astres sans carte dans le doux, jusqu'à leurs cartes (lots 4 à 6) | Charte p. 6 et 9 (« Orbites en bleu », « Soleil en or ») ; point manquant pour les astres |
| 4 déc. 2026 | 3 | Cadence : 60 images par seconde au plus sur ordinateur, même sur un écran à 120 ou 144 Hz ; sur téléphone, 30 au plus en mouvement, 20 au repos | ENF-01, ENF-02 ; 9.7 (Repos) |
| 4 déc. 2026 | 3 | Gamme de l'appareil : un ordinateur est en haute gamme ; un téléphone se juge à sa mémoire quand Chrome la donne (2 Go ou moins : basse ; 4 Go : moyenne ; plus : haute), sinon à ses cœurs (4 : basse ; 5 : moyenne ; 6 et plus : haute) | ENF-11 ; point manquant |
| 4 déc. 2026 | 3 | Profils : haut, deux pixels par pixel et bords lissés ; moyen, un et demi et bords lissés ; bas, un pixel, sans lissage | 9.7 ; point manquant |
| 4 déc. 2026 | 3 | Palier thermique : le navigateur ne donnant pas la température, trois fenêtres de deux secondes trop chargées de suite font monter d'un palier, trente secondes à l'heure le font redescendre, à l'essai. Résolution gardée : 100, 80, 65 puis 50 % | ENF-03 ; point manquant |
| 4 déc. 2026 | 3 | Ouverture : la Terre au centre, sur la moitié du côté le plus court de l'écran, vue du côté jour, de biais et un peu au-dessus de l'écliptique. Caméra de base : tourner au glisser, zoomer à la molette ou à deux doigts, sans déplacement latéral | EF-108 ; lot 7 pour les règles de caméra |
| 4 déc. 2026 | 3 | Astre de référence (EF-106) : l'astre « le plus lourd le plus proche » est celui dont le périvolume contient la caméra, le plus petit s'il y en a plusieurs, le Soleil sinon. La distance va de la caméra à son centre | Contradiction du lot 3 : le cahier tranche ; « distance au centre » de la charte p. 7 |
| 4 déc. 2026 | 3 | La distance s'affiche dans la fenêtre Informations, sous le nom de l'astre : « Terre », puis « Distance · 31 449 km », comme sur le dessin de la charte. Caractéristiques, Fonds de carte et Relief réel y viendront avec leurs lots | Charte p. 8 et 9 ; annexe C, lot 3 |
| 4 déc. 2026 | 3 | Périvolume (EF-206) : quand la caméra est dans le périvolume de l'astre de référence, seuls cet astre et ceux de son périvolume sont dessinés, avec leurs orbites ; le Soleil continue d'éclairer | EF-206 |
| 4 déc. 2026 | 3 | Repères (EF-105) : un point de 8 px et le nom de l'astre, seulement pour un astre trop petit pour se voir (moins de 4 px de rayon à l'écran). Point en or pour le Soleil, en violet pour les satellites (jeton `violet` ajouté à la palette), en bleu pour les planètes et les planètes naines. Un repère se cache derrière un autre astre, hors de l'écran, ou s'il chevauche celui d'un astre plus lourd | Charte p. 9 (« satellites en violet, Soleil en or ») ; points manquants. Mars garde le bleu : une couleur par astre serait une donnée d'astre dans l'affichage (7.4) |
| 4 déc. 2026 | 3 | Écran de chargement : la ligne du bandeau centrée (tuile du logo, nom, « En direct » de nuit), puis une barre de 192 × 4 px en bleu de la marque. Elle avance aux vraies étapes du démarrage : interface 25 %, moteur 3D 50 %, astres 75 %, carte graphique 90 %, première image 100 %. L'écran s'efface en 150 ms dès la première image, ou tout de suite si la scène ne peut pas démarrer | EF-107, EF-1501 à EF-1503 ; la charte ne dessine pas l'écran de chargement |
| 4 déc. 2026 | 3 | Vidéo du survol de la Lune d'Artemis II : pas encore fournie, l'écran montre la barre seule. Fournie, elle prendra place au-dessus de la barre et avancera avec elle | EF-1501 ; annexe C, lot 3 |
| 4 déc. 2026 | 4 | Globe : CesiumJS 1.148 (paquet `cesium`), son seul widget, sans aucun service Cesium ion : ni imagerie, ni relief, ni étoiles de Cesium. Ses fichiers de fond (Workers, Assets, ThirdParty) sont copiés dans le site sous `/cesium/` | EF-303 ; 7.1 |
| 4 déc. 2026 | 4 | Une seule source de vérité pour la caméra : la scène three.js. CesiumJS reçoit à chaque image la pose de la caméra et la direction du Soleil, et dessine sous la toile de three.js ; la sphère three.js de la Terre ne garde que sa profondeur, pour cacher ce qui passe derrière le globe | Chapitre 15 (deux moteurs superposés) |
| 4 déc. 2026 | 4 | Imagerie du monde : Sentinel-2 cloudless 2016 d'EOX (couche `s2cloudless_3857`, niveaux 0 à 14, 10 m par pixel), seule année sous licence CC BY 4.0 ; les années 2018 et suivantes sont sous CC BY-NC-SA. Le service de tuiles d'EOX se présente comme libre pour un usage non commercial ; les packs hébergés dans le projet (EF-313) retireront cette dépendance | EF-302 ; annexe C, lot 4 (licence vérifiée) |
| 4 déc. 2026 | 4 | La table des couches est servie avec le listing des astres (champ `couches` de chaque astre), la première étant le fond par défaut : aucune requête de plus au démarrage | EF-301, EF-204, ENF-05 |
| 4 déc. 2026 | 4 | Rotation de la Terre : modèle de l'UAI 2015 (pôle et méridien de Greenwich), calculé par le serveur et servi avec le listing ; l'interface fait tourner le méridien à la vitesse servie. Écart à l'angle de rotation de la Terre : moins de 0,1° | 7.4 ; EF-103 (la Terre est écrite en dur) |
| 4 déc. 2026 | 4 | Caméra : dans le périvolume de la Terre, elle tourne avec la Terre et garde son nord en haut ; plus loin, elle reste fixe par rapport aux étoiles, le nord de l'écliptique en haut. Au passage de l'un à l'autre, l'image pivote en 600 ms. Le bouton Rotation et la rotation automatique viennent au lot 7 | EF-703, EF-704, EF-706 (Rotation décochée) ; point manquant |
| 4 déc. 2026 | 4 | Zoom continu jusqu'à 100 m au-dessus de l'ellipsoïde : chaque cran de molette change l'altitude d'une même part, et au glisser le sol suit le doigt, à toute altitude. Le plancher suivra le relief (lot 4, PR 4) | P3, EF-708 |
| 4 déc. 2026 | 4 | Lien d'attribution : « Attribution des données », en bas à droite, tant qu'un globe dessine ses couches. Il ouvre la fenêtre Données, qui cite chaque source avec le texte de sa licence. Les crédits de CesiumJS ne s'affichent pas : aucun logo de service tiers sur la scène | EF-303, 6.7 |
| 4 déc. 2026 | 4, 5 | EF-204 arrive avec le globe ; EF-203 passe au lot 5, avec les couches des autres astres : appliqué dès le lot 4, il retirerait de la scène tout astre autre que la Terre ; EF-207 (Souhaité) en dernière PR du lot 4 | Décision du lot 3 précisée |
| 4 déc. 2026 | 4 | Budget des tuiles (render-quality) : erreur tolérée de 2 px en profil haut, 3 en moyen, 4 en bas, grandie à chaque palier thermique. Le globe suit la résolution et le lissage de la scène | 9.7, 7.4 |
| 4 déc. 2026 | 4 | V6 : le découpage des tuiles est celui de CesiumJS ; aucun découpage hexagonal n'est recréé | V6 ; reconstruction de zéro |
| 5 déc. 2026 | 4 | Couche unique : la Terre a une seule couche, « imagerie », fusion de six sources par ordre de priorité : IGN (France), swisstopo (Suisse), PNOA (Espagne), PDOK (Pays-Bas), geoportail.lu (Luxembourg), puis Sentinel-2 sur le monde. La table de priorité, avec l'emprise, les niveaux et le réglage des couleurs de chaque source, est servie avec le listing | EF-301, EF-302 |
| 5 déc. 2026 | 4 | Sources par pays : celles qui publient des orthophotos ouvertes, sans clé, lisibles depuis le site (CORS) et sans erreur à l'intérieur de leur pays. Écartées après essai : Autriche (basemap.at), États-Unis (USGS) et Japon (GSI), qui répondent 404 hors de leurs photos ; la Belgique, l'Allemagne et l'Italie n'ont pas de service national ouvert sans clé. La Guyane reste en Sentinel-2 : l'IGN n'en couvre pas l'intérieur | Annexe C, lot 4 (liste des sources par pays) ; ENF-21 |
| 5 déc. 2026 | 4 | Couche de l'IGN : « HR.ORTHOIMAGERY.ORTHOPHOTOS » (Ortho 20 cm, BD ORTHO® V3), la même photo à tous les niveaux, de la Corse aux départements d'outre-mer, et du blanc en mer et hors de France, que le traitement du bord rend transparent. La couche « ORTHOIMAGERY.ORTHOPHOTOS » passe sous le niveau 13 à une autre mosaïque, de teinte violette sur Paris | EF-302, EF-308 |
| 5 déc. 2026 | 4 | Les orthophotos nationales apparaissent en fondu quand la caméra descend, de 30 à 12 km d'altitude, sur toutes les tuiles à l'écran à la fois : un passage d'une source à l'autre selon le niveau des tuiles laisserait voir leur découpage. Vue de plus haut, la Terre garde une seule source, Sentinel-2 | EF-301 (« adaptée au zoom ») ; EF-308 |
| 5 déc. 2026 | 4 | Emprises : contours des pays de World Atlas (Natural Earth au 1:10 000 000, paquet `world-atlas`, importé dans le projet), simplifiés au kilomètre | Chapitre 8 (World Atlas, Natural Earth) |
| 5 déc. 2026 | 4 | Chaque tuile d'une source de pays est classée : à plus de 2 km à l'intérieur du contour, elle est demandée telle quelle ; au bord, elle est découpée le long du contour élargi d'une marge, la source s'effaçant en fondu sur le dernier demi-kilomètre ; au-delà, elle ne coûte aucune requête. Au bord, l'IGN, les Pays-Bas et le Luxembourg passent par leur WMS, qui ne répond jamais d'erreur, avec un cadre élargi de 24 pixels : le blanc des zones sans photo y devient transparent, avec sa frange, et les photos s'effacent en fondu à son approche, d'une tuile à l'autre sans raccord ; une petite tache blanche au milieu des photos, un toit, reste une photo. Les limites suivent les contours et les photos, jamais le découpage des tuiles | EF-308 ; ENF-21 (le WMTS de l'IGN répond 404 hors de la France) |
| 5 déc. 2026 | 4 | Débit : au plus 30 images du bord par seconde vers un WMS ; celui de la Géoplateforme est limité à 40 requêtes par seconde et par adresse IP, son WMTS n'a pas de limite | Conditions d'utilisation de cartes.gouv.fr (3.2) ; ENF-21 |
| 5 déc. 2026 | 4 | Colorimétrie commune : les tons de Sentinel-2, terres désaturées (saturation 0,8 : la mer reste bleu profond, la glace blanche). Chaque source de pays reçoit un gamma, qui aligne ses tons, et une saturation, qui aligne ses couleurs sans jamais dépasser celle de la photo, mesurés sur des tuiles du niveau 13 prises aux mêmes endroits que Sentinel-2 ; le noir et le blanc ne bougent pas | EF-304, EF-308 |
| 5 déc. 2026 | 3, 4 | L'écran de chargement attend les premières tuiles du globe, cinq secondes au plus après la première image : leur chargement ne se voit pas | EF-308, EF-1503 |
| 5 déc. 2026 | 4 | EF-309 : CesiumJS ne charge que les tuiles du champ de la caméra (sans leurs voisines), et garde leurs parentes, qui comblent l'écran le temps qu'elles arrivent | EF-309, EF-308 |
| 5 déc. 2026 | 4 | La fenêtre Données cite chaque source de la couche, dans l'ordre de priorité, avec le texte de sa licence | EF-303 |
| 5 déc. 2026 | 4 | Carte marine : ETOPO 2022 vue de l'espace, par le service d'images de la NOAA (mosaïque mondiale des altitudes, fondée sur ETOPO 2022), jusqu'au niveau 5, soit vers 400 km d'altitude ; GEBCO au zoom (WMS, couche GEBCO_LATEST_2, grille de 2026), du niveau 6 au niveau 8, où une maille de la grille fait un pixel, agrandi au-delà sans marches. Les deux s'insèrent dans la couche unique, entre les orthophotos des pays et Sentinel-2 | EF-305 |
| 5 déc. 2026 | 4 | La carte marine est peinte dans le navigateur d'après la profondeur de chaque pixel : la NOAA la donne sur trois bandes étirées (océan, talus, plateau), GEBCO dans ses couleurs, lues sur sa palette (onze paliers mesurés à côté des altitudes de la NOAA). Une seule rampe pour les deux, mesurée sur la mer de Sentinel-2, sombre au large ; relief du fond lissé sur cinq pixels puis ombré, lumière du nord-ouest, exagéré dix fois, sans que les pentes raides virent au noir. La relève entre les deux sources ne se voit pas | EF-304, EF-305, EF-308 |
| 5 déc. 2026 | 4 | La terre et les hauts-fonds restent à l'imagerie : la carte marine commence sous 40 m de fond et couvre tout sous 80 m, si bien que les lagons et les bancs restent en photo. La terre sous le niveau de la mer (mer Morte, Qattara, polders) est retirée par les pays de World Atlas. Une image dont les bandes ne s'accordent pas n'est pas lue comme une mer | EF-305 |
| 5 déc. 2026 | 4 | Calques, sans interrupteur, montrés selon l'altitude : littoraux visibles de l'espace, retirés de 800 à 400 km ; frontières retirées de 300 à 120 km, avant que leur tracé au kilomètre ne s'écarte des photos ; rues et routes montrées de 150 à 60 km, jusqu'au sol | EF-306 ; 4.1 |
| 5 déc. 2026 | 4 | Frontières et littoraux : World Atlas (Natural Earth au 1:10 000 000), simplifiés au kilomètre, servis par le serveur sous /api/v1/cartes/traits (un peu plus d'un mégaoctet, 450 ko compressés), gardés un jour par le navigateur. Frontières en gris clair (g80) sur un liseré sombre, littoraux en nacre, plus discrets | EF-306 ; chapitre 8 ; charte p. 6 |
| 5 déc. 2026 | 4 | Rues et routes d'OpenFreeMap : tuiles vectorielles d'OpenMapTiles, adresse lue dans leur description, dessinées dans le navigateur, du blanc (autoroutes) au plus discret (voies de service), à partir de leur niveau ; tunnels estompés ; sentiers et voies ferrées non dessinés. Au-delà du niveau 14, la tuile de ce niveau est redessinée plus fine jusqu'au niveau 19 | EF-306 |
| 5 déc. 2026 | 4 | Noms des voies : le nom local (champ « name »), ou le numéro d'une autoroute qui n'en a pas, écrit le long de la voie dans la police de l'interface, en blanc sur un halo sombre, une fois par tuile ; un nom qui ne tient pas entier dans la tuile ou qui en toucherait un autre n'est pas écrit | EF-306 ; charte p. 7 |
| 5 déc. 2026 | 4 | « En noir et blanc » : les traits clairs portent un liseré, et les noms un halo, du noir de la palette (#05070D) ; les gris de la cartographie et la nacre entrent dans palette.js | EF-306 ; charte p. 6 et 10 |
| 5 déc. 2026 | 4 | Les tuiles de la carte marine, des traits et des rues se dessinent par tranches entre deux images, dans le temps accordé par render-quality (8, 6 et 4 ms selon le profil, moins quand l'appareil chauffe) | ENF-01, ENF-02 |
| 5 déc. 2026 | 4 | EF-312 (noms des continents, Souhaité) passe à la dernière PR du lot, avec EF-207 | Règle des exigences Souhaité |
| 5 déc. 2026 | 4 | Relief de la Terre : Terrain Tiles d'AWS Open Data, altitudes du monde entier en tuiles Terrarium (le même encodage que le relief de la Lune, EF-403), ouvertes et sans clé, jusqu'au niveau 15. La copie européenne refuse les visiteurs : la copie publique de la région us-east-1 sert. L'attribution exigée, jeu de données par jeu de données, est citée dans Données | EF-307 ; chapitre 8 ; EF-303 |
| 5 déc. 2026 | 4 | Relief réel, un seul niveau : les altitudes telles quelles, sans exagération. Il monte en fondu de 150 à 50 km d'altitude, comme les rues arrivent ; plus haut, le globe reste lisse et aucune tuile d'altitude n'est demandée (lues à partir du niveau 4, au pas des carreaux dessinés vers 150 km) | EF-307, EF-1204, ENF-22 ; 4.1 |
| 5 déc. 2026 | 4 | La mer reste au niveau zéro : les altitudes négatives sont posées à zéro, et le fond se lit sur la carte marine. Les rares terres sous le niveau de la mer (mer Morte, polders) le sont aussi : le masque des pays de World Atlas, juste au kilomètre près, creuserait les côtes | EF-305, EF-307 |
| 5 déc. 2026 | 4 | Le relief suit la grille géographique de CesiumJS avec la finesse du globe lisse : les tuiles d'imagerie restent celles d'avant. Chaque carreau porte 33 × 33 altitudes, lues en bilinéaire sur les tuiles Terrarium au pas de son maillage, un pixel par intervalle (deux niveaux sous le carreau) : plus fines, elles ne serviraient pas ; un carreau dont les tuiles ne sont pas arrivées est redemandé à l'image suivante, sans bloquer le dessin ; arrivées, il se lit aussitôt, avant les dessins de tuiles en attente. Une tuile de carte marine sans large reste à l'imagerie sans tracer les pays ni peindre : sur les terres, elle ne coûte plus que sa lecture | ENF-01, ENF-02, EF-309 |
| 5 déc. 2026 | 4 | Le plancher de la caméra suit le relief : 100 m au-dessus du sol dessiné sous elle ; la vitesse du zoom et du glisser se règle sur cette hauteur | P3, EF-708 |
| 5 déc. 2026 | 4 | « Relief réel » s'inscrit dans la fenêtre Informations, sous un filet, pour un astre qui a un relief : c'est le seul niveau (EF-1204). La ligne ne se clique pas, le relief venant seul au zoom (4.1) ; Caractéristiques et Fonds de carte la rejoindront avec leurs lots | EF-1204 ; charte p. 9 ; 4.1 |
| 5 déc. 2026 | 4 | Ombre de la Terre : celle de CesiumJS, calculée pour la direction du Soleil donnée par la scène à chaque image. Le terminateur s'adoucit sur une dizaine de degrés et reste fixe par rapport au Soleil quand la Terre tourne ; la face de nuit garde 0,3 de la lumière du jour, et les lumières de la nuit y prennent la place de l'imagerie. Elles sont éclaircies pour ne jamais dépasser leur clarté propre, là où CesiumJS les mêle le plus à l'imagerie, près du terminateur : sans cela, une bande claire y brillait ; en pleine nuit, elles gardent 70 % de leur clarté | EF-310 ; R3 |
| 5 déc. 2026 | 4 | Lumières de la nuit (V4) : NASA Black Marble 2016, servie par GIBS en tuiles Web Mercator (couche `VIIRS_Black_Marble`, niveaux 0 à 8), ouverte et sans clé, chargée chez sa source comme l'imagerie jusqu'aux packs (EF-313). L'atlas de la pollution lumineuse recoloré de l'ancienne version n'est pas repris : Black Marble est déjà en couleurs naturelles | V4 ; EF-310 (photoréaliste) ; EF-302 ; 8.1 et 8.2 |
| 5 déc. 2026 | 4 | Nuages fixes, jamais en temps réel : la carte « Fair weather » de Natural Earth III (Tom Patterson, shadedrelief.com, domaine public, tirée de la carte des nuages de NASA Blue Marble), peu nuageuse sur les terres, dans sa version transparente de 4 096 × 2 048 pixels publiée avec l'exemple WebGL Earth de Bjørn Sandvik (dépôt `turban/webgl-earth`), le site de Natural Earth III refusant les téléchargements automatiques. Réduite à 2 048 × 1 024 pixels et importée dans le projet en WebP gris (334 ko) : chaque gris devient l'opacité d'un nuage blanc. Sur la face de nuit, les nuages tombent à 15 % : les lumières des villes passent dessous | EF-310 ; chapitre 13 ; 8.1 |
| 5 déc. 2026 | 4 | EF-311 : l'ombre, les lumières de la nuit et les nuages s'effacent ensemble en descendant, de 13 600 à 3 600 km d'altitude, les distances du fondu de l'éclairage de CesiumJS. De près, la carte reste lisible de jour comme de nuit, sans voile de nuages | EF-311, ENF-22 |
| 5 déc. 2026 | 4 | Bouton Ombre : dans la barre d'outils après Infos, et en tuile après Infos sur téléphone, comme sur le dessin. Enfoncé tant que l'ombre est active, comme dans l'ancienne version ; la barre dessinée dans la charte n'enfonce qu'un bouton d'exemple. Il retire en 600 ms l'ombre de tous les astres : sur le globe, l'ombrage et les lumières de la nuit ; ailleurs, la lumière du Soleil cède la place à une lumière ambiante. Les nuages restent. Le choix vaut pour la visite : chaque ouverture montre la Terre dans son ombre. La tuile laisse la feuille Menu montée | 6.5 ; ENF-22 ; P1 ; charte p. 8 et 9 |
| 5 déc. 2026 | 4 | ENF-13 : la face de nuit de la Terre est dessinée par CesiumJS en WebGL, que three.js soit en WebGPU ou en WebGL 2 ; three.js n'y écrit que la profondeur. Les autres astres prennent leur nuit de la seule lumière du Soleil, sans lumière ambiante tant que l'ombre est active. Vérifié en WebGL 2 ; l'essai sur iPhone en WebGPU reste à faire | ENF-13 ; règle du 4 déc. (lot 6, 4) ; 15 |
| 5 déc. 2026 | 4 | Noms des continents : les sept continents de Natural Earth (`ne_110m_geography_regions_polys`), chacun au centre de surface de son plus grand polygone, arrondi au dixième de degré, servis avec le listing. « Océanie » nomme le continent que Natural Earth appelle « continent australien ». Écrits une fois, en capitales (surtitre de la charte), en blanc sur un halo sombre comme les noms des rues, centrés sur leur continent ; ensuite seulement déplacés à chaque image, sans rechargement. Ils s'effacent vers l'horizon, en descendant, et sur un globe trop petit à l'écran pour les porter | EF-312 ; 6.6 ; 8.1 |
| 5 déc. 2026 | 4 | Téléchargement (EF-207) : dans la fenêtre Données, un bouton par fond de carte (couche du listing) du globe dessiné, quel que soit l'astre. Il enregistre la carte du monde en PNG équirectangulaire de 4 096 × 2 048 pixels, faite dans le navigateur avec les tuiles du niveau 4 et la colorimétrie du globe, nommée d'après l'astre et la couche (`terre-imagerie.png`), comme dans l'ancienne version. Au-delà de 85° de latitude, où Web Mercator s'arrête, la carte reste transparente : le globe n'a pas d'imagerie aux pôles. La Terre a une couche, l'imagerie fusionnée. Les calques, le relief, les lumières, les nuages et les noms ne sont pas des couches du listing : pas de bouton ; les rues ne tiendraient pas dans une carte du monde | EF-207 ; EF-301 ; glossaire (Couche) |
| 5 déc. 2026 | 2, 4 | Une fenêtre plus haute que l'écran défile sous son en-tête : sur ordinateur, elle s'arrête à 16 px du bas ; sur téléphone, elle couvre au plus les trois quarts de l'écran. La fenêtre Données dépassait l'écran avec les attributions du relief | Point manquant ; charte p. 9 |
| 5 déc. 2026 | 5 | Adresse d'un astre : `/<identifiant>` cadre cet astre à l'ouverture, `/mars` pour Mars, comme dans le sitemap de l'ancienne version ; l'accueil, une fenêtre ou une adresse inconnue cadrent la Terre. Le clic sur un astre, et l'adresse qui le suit, arrivent avec la navigation (lot 7) | 4.1 ; ENF-63 ; EF-108 |
| 5 déc. 2026 | 5 | Moteur commun (EF-401) : le globe de la Terre sert tel quel à tout astre solide servi avec une couche et une rotation. Chaque source dit sa grille de tuiles : Web Mercator, ou géographique comme NASA Trek (deux tuiles au premier niveau) ; les sources d'une couche partagent la leur. Ce qui manque à un astre (relief, calques, noms) n'est pas dessiné | EF-401 |
| 5 déc. 2026 | 5 | Fonds de carte de NASA Trek, en tuiles JPEG ouvertes et sans clé, montrés tels qu'ils sont publiés : Mercure dans la mosaïque MESSENGER en couleurs renforcées à 665 m (niveaux 0 à 7), fond par défaut de l'ancienne version ; Mars dans la mosaïque Viking MDIM 2.1 en couleurs à 232 m (niveaux 0 à 7), sans la fusion avec CTX que l'ancienne version faisait sur son serveur ; Cérès dans la mosaïque de la caméra de Dawn de 2016 (niveaux 0 à 5), EF-401 donnant le même moteur à tous les astres solides, bien que le chapitre 8 ne nomme pas Cérès. La Lune, Vénus et les satellites gardent leur sphère jusqu'à leurs PR du lot 5 | EF-401, EF-204 ; chapitre 8 ; ancienne version (commit `305a9b5`) |
| 5 déc. 2026 | 5 | Rotation de Mercure, de Mars et de Cérès : éléments de l'UAI (Archinal et al., 2018), sans leurs termes périodiques, servis avec le listing comme pour la Terre ; Mars selon l'UAI 2009, à moins d'un centième de degré du modèle de 2015 d'ici 2100. Le globe et la sphère de l'astre tournent ensemble | EF-409 ; EF-103 |
| 5 déc. 2026 | 5 | Nuit des autres astres solides : noire à toute altitude, comme celle de leur sphère three.js éclairée par le seul Soleil ; sans couche noire, CesiumJS y laisse 0,3 de la lumière du jour. Le fondu de l'ombre au zoom, les lumières de la nuit et les nuages restent propres à la Terre (5.3) ; le bouton Ombre agit sur tous les astres | EF-409 ; EF-310 et EF-311 (5.3) ; 6.5 |
| 5 déc. 2026 | 5 | Carte du monde téléchargée d'un astre de NASA Trek : tuiles du niveau 3 (16 × 8), déjà équirectangulaires, pôles compris, en 4 096 × 2 048 pixels comme pour la Terre | EF-207 |
| 5 déc. 2026 | 5, 6 | EF-203 passe au lot 6, avec les couches des géantes : appliqué au lot 5, il retirerait de la scène le Soleil, les géantes et tout astre encore sans carte | Décision du lot 4 précisée |

## Valeurs provisoires

| Sujet | Valeur posée | À confirmer |
| --- | --- | --- |
| Plafond de visiteurs simultanés | 300, réglable par la variable `VISITEURS_MAX` | Le nombre voulu (chapitre 10) |
| Page d'attente | En français seulement | Les langues de l'interface (lot 2) |
| Manifeste | Affichage `standalone`, nom complet aussi en nom court | À l'usage sur téléphone |
| Heures du thème jour | De 7 h à 19 h, heure locale | Les heures voulues (6.1) |
| Seuil entre téléphone et ordinateur | 768 px de large : au-dessus, le bandeau et une fenêtre tiennent côte à côte sans se chevaucher | À l'usage |
| Relecture d'une source muette | Toutes les 15 minutes | À l'usage |
| Positions par trajet | 128 sur une révolution | À la vue des orbites dans la scène (lot 3) |
| Seuils de gamme et de palier thermique | Voir les décisions du lot 3 | Sur l'iPhone 15 et des téléphones d'entrée de gamme |
| Angle de la caméra à l'ouverture | 36° du Soleil, 19° au-dessus de l'écliptique | À la vue |
| Altitude la plus basse de la caméra | 100 m au-dessus du sol, relief compris | À la vue, en montagne |
| Erreur tolérée des tuiles | 2, 3 et 4 px selon le profil | Sur l'iPhone 15 |
| Pivot de l'image au changement de repère | 600 ms | À la vue |
| Fondu des orthophotos nationales | De 30 à 12 km d'altitude ; tuiles servies à partir du niveau 9 | À la vue, sur ordinateur et iPhone |
| Marges du bord des sources de pays | 2 km à l'intérieur ; 1,5 km à l'extérieur pour la France, l'Espagne et les Pays-Bas, 2 km pour la Suisse et le Luxembourg, dont un fondu de 0,5 km ; frange de 2 pixels autour du blanc ; fondu de 24 pixels au bord des photos ; un blanc de plus de 2 500 pixels est une absence de donnée | Aux frontières et sur les côtes, à la vue |
| Colorimétrie | Saturation 0,8 pour Sentinel-2 ; gamma de chaque source de pays (IGN 0,69, swisstopo 0,64, PNOA 0,76, PDOK 0,55, Luxembourg 0,45) ; saturation 0,81 pour le PNOA, 1 pour les autres | À la vue |
| Débit des images du bord | 30 par seconde et par service | À l'usage |
| Attente des tuiles à l'ouverture | 5 s au plus après la première image | Sur réseau mobile |
| Carte marine | ETOPO jusqu'au niveau 5, GEBCO du niveau 6 au niveau 8 ; hauts-fonds jusqu'à 40 m, carte entière sous 80 m ; relief lissé sur 5 pixels, exagéré 10 fois, ombrage 0,7 sur les pentes douces, de 55 à 145 % de la rampe au plus ; rampe de 5 paliers | À la vue, de l'espace et près des côtes |
| Calques | Littoraux retirés de 800 à 400 km, frontières de 300 à 120 km, rues montrées de 150 à 60 km ; niveaux, gris et largeurs des voies ; noms dès les niveaux 12 à 16 | À la vue, sur ordinateur et iPhone |
| Dessin des tuiles | 8, 6 et 4 ms par tranche selon le profil | Sur l'iPhone 15 |
| Relief | Fondu de 150 à 50 km d'altitude ; tuiles d'altitude lues du niveau 4 au niveau 15, au pas du maillage ; 33 × 33 altitudes par carreau ; 8 tuiles en route et 48 gardées au plus | À la vue, sur ordinateur et iPhone |
| Ombre de la Terre | Fondu de 13 600 à 3 600 km d'altitude pour l'ombre, les lumières de la nuit et les nuages ; nuages à 15 % sur la face de nuit ; fondu du bouton Ombre en 600 ms | À la vue, sur ordinateur et iPhone |
| Noms des continents | Entiers au-dessus de 3 000 km, effacés sous 1 500 km ; entiers sur un globe de plus de 150 px de rayon à l'écran, effacés sous 100 px ; effacés vers l'horizon, du cosinus 0,5 au cosinus 0,25 | À la vue, sur téléphone surtout |
| Nuages | 2 048 × 1 024 pixels, WebP gris de 334 ko | À la vue, de l'espace |
| Carte du monde téléchargée | Niveau 4 : 4 096 × 2 048 pixels, en PNG | À l'usage |

## Questions ouvertes

### Restées ouvertes après le lot 1

- Sur quel compte Render sont le service gobai-space et la base BP ? Ils n'apparaissent pas dans l'espace du connecteur.
- Le 4 décembre, 33 minutes après la fusion du lot 1, le site servait encore l'ancienne version. Cause probable : le Health Check Path de Render est resté sur `/api/health`, alors que le serveur répond sur `/api/v1/health`.
- Les deux PDF de référence ne sont pas versionnés dans `docs/` tant que le porteur ne l'a pas dit, le dépôt étant public.

### Contradictions relevées dans les lots à venir, avec la lecture qui sera retenue

| Lot | Sujet | Les deux textes | Lecture proposée |
| --- | --- | --- | --- |
| 3 | Distance affichée | « Astre le plus lourd le plus proche » (EF-106) ; « centre de l'astre le plus proche » (charte p. 7) | Tranché : voir les décisions du lot 3 |
| 4 | Frontières | En or (charte p. 6 et 9) ; en gris (charte, Cartographie, et EF-306) | Gris sur le globe |
| 4 | Nuages | Gardés par EF-310 ; nuages en temps réel retirés au chapitre 13 | Tranché : nuages fixes, voir les décisions du lot 4 |
| 5 | Satellites sans carte | Non affichés par défaut (EF-203) ; « présents » (annexe B) | Dans le catalogue et Paramètres, masqués par défaut |
| 9 | LiDAR en surfaces pleines | Option désactivée par défaut (EF-605) ; « aucun interrupteur de calque » (4.1) | Un réglage dans Paramètres, pas un bouton de calque |

### Annexe C et points manquants, par lot

- **Lot 2** : tranché, voir les décisions ; restent les valeurs claire et sombre du bleu en thème jour, absentes de la charte : elles seront fixées avec le premier bouton plein.
- **Lot 3** : V5 et le secours des sources sont tranchés (voir les décisions) ; restent : vidéo Artemis II à fournir (l'écran de chargement l'attend) ; « 54 px avec l'astre visé » (charte p. 3) ; sons (« le son est toujours actif », 6.7, sans qu'aucun son soit décrit).
- **Lot 4** : V4, V6, la licence de Sentinel-2 et la liste des sources par pays sont tranchés (voir les décisions) ; reste l'essai sur iPhone en WebGPU (ENF-13).
- **Lot 5** : V10 et lieu d'hébergement des packs ; BP en schéma neuf ou données gardées ; Phobos et Deimos affichés par défaut.
- **Lot 7** : V3, V7 ; aspect de la navball, absente de la charte.
- **Lot 8** : moteur d'itinéraire et recherche d'adresses (aucune source au chapitre 8) ; identifiants des partenaires de réservation.
- **Lot 10** : image du Mème à fournir.
- **Lot 11** : V8, V9 ; ce que l'assistant ne peut pas actionner ; envoi des médias de la Galerie.
- **Lot 12** : V13, V14 ; textes légaux et CGV ; forme de la fenêtre de don ; images de partage par astre ; adresse du sitemap dans `robots.txt` ; le robot d'un moteur de recherche lit le bandeau en anglais, le sujet en français restant dans les balises de la page.
- V1, V11 et V12 sont réglés par les règles de départ.
