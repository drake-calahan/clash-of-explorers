# TEST REPORT — Production V2

## Baseline 2026-12-29 (serveur de build, branche master @ 5366d28, avant modifications)
- `node tests/run.mjs` : **39/39 réussis, 0 échoué** (exécuté via SSH sur serveur de build).
- `node verifier.mjs` (paquet production-v2, poste de dev) : **OK** — 107 profils, 1 variante,
  1 carte, 13 PNG ; dépendances vikings 27 profils (départ 8/10), kingdom 27 (9/10),
  empire 27 (9/10), desert 26 (8/10) ; distances cardinales 158/90/158 m conformes.
- Banc CDP sur serveur de build (Chrome port 9333, profil .profil-cdp) :
  - `node tools/cdp-scripts/gallery.mjs avant` : 9 captures (menu + 4 ancres + 4 vues
    larges), **0 erreur console**.
- Historique (session du 27/12, STATE.md) : qol 25/25, playtest 20/20, fog 5/5,
  fullgame victoire+défaite, smoke OK.

## Résultats par sprint
### Sprint fondations + phase 2a (2026-12-29)
- ✅ M1 : `tests/test-mapM1.mjs` — 9 tests verts (dimensions, hauteurs 2/1,8/1/1,9 m,
  blocages, 24 nœuds de ressources, spawns/stèles, connectivité A* réelle
  spawn↔spawn↔3 stèles, distances cardinales 158/90/158 m, symétrie ponctuelle,
  createGame de bout en bout avec ancres aux spawns + 20 ticks stables).
- ✅ Total : **48/48** en local (poste de dev, Node 26) ET sur serveur de build (Node 24) après push 1fe60ad.
- ✅ Navigateur (serveur de build, Chrome CDP) : galerie `m1-*` — 4 factions démarrées sur M1,
  **0 erreur console** ; captures shots/m1-menu.png, m1-ancre-*.png, m1-large-*.png.
- ✅ Phase 2b (monde texturé) : 10 itérations, chacune poussée sur serveur de build et capturée
  (galeries terrain1..terrain10 + ford1..ford10 + debug dbg-*), **0 erreur console**
  à chaque capture, 48/48 tests Node verts à chaque itération. Preuves archivées :
  PRODUCTION/screenshots/monde-2026-12-29/.
- ⬜ Scène gué : tools/cdp-scripts/gue.mjs (à écrire, phase 2e).
- ⬜ Non-régression : 48/48 + 0 erreur console après chaque lot intégré.

### Phase 2e (2026-12-29) — résultats vérifiés par l'intégrateur
- ✅ `node tests/run.mjs` : **55/55** (48 historiques + 7 tests slice rules
  test-slice-rules.mjs : bornes 7,9/8 m, 25/26°, 1,1/1,2 s, 5,9/6 s, chute/recul,
  brace/riposte). Déterminisme : 2 runs identiques (sous-agent rules) + revérifié
  local intégrateur.
- ✅ `qol.mjs` sur serveur de build : **25/25**, 0 erreur console (après 2 fix de tests :
  scroll menu B + recadrage caméra — bugs du test, pas du jeu ; détails dans
  CURRENT_SPRINT.md phase 2e).
- ✅ `gue.mjs` sur serveur de build (2 runs) : scénario étalon complet, **0 erreur console**,
  mêlée résolue (empire 8→1 unités du scénario entre t=12 s et t=19 s), repli OK.
- ✅ `hudshots.mjs` sur serveur de build : 6 captures (menu + jeu) aux 3 résolutions du mandat,
  **0 erreur console**. 2560×1440 jeu en jpeg (timeout CDP étendu, KI-26).
- ✅ `fxcheck.mjs` v3 sur serveur de build : 6 types d'impacts déclenchés en rafale, 0 erreur
  console, particules actives confirmées (56-74), visibles en rapproché 12 m.
- ⬜ playtest.mjs / fullgame.mjs / fog.mjs : non relancés en 2e (à rejouer en phase 3).
- ⬜ Performances : non mesurées (Chrome CDP = software GL, KI-26 ; benchmarks à
  faire en session GPU interactive sur serveur de build, phase 8).

## Phase 4 lot 2 — preuves (2026-12-29)
- ✅ Smoke tests headless par agent (4) : **45/45 builders** valides (construction,
  parts, 0 NaN avant/après animate, animate marche+attaque/idle) —
  tools/smoke-{kingdom,empire,viking,desert}Units.mjs, revérifiés intégrateur.
- ✅ `tools/smoke-lot2-integration.mjs` (intégrateur) : les **53 unités des 4
  factions via la VRAIE factory createUnitMesh** — routage lot2/dédié correct,
  0 NaN, échelle dans les bornes [0,9 ; 1,904], rig.animate présent partout.
  **53/53, 0 échec** (3217 meshes au total).
