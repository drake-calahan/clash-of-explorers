# VISUAL REVIEW — cycles de critique artistique

Règle : chaque cycle = captures réelles sur serveur de build (machine et résolution documentées),
analyse selon les 12 critères du mandat, top 5 défauts, corrections substantielles,
nouvelle capture. Minimum 3 cycles avant généralisation aux 107 modèles.

## Cycle 0 — Référence « avant » (2026-12-29, serveur de build, 1920×1080)
Captures : PRODUCTION/screenshots/avant-2026-12-29/. Constats : terrain couleur
uniforme, unités capsules, Ancrage = cylindres+boîte, HUD vide, effets génériques,
carte procédurale. Distance à B.png : majeure sur tous les axes.

## Cycle 1 — Monde texturé (phase 2b, 2026-12-29, serveur de build, 1920×1080)
**10 itérations de correction** (commits b6a9fe8 → b5edf79), chacune capturée sur
serveur de build avec 0 erreur console. Preuves : PRODUCTION/screenshots/monde-2026-12-29/
(terrain1 = 1er jet, ford10/terrain10 = état actuel, dbg-* = diagnostic).

### Acquis (vs cycle 0)
- Terrain à matériaux splat : 5 albedos procéduraux mélangés par case (herbe, terre,
  roche, sable, fond de rivière), humidité bornée aux abords de l'eau, sol de forêt
  assombri, variation de grande échelle réduite.
- Eau : teal saturé, alpha dépendant de la profondeur réelle (fond visible sur les
  gués, teal plein au chenal), normal map animée (~5 m de répétition), écume bornée
  aux rives (distance à la berge émergée), liseré mouillé sur la berge.
- Forêt décorative instanciée (~1100 arbres) avec vent (uTime partagé, base fixe,
  phase par instance), distincte des arbres récoltables (plus clairs, plus grands).
- Touffes d'herbe en quads croisés (texture v2 plus claire, +30 % luma), rochers sur
  les cases roche, pierres de gué marquant le passage.
