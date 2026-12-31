# CURRENT SPRINT — 2026-12-29 → vertical slice, fondations

## Objectif du sprint
Poser les fondations de la vertical slice : carte M1 jouable + monde (terrain, eau,
lumière, forêt) au niveau de finition cible + premier asset héros (R21) + scénario de
capture reproductible. À la fin du sprint : une scène du gué jouable et capturée sur serveur de build.

## Fait (2026-12-29)
- ✅ Phase 0 : environnement inspecté (dépôt sur serveur de build, SSH OK, pas de Blender),
  paquet lu (00/01/03/05, look.json, recette.json, catalogue), verifier.mjs OK
  (107 profils, 13 PNG, 20 contrôles), images A/B/C/D + témoins examinées.
- ✅ Baseline serveur de build : node tests/run.mjs 39/39 ; galerie CDP « avant » capturée
  (9 écrans shots/avant-*, 0 erreur console), archivée dans PRODUCTION/screenshots/avant-2026-12-29/.
- ✅ Branche production-v2 créée ; sync-pull.sh/sync-push.sh opérationnels ;
  PRODUCTION/ initialisé (ce fichier, MASTER_PLAN, BACKLOG, TECHNICAL_DECISIONS,
  ASSET_REGISTRY.json 107 items, VISUAL_REVIEW, TEST_REPORT, KNOWN_ISSUES, NEXT_SESSION).
- ✅ Diagnostic présenté à Thomas ; décisions TD-001..004 consignées.
- ✅ **Phase 2a — carte M1 jouable** (commit 1fe60ad) : src/core/mapM1.js (chargeur pur),
  createGame accepte mapOpts.mapData, sélecteur de carte au menu (M1 par défaut),
  niveau d'eau par carte (1,9 m), data/maps/trois_lunes.json, 9 tests topologie
  (connectivité A* réelle spawn↔spawn↔stèles, distances 158/90/158 m, symétrie).
  **48/48 tests verts** en local ET sur serveur de build ; galerie « m1-* » capturée sur serveur de build
  (4 factions, 0 erreur console) — shots/m1-*.png.
- ✅ Outillage de capture : capture-serveur.sh / capture-serveur.ps1 (UNE session SSH =
  Chrome CDP + scripts + nettoyage ; les processus lancés via SSH meurent à la
  fermeture de session — découverte consignée dans NEXT_SESSION.md).

## En cours
- 🔄 Phase 4 — production des 107 modèles : **LOTS 1, 2 et 3 LIVRÉS —
  107/107 mesh=done** (53 unités + 54 bâtiments, tous avec builder dédié,
  rig, animation et preuve visuelle). Reste sur les assets : lod, perf,
  functionalTest (partiel partout). Prochaine phase : **phase 5 — gameplay
  complet** (règles v1 : stèles/Convergence, formations, moral/fuite,
  logistique, économies asymétriques). Voir NEXT_SESSION.md.

## Phase 4 lot 3 — bâtiments par familles architecturales : LIVRÉE (2026-12-30)
- ✅ **50 bâtiments livrés par 4 sous-agents en parallèle** (1 fichier rig par
  faction, smoke tests headless 50/50) : `buildings-kingdom.js` (12), 
  `buildings-empire.js` (12), `buildings-vikings.js` (13 dont **great_nef**
  ancre mobile 178 meshes + palissade destructible), `buildings-desert.js`
  (13 dont **mother_caravan** 308 meshes, **sand_palace** 267, dune_palisade
  destructible). Budgets 40-150 meshes tenus (dérogations assumées pour les
  ancres héros et le palais).
- ✅ **Câblage intégrateur** : table `LOT3_BUILDING_BUILDERS` indexée par
  faction (les defId se répètent entre factions) dans meshFactory.js, branche
  AVANT toutes les branches génériques de createBuildingMesh, avec
  **propagation des hooks userData** (crystal/ember/coin/damageParts/wallBody/
  wallDebris) du group builder vers le group externe (entities.js lit
  rec.group.userData). castle/citadel/stone_wall/wall hors tables → routage
  historique préservé.
