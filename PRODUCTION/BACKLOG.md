# BACKLOG — Production V2 (ordonné par valeur)

Légende : 🔲 à faire · 🔄 en cours · ✅ fait · ⛔ bloqué. Preuves exigées pour passer à ✅.

## Sprint courant — Fondations + vertical slice (détails : CURRENT_SPRINT.md)
1. ✅ Carte M1 canonique jouable (commit 1fe60ad : mapM1.js, mapOpts.mapData, sélecteur
   menu, waterLevel 1,9 m, 9 tests topologie, galerie m1-* sur serveur de build 0 erreur console).
2. ✅ Refonte terrain : textures splat (herbe/terre/roche/sable/fond d'eau) procédurales,
   mélange pente/altitude/proximité eau (itérations 1–10, captures serveur de build).
3. ✅ Eau : teal animée (normal map ~5 m), alpha de profondeur (gué translucide /
   chenal opaque), écume bornée aux rives, liseré de berge.
4. ✅ Lumière dorée rasante selon look.json (exposition 1,25, clé #ffe8c0 ×3,
   hémisphère 1,1, rim 0,45), ombres stabilisées existantes conservées.
5. ✅ Forêt vivante : ~1100 arbres instancés avec vent commun déphasé (base fixe),
   herbes en quads croisés, rochers, pierres de gué ; décor masqué hors exploration
   (aucune fuite de brouillard) ; arbre récoltable distinct du décor.
- 🔲 Polish monde (reporté cycle 2) : artefact d'eau en vue lointaine (KI-17),
   transition de brouillard progressive, collines plus vertes, densité d'herbes.
6. 🔲 R21 Chevalier lourd articulé : rig cavalier+monture, pivots nommés (pieds, mains, arme, selle, caparaçon), galop procédural indexé sur la distance avec suspension, caparaçon vert/argent à tour blanche, anneau de sélection doré.
7. 🔲 R14 Grand archer, E12 Conscrit, E16 Lancier du Feu, R16 Piquier lourd : silhouettes différenciées lisibles à 40 px et en niveaux de gris.
8. 🔲 Château-Ancre (tour blanche, pierre massive) et Citadelle Céleste (tuiles sombres, sphère armillaire) : maquettes respectant les footprints de simulation.
9. 🔲 Palissade/fortification destructible : états 100/65/30 % puis ruine libérant les cases.
10. 🔲 Effets différenciés par matériau (table 00-MANDAT §3) : étincelles tangentes acier, éclisses bois, couronne eau, poussière terre, flash poudre ; recette explosion majeure (flash 0–70 ms → fumée 3 s) réservée aux sources justifiées.
11. 🔲 Traces au sol bornées (sabots, roues, brûlures) plaquées à la pente sans scintillement.
12. 🔲 HUD premium : tokens look.json (encre #18130e, ivoire #e8dcc0, laiton #e6c35c), barre haute 44–52 px à 6 icônes ressources distinctes, bandeau bas 100–132 px, minimap topographique, portrait/état, commandes avec coûts et raisons d'indisponibilité, contraste ≥4,5:1, transitions 90–160 ms, reduced-motion.
13. 🔲 Scénario gué reproductible tools/cdp-scripts/gue.mjs : 6×R21 + R14 vs E12 + E16, perte d'élan dans l'eau, réarmement sur sol sec, charge, tir de poudre, pierre sur palissade ; captures horodatées 1080p sur serveur de build.
14. 🔲 Règles v1 slice : élan de charge (8 m ≥85 % vitesse, virage ≤25°, perdu à la 1re case G, recharge 12 s), arrêt de pique (1,2 s, riposte ×1,5), chute (force−masse≥2), moral simplifié visible.

## Backlog ultérieur (phases 4–8)
- 🔲 Généralisation des 107 modèles (registre ASSET_REGISTRY.json, une case validée = artefact).
- 🔲 Règles v1 complètes : stèles/Convergence (240 s), formations (ligne/colonne/dispersion/coin), embuscades, furtivité/détection, logistique, économies asymétriques complètes.
- 🔲 Menu prestige (réf. C.png) : vignettes dAncrage en lumière rasante, doctrines, états focus/clavier, LAN masqué.
- 🔲 IA 3 niveaux (Découverte/Capitaine/Stratège, budgets 03-PRODUCTION.md).
- 🔲 LAN hôte autoritaire (transport HTTP+SSE ou WS zero-dep, snapshots filtrés, reconnexion 45 s, replay).
- 🔲 Benchmarks : 60 FPS 1080p 120 combattants sur serveur de build, 3×60 s après chauffe de 10 s, médiane/p95/p99, 1440p, profils bas/moyen/haut, 3 retours menu sans fuite.
- 🔲 Équilibrage expérimental : 100 paires par duel sur M1, intervalles à 95 %.
- 🔲 Recette DA-01..DA-20 (direction/recette.json) : chaque entrée cochée sur preuve datée.