- Lumière alignée sur look.json (exposition 1,25, hémisphère 1,1).
- Décor masqué sur cases non explorées : aucune fuite d'information par la végétation.
- Bugs réels trouvés et corrigés par captures : humidité basée sur l'altitude absolue
  (toute la plaine M1 assombrie) ; écume couvrant toute la rivière (wetMap=1 sur les
  cases d'eau) — diagnostiqué par capture avec eau masquée (dbg-nowater.png) ;
  marge du plan d'eau au-delà des bords (eau « peu profonde » clampée) ; ordre des
  conditions gué/rive.

### Top 5 défauts restants (état ford10/terrain10)
1. **Artefact d'eau en vue lointaine** : bandes cyan lumineuse aux extrémités
   nord/sud du chenal visible en vue tactique éloignée (ford10-large.png), absentes
   en rapproché (ford10-close.png correct). Hypothèses non tranchées : spéculaire
   rasant/normal map au mip lointain, ou bord du plan d'eau. À diagnostiquer par
   capture plongeante additional (dbg-topdown.png montre le même artefact).
   Pistes : fade du normalScale avec la distance, brightness clamp dans le shader
   d'eau, rugosité plus haute.
2. **Bâtiments et unités toujours primitifs** (cylindres/boîtes/capsules) — c'est
   la phase 2c/4 (R21 chevalier d'abord), pas une régression.
3. **HUD toujours sans matière premium** (panneaux sombres) — phase 2e.
4. **Transition de brouillard de guerre dure** (limite visible nette) — le mandat
   demande une pénombre progressive sans modifier les données de vision ; piste :
   flouter la texture de fog au sampling.
5. **Sol des collines encore terne** par endroits (plaques terre/roche) ; herbes
   clairsemées en vue lointaine (densité 0,16).

### Décision
Le monde (terrain/eau/lumière/végétation) est jugé **suffisant pour passer à la
phase 2c (asset héros R21)** ; les défauts 1, 4, 5 retournent en backlog de polish
monde et seront revus au cycle 2 après l'intégration des unités articulées (le juge
final sera la scène du gué avec combattants, pas le monde seul).

## Cycle 2 — Asset héros R21 (phase 2c, 2026-12-29, serveur de build, 1920×1080)
Captures : PRODUCTION/screenshots/chevalier-2026-12-29/ (k2-idle-close, k2-galop-close,
k2-galop-tac, k2-idle-tac, ford11-close) + shots/k1-* (1er jet).

### Acquis
- Rig articulé cavalier+monture à pivots nommés (hanches, genoux, encolure, tête,
  épaules, coudes, poignet, cloche, queue) — fini les capsules pour le héros.
- Galop procédural **indexé sur la distance parcourue** : paires diagonales décalées,
  genoux pliés en phase de vol, bob à 2 temps, buste dissocié, cavalier lié à la selle
  avec retard amorti, cloche et panache au vent. Visible sur k2-galop-close (jambes en
  phases différentes).
- Identité « Marches » lisible : armure argent métallique, panache BLANC (réf. R24)
  visible à distance tactique, écu chauffant vert à tour blanche + bossette argent,
  caparaçon vert à tours blanches et liserés or, chanfrein argenté.
- Scène étalon émergente : k2-galop-tac montre 6 R21 franchissant le gué central en
  colonne, panaches blancs lisibles, gué en bande sableuse peu profonde.
- Eau : ford11-close — rides visibles, transitions de rive douces, plus de bandes
  cyan (écume réduite 130/40, teinte shallow adoucie). KI-17 largement mitigé en
  rapproché ; à re-vérifier en vue lointaine au cycle 3.

### Défauts restants (top 5)
1. Chevaux encore « boîtes » en rapproché extrême (corps rectangulaire) — acceptable
   au zoom de jeu, à affiner si le temps le permet (chanfrein/poitrail plus sculptés).
2. Transition de brouillard toujours dure (KI-18) — très visible sur k2-galop-tac.
3. HUD toujours sans matière (panneaux sombres vides) — phase 2e.
4. Autres unités slice encore primitives (R14/E12/E16/R16) — phase 2d.
5. Mort du chevalier = cadavre générique (box) — réaction de chute articulée à prévoir
   (registre R21 : anim mort à faire).

## Cycle 3 — Scène slice complète (phase 2d, 2026-12-29, serveur de build, 1920×1080)
Captures : PRODUCTION/screenshots/slice-2026-12-29/ (s1-lines, s1-contact2,
s1-melee-tac, s1-melee-tac2) + shots/s1-contact1/3.

### Acquis
- **La composition de B.png est atteinte** : s1-contact2 montre 6 R21 à panaches
  blancs chargeant le gué central en colonne (galop visible, jambes en phases),
  pierre de gué marquant le passage, eau peu profonde sableuse, face à des
  conscrits empire rouges à lances et casques coniques sur la rive opposée,
  archers verts (R14) en appui sur la rive ouest.
- 4 nouvelles unités articulées intégrées sans régression (galerie 4 factions
  0 erreur console) : R14 longbowman (arc main G, corde two-phase, carquois),
  E12 conscrit (conique + lamellaire + lance + bouclier rond laque), E16 lancier
  du Feu (tube à embouchure, recul), R16 piquier (pique ~5 m, posture brace).
- Combat de bout en bout fonctionnel : charge → contact → casualties → déroute
  (s1-melee-tac2 : conscrits en fuite), flèches en vol visibles depuis les archers.
- Effets différenciés câblés (createImpactEffects) avec garde-fou brouillard
  (fogVisibleAt) : acier/bois/pierre/eau/poudre selon matériau et.kind ;
  API ParticleSystem préservée (gallery 4 factions OK).

### Défauts restants (top 5)
1. Effets d'impact pas encore vérifiés en rapproché (trop brefs/petits aux zooms
   capturés) — capture dédiée rapprochée à faire (contact à distance 12-14).
2. KI-17 : bandes cyan des gués encore visibles en vue TRÈS large (s1-lines) ;
   en rapproché/moyen le gué lit correctement (sableux + pierres).
3. KI-18 : transition de brouillard dure (visible s1-lines/s1-melee).
4. HUD toujours sans matière premium (panneaux sombres) — phase 2e.
5. Conscrits/lancier du Feu : détails (lamellaire, embouchure) peu lisibles à
   distance tactique — silhouettes à renforcer (phase polish unités).

## Cycle 4 — Phase 2e : HUD premium + scénario étalon gué + règles slice (2026-12-29, serveur de build)
Captures : shots/gue-t6-lignes.png, gue-t13-contact-close.png (18 m), gue-t20-melee-tac.png
(48 m), hud1-menu-/hud1-jeu-° à 1366×768 / 1920×1080 / 2560×1440, fx33-close-*/fx33-tac-*.
Machine : serveur de build, Chrome CDP 1920×1080 (viewport overridé par Emulation pour les 3
résolutions). 0 erreur console sur tous les runs.

