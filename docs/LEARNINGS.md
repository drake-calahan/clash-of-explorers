# LEARNINGS — apprentissages du projet (datés, les plus récents en bas)

- 2026-12-26 — **Contexte Thomas (knowledge)** : ses prototypes RTS TS étaient « corrects
  visuellement mais plats », le STR Rust « correct techniquement mais mauvais visuellement ».
  Attente explicite : MVP abouti **visuellement**, simulation **jusqu'au soldat**, 3D soignée.
  → Conséquence : on ne négligera ni le rendu (lumières, ombres, terrain vivant) ni la
  simulation individuelle des unités.
- 2026-12-26 — **Pattern PLASMODE réutilisable** (fiche knowledge `plasmode`) : pile sans
  dépendance, modules ES sans build, `Jouer.bat` à double-clic, serveur Node local,
  jeu jouable à chaque commit, banc de test CDP avec joueur scripté. → Adopté tel quel,
  avec Three.js vendorisé en plus.
- 2026-12-26 — **Piège de génération** : des caractères parasites (CJK, persan, bengali,
  accents combinants) se glissent parfois dans les textes longs générés. → Après chaque
  doc, scanner :
  `node -e "const fs=require('fs');for(const f of fs.readdirSync('docs')){const t=fs.readFileSync('docs/'+f,'utf8');const bad=[...t].filter(c=>{const n=c.codePointAt(0);return n>0x2500||(n>0x7f&&n<0xc0)||(n>=0x300&&n<=0x36f&&n!==0x301);});if(bad.length)console.log(f,[...new Set(bad)])}"`
  (les « » et ° sont acceptés).
- 2026-12-26 — Three.js r160 : `renderer.outputColorSpace = THREE.SRGBColorSpace`,
  éclairage en unités physiques par défaut depuis r155 (intensités de lumière à régler en
  conséquence, ex. DirectionalLight ~2–3, HemisphereLight ~0.5–1).

## Session MVP (2026-12-26, après-midi) — bugs rencontrés et corrections

- **mapgen : spawns dans l'océan.** Le falloff radial (`1 - dist^2.2`) noyait les coins de
  la carte et les spawns étaient posés à 14 tuiles du bord → partie injouable (tout bleu).
  Correction : falloff doux `clamp(1.15 - dist²)`, altitude `base*26*falloff - 3`, spawns
  rentrés à 25 % du bord. Ratio terre/eau obtenu : 52–64 %.
- **mapgen : kit de départ posé SUR la base.** `findNearbyTile` part du tile du spawn :
  la forêt, le filon de fer et le lac de secours pouvaient être placés à distance 0, puis
  effacés par `clearSpawnArea`. Correction : distances minimales dans les prédicats
  (forêt 5–10 t, fer 4–12 t, lac 5–12 t) + `clearSpawnArea` rayon 4 t qui reconstruit
  la grille `blocked`.
- **Connectivité non garantie.** Une crête Roche (bloquante) coupait la carte en deux.
  Correction : flood-fill de validation + `carveCorridor` symétrique (A→centre, B→centre)
  si les spawns ne sont pas connectés, avec retry sur 12 seeds dérivées.
- **Portée de construction mesurée depuis le centre du bâtiment** : le pathfinding dépose
  l'ouvrier au bord de l'empreinte, hors de portée → chantier jamais terminé. Correction :
  `distToRect` (distance au rectangle d'empreinte) pour build et dépôt.
- **updateFog plantait sur les projectiles** (`def.vision` de null) : le filtre de type
  manquait. Correction : `if (e.type !== 'unit' && e.type !== 'building') continue;`
  + garde `if (!def) continue`. Le bug n'apparaissait qu'en combat réel (projectiles en vol).
- **Matériaux Three.js partagés via cache** : l'opacité « furtif » et la teinte « déroute »
  mutaient des matériaux partagés → toutes les entités affectées. Correction : clone des
  matériaux par entité dans `EntityRenderer._addEntity` (et pour les cadavres).
- **`group.add(x)` retourne le groupe, pas l'enfant** (Three.js) : six toits positionnés
  sur le mauvais objet dans meshFactory. Correction : variable intermédiaire.
- **Équilibrage fortification** : slash ×0,5 + armure pleine plafonnait les dégâts de
  mêlée contre bâtiments à 1 → victoire impossible sans siège. Correction : slash vs
  fortification ×0,8 + plancher de grignotage (20 % du brut) + PV/armures d'ancres
  revus (citadelle 3200/8, château 3500/9, nef 1800/5, caravane 1700/4).
- **IA : famine de bois.** Les ouvriers avec un ordre de récolte permanent ne redevenaient
  jamais idle → tous restaient sur la nourriture, plus de bois, pas de caserne, pas
  d'attaque. Correction : `rebalanceWorkers` à chaque tick IA (affectation par déficit
  désiré food/wood/fer/or selon les raffineries présentes) + ordre de construction avec
  caserne précoce + seuil d'attaque abaissé (250 + 0,5·t, 4 unités min).
