# engines — engines transverses

Engines qui servent tous les moteurs 3D de `Engine/` au lieu d'appartenir à un astre.

- `render-quality/` — qualité du rendu, images par seconde et surchauffe : point d'entrée unique des budgets.
- `astre-solide/` — les astres solides (Terre, Lune, Mars, Mercure, satellites à carte) dessinés par un globe CesiumJS, par-dessus la scène three.js ou de près (passage automatique, sans clé).
  Terre : ombre jour/nuit, lumières de la nuit (atlas 2025) et nuages dessinés par CesiumJS (`astre-solide.terre.js`) ; seule l'atmosphère reste dans three.js.