- ✅ `node tests/run.mjs` : **55 réussis, 0 échoués** après câblage et après
  retouche djinn (local ; agents l'ont aussi vérifié de leur côté).
- ✅ Galerie CDP sur serveur de build (lot2/lot2b/lot2c/lot2c2/lot2d, 5 runs) : 49 unités
  placées, **rig câblé 49/49** (userData.rig.animate présent en jeu réel),
  **0 erreur console** sur tous les runs ; hover volantes MESURÉ (djinn
  1,61–1,77 m, valkyrie 1,46–1,78 m au-dessus du terrain — pas de double hover) ;
  Box3 djinn avant/après retouche (minY monde 3,72 → 2,68, alt 2,0).
- ✅ Preuve visuelle 3 distances (42/26/13 m) pour les 45 unités — revue
  cycle 7 dans VISUAL_REVIEW.md ; KI-28 (djinn) clos après retouche re-capturée.
- ⬜ functionalTest par unité (combat dédié) : partial — pas de tests de combat
  automatisés par nouvelle unité (backlog).
- ⬜ lod/perf : non mesurés (phase 8, session GPU interactive).

## Phase 4 lot 3 — preuves (2026-12-30)
- ✅ Smoke tests headless par agent (4) : **50/50 builders** bâtiments valides
  (construction, parts, 0 NaN avant/après animate, emprise Box3 précise dans
  w×d, hooks userData, contrat mur pour les palissades) —
  tools/smoke-buildings-{kingdom,empire,vikings,desert}.mjs, revérifiés
  intégrateur (EXIT=0 partout).
- ✅ `tools/smoke-lot3-integration.mjs` (intégrateur) : les **54 bâtiments des
  4 factions via la VRAIE factory createBuildingMesh** — routage lot3/
  historique correct, hooks propagés sur le group externe vérifiés
  (crystal/ember/coin/damageParts/wallBody/wallDebris), contrat de ruine des
  palissades vérifié, emprise w×d (+20 %) et rien de structurel sous le sol
  (props plantés documentés). **54/54, 0 échec** (6889 meshes). Lot 2 unités
  53/53 revérifié sans régression.
- ✅ `node tests/run.mjs` : **55 réussis, 0 échoués** (local ET serveur de build après
  push — vérifié par SSH sur serveur de build).
- ✅ Fix KI-29 (entities.js) : clone du matériau wallBody avant teinte de
  ruine — le cache mat() partagé n'est plus muté.
- ✅ Galerie CDP sur serveur de build (sessions lot3/lot3b en 3 versions de script) :
  **48 bâtiments placés + 2 ancres mobiles, rig câblé 50/50** (userData.rig.
  animate présent en jeu réel), **0 erreur console** sur tous les runs ;
  grande_nef packed/unpacked capturé ; preuve visuelle 3 distances
  (42/30/15 m) par faction — revue cycle 8 dans VISUAL_REVIEW.md.
- ✅ Registre : **107/107 mesh=done** (53 unités + 54 bâtiments).
- ⬜ functionalTest par bâtiment (production/économie dédié) : partial.
- ⬜ lod/perf : non mesurés (phase 8, session GPU interactive) — draw calls
  des gros bâtiments à surveiller (castle 546, citadel 723, mother_caravan
  308, sand_palace 267 meshes).

## Phase 5 — gameplay complet, socle livré (2026-12-30)

- ✅ Modules sim par sous-agents (tests dédiés, tous verts) :
  test-convergence.mjs 12/12, test-formations.mjs 12/12,
  test-attackDetails.mjs 16/16, test-moraleDetails.mjs 14/14 — suites
  enregistrées dans tests/run.mjs (tableau `suites` explicite).
- ✅ `node tests/run.mjs` : **111 réussis, 0 échoués** (55 historiques +
  54 agents phase 5 + victoire ancre fin de tick + destruction simultanée
  = nul + 1 régression formation setPath).
- ✅ Smoke headless de bout en bout (createGame M1 réel + ticks) : éveil
  t=480, capture stèle centrale, seconds J1 qui avancent à 2 points tenus,
  formation + formationBreak, build sur stèle refusé (clearance 10 m),
  victoire Convergence.
- ✅ Preuves CDP sur serveur de build (0 erreur console), journaux à l'appui :
  scénario p5.mjs — « VERIF avant alerte: actifsJ1=2, seconds[1]=5.0 »
  (rendement RÉEL 1 s/s à 2 points tenus), « ALERTE: seconds1=180.5,
  alertes1=[180] » (seuil franchi par accumulation, pas par forçage),
  « GAME OVER: {winner:1, reason:'convergence'} » ; scénario p5b.mjs —
  positions des 6 unités journalisées pour chacune des 4 formations.
- ✅ Régression formation setPath : test « ordre de formation déplace
  réellement les unités vers leurs slots » — **contrôle négatif exécuté**
  (stash du fix → FAIL « chemin calculé vers le slot », 110/111 ;
  restore → 111/111).
- ⬜ Follow-ups non câblés : voir NEXT_SESSION.md (charges détaillées,
  terrain, détection, effectiveRange entre bords, murs/souffle de zone,
  économies asymétriques).
- ⬜ Performances : non mesurées (phase 8, session GPU interactive — KI-26).

## Règles de preuve
- Une fonctionnalité n'est « opérationnelle » qu'avec un test automatisé ou une
  capture datée ; « finalisée » exige en plus la revue visuelle (VISUAL_REVIEW.md).
- Toute cible de performance non mesurée sur serveur de build reste marquée « non validée ».
