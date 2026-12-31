# MASTER PLAN — Clash of Explorers • Production V2

Dernière mise à jour : 2026-12-29 (session poste de dev, pilote SSH → serveur de build).
Mandat source : paquet `production-v2` (00-MANDAT.md, 01-REGLES.md, 03-PRODUCTION.md, 05-DIRECTION-VISUELLE.md).
Branche de travail : `production-v2`. Intégrateur unique : session pilote (main.js, src/core, contrats partagés).

## Philosophie
La qualité artistique est une exigence fonctionnelle. Une fonctionnalité visuellement
médiocre reste inachevée. Aucune cible n'est déclarée validée sans mesure ou capture
datée (machine + résolution). Le silence du joueur ne vaut jamais validation visuelle.

## Phases
| Phase | Objectif | Statut |
|---|---|---|
| 0 — Appropriation | Environnement, docs, vérificateur, visuels, baseline | ✅ Terminée 2026-12-29 |
| 1 — Fondations | Branche, PRODUCTION/, sync poste de dev↔serveur de build, baseline verte, backlog | 🔄 En cours |
| 2 — Vertical slice | Scène jouable du Gué des Trois Lunes (Royaume vs Empire) au niveau de finition cible | ⬜ Prochaine |
| 3 — Revue artistique | ≥3 cycles critique/correction sur captures réelles (1366×768, 1920×1080, 2560×1440) | ⬜ |
| 4 — Quatre factions | 53 unités + 54 bâtiments + variantes, registre ASSET_REGISTRY.json | ⬜ |
| 5 — Gameplay complet | Règles v1 (01-REGLES.md) : charges à élan, piques, chutes, moral, stèles/Convergence, formations, terrain | ⬜ |
| 6 — UX complète | Menu prestige (réf. C.png),HUD premium, écrans de fin, stats/replay | ⬜ |
| 7 — IA & LAN | 3 niveaux d'IA (03-PRODUCTION.md), hôte autoritaire, reconnexion, brouillard | ⬜ |
| 8 — Qualité & perfs | 60 FPS 1080p/120 combattants sur serveur de build, 1440p objectif, 3×60 s après chauffe | ⬜ |

## Vertical slice — périmètre minimum (phase 2)
Scène du gué, référence visuelle direction/B.png, caméra tactique 55° :
- Unités : R21 Chevalier lourd (héros, galop), R14 Grand archer, R16 Piquier lourd (variante de test), E12 Conscrit, E16 Lancier du Feu, E23 Trébuchet (machine de siège).
- Bâtiments : Château-Ancre (Royaume), Citadelle Céleste (Empire), fortification destructible (palissade).
- Monde : rivière + gué franchissable, forêt vivante (vent), relief tactique, rochers.
- Systèmes visibles : élan de charge perdu dans l'eau puis réarmé sur sol sec, arrêts de pique, impacts différenciés (acier/bois/eau/poudre/pierre), traces au sol, poussière/éclaboussures, HUD premium complet.
- Preuve : scénario reproductible `tools/cdp-scripts/gue.mjs` (graine, positions, ordres, caméra, ticks documentés), captures horodatées sur serveur de build.

## Contrats d'interface (lots délégués)
| Lot | Fichiers propres | Dépend de | Intégration |
|---|---|---|---|
| Noyau/carte M1 | src/core/mapM1.js, data/maps/ | — | pilote |
| Terrain/monde | src/render/terrain.js, scene.js, new src/render/world/ | carte M1 | pilote |
| Unités articulées | src/render/meshFactory.js, entities.js, new src/render/rigs/ | contrats de pivots | pilote + délégués |
| Effets | src/render/effects.js | consumeEvents (main.js) | délégué + pilote |
| HUD | src/style.css, src/ui/hud.js, minimap.js | tokens look.json | délégué |
| Forge de textures | tools/forge/ (page + export CDP) | — | délégué |
| Scénario gué | tools/cdp-scripts/gue.mjs | window.__COE | pilote |

Règle : tout lot laisse une version jouable + des preuves. Aucun lot ne modifie
src/core/ (pur, déterministe 10 Hz) sans accord de l'intégrateur.
