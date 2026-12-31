# KNOWN ISSUES — Production V2

## Bloquants pour la vertical slice
- KI-01 ✅ RÉSOLU (1fe60ad) — carte canonique M1 jouable (mapM1.js + menu + tests).
- KI-02 ✅ RÉSOLU (b6a9fe8→b5edf79) — monde texturé : splat procédural, eau animée, forêt avec vent (phase 2b).
- KI-03 🟠 PARTIELLEMENT RÉSOLU (2c/2d) — R21 + 4 unités slice articulées (rigs knight.js/humanoid.js) ; reste ~102 modèles à articuler (phase 4). Morts articulées et LOD toujours à faire sur les rigs livrés.
- KI-04 ✅ RÉSOLU (2d + 2e) — impacts différenciés par matériau (fx/impacts.js) + flashs centrale acier, tailles calibrées zoom tactique, câblage events charge (charge_impact/fall/getup/brace_riposte) et poussière de galop (main.js).
- KI-05 ✅ RÉSOLU (2e, commit 1cb27f2) — HUD premium « poste de commandement » : cuir encré/laiton, 6 icônes ressources SVG distinctes, zéro emoji dans le HUD, contrastes WCAG ≥4,5:1, responsive 1366/1920/2560, qol 25/25 préservé.

## Règles v1 non implémentées (cible phase 5, mais slice en requiert une partie)
- KI-06 ✅ RÉSOLU (2e, commit 785ddc4) — élan de charge : src/core/sim/charge.js (8 m ≥85 % vitesse, virage ≤25°, perte gué/arret/virage/garde, recharge 12 s, +20 % vitesse, events charge_lost/charge_impact) + câblage visuel main.js. 7 tests dédiés, 55/55 verts.
- KI-07 ✅ RÉSOLU (2e, commit 785ddc4) — arrêt de pique : brace 1,2 s immobile, demi-angle 50°, annulation d'élan + riposte ×1,5 (cd 1 s), events brace_set/brace_broken/brace_riposte + étincelles sur le chargeur.
- KI-08 ✅ RÉSOLU (2e, commit 785ddc4) — chutes : écart force−masse ≥2 → recul 1,5 m + fallen 1,2 s + relevé 0,8 s + immunité 6 s ; écart 1 → recul 0,6 m + interruption 0,3 s ; exclus siege/flying/war_elephant/bâtiments ; events fall/getup + poussière. **Limite** : l'unité fallen n'a pas encore de pose couchée dans le rendu (elle reste debout, immobile) — voir KI-21.
- KI-09 🟠 Stèles/Convergence, formations, furtivité complète, logistique fine.

## Dette technique / pièges connus (reportés de STATE.md)
- KI-10 🟡 Cache navigateur : toujours Network.setCacheDisabled + no-store dans le banc CDP.
- KI-11 🟡 Chrome de test occlus : flags anti-throttling obligatoires ; ne jamais taskkill chrome.exe global (cibler le PID du port 9333).
- KI-12 🟡 window.__COE : handle de debug à gate derrière ?debug=1 avant toute publication.
- KI-13 🟡 Pathfinding : ne jamais laisser un waypoint final dans un bâtiment (gel) ; approaches d'attaque avec allowBlockedGoal.
- KI-14 🟡 Serveur node résiduel de la session du 27/12 (PID 14500, port 47822) tourne sur serveur de build — à tuer proprement en fin de session de capture si gênant.

## Limites d'environnement
- KI-15 🟡 Pas de Blender/ImageMagick : pipeline procédural code (TD-001/TD-005) ; pas de validation DCC externe.
- KI-16 🟡 Measures de performance : à faire uniquement sur serveur de build (RTX 4070 Ti SUPER) ; le poste de dev (RTX A1000) ne vaut pas preuve.

## Défauts visuels connus (revue cycle 1, 2026-12-29)
- KI-17 🟠 Artefact d'eau en vue lointaine : bandes cyan aux extrémités du chenal
  (Preuves : PRODUCTION/screenshots/monde-2026-12-29/ford10-large.png, dbg-topdown.png ;
  absent en rapproché ford10-close.png). Hypothèses : spéculaire rasant / normal map
  au mip lointain / bord de plan. Pistes : fade normalScale avec distance, clamp de
  luminosité dans le shader d'eau. À traiter au cycle 2.
- KI-18 🟡 Transition de brouillard de guerre dure (limite nette) — mandat : pénombre
  progressive sans modifier les données de vision. Piste : flou au sampling de la
  fog DataTexture.
- KI-19 🟡 Collines encore ternes par endroits ; herbes clairsemées en vue lointaine.
- KI-20 🟡 Fuite de géométries à la suppression d'entités (_removeEntity ne dispose
  rien — pre-existing, aggravé par les rigs lourds type knight). À traiter avec le
  benchmark mémoire (phase 8) : disposal traverse + geometries partagées.

## Défauts visuels / outillage identifiés en phase 2e (revue cycle 4, 2026-12-29)
- KI-21 ✅ CLOS (cycle 5, faux positif prouvé) — les « éléments sombres flottant
  au-dessus des cavaliers » sont les parties hautes du rig cavalier (torse/
  heaume/arme) projetées au-dessus du cheval à ~50 m (preuve : dbg-floating3,
  projection de tous les meshes dans la zone pixel). Aucun élément détaché.
  Leçon d'art conservée : liaison cavalier-cheval peu lisible à 50 m (piste
  silhouettes, cycle 6+).