### Acquis (vs cycle 3)
- **HUD premium livré** : cuir encré + laiton patiné, topbar 52 px à 6 icônes
  ressources SVG distinctes (zéro emoji), minimap cadres en bas à gauche, panneau de
  sélection avec effectif + PV + état, carte de commandes avec raccourcis et raisons
  d'indisponibilité. Lisible et tenue à 1366 comme à 1920 (captures hud1-jeu-*).
- **Scène étalon reproductible** (gue.mjs, graine gue-etalon-1) : les deux lignes
  face à face au gué (t6-lignes), contact chevaliers/conscrits lisible à 18 m
  (t13-contact-close : panaches blancs vs rouge imperial, piques levées), mêlée
  résolue (t20). La composition de B.png tient en mouvement.
- **Règles slice perceptibles** : charge/brace/chutes simulées (55/55 tests) et
  câblées visuellement (impacts acier, poussières de chute, riposte, poussière de
  galop des cavaliers en charge).
- **Impacts agrandis et flashs ajoutés** (étincelle 14 cm, flash central acier,
  flash poudre 0,85 m/120 ms) — visibles en rapproché 12 m (fx33-close-*).

### Défauts restants (top 5, → KI-21..25)
1. **KI-21** Éléments sombres flottant au-dessus des cavaliers (rectangles bleu
   foncé inclinés, déconnectés du groupe) — visibles hud1-jeu-1920 et gue-t20.
   À diagnostiquer en très rapproché (armes/bannières/panache du rig knight).
2. **KI-22** Unité « fallen » (KI-08) sans pose couchée : immobilisée debout.
   La mécanique se voit par la poussière mais pas par le corps.
3. **KI-23** HUD à tailles fixes : rapetissé à 2560×1440 (résolution cible serveur de build).
   Scale UI par media query ≥2000 px à prévoir.
4. **KI-25** Impacts de mêlée peu visibles au zoom tactique 42 m (étincelle 14 cm
   ≈ 3 px) ; en rapproché ils lisent. Réévaluer en mêlée dense réelle avant de
   sur-dimensionner (risque de « confettis » en rapproché).
5. **KI-24** À 1366×768, labels ressources masqués : les 3 minerais ne se
   distinguent que par des icônes proches.

Reportés (toujours ouverts après cycle 4) : KI-17 (bandes cyan gués vue très
large), KI-18 (brouillard dur), KI-19 (collines/herbes), KI-20 (disposal
géométries).

## Cycle 5 — Phase 3 : correction des 5 défauts du cycle 4 (2026-12-29, serveur de build)
Captures : shots/dbgfall-*.png (pose couchée), fx53-close-*/fx53-tac-* (impacts
12 m/42 m), hud2-menu-/hud2-jeu-* aux 3 résolutions, gue-t10..t24 (mêlée réelle
avec les nouveaux systèmes), dbgfloat2-*/dbgfloat3-repro.png (diagnostic KI-21).
0 erreur console sur tous les runs ; qol.mjs 25/25 après intégration.

### KI-21 — CLOS : faux positif (preuve par projection de meshes)
Les « rectangles sombres flottant au-dessus des cavaliers » (hud1-jeu-1920) sont
les PARTIES HAUTES DU RIG CAVALIER (torse noir, heaume, arme) : dbg-floating3
projette tous les meshes dans la zone pixel des traits → ils sont à ~50 m
caméra, aux positions exactes des chevaliers, y 4,2-4,9 m (sommet du rig).
Aucun élément détaché. À 25 m (dbgfloat2-groupe25) rien ne flotte. Leçon d'art
conservée : à 50 m la liaison cavalier-cheval se lit mal (contraste cheval
marron / cavalier noir) — piste silhouettes pour un cycle ultérieur.

### Corrections livrées et validées
- **KI-22 pose couchée** (entities.js, intégrateur) : rotation.order 'YXZ' +
  fallPose interpolé depuis les timers de sim (bascule arrière ~75° en ~0,3 s,
  affaissement 0,30 m, relevé progressif sur gettingUp 0,8 s). Validé :
  dbgfall-2-couche (chevalier ET archer au sol) → dbgfall-4-debout (retour
  propre, timers à 0) ; en situation réelle, gue-t12-contact-close montre un
  conscrit tombé au sol pendant la mêlée.
