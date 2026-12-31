# TECHNICAL DECISIONS — Production V2

Format : une décision structurante par entrée, datée, avec statut.

## TD-001 — Chaîne d'assets 100 % procédurale en code (2026-12-29)
**Statut : adoptée.**
Constats : ni Blender ni ImageMagick sur serveur de build ni sur le poste de dev ; contrainte du projet :
zéro dépendance, zéro build, Three.js r160 vendorisé, modules ES.
Décision : les maillages sont générés par du code (constructeurs de géométries
hiérarchiques Three.js dans src/render/meshFactory.js + rigs dans src/render/rigs/),
les textures sont peintes sur Canvas2D (bruit seedé déterministe) via une « forge »
outillée (page tools/forge/ + export PNG par banc CDP) vers assets/textures/.
Les sources sont le code : éditables, versionnées, rejouables. Budget triangles
(03-PRODUCTION.md) : fantassin 8000/2000/400, cavalier+monture 16000/4000/800 (LOD0/1/2).
Conséquence : pas de pipeline DCC externe ; la qualité vient de la génération
procédurale avancée (géométries fusionnées, vertex colors, atlas, shaders GLSL maison).

## TD-002 — Pilotage poste de dev → exécution serveur de build via SSH (2026-12-29)
**Statut : adoptée.**
Constats : le dépôt canonique est sur serveur de build (<depot-serveur>) ; la session
agent turned sur poste de dev (<poste-dev>) ; SSH <user>@<serveur-build> fonctionne avec la clé
par défaut <cle-ssh> (la clé dédiée <cle-dediee> est refusée) ; shell distant
PowerShell. serveur de build = cible matérielle (RTX 4070 Ti SUPER) et porte le banc CDP.
Décision : édition sur miroir local <miroir-local>,
synchronisation par tar over SSH (sync-pull.sh / sync-push.sh), tous les tests
navigateur, captures et mesures de performance s'exécutent sur serveur de build. Les commits sont
faits dans le miroir local puis poussés (fichiers + .git) ; HEAD distant aligné par
sync-push.sh. Aucun autre agent ne travaille sur ce dépôt (hub vérifié 2026-12-29).

## TD-003 — Carte canonique M1 « Gué des Trois Lunes » comme carte de la v1 (2026-12-29)
**Statut : adoptée.**
Source : carte.json + plan.svg du paquet (121×121 cases de 2 m, légende {. F G H X W},
eau 1,9 m, gués 1,8 m, plaine 2 m, 2 spawns, 3 stèles, 24 sites). La carte procédurale
aléatoire existante (src/core/mapgen.js) reste disponible pour le mode escarmouche ;
M1 devient la carte compétitive par défaut de la vertical slice. Les pixels de M1.png
ne servent qu'à l'ambiance, jamais au calcul des chemins.

## TD-004 — Rendu : interprétation temps réel de la cible peinte (2026-12-29)
**Statut : adoptée.**
Les concepts (direction/A-D.png, art/*.png) sont des peintures. La cible en jeu est leur
interprétation temps réel : composition, lumière dorée rasante (look.json), lisibilité
tactique (fantassin 32–48 px à 1080p, pitch 55°), matériaux différenciés par famille
(bible des matières 05-DIRECTION-VISUELLE.md), masse et impact. Aucun plaquage
d'illustration sur le canvas. Tout écart de finition est consigné dans VISUAL_REVIEW.md.

## TD-005 — Textures générées au boot (précise TD-001) (2026-12-29)
**Statut : adoptée.**
TD-001 prévoyait une « forge » hors-ligne avec export PNG via CDP. En pratique (phase 2b),
les textures sont générées **au boot dans le navigateur** par src/render/textures.js
(Canvas2D seedé, déterministe, tuilable) et uploadées en CanvasTexture/DataTexture.
Justification : zéro dépendance préservé, itération visuelle rapide (10 cycles en une
session), pas d-assets binaires à versionner, déterminisme identique. La forge hors-ligne
reste une option pour des textures finales lourdes (atlas 2K) si le boot devient un
coût mesurable — à réévaluer au benchmark (phase 8). Le splat, la hauteur et l'écume
sont des DataTexture construites depuis les données de carte (mapM1.js).

## TD-006 — Intégration du stack unités « Codex V7 » comme chemin de rendu alternatif (2026-12-30)

Contexte : livraison Codex (fork du socle 5366d28, lignée V3→V7) apportée par Thomas —
modèles d'unités procéduraux détaillés + skinning + animation IK, très au-dessus de nos
rigs historiques (groupes de primitives). Son terrain/HUD/sim sont un ancien socle :
NON intégrés (notre sim phase 5 + 01-REGLES.md + HUD restent l'autorité).

Décision : porter UNIQUEMENT son stack unités (atelier.js géométrie, rig.js skinning +
matériaux « forge », motion.js animation IK, weather.js alpineMap) dans
`src/render/codex/`, derrière un adaptateur mince (`adapter.js`) qui respecte nos
contrats (meshFactory.createUnitMesh, entities.js rig.animate) sans toucher à la sim.
Routage par table `CODEX_UNIT_IDS` (vertical slice 8 unités héros, extensible à 53/53 —
defId et tags identiques à 100 % avec nos données, vérifié par diff).

Gardes intégrateur dans entities.js (3) : onBeforeCompile préservé au clone de
matériau (three ne le copie pas — sinon le shader forge saute), ownsSwingTimer
(pose() possède son cycle 0,55 s), handlesFall (pose() anime la chute via downUntil,
KI-22 désactivé pour ces unités). LOD drawRange portée (>29 m / <26 m, parts.coarse).
Assets binaires versionnés : assets/forge.png (échantillons matériaux) +
assets/alpes.png (uniform « summits » du shader) — TD-005 est précise : ces deux
textures sont des exceptions documentées au « tout procédural au boot ».

Justification : l'exigence artistique du mandat (« animations anatomiquement
crédibles », différence acier/cuir/bois/tissu) n'était pas atteignable avec nos rigs à
primitives ; le stack Codex y répond sans refonte de notre architecture. Réversible :
il suffit de vider CODEX_UNIT_IDS pour revenir aux rigs historiques. Code vendored
dense (style Codex) assumé, contrat d'adaptateur documenté en tête de fichier.
