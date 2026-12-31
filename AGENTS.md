# AGENTS.md — Clash of Explorers

STR 3D tactique (navigateur, Three.js vendorisé, zéro dépendance, sans build).
Liens rapides : `STATE.md` (état courant) · `docs/GAME_DESIGN.md` · `docs/FACTIONS.md` ·
`docs/COMBAT_SYSTEM.md` · `docs/ECONOMY.md` · `docs/MVP_CHECKLIST.md` · `docs/LEARNINGS.md`.

## Commandes

```bash
node server.js          # sert le jeu sur http://127.0.0.1:47822
npm test                # tests Node du core (src/core, data)
node tests/run.mjs      # idem
```

## Architecture (règles d'or)

1. **`src/core/` est pur** : aucun import de `three`, aucun DOM, aucun `window`.
   Il doit tourner sous Node pour les tests. La simulation y est déterministe (RNG
   seedé) — condition du futur multijoueur.
2. **Data-driven** : toutes les unités/bâtiments/faction vivent dans
   `data/factions/*.json`, validés par `src/data.js` (schéma dans `data/schema.md`).
   Ne jamais coder en dur des stats d'unité dans le moteur.
3. **Pas de dépendance, pas de build, pas d'import d'URL** à l'exécution. Three.js est
   vendorisé dans `vendor/three.module.js` (r160, épinglé).
4. **Rendu et simulation séparés** : `src/render/` et `src/ui/` lisent l'état du core,
   ne le modifient jamais directement (passer par des commandes `src/core/commands.js`).
5. **Docs en français, code en anglais** (identifiants, commentaires). UI en français.
6. Toute décision structurante est consignée dans `docs/DECISIONS.md` (une ligne datée) ;
   les apprentissages dans `docs/LEARNINGS.md`.

## Carte des fichiers

```
server.js              serveur statique zero-dep (PORT/HOST par env)
Jouer.bat              lanceur double-clic
index.html             coquille du jeu (menu + canvas + HUD)
src/main.js            boot, menu, boucle de jeu
src/data.js            chargement + validation des JSON de factions
src/core/              simulation pure (rng, noise, mapgen, pathfinding, spatial)
src/core/sim/          tick de simulation (mouvement, combat, économie, production, moral, ia)
src/core/commands.js   validation/exécution des ordres joueur
src/core/game.js       état de partie, conditions de victoire
src/render/            scène Three.js, terrain, entités, effets, caméra, sélection
src/ui/                HUD, panneau de commandes, minimap
src/input.js           souris/clavier → commandes
data/factions/*.json   les 4 factions (source de vérité des stats)
data/schema.md         format des données
tests/                 tests Node (run.mjs + modules de test)
docs/                  lore, design, systèmes, décisions, apprentissages
STATE.md               état du projet pour reprise à froid
```

## Conventions de code

- Modules ES (`import`/`export`), pas de bundler.
- Simulation à pas fixe 10 Hz (`DT = 0.1`), rendu découplé (requestAnimationFrame).
- Entités : objets plats avec `id`, `type` (`unit`|`building`|`resource`|`projectile`),
  `owner` (0 = neutre, 1 = joueur, 2 = IA), `pos {x,y}` (y = altitude du terrain),
  `defId` (référence au JSON), état courant.
- Ne pas faire confiance aux données JSON sans validation au chargement.