- KI-22 ✅ RÉSOLU (cycle 5) — pose couchée des unités fallen/gettingUp :
  entities.js (rotation.order 'YXZ' + fallPose interpolé, bascule ~75° +
  affaissement 0,30 m, relevé progressif). Validé par dbg-fallen.mjs (captures
  couché/debout) et en mêlée réelle (gue-t12 : conscrit tombé). Limite : le
  relevé en pleine phase n'a pas été capturé (timing shots software GL).
- KI-23 ✅ RÉSOLU (cycle 5, sous-agent hudscale) — scale HUD ≥2000 px
  (--hud-scale 1.3 via calc()). Validé : hud2-jeu-2560x1440.jpg. Limite
  déclarée : minimap agrandie en CSS seul (backing store 220×220, rendu
  légèrement pixelisé à juger) ; cas fenêtre large et peu haute à confirmer.
- KI-24 ✅ RÉSOLU (cycle 5, sous-agent hudscale) — icônes minerais distinguées
  par la FORME (roc anguleux / pépites+étincelle / lingot). Validé :
  hud2-jeu-1366x768.png.
- KI-25 🟠 PARTIELLEMENT RÉSOLU (cycle 5, sous-agent fxlis) — compensation de
  perspective (opt minScreenPx de ParticleSystem.spawn : taille monde ∝ distance
  caméra au-delà de 20 m, plafond ×3) + vie des flashs allongée + trait de
  flèche élargi + anneau pierre à distance. Rapproché <20 m strictement
  inchangé (validé fx53-close). Reste ouvert : (a) impacts génériques hit_*
  de main.js sans minScreenPx (cibles non lourdes) ; (b) densité/lisibilité en
  mêlée de masse au zoom tactique 42-48 m (captures gue-t16/t20 : effets
  discrets sur instants isolés).
- KI-26 🟡 Chrome de capture CDP en session SSH = rendu software GL (sans GPU) :
  Page.captureScreenshot à 2560×1440 en jeu dépasse 30 s (timeout étendu à 150 s,
  jpeg pour les grosses captures — cdp.mjs shot(opts)). **Les mesures FPS via ce
  Chrome ne sont PAS représentatives** : les benchmarks 60 FPS (phase 8) devront
  être faits en session interactive GPU sur serveur de build.
- KI-27 🟡 sync-push.sh : le garde-fou « arbre distant sale » compte
  `(git status --porcelain).Length` — avec UNE seule ligne PowerShell déballe en
  string et .Length = longueur de la chaîne (faux positif « 28 modifications » pour
  un simple fichier untracked). Contournement : -f après inspection manuelle.
- KI-28 🟢 **CLOS (2026-12-29)** — Djinn (P23) queue de fumée : retouche livrée
  par l'agent desert (6 segments effilés 0,20→0,05, ellipsoïdes étirés
  chevauchants, semi-transparents 0,62→0,50, courbe en S, pointe à -0,789 local
  → 0,47 m monde sans clipping sol grâce au calcul d'échelle ×1,431 corrigé).
  Re-validé par captures lot2c2-1/2/3 (mèche vaporeuse ancrée au sol, plus de
  lecture « boulets ») + Box3 monde (minY 2,68 vs 3,72 avant, alt 2,0).
- KI-29 🟢 **CLOS (2026-12-30)** — Ruine de mur : mutation de matériau partagé.
  entities.js teintait `wallBody.material.color` or ce matériau vient du cache
  partagé `mat()` → un mur abîmé assombrissait TOUS les meshes de même teinte.
  Fix intégrateur : clone du matériau au premier touché (userData.matCloned)
  avant stockage de baseColor. Render only, sans effet sim.
- KI-30 🟡 Bannières HUD qui se chevauchent en rafale d'événements
  (constaté shots phase 5 n°04 et n°11, revue cycle 9) : les grandes
  bannières 2 lignes (éveil des stèles, alerte Convergence) recouvrent
  les petites bannières sombres (capture, formation). Piste : file
  d'attente ou empilement vertical garanti sans recouvrement
  (main.js / #messages).
- KI-31 🟡 Menhir des stèles brut (obélisque gris uni, sans runes ni
  sculpture) — polish artistique phases 6/8 ; la lisibilité tactique est
  assurée par le disque 7 m + l'anneau de jauge signé + la bannière
  propriétaire (revue cycle 9).
- KI-32 🟢 **CLOS (2026-12-30)** — Ordre de formation sans déplacement :
  le case 'formation' de commands.js posait u.order={type:'move'} avec
  u.path=null SANS appeler setPath → updateMovement rendait la main
  immédiatement et popOrderQueue dépilait l'ordre sans aucun mouvement
  (unités immobiles malgré ok:true ; trouvé par les positions journalisées
  du scénario CDP p5b). Fix : setPath + leash + repathTimer + garde
  routing, aligné sur la commande move. Test de régression dans
  test-sim.mjs, contrôle négatif vérifié (échoue sans le fix).
- KI-33 🟢 **CLOS (2026-12-30)** — Noms de fichiers UTF-8 mutilés par le
  sync-push : le tar over SSH (Git Bash local → extraction Windows serveur de build)
  corrompt les noms accentués (4 captures « é » → doublons au nom
  corrompu, arbre distant sale). Fix : renommage ASCII des 4 captures +
  règle « noms de fichiers ASCII uniquement dans le dépôt » consignée
  dans NEXT_SESSION.md (commande de détection fournie).
- KI-34 🟢 **CLOS (2026-12-30)** — Échelle incohérente unités Codex vs rigs
  historiques en mélange : résolu par la généralisation du routage Codex à
  53/53 (CODEX_UNIT_IDS) — tout le roster utilise le stack Codex.