- **Cache navigateur CDP** : Chrome servait d'anciens modules ES malgré
  `Cache-Control: no-cache` → erreurs « fantômes » sur du code déjà corrigé. Correction :
  `Network.setCacheDisabled` dans le client CDP + `no-store` côté serveur. Leçon :
  toujours désactiver le cache dans un banc de test navigateur.
- **Event `game_over` perdu** si la file d'events est purgée (cap 800 ou fast-forward de
  test) → écran de fin jamais affiché. Correction : détection directe de `game.over`
  dans la boucle de rendu (filet de sécurité idempotent).
- **Banc CDP zero-dep** (`tools/cdp.mjs`) : Node 24 a `WebSocket` et `fetch` globaux →
  client CDP complet en ~120 lignes (eval, navigate, screenshot, souris/clavier réels,
  collecte console/exceptions). Scénarios dans `tools/cdp-scripts/` : smoke, play,
  diag, fullgame (victoire+défaite), anchors. Captures dans `shots/`.
- **Fast-forward de sim dans les tests navigateur** : `window.__COE = { state, execute,
  tick, DT, debug }` exposé dans main.js permet de piloter la sim depuis CDP
  (400 ticks ≈ 40 ms). Très efficace pour vérifier combats et fins de partie.

## Session passe QoL (2026-12-27) — bugs rencontrés et corrections

- **Gel d'unité sur destination bloquée (bug core majeur).** `findPath` ajoutait
  toujours la destination exacte en dernier waypoint, même quand `findPathTiles`
  redirigeait la tuile butée : une unité ordonnée vers un point dans l'empreinte d'un
  bâtiment butait contre la collision pour toujours (observé figé à 0,9 m du but).
  Correction : `findPath` redirige la destination exacte vers le centre de la tuile
  libre la plus proche. **Leçon test** : une cible de test tombait dans l'empreinte
  de l'ancre — toujours choisir des cibles garanties libres (`freeTileCenterNear`).
- **Régression portée d'interaction (attrapée par `fullgame.mjs` et le test raffinage).**
  La redirection ci-dessus cassait build/réparation/dépôt : l'ouvrier s'arrêtait au
  centre de la tuile libre (jusqu'à 2,8 m du rect en diagonale) hors de la portée de
  2,2 m, et repathait vers le même point indéfiniment. Correction : helper
  `approachPoint(game, b, ux, uz)` (entity.js) — centre de tuile libre **dans la
  portée** le plus proche de l'unité — utilisé par build/réparation/dépôt ; +
  `snapToTile` à la construction (core) pour que les voisins libres alignés tombent
  toujours à 1–2 m du rect.
- **Régression approaches d'attaque (attrapée par `fullgame.mjs` : plus de victoire).**
  La redirection cassait aussi l'attaque de grands bâtiments : les unités s'arrêtaient
  hors de `effectiveRange` (qui inclut la taille de la cible). Correction : option
  `allowBlockedGoal` de `findPath`/`setPath`, activée pour les approaches d'attaque
  (orders.js + combatTick.js) — l'unité marche vers le centre, la collision la stoppe
  au bord et le test de portée déclenche l'attaque. **Leçon** : après tout changement
  de pathfinding, rejouer le scenario de partie complète, pas seulement les tests unitaires.
- **Séparation d'unités** : la poussée dans `updateMovement` seul gelait les unités
  (équilibre pousse/pas contre une unité idle sur le chemin). Remplacée par
  `separationPass(game)` symétrique après la boucle d'ordres (paires traitées une fois,
  push max 0,35/tick).
- **Chrome de test masqué = entrées muettes + rAF throttle.** Une fenêtre occludée
  ignore `Input.dispatchKeyEvent` et throttle rAF (écran de fin retardé, touches sans
  effet) — diagnostic via `document.visibilityState`. Correction d'environnement :
  flags `--disable-backgrounding-occluded-windows --disable-renderer-backgrounding
  --disable-background-timer-throttling`. Ne jamais `taskkill //IM chrome.exe`
  (tue toutes les instances Chrome de la machine, y compris hors projet — Thomas
  utilise Firefox, mais la règle vaut pour toute machine partagée) : cibler le PID
  du process `--remote-debugging-port=9333`.
- **F1 en CDP** intercepté par le navigateur selon l'état de focus : les tests
  valident le câblage par `KeyboardEvent` synthétique ; la vraie touche a été vérifiée
  manuellement fonctionnelle fenêtre visible.