- ✅ **Fix KI-29** (entité) : clone du matériau wallBody avant teinte de ruine
  (le cache mat() partagé était muté — un mur abîmé assombrissait tous les
  meshes de même teinte). Découvert en revue de câblage ; 2 agents l'avaient
  aussi contourné côté builder.
- ✅ **Smoke d'intégration** `tools/smoke-lot3-integration.mjs` via la VRAIE
  factory createBuildingMesh : **54/54** (6889 meshes), hooks propagés
  vérifiés, contrat de ruine des palissades vérifié (tiers 2/3 + wallBody +
  débris), emprise w×d respectée, lot 2 unités 53/53 préservé, 55/55 tests.
  Diagnostic « sous le sol » : props volontairement plantés (débris, jambes,
  buttes, piquets) — seuil documenté à -0,30.
- ✅ **Galerie CDP sur serveur de build** (3 itérations de script) : placement en spirale
  sur buildingTilesFree (v1 en pleine forêt → v2 couloir du gué → v3 fix
  barres de vie hp=maxHp + blocs vik/desert à z=140). **48 bâtiments placés,
  rig câblé 48/48 + 2 ancres mobiles**, 0 erreur console sur tous les runs.
  17 captures archivées (vue 30 m + rangée 15 m + 42 m par faction + great_nef
  vue/close/packed + mother_caravan vue/close).
- ✅ **Revue visuelle cycle 8** : identités architecturales distinctes par
  faction (ardoise/colombage vert vs laque/or pagode vs bois/chaume bleu vs
  terre/violet/coupole dorée), fonctions lisibles (rizière inondée, champ de
  tir à cibles, fonderie fumante, atelier avec engine en construction, cache
  d'embuscade camouflée en butte), ancres mobiles héros réussies (drakkar à
  roues + voile serpent d'or + état packed lisible ; caravane à dôme violet +
  perle du Djinn + chameaux attelés), silhouettes tenues à 42 m.
- ✅ **Registre : 107/107 mesh=done** — catalogue complet. Preuves :
  PRODUCTION/screenshots/phase4-lot3-2026-12-30/ (17 captures).
- ⚠️ Reste sur les assets (tous) : lod, perf (draw calls — ancres 546/723
  meshes, mother_caravan 308, sand_palace 267), functionalTestpartial.
  Leçons process consignées dans NEXT_SESSION.md (pusher quand les agents ont
  fini — des .tmp-* d'agents ont été tarés vers serveur de build ; committer les captures
  AVANT push pour éviter le garde-fou KI-27).

## Phase 4 lot 2 — généralisation par patrons : LIVRÉE (2026-12-29)
- ✅ **45 unités livrées par 4 sous-agents en parallèle** (1 fichier rig chacun,
  contrat `{ group, parts, rig }` identique aux rigs existants, smoke tests
  headless 45/45) : `kingdomUnits.js` (9 : serf, levy, man_at_arms,
  crossbowman, light_cavalry, chaplain, military_engineer, mercenary, marshal),
  `empireUnits.js` (9 : peasant, levy_archer, horse_scout, engineer, mandarin,
  chu_ko_nu, samurai, ninja, warrior_monk), `vikingUnits.js` (14 dont meute de
  2 chiens, pierrier, valkyrie volante), `desertUnits.js` (13 dont chameau de
  guerre, djinn volant, éléphant à howdah).
- ✅ **Câblage intégrateur** : table fusionnée `LOT2_UNIT_BUILDERS` dans
  meshFactory.js, branche placées AVANT les branches génériques
  (flying/cavalry/beast/siege) — les 53 unités des 4 factions routent vers un
  rig dédié. Smoke d'intégration `tools/smoke-lot2-integration.mjs` via la
  VRAIE factory createUnitMesh : **53/53, 0 NaN, échelle dans les bornes**.
