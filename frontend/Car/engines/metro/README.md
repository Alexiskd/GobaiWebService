# Engine `metro` — métro de Paris en 3D

Calque du globe CesiumJS de la Terre. Il s'allume tout seul au-dessus de Paris, sous 120 km d'altitude, sans rien à
cocher. On y voit :
- **les tunnels** : chaque ligne à sa vraie profondeur, d'après OpenStreetMap (`tunnel`, `layer`). Les viaducs
  aériens des lignes 2 et 6 sont au-dessus du sol. À travers le sol, les tunnels restent visibles en pointillés de la
  couleur de la ligne ;
- **les stations** : un point, et leur nom sous 6 km d'altitude ;
- **les rames** : elles roulent entre les stations à l'heure de l'app.

Données : `GET /api/v1/metro/reseau` (backend `services/locations/metro`). OpenStreetMap via Overpass, sans clé,
gardé 24 h sur le serveur.

## Temps entre deux stations (`metro.motion.js`)

Profil trapézoïdal, d'après la distance `D` entre les stations, mesurée le long du tracé :

```
D ≥ vmax²/2a + vmax²/2d :  t = vmax/a + vmax/d + (D − vmax²/2a − vmax²/2d) / vmax   (accélère, roule, freine)
sinon                    :  v = √(2·D·a·d/(a+d)),  t = v/a + v/d                    (accélère puis freine)
```

Ensuite, arrêt en station (`dwellS`). Les profils par ligne :

| Lignes | a = d | vmax | arrêt |
|---|---|---|---|
| classiques | 1,0 m/s² | 70 km/h | 25 s |
| automatiques 1 et 4 | 1,2 m/s² | 70 km/h | 20 s |
| 14 et Grand Paris Express | 1,3 m/s² | 80 km/h | 22 s |

`hopDistanceAt(D, t)` donne la distance parcourue au bout de `t` secondes : c'est ce qui fait rouler les rames, avec
accélération, vitesse de pointe, freinage et arrêt.

**Fréquences (horaires théoriques, heure de Paris)** :
- en pointe en semaine : 1 min 45 sur les lignes automatiques, 2 min 30 sur les autres ;
- en journée : 3 à 5 min ;
- en soirée : 4 à 6 min ;
- après 23 h : 6 à 8 min ;
- les lignes 3bis et 7bis passent deux fois moins souvent ;
- service de 5 h 30 à 1 h 15, et jusqu'à 2 h 15 les nuits du vendredi et du samedi.

## Itinéraire (`metro.routing.js`)

Plus court chemin en temps (Dijkstra sur les couples station-ligne) :
1. marche jusqu'à une station à moins de 1,5 km (4,5 km/h, distance à vol d'oiseau allongée de 30 % pour les rues) ;
2. attente d'une demi-fréquence ;
3. roulage et arrêts en station ;
4. correspondances (4 min plus l'attente) ;
5. marche jusqu'à l'arrivée.

Le résultat a la forme d'un itinéraire de `Engine/ItineraireEngine`, avec deux types d'étapes, `marche` et `metro`.
Chaque étape `metro` porte la couleur de sa ligne, les stations desservies et la courbe temps → distance (`ease`).
Dans la fenêtre Trajet, la rame de l'animation accélère donc, freine et s'arrête à chaque station.

**RER et Transilien** : lus dans OpenStreetMap avec le métro (relations `route=train` des réseaux RER et Transilien,
requête Overpass à part : si elle échoue, le métro reste et le serveur réessaie dans l'heure). Identifiants
`rer-a`…`rer-e` et `tn-h`…`tn-v`, profils de marche propres (`PROFILES.rer` 120 km/h, `PROFILES.transilien`
140 km/h), intervalles par mission (branche). Les gares communes avec le métro (même nom) servent de
correspondances dans l'itinéraire.

**Horaires de passage, sans aucune API** (`metro.live.js`) : toucher une station affiche ses prochains passages,
**calculés** dans l'app (`calcPassages`) : grille de départs de chaque mission selon la fréquence de sa ligne à
l'heure (`METRO_HEADWAYS`, RER et Transilien par branche), plus le temps de parcours jusqu'à la station (profil de
marche, arrêts plus longs dans les grandes correspondances : `dwellAt`) ; marqués « ≈ ».

**Affichage seulement avec un itinéraire** (`metro.layer.js`) : sans itinéraire en transports, rien n'est dessiné.
Avec un itinéraire, seule la **partie empruntée** de chaque ligne apparaît (tracé de l'itinéraire, stations desservies)
et les rames de la mission empruntée roulent **en 3D** dessus, **à taille réelle** (`train.model.js`) : le matériel
de chaque ligne (MF01, MP05, MP14, MI09, MI79, Z2N, MI2N, Z 50000, Regio 2N) avec son nombre de voitures, leur
longueur, largeur et hauteur ; chaque voiture (caisse claire, vitres, deux niveaux si besoin, portes, bande de la
couleur de la ligne, toit, bogies, cabines aux deux bouts) est posée sur ses bogies et orientée selon la voie : la
rame suit les courbes. Translucide en tunnel ; de loin, un point.

Tests : `node --test metro.test.js`.

**Tracé sur la carte** (`route.store.js`, `route.layer.js`) : le trajet calculé dans la barre d'itinéraire est tracé
sur le globe de la Terre, une ligne par étape à la couleur de son moyen (ligne de transport, marche en pointillés,
vélo, voiture), avec les repères Départ et Arrivée ; la caméra se cadre sur tout le trajet. Les parties au sol sont
**drapées sur le relief** (`GroundPolylinePrimitive`) : confondues avec la carte sous tout angle. Les tunnels sont à
leur profondeur sous le **vrai sol** (`ground.js` : relief chargé du globe, plus de hauteur fixe de 80 m), comme les
gares et les rames ; Départ, Arrivée et les gares sont collés au sol (`heightReference`).

**Chargement rapide du réseau** : le serveur lit le réseau au démarrage (le premier visiteur n'attend pas Overpass),
rend l'ancien réseau pendant qu'il lit le nouveau, et l'envoie allégé (sans les kilomètres des tracés, recalculés par
l'app) et compressé une fois (Brotli ou gzip) avec une empreinte (ETag). L'app le garde 24 h dans le navigateur
(Cache API), le demande dès l'ouverture de la barre d'itinéraire, et construit le graphe des trajets une seule fois.

**Découpage du trajet** (`deplacement.js`, `refineWalks`) : après le calcul du trajet le plus court (Dijkstra sur les
stations, lignes et correspondances), chaque marche (jusqu'à la première station, depuis la dernière) est recalculée
par les voies piétonnes (OSRM à pied, en parallèle) : départ → voie la plus proche → rues → voie de la gare ou de la
station → gare (`walkWaypoints` garde les points accrochés aux rues) ; le tracé suit alors les rues et chemins, et la durée totale est
la vraie durée à pied. Le trajet entier à pied est comparé en même temps ; le plus court gagne.