- **Piège JS** : `get isOpen()` + affectation `this.isOpen = ...` dans le constructeur
  → TypeError au boot (attrapé par smoke.mjs). Un getter ne s'assigne pas.
- **Menu B à 12 entrées** : les touches 1-9 ne couvrent que les 9 premières ; au-delà,
  clic souris (badge « · » au lieu d'un faux numéro).

## Session playtest autonome (2026-12-27, suite) — bugs visuels trouvés en jouant

- **Méthode** : un script `tools/cdp-scripts/playtest.mjs` joue une VRAIE session
  (aide F1 → F4 → menu B → clic de placement → construction → clic ancre → clic droit
  ralliement sur arbre → auto-récolte du nouvel ouvrier → vitesse ×2 → bouton ouvrier
  idle → F2+A attack-move réel → bataille). 20/20 vérifications. **Leçon** : une session
  scriptée réaliste attrape des bugs que les checks isolés ratent (ci-dessous).
- **Bug : texture de brouillard jamais rafraîchie.** `terrain.updateFog` n'était appelé
  qu'à la création — les zones explorées ne s'éclairaient jamais sur la vue 3D (seule
  la minimap se mettait à jour). Visible sur une capture : caméra au centre de la carte
  après marche d'unités, écran uniformément noir. Correction : appel périodique 4 Hz
  dans `main.js` (`state.fogTimer`).
- **Bug : ressources visibles à travers le brouillard.** Le plan de fog est drapé au
  niveau du terrain ; arbres/filon percent au-dessus → fuite d'information. Correction :
  `updateFog` masque aussi les instances de ressources hors vision (matrice réduite à
  zéro, restaurée depuis `baseMatrix` stockée à la construction ; les cerfs en fuite
  respectent `rec.fogHidden`). Test de régression dédié : `tools/cdp-scripts/fog.mjs` (5/5).
- **Friction UI** : message de ralliement affichait l'id brut « (wood) » → labels français.
- **Leçon script de test** : après un déplacement de caméra, attendre un frame rAF avant
  de projeter un point monde→écran (matrices périmées sinon) — causa un faux échec
  d'attack-move dans le playtest alors que la feature marchait.

## Session direction artistique (2026-12-27) — passe rendu visuel

- **Méthode** : skills `ui-ux` (profils vitrine pour le menu / cockpit pour le HUD,
  plancher accessibilité) + `ux-taste` (2 directions de menu composées, choix motivé).
  Direction écrite dans `docs/ART_DIRECTION.md` AVANT le code (tokens, recette
  lumière, langage d'effets, budget motion).
- **Atmosphère** : recette « heure dorée » dans scene.js (soleil chaud 0xffe8c0 à 3.0,
  angle bas pour ombres longues, hémisphère chaud, exposition 1.35, ciel crème/bleu
  profond). Impact visuel immédiat, zéro risque fonctionnel.
- **Effets** : particules carrées → sprites ronds doux (texture radiale canvas),
  blending additif pour étincelles/magie/feu, poussières qui grossissent en fondant,
  billboard caméra, traînées de projectiles. `particles.update(dt, camera)`.
- **Identité de faction 3D** : tabards + boucliers héraldiques (face champ, jante et
  boss accent), caparaçons de cavalerie, élites +12 % d'échelle, voile de la Nef
  refaite (champ + liserés + emblème discoïdal), anneau armillaire de la Citadelle,
  4 bannières du Château, dais pourpre/or de la Caravane, anneaux de sélection aux
  couleurs de faction (fini le vert `#4aff6a`).
- **Menu refondu** (direction A « héraldique » retenue) : emblèmes SVG inline par
  faction (module partagé `src/ui/emblems.js`), chips de couleurs, rôles en une ligne,
  3 faits visibles + liste complète en infobulle. Plancher ui-ux : cartes focusables
  (tabIndex + role=button + Entrée/Espace + aria-pressed), focus-visible,
  `prefers-reduced-motion`, 320 px sans débordement (vérifiés par CDP).
- **Bugs couleurs trouvés à l'écran** : baies magenta (teinte HSL 0.75) → rouge ;
  eau très sombre → bleu plus clair + fond de mer bleuté ; feuillage pâle → vert
  plus riche. **Leçon** : les captures de galerie par faction (`tools/cdp-scripts/gallery.mjs`)
  révèlent ces défauts qu'aucun test ne voit.
- **Pièges de session** : `accent` hors scope dans horseMesh (ReferenceError attrapé
  par la galerie) ; projection monde→écran après déplacement caméra = attendre un
  frame rAF ; le Chrome CDP peut mourir en cours de batterie (relance simple, les
  tests jeu restent verts).