- **KI-23 scale HUD 2560** (sous-agent hudscale) : media query ≥2000 px,
  --hud-scale 1.3 via calc() sur toutes les dimensions clés. Validé :
  hud2-jeu-2560x1440.jpg — topbar, minimap, panneau de sélection et boutons
  ORDRES proportionnés et lisibles ; labels ressources visibles.
- **KI-24 icônes minerais** (sous-agent hudscale) : distinction par la FORME
  (roc anguleux / pépites+étincelle / lingot). Validé : hud2-jeu-1366x768.png —
  les 3 minerais se distinguent à 20 px sans label.
- **KI-25 lisibilité impacts 42 m** (sous-agent fxlis) : PARTIELLEMENT RÉSOLU.
  Compensation de perspective (opt minScreenPx, taille monde ∝ distance caméra
  au-delà de 20 m, plafond ×3) + vie des flashs allongée avec la distance +
  trait de flèche élargi + anneau pierre à distance. Validé : rapproché 12 m
  STRICTEMENT inchangé (fx53-close-1 : étincelles + fumée nette) ; tactique
  42 m : effets présents mais discrets sur instants isolés (fx53-tac-*) ;
  en mêlée réelle la poussière de galop se voit (gue-t12). Reste à poursuivre :
  impacts génériques hit_* de main.js sans minScreenPx, densité en mêlée de
  masse au zoom tactique.

### Défauts ouverts pour le cycle 6
1. KI-25 suite : étendre minScreenPx aux impacts génériques hit_* (main.js) et
   réévaluer en mêlée dense au zoom tactique (captures gue-t16/t20).
2. Silhouettes à distance : liaison cavalier-cheval peu lisible à 50 m (leçon
   KI-21) ; lances/piques et cadavres se lisent comme des traits sombres.