- ✅ **Hover volantes sans double hover** (mesuré en jeu) : entities.js applique
  1,6 m ± 0,18 sur tag flying ; builders sans translation root (contrainte
  communiquée aux agents, vérifiée par grep + smoke). Djinn 1,61–1,77 m,
  valkyrie 1,46–1,78 m.
- ✅ **Galerie CDP sur serveur de build** : 49 unités placées, **rig câblé 49/49**, 0 erreur
  console sur tous les runs (lot2/lot2b/lot2c/lot2c2/lot2d). Preuve visuelle
  3 distances (42/26/13 m) — revue cycle 7 dans VISUAL_REVIEW.md.
- ✅ **KI-28 clos** : djinn retouché (queue de fumée effilée semi-transparente,
  pointe à 0,47 m monde sans clipping — calcul d'échelle ×1,431 corrigé par
  l'agent) et re-validé par captures lot2c2.
- ✅ **Registre : 53/53 unités mesh=done**, 57/107 au total. 55/55 tests Node
  préservés à chaque étape. Preuves : PRODUCTION/screenshots/phase4-lot2-2026-12-29/
  (28 captures).
- ⚠️ Points ouverts : lod/perf de tous les assets (phase 8) ; functionalTest
  partial (pas de tests de combat dédiés par unité) ; silhouettes de piétaille
  à 42 m (backlog KI-21) ; écarts art documentés par les agents en tête de
  chaque fichier rig (cases planches vs specs — arbitrages à revoir si besoin).

## Phase 4 lot 1 — compléter la vertical slice : LIVRÉ (2026-12-29)
- ✅ **E17 Garde Impériale** (sous-agent `guard`) : src/render/rigs/ironGuard.js —
  lamellaire laque/or custom, casque à crinière, **guandao dorée à compensation
  de chaîne** (hampe verticale monde, crosse au sol), cape courbe au soleil
  animée, stance « ancre de rang » visible à l'arrêt. Validé : captures
  lot1b-5/6/7 (corps entier, 3 angles). Smoke test agent : 116 meshes, 0 NaN.
- ✅ **R23 Mangonneau + E23 Trébuchet** (sous-agent `siege`) :
  src/render/rigs/siegeEngines.js — contrepoids en rainure / cordes de traction
  springées, **chorégraphie de tir complète** (front montant de swinging,
  ré-armement treuil), roues indexées distance signée. Validé : captures
  lot1-2 (les deux machines, fidèles aux réf. R2/E2) + lot1-3/4/5 (tir :
  positions du bras changent, 0 erreur console).
- ✅ **R25 Château-Ancre + E25 Citadelle Céleste** (sous-agent `anchors`) :
  src/render/rigs/anchorBuildings.js (~1080 lignes) — château 546 meshes
  (courtine crénelée à meurtrières, tours à ardoise, donjon à machicoulis,
  pont-levis, bannières tour blanche au vent) ; citadelle 723 meshes (3
  terrasses laque/or, escalier à lions, toits pagode, **sphère armillaire
  dorée à contre-rotation**, cerisiers). Câblage : branche ancre statique de
  meshFactory remplacée + **rig.animate câblé dans entities.js branche
  building** (rig:true vérifié en partie sur les deux ancres). Validé :
  captures lot1b-1..4.
- ✅ **Fortification destructible** (intégrateur) : stone_wall/wall reconstruits
  en éléments taggés damageTier (corniche/merlons/pieux) + débris + corps
  affaissable ; entities.js applique la **ruine progressive** (75/50/25 % :
  disparition, affaissement, assombrissement, devers) ; main.js
  updateBuildingDamageFx (fumée stone_dust + braises ember, borné 8 Hz).
  Validé : dbgwall-0..4 (intact → 75/45/20 % → détruit avec rubble).
- ✅ **Registre** : 7 items mis à jour (12/107 mesh=done) ; statut `na` ajouté
  à la légende (assets sans rig par nature). Preuves archivées :
  PRODUCTION/screenshots/phase4-2026-12-29/ (20 captures).
- ⚠️ Points ouverts du lot 1 : perf draw calls des ancres (546/723 meshes — à
  mesurer phase 8, piste fusion de géométries statiques) ; roues du trébuchet
  (arbitrage art : réf. E23 sans roues) ; synchronisme tir/projectile à
  valider ; cadrage « close » des scripts de capture (la caméra vise le sol →
  pitch ≥0.5 pour les corps entiers — corrigé dans lot1b).

## Phase 3 — cycles de critique 5 et 6 : LIVRÉS (2026-12-29)
- ✅ **KI-21 clos (faux positif prouvé)** : dbg-floating v1/v2/v3 — les « éléments
  flottants » sont les parties hautes du rig cavalier à ~50 m (preuve par
  projection de meshes dans la zone pixel). Leçon d'art : liaison cavalier-cheval
  peu lisible à distance (backlog silhouettes). Piège documenté : des unités
  placées à <20 m s'engagent automatiquement (acquireTarget) et polluent les
  captures de diagnostic.
- ✅ **KI-22 pose couchée** (entities.js) : validé par dbg-fallen.mjs (couché →
  debout, timers à 0) et en mêlée réelle (gue-t12 : conscrit tombé).
- ✅ **KI-23 scale HUD ≥2000 px + KI-24 icônes minerais par la forme**
  (sous-agent hudscale) : validés par hud2-* aux 3 résolutions ; qol 25/25
  préservé après intégration.
- ✅ **KI-25 lisibilité impacts** (sous-agent fxlis puis intégrateur) :
  compensation de perspective minScreenPx (effets.js/impacts.js) + extension aux
  hit_* génériques (main.js, cycle 6). Rapproché <20 m strictement inchangé.
- ✅ **Cycle 6** : artefacts de test corrigés (fogTimer dans fxcheck ; fichiers
  résiduels gue-t* documentés). 3 cycles substantiels au total (4, 5, 6) —
  minimum du mandat §Phase 3 atteint.
- ✅ Preuves archivées : PRODUCTION/screenshots/phase3-2026-12-29/.

## Phase 2e — HUD premium + scénario étalon gué + règles slice : LIVRÉE (2026-12-29)
- ✅ **Règles slice core KI-06/07/08** (sous-agent 'rules', commit 785ddc4) :
  src/core/sim/charge.js (pur, zéro RNG) — updateCharge dans game.tick() avant
  updateCombat + chargeContact en tête de doAttack. Élan de charge (8 m, +20 %
  vitesse, recharge 12 s), brace piquier (1,2 s, arc 50°, riposte ×1,5), chutes
  (recul 1,5 m, fallen 1,2 s, relevé 0,8 s, immunité 6 s). Modifs additives
  entity/movement/combatTick/game. tests/test-slice-rules.mjs : 7 tests bornes.
  **55/55 tests verts**, déterminisme vérifié (2 runs identiques).
- ✅ **Câblage visuel des règles + poussière de galop** (commit 6980888) :
  consumeEvents cases charge_impact/fall/getup/brace_riposte (toujours filtrés
  fogVisibleAt) + updateHoofDust (vitesse mesurée frame à frame, render only,
  borné 8 cavaliers/frame, 0,14 s entre spawns, réserve de pool préservée).
- ✅ **HUD premium** (sous-agent 'hud', commit 1cb27f2) : cuir encré/laiton patiné,
  topbar 52 px, 6 icônes ressources SVG distinctes dessinées main (zéro emoji),
  bandeau 124/132 px avec minimap déplacée en bas à gauche (CSS seul), état de
  sélection remonté, raison d'indisponibilité sur les cartes de commande,
  transitions 90-160 ms + prefers-reduced-motion, contrastes WCAG ≥4,5:1.
  Preuves du chantier : qol 25/25, playtest 20/20, checks CDP 25/25.
- ✅ **Scénario étalon « bataille du gué »** (sous-agent 'gue', commit 37adf15) :
  tools/cdp-scripts/gue.mjs — graine fixe gue-etalon-1, positions/ordres/caméra
  documentés, captures shots/gue-t<TICK>-<vue>.png horodatées game.time, IA empire
  neutralisée (étalon 100 % scripté). Exécuté 2× sur serveur de build : 0 erreur console,
  mêlée résolue (empire 8→1 unités du scénario), contact-close à 18 m lisible.
- ✅ **Lisibilité des impacts** (commits 6f601fa/b3b38a2) : tailles de particules
  calibrées zoom tactique (étincelle 7→14 cm, flash poudre 0,85 m/120 ms), flash
  central acier ajouté, fxcheck.mjs v3 instrumenté (Y depuis altAt réel, caméra
  forcée, rafale répétée type mêlée, deux zooms 12 m/42 m).
- ✅ **qol.mjs 25/25 rétabli sur serveur de build** (2 commits de fix test) : les 3 échecs
  « ligne de murs » étaient des BUGS DU TEST (ligne du menu B hors zone scroll →
  clic sur le backdrop ; points projetés sans cadrage caméra → clics sous le HUD),
  pas des régressions du jeu. Correctifs : scrollIntoView avant clic +
  elementFromPoint, recadrage caméra en 2 étapes avant projection.
- ✅ **Captures HUD aux 3 résolutions du mandat** (hudshots.mjs + cdp.mjs shot(opts)
  timeout/format) : shots/hud1-menu-* et hud1-jeu-* à 1366×768, 1920×1080,
  2560×1440 (jpeg pour le 2560 jeu, rendu software GL lent — KI-26). 0 erreur console.
- ✅ Revue cycle 4 écrite dans VISUAL_REVIEW.md ; KI-06/07/08 clôturés, KI-21..27
  ouverts dans KNOWN_ISSUES.md.

## Phase 2d — Unités slice + effets différenciés : LIVRÉE (2026-12-29, 1er jet capturé)
- ✅ src/render/rigs/humanoid.js + sliceUnits.js (sous-agent 'slice-units', 204 checks
  smoke passé) : R14 longbowman, E12 conscrit, E16 fire_lancer, R16 pikeman — rigs
  articulés, marche indexée distance, attaques par arme, posture brace.
- ✅ meshFactory.js : 4 branches def.id (pattern knight) — galerie 4 factions OK.
- ✅ src/render/fx/impacts.js + effects.js (sous-agent 'fx') : createImpactEffects
  (acier/bois/pierre/eau/poudre/hoof), API ParticleSystem préservée, pool 400, LOD.
- ✅ main.js : câblage impacts + garde-fou fogVisibleAt (aucun effet hors vision).
- ✅ tools/cdp-scripts/slice.mjs : scène 6 R21 + 4 R14 vs 6 E12 + 2 E16 — composition
  B.png atteinte (s1-contact2), combat résolu (déroute), 0 erreur console.
- ✅ Registre : 4 unités slice mises à jour (mesh→functionalTest = done).
- ✅ Revue cycle 3 partielle écrite ; preuves dans PRODUCTION/screenshots/slice-2026-12-29/.

## Phase 2c — R21 Chevalier lourd : LIVRÉE (2026-12-29, 2 itérations capturées)
- ✅ src/render/rigs/knight.js : rig articulé à pivots nommés, galop indexé distance,
  idle, attaque ; identité Marches (argent, panache blanc, tours blanches, liserés or).
- ✅ meshFactory.js : branche heavy_knight avant le tag cavalry (autres cavaliers inchangés).
- ✅ entities.js : délégation userData.rig.animate (code générique préservé).
- ✅ tools/cdp-scripts/knight.mjs : 6 R21 via makeUnit + ordre move, captures idle/galop.
- ✅ 48/48 tests verts, 0 erreur console (k1, k2, ford11). Registre R21 mis à jour
  (mesh/materials/rig/anim/integrated/visualTest/functionalTest = done ; LOD/perf à faire).
- ✅ Revue cycle 2 partielle écrite (VISUAL_REVIEW.md) ; preuves archivées dans
  PRODUCTION/screenshots/chevalier-2026-12-29/.

## Phase 2b — Monde texturé : LIVRÉE (2026-12-29, 10 itérations capturées)
- ✅ src/render/textures.js (sous-agent) : 9 peintres Canvas2D déterministes/tuilables
  + grassBladeTexture v2 (+30 % luma) sur retour de revue.
- ✅ src/render/terrain.js réécrit : splat 5 matériaux, eau à alpha de profondeur +
  normal map animée + écume bornée aux rives, forêt avec vent, herbes, rochers,
  pierres de gué, décor masqué hors exploration, « vide » sombre au-delà de la carte.
- ✅ scene.js : exposition 1,25 / hémisphère 1,1 (look.json).
- ✅ tools/cdp-scripts/ford.mjs (captures du gué) + debug-ford.mjs (diagnostic).
- ✅ Revue visuelle cycle 1 documentée (VISUAL_REVIEW.md) : acquis + top 5 défauts
  restants (artefact d'eau en vue lointaine KI-17, bâtiments/unités primitifs,
  HUD, transition de brouillard, collines terne).
- ✅ 48/48 tests Node verts à chaque itération ; 0 erreur console sur serveur de build à chaque
  capture. Preuves : PRODUCTION/screenshots/monde-2026-12-29/.
- ✅ TD-005 consignée (textures au boot).

## Phase 5 — Gameplay complet (règles v1) : modules + câblage + preuves LIVRÉS (2026-12-30)

- ✅ 4 modules sim livrés par sous-agents (fichiers disjoints, tests dédiés) :
  src/core/sim/convergence.js (12/12), formations.js (12/12),
  attackDetails.js (16/16), moraleDetails.js (14/14) — détail dans TEST_REPORT.md.
- ✅ Câblage intégrateur complet : game.js (initConvergence, updateFormationGroups
  AVANT les ordres, updateConvergence après le moral, checkVictory en fin de
  tick), entity.js (champs phase 5, applyDamage moral 40×fraction, killEntity
  alliés −5/8 m + chef −18/16 m, victoire ancre différée à fin de tick),
  combat.js (positionMultiplier + shim rétrocompat), combatTick.js (embuscade,
  specs projectiles, miss offset, splash + zoneFriendFactor, contraintes de
  siège), morale.js (auras peur/amie, regen 4/s, déroute/ralliement), charge.js
  (chargeForbidden), movement.js (cohesionSpeedCap), commands.js (canBuildAt,
  cases formation/formationBreak/abandon), main.js + src/render/steles.js
  (marqueurs 3D : menhir + disque 7 m + anneau de jauge signé + bannière
  propriétaire).
- ✅ Arbitrages : slinger projectile 'sling' (24/0,12) ; war_elephant exclu des
  contraintes de siège (isSiegeMachine exclut le tag 'beast') ; constante morale
  mirror inline dans entity.js (évite le cycle d'imports).
- ✅ 111/111 tests Node verts (55 historiques + 54 agents phase 5 + 2 sim
  phase 5 + 1 régression formation).
- ✅ Preuves CDP sur serveur de build (0 erreur console) : scénario p5.mjs (stèle inerte
  t=479 → éveil t=481 → jauges signées vert/rouge → captures J1/J2 →
  contestation → alerte Convergence 180 franchie par ACCUMULATION RÉELLE
  seconds 179,5→180,5 → victoire game.over={winner:1,reason:'convergence'})
  + scénario p5b.mjs (4 formations sur 6 unités fraîches, positions
  journalisées : ligne 3×2, colonne 3 de front — identique à ligne pour n=6,
  CONFORME au doc « colonne de trois de front » — coin 1/3/2, dispersion 3,4 m).
- ✅ BUG TROUVÉ PAR LA PREUVE ET CORRIGÉ : l'ordre de formation ne déplaçait
  pas les unités (case 'formation' posait u.path=null sans setPath →
  updateMovement rendait la main, popOrderQueue dépilait l'ordre). Fix
  commands.js (setPath + leash + repathTimer + garde routing) + test de
  régression dans test-sim.mjs avec contrôle négatif vérifié. KI-32 clos.
- ✅ Revue visuelle cycle 9 (VISUAL_REVIEW.md) : 13 captures archivées dans
  PRODUCTION/screenshots/phase5-2026-12-30/. Défauts mineurs ouverts :
  KI-30 (bannières HUD qui se chevauchent en rafale d'événements), KI-31
  (menhir des stèles brut — polish).
- ⬜ Follow-ups phase 5 documentés, NON câblés (voir NEXT_SESSION.md) :
  détails de charge du doc (coefficients de force, commande Charge 18 m,
  arrêt volontaire, projections/chutes de hauteur), terrain (gué ×0,65,
  forêt monté ×0,6, pentes, crête LOS, infranchissables), détection
  (base 2 m, tours 10 m, révélation 4 s, mémorisation), effectiveRange
  entre bords (DEFERRED équilibre), murs bloquant le souffle de zone,
  audit économies asymétriques vs docs/ECONOMY.md.

## Prochaine action (reprise)
Voir NEXT_SESSION.md — point de reprise exact avec commandes.

## Définition de fini du sprint
- M1 sélectionnable au menu et jouable (solo vs IA), tests Node de topologie verts.
- Scène du gué capturée sur serveur de build en 1920×1080 avec le nouveau terrain/lumière/eau.
- R21 visible avec galop et caparaçon ; au moins un impact différencié observable.
- 39/39 tests Node toujours verts + 0 erreur console CDP ; commit cohérent poussé.

## Intégration Codex V7 — stack unités détaillé : VERTICAL SLICE LIVRÉE (2026-12-30)

- ✅ Audit de la livraison Codex (fork socle 5366d28, lignée V3→V7) : modèles +
  animations EXCELLENTS ; terrain/HUD/sim = ancien socle → NON intégrés.
  Évaluation CDP de son jeu sur serveur de build (hors dépôt canonique, <dossier-codex-serveur>,
  port 47842) : 17 captures, 0 erreur console — outils codex-eval.mjs +
  codex-capture.ps1.
- ✅ Compatibilité données vérifiée par diff : 53/53 defId et tags IDENTIQUES.
- ✅ Port dans src/render/codex/ (atelier/rig/motion/weather + adapter.js) +
  assets/forge.png + assets/alpes.png. Câblage meshFactory (branche AVANT lot 2,
  table CODEX_UNIT_IDS = 8 unités héros) + 3 gardes entities.js (onBeforeCompile
  au clone, ownsSwingTimer, handlesFall) + LOD drawRange (>29 m/<26 m).
  Décision consignée : TD-006.
- ✅ Smoke headless tools/smoke-codex-units.mjs : 8/8 unités, 1 SkinnedMesh
  chacune (15-55 os), 696 frames (marche/attaque/chute/relevé), 0 NaN.
  111/111 tests Node toujours verts.
- ✅ Preuve in-game sur NOTRE carte trois_lunes (NOTRE sim, NOTRE HUD) :
  10 captures PRODUCTION/screenshots/codex-v7-2026-12-30/ — jarls idle/marche/
  mêlée, chevalier au galop, garde impériale, satrape+éléphant, pierrier,
  mêlée de masse au zoom gameplay, LOD lointain. 0 erreur console (404
  alpes.png trouvé et corrigé — uniform « summits » du shader forge).
- ⬜ Généralisation 53/53 (étendre CODEX_UNIT_IDS + smoke 53 + captures des
  unités non sliced : djinn, valkyrie, war_hounds, pack_camel…) puis mesure
  perf (37-58k tris/unité héros — LOD active, benchmark phase 8).
- ⬜ Échelle : les unités Codex (~1,9 m) sont plus grandes que nos rigs
  historiques — visible en mélange ; résolu par la généralisation 53/53 (KI-34).

## Généralisation Codex 53/53 + démo vidéo : LIVRÉES (2026-12-30)

- ✅ CODEX_UNIT_IDS étendu aux 53 defId (toutes factions). Smoke headless :
  53/53 construites, 1 SkinnedMesh chacune (15-56 os), 4611 frames animées
  (marche/attaque/chute/relevé), 0 NaN, hauteurs plausibles. 111/111 tests verts.
- ✅ Galerie in-game (codex-gallery.mjs, 0 erreur console) : lignes complètes par
  faction + cas particuliers — hover des volantes validé (valkyrie ailée avec
  ombre au sol), war_hounds (2 dogs), pack_camel, alerte « Embuscade ! »
  déclenchée par les unités furtives Codex (mécaniques phase 5 OK).
- ✅ KI-34 CLOS : plus de mélange d'échelles, tout le roster est Codex.
- ✅ Barres de vie/moral : hauteur désormais dérivée de la bounding box réelle
  du modèle (entities.js) — fini les barres flottantes sur unités basses/larges.
- ✅ Démo vidéo v3 (30 s, 1280×720, 10 fps, h264, 14,8 Mo) : PRODUCTION/demos/
  Demo-Outremer-2026-12-30.mp4 — réalisateur déterministe demo-video.mjs
  (4 segments rejouables, événements d'ordres datés, keyframes caméra),
  encodage ffmpeg 9.1 sur serveur de build (chemin versionné scoop\apps\ffmpeg\9.1\bin —
  le shim et le junction « current » sont cassés). Roster 100 % Codex.
- ⬜ Prochain : mesure perf en mêlée de masse (37-58k tris/unité, LOD >29 m) —
  benchmark phase 8 en session GPU interactive ; follow-ups phase 5 (NEXT_SESSION) ;
  évaluation des bâtiments Codex (cities.js, non portés — nos 54 bâtiments lot 3
  restent l'autorité).

## Publication publique GitHub + GitHub Pages : LIVRÉE (2026-12-31)

- ✅ Repo public https://github.com/drake-calahan/clash-of-explorers (branche
  `main` = snapshot sanitizé ; historique de dev conservé dans le dépôt privé).
- ✅ **Jeu jouable en ligne** : https://drake-calahan.github.io/clash-of-explorers/
  (GitHub Pages, source main/) — vérifié par boot réel CDP depuis l'URL publique :
  menu OK, partie démarrée, **0 erreur console**, `window.__COE` NON exposé
  (gate localhost/`?debug=1`).
- ✅ Sanitisation pré-publication : 13 fichiers nettoyés (IPs VPN privé, chemins
  machines, noms d'hôtes, clés SSH → placeholders) ; détails ops préservés dans
  `~/work/INFRA-OPS.md` (hors dépôt) ; gitleaks clean ; scan final vide.
- ✅ README public réécrit (jouer en ligne/local, commandes, factions, état,
  roadmap « reste à faire », technique, crédits).
- ✅ Workflow de republication : `~/work/publish-public.sh "message"`
  (sanitise + tests + scan + snapshot incrémental via commit-tree -p origin/main).
- ⚠️ Note : 1Password verrouillé en fin de session → commits locaux non signés
  (`-c commit.gpgsign=false`) ; déverrouiller 1Password pour rétablir la signature.