3. KI-17/18/19 toujours ouverts (eau lointaine, brouillard dur, herbes ternes —
   hud2-jeu-2560 montre de grandes étendues d'herbe uniforme).
4. Relevé (gettingUp) non capturé en pleine phase (timing des shots software GL)
   — à recapturer si le cycle 6 touche à la pose.

## Cycle 6 — Phase 3 : KI-25 suite + artefacts de test (2026-12-29, serveur de build)
Captures : gue-t10..t24 (run post-minScreenPx-génériques), fx63-close-*/tac-*,
hud2-* (cycle 5). 55/55 tests, qol 25/25, 0 erreur console sur tous les runs.

### Correction livrée
- **KI-25 suite** (main.js, intégrateur) : minScreenPx étendu aux impacts
  génériques hit_* (slash/pierce 6 px, blunt 7, fire/magic 8) et aux impacts de
  projectiles génériques (7 px) — une mêlée de conscrits (cibles non lourdes)
  était invisible à 42 m. Rapproché <20 m strictement inchangé. En mêlée réelle
  (gue-t15-contact-tac) des signaux clairs apparaissent autour du groupe de
  combat ; la lisibilité à 42-48 m reste perfectible en mêlée de masse (juger
  sur captures dédiées au cycle 7).

### Artefacts de TEST identifiés (pas des défauts du jeu)
- **Brouillard qui revient dans fxcheck** : le script ne repoussait pas
  fogTimer → le core recalcule fog.visible (vision owner 1, 16-17 m) et la
  pénombre réapparaît autour du gué (aucune unité owner 1 à proximité) →
  grande zone sombre sur les captures tac (fx63-tac-1). Corrigé : fogTimer=30
  ajouté au reveal de fxcheck.mjs (même pattern que gue.mjs).
- **Fichiers résiduels** : shots/gue-t13-contact-close.png datait d'un run
  antérieur au HUD premium (ancien HUD visible) — les runs gue n'écrasent pas
  les anciens fichiers si le timing wall-clock change le TICK. Recommandation :
  nettoyer shots/gue-t* avant un run de référence ou préfixer par date de run.

### État après 3 cycles substantiels (4, 5, 6 — minimum mandat atteint)
- Cycle 4 (phase 2e) : HUD premium, scénario étalon, règles slice câblées.
- Cycle 5 : 5 défauts corrigés (KI-21 clos en faux positif prouvé, KI-22/23/24
  résolus et validés, KI-25 partiellement résolu).
- Cycle 6 : KI-25 étendu aux impacts génériques ; artefacts de test corrigés.

### Reste ouvert (backlog polish / cycles suivants)
- KI-17 (bandes cyan gués vue très large), KI-18 (brouillard dur), KI-19
  (herbes/collines ternes — grandes étendues uniformes visibles hud2-2560),
  KI-20 (disposal géométries).
- Silhouettes à distance : liaison cavalier-cheval, lances/piques et cadavres
  qui se lisent comme des traits sombres à 48 m (leçon KI-21).
- Minimap pixelisée à 2560 (agrandie en CSS seul, backing store 220×220).
- Densité d'impacts en mêlée de masse au zoom tactique (KI-25 reste perfectible).

### Cycle 7 — revue galerie phase 4 lot 2 (45 unités, 4 factions, 2026-12-29)
- **Méthode** : 4 sous-agents en parallèle (1 fichier rig par faction, smoke tests
  headless 45/45) + câblage intégrateur (table LOT2_UNIT_BUILDERS AVANT les
  branches génériques) + smoke d'intégration via la vraie factory createUnitMesh
  (53/53, 0 NaN) + galerie CDP sur serveur de build : 49 unités placées, **rig câblé 49/49**,
  0 erreur console, captures lot2-* (vue 26 m + rangée 13 m par faction),
  lot2b-* (héros, volantes), lot2c-* (Box3 + close-ups volantes).
- **Hover volantes mesuré** (pas de double hover) : djinn 1,61–1,77 m,
  valkyrie 1,46–1,78 m au-dessus du terrain (bande attendue 1,6 ± 0,18,
  hover appliqué par entities.js sur tag flying).
- **Acquis** : identités de faction lisibles (royaume vert/argent, empire
  laque/or, vikings bleu/fer/fourrure, désert sable/violet) ; silhouettes
  distinctes par rôle (arbalète à magasin du chu_ko_nu, khakkhara à anneaux du
  moine, haches jumelles du berserkr, meute de 2 chiens, pierrier à boulets,
  chameau de guerre, éléphant à défenses + howdah avec guetteur) ; **valkyrie
  réussie** (casque ailé, ailes, lance, hover crédible, ombre detachée) ;
  cavaleries héros distinguées (marshal panache blanc / satrape turban violet,
  chevaux de même taille) ; échelle radius/elite cohérente avec l'existant.
- **Défaut majeur trouvé** : **djinn** — queue de fumée = 2 grosses sphères
  opaques sombres → lecture « boulets / bonhomme de neige », silhouette en
  totem flottant (KI-28, retouche demandée à l'agent desert : segments effilés
  semi-transparents descendant sous l'origine du groupe).
- **Artefacts de TEST** (pas des défauts du jeu) : close-ups lot2b-2/3 ratés
  car la caméra visait y=0 sous un terrain à alt 2-4 m → volantes hors champ ;
  corrigé dans lot2c (cible à alt+0,8). Cadrages « cavaleries » lot2-5/6
  mal centrés (marshal/satrape hors champ) — les vues d'ensemble lot2-1..4
  les montrent correctement.
- **Observation** (pas une régression) : contraste d'échelle heavy_knight
  (×1,86) vs piétaille (×1,02) très marqué côte à côte — choix de lisibilité
  hérité de la phase 2c, à réévaluer en phase 8 si gênant en mêlée.
- **KI-28 CLOS** : retouche djinn re-validée (captures lot2c2-1/2/3 — mèche de
  fumée effilée semi-transparente en S ancrée à ~0,5 m du sol ; Box3 minY monde
  2,68 vs 3,72 avant).
- **Passe 42 m (lot2d-1..4)** : preuve visuelle à 3 distances complète
  (42/26/13 m) pour les 45 unités. À 42 m la lecture repose sur couleur de
  faction + classe d'unité (cavalerie/bête/siège vs piétaille) + bannières et
  panaches de héros ; l'éléphant (howdah violet), le pierrier et les ailes
  blanches de la valkyrie se détachent nettement. Le détail des armes de
  piétaille se fond à cette distance — backlog « silhouettes à distance »
  (leçon KI-21), pas une régression du lot 2.

### Cycle 8 — revue galerie phase 4 lot 3 (50 bâtiments, 4 factions, 2026-12-30)
- **Méthode** : 4 sous-agents en parallèle (1 fichier rig par faction, smoke
  tests 50/50) + câblage intégrateur (table par faction AVANT les branches
  génériques + propagation des hooks userData) + smoke d'intégration 54/54 via
  la vraie factory + galerie CDP sur serveur de build en 3 itérations de script
  (placement en spirale, fix barres de vie hp=maxHp — artefact de test car
  makeBuilding démarre à 10 % hp). 48 bâtiments placés + 2 ancres mobiles,
  rig câblé 50/50, 0 erreur console. 17 captures (30/15/42 m par faction +
  ancres vue/close/packed).
- **Acquis** : identités architecturales nettes par faction (royaume :
  ardoise/colombage/calcaire + bannières vertes ; empire : laque/or/toits
  pagode + soleil doré ; vikings : bois/chaume + boucliers bleus + dragons ;
  désert : terre crue/violet/coupoles dorées + tissues rayés) ; fonctions
  lisibles (rizière en terrasses inondées avec plants en rangs, champ de tir
  à cibles et palissade, fonderie à cheminées fumantes et rigole émissive,
  atelier de siège avec engine en construction, cache d'embuscade camouflée
  en butte de terre sans aucun signe distinctif, oasis à bassin et palmiers) ;
  **ancres mobiles héros réussies** : great_nef (drakkar terrestre à roues,
  grand voile bleu au serpent d'or, proue à tête de dragon, boucliers de
  coque, autel du cristal — état packed lisible : mât couché + voile ferlée +
  aplatissement scale.y 0,35) et mother_caravan (dôme violet nervuré à
  valance perlée, perle du Djinn sommitale tournoyante, plateforme à 4 roues,
  2 chameaux caparaçonnés attelés) ; silhouettes tenues à 42 m (tour de
  pierre 8,6 m, light_tower 5,9 m, sand_palace à coupole).
- **Artefacts de TEST documentés** (pas des défauts du jeu) : v1 placée en
  pleine forêt (bâtiments cachés) → placement en spirale sur buildingTilesFree
  + couloir dégagé du gué ; barres de vie noires sur tous les bâtiments
  (makeBuilding démarre à 10 % hp, le script forçait built=1 sans hp) → fix
  hp=maxHp ; 2 spots empire invalides en v1 → spirale.
- **Défauts d'assets** : aucun bloquant trouvé en revue. Points de finition
  notés : fumée de cheminée en sphères clairess un peu « bulle » (acceptable
  low-poly), dôme de la mother_caravan très saturé (palette assumée), arbres
  qui s'intercalent dans certains cadres de galerie (framing, pas les assets).

## Cycle 9 — Phase 5 : stèles/Convergence + formations (2026-12-30, 13 captures)

Preuves : PRODUCTION/screenshots/phase5-2026-12-30/ (scénarios CDP p5.mjs +
p5b.mjs sur serveur de build, 0 erreur console, jeu en pause + ticks manuels
déterministes, positions journalisées à l'appui).

- **Acquis** : lisibilité tactique des stèles excellente — menhir + disque
  7 m + anneau de jauge SIGNÉ (arc vert qui se remplit pour J1, arc rouge
  pour J2 : shots 03a/03b symétriques) + bannière couleur propriétaire au
  sommet (verte J1 / rouge J2) ; états inerte (menhir seul, aucun disque,
  t=479) vs éveillé (disque + bandeau, t=481) nettement contrastés ;
  contestation lisible (double bannière + anneau mixte, unités des deux
  camps mêlées) ; alerte Convergence en bandeau rouge « Votre Convergence :
  180 / 240 s » ; écran de fin VICTOIRE doré avec sous-titre Convergence,
  statistiques et boutons Rejouer/Menu principal ; messages HUD sans emoji.
- **Formations** : 4 formes prouvées sur 6 unités fraîches, positions
  journalisées — ligne = grille 3×2 à 1,4 m ; colonne = 3 de front
  (IDENTIQUE à ligne pour n=6, conforme au doc « colonne de trois de
  front » — la distinction apparaît à d'autres effectifs) ; coin = rangs
  1/3/2 avec pointe (rangs impairs 1/3/5 puis reste) ; dispersion = maille
  3,4 m (2,5 m entre bords + gabarits). Vue plongeante pitch 0,9 lisible.
- **Top défauts (mineurs)** :
  1. KI-30 — bannières HUD qui se CHEVAUCHENT quand plusieurs événements
     arrivent en rafale (shot 04 : « L'ennemi a capturé une stèle ! »
     partiellement recouvert par le bandeau d'éveil ; shot 11 : idem avec
     l'alerte Convergence). Piste : file d'attente ou empilement vertical
     garanti sans recouvrement.
  2. KI-31 — menhir des stèles brut (obélisque gris uni, sans runes ni
     sculpture) : polish artistique ; la lisibilité est déjà assurée par
     disque + anneau + bannière.
- **Bug fonctionnel trouvé PAR la preuve** (pas un défaut visuel) : les
  unités ne se déplaçaient pas vers leurs slots de formation (positions
  identiques au spawn après 5 s de ticks malgré ok:true) → fix setPath dans
  commands.js + test de régression (KI-32 clos). Leçon : journaliser les
  positions dans tout scénario d'ordres.

## Cycle 10 — Intégration Codex V7 : unités détaillées en jeu (2026-12-30, 14 captures)

Preuves : PRODUCTION/screenshots/codex-v7-2026-12-30/ (10 captures in-game sur
notre carte trois_lunes + 4 captures de référence de son Arsenal 3D). 0 erreur
console. Revue comparée à nos rigs historiques (cycles 0-8).

- **Acquis (saut qualitatif majeur)** : silhouettes et matériaux très au-dessus
  de nos rigs à primitives — huskarl (heaume à nasal, cotte de mailles texturée,
  manteau de fourrure, cape bleue, hache danoise), berserkr (torse nu painté,
  double hache, fourrure), chevalier lourd (chanfrein, caparaçon héral­dique à
  crosses, plume, écu au château, lance), garde impériale (laque rouge, soleil
  doré, cape), satrape sur éléphant à howdah, pierrier à roues à rayons. La
  mêlée de masse au zoom gameplay (cx-zoom-gameplay-melee) est lisible :
  factions distinctes (rouge Empire / bleu Jarls / vert Marches), unités
  reconnaissables à distance de jeu. Ombres portées nettes au sol.
- **Animations** : foulée IK indexée sur la distance réelle (pas de glissement),
  galop du chevalier, cycle d'attaque propre (swing 0,55 s côté Codex), chute
  animée par pose(). Vérifié en captures marche/mêlée/galop.
- **Défauts / limites notés** :
  1. KI-34 — échelle : unités Codex (~1,9 m) plus grandes que nos rigs
     historiques ; visible en mélange (cx-jarls-melee vs conscrits). Résolu par
     la généralisation 53/53.
  2. Coût triangle élevé (37-58k tris/unité héros) — LOD drawRange active
     (>29 m) ; benchmark phase 8 à planifier (cible 120 combattants).
  3. Messages HUD avec caractères type « ✓ » (ex. « ✓ L'ennemi panique ! ») —
     à harmoniser avec la règle anti-emoji du mandat (backlog existant).

## Cycle 11 — Généralisation Codex 53/53 + démo vidéo (2026-12-30)

Preuves : PRODUCTION/screenshots/codex-v7-2026-12-30/ (galerie cg-1..5 + plans
démo) et PRODUCTION/demos/Demo-Outremer-2026-12-30.mp4 (30 s, 720p).

- **Acquis** : roster complet au niveau de détail Codex — lignes des 4 factions
  lisibles et cohérentes en échelle (KI-34 clos) ; volantes avec hover et ombre
  au sol ; chiens de guerre et chameau de bât crédibles ; engins de siège
  (pierrier, mangonel, trébuchet à contrepoids) avec roues à rayons et cordages ;
  matériaux rapprochés impressionnants (rivets, dorures, mailles, fourrure,
  écu héral­dique au château) ; mêlée au gué lue comme un étranglement naturel.
- **Corrections intégrées** : barres de vie/moral à hauteur bounding box réelle
  (fini les barres flottantes sur unités basses/larges) ; 404 alpes.png (uniform
  « summits » du shader forge) corrigé — 0 erreur console sur toutes les captures.
- **Limites notées** : 10 fps pour la démo (capture software GL, pas représentatif
  du GPU cible) ; quelques barres encore hautes sur le pierrier (bras levé dans
  la bbox) — cosmétique ; coût triangle à mesurer en session GPU (prochaine
  action, NEXT_SESSION.md).
