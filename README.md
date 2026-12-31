# Clash of Explorers — Outremer

**STR 3D tactique en navigateur** — monde heroic hard fantasy, 4 civilisations
asymétriques, solo contre IA. Zéro dépendance, zéro build : modules ES +
Three.js r160 vendorisé, simulation déterministe 10 Hz.

## Jouer

- **En ligne** : https://drake-calahan.github.io/clash-of-explorers/
- **En local** : `node server.js` puis http://127.0.0.1:47822/ (Node >= 18),
  ou double-clic `Jouer.bat` (Windows).
- **Tests** : `npm test` (111 tests Node de la simulation pure).

Choisissez votre civilisation, l'adversaire (IA), la carte **Le Gué des Trois
Lunes** et entrez en bataille. Détruisez l'**Ancrage** adverse, ou tenez **deux
stèles** du gué pour accomplir la **Convergence** (240 s cumulées).

## Commandes

| Commande | Effet |
|---|---|
| Clic gauche / rectangle | Sélection |
| Clic droit | Déplacer, attaquer, récolter selon la cible |
| A puis clic droit | Avancer en engageant (attack-move) |
| Maj + ordre | Ajouter à la file d'ordres |
| H / S | Tenir / stopper |
| B avec un ouvrier | Menu de construction |
| Lignes / Pointe / Dispersé | Formation avant de cliquer au sol |
| F2 / Espace | Armée / base |
| Ctrl+1..9 / 1..9 | Groupes de contrôle |
| T | Pause tactique (solo) |
| P | Pause / sauvegarde |
| C | Caméra cinéma |
| F1 | Aide et fiches des factions |
| Molette / flèches | Zoom / déplacement caméra |

## Les quatre civilisations

- **Royaume des Marches** — chevaliers lourds, grands archers, piquiers ;
  économie à entretien (upkeep) en or.
- **Empire Céleste** — conscrits, gardes impériaux, lanciers du Feu, machines de
  siège ; supply (ravitaillement) et immortels.
- **Jarls de la Grande Nef** (vikings) — berserkrs, huskarls, meute de guerre,
  base mobile (Grande Nef) et embuscades.
- **Perles du Désert** — satrapes, cavalerie chamelière, éléphant de guerre,
  djinn ; caravane mobile et perles (résurrection).

## État du projet (2026-12-30)

- **Phases 1-4 terminées** : audit, vertical slice du Gué des Trois Lunes,
  11 cycles de critique visuelle documentés, **107/107 modèles** (53 unités +
  54 bâtiments) avec rigs dédiés.
- **Phase 5 (gameplay, règles v1) — socle livré et prouvé** : stèles et
  Convergence (éveil 8 min, jauge signée, capture/contestation, victoire 240 s,
  tiebreak 35 min), formations (ligne/colonne/coins/dispersion + cohésion),
  détails d'attaque (charges positionnelles, projectiles, embuscades, siège),
  moral détaillé (peur, déroute, ralliement). **111/111 tests verts**,
  0 erreur console sur toutes les captures.
- **Direction artistique « Codex V7 » intégrée à 53/53 unités** : modèles
  procéduraux détaillés, skinning (1 maillage animé/unité), animation IK
  (pieds plantés, prises à deux mains, cycle d'archer, galop indexé distance),
  matériaux maille/cuir/métal/lin projetés par shader, LOD au-delà de 29 m.
- **Démo vidéo** : [`PRODUCTION/demos/Demo-Outremer-2026-12-30.mp4`](PRODUCTION/demos/Demo-Outremer-2026-12-30.mp4)
  (30 s, 720p) — bataille du gué avec le roster complet.
- Documentation de production complète dans [`PRODUCTION/`](PRODUCTION/) :
  plan maître, backlog, sprint, décisions techniques (TD-001..006), registre
  d'assets, revues visuelles (cycles 0-11), rapport de tests, issues connues,
  captures datées.

## Reste à faire (roadmap)

1. **Performance** : benchmark en session GPU (cible 60 FPS 1080p / 120
   combattants, 1440p en objectif haut) ; affiner la LOD si besoin
   (37-58k triangles/unité, LOD drawRange > 29 m déjà active).
2. **Phase 5 — follow-ups règles v1** : détails de charge (commande Charge 18 m,
   projections, chutes de hauteur), terrain (gué ×0,65, pentes, crêtes LOS,
   infranchissables), détection (tours 10 m, révélation 4 s, mémorisation),
   `effectiveRange` entre bords, murs bloquant les zones au sol, audit des
   économies asymétriques.
3. **Phase 6 — UX complète** : menu spectacularisé, sélection des factions,
   présentation des civilisations, chargement, HUD premium, minimap, arbres de
   production, aide contextuelle, écran de fin, statistiques et replay.
   Remplacer les derniers caractères type emoji des messages HUD.
4. **Phase 7 — IA 3 niveaux** (audit de l'IA existante) et **multijoueur LAN
   autoritaire** (brouillard de guerre, reconnexion, ordres simultanés).
5. **Phase 8 — qualité** : campagnes automatisées, équilibrage, benchmarks,
   correction des régressions ; LOD/perf des bâtiments ; évaluation des
   bâtiments « Codex » (non intégrés à ce stade).
6. **Backlog polish** : bannières HUD qui se chevauchent en rafale (KI-30),
   menhir des stèles à sculpter (KI-31), brouillard, herbes, silhouettes
   lointaines, minimap 2560 — voir `PRODUCTION/KNOWN_ISSUES.md`.

Le point de reprise détaillé pour contribuer : [`PRODUCTION/NEXT_SESSION.md`](PRODUCTION/NEXT_SESSION.md).

## Technique

- `src/core/` : simulation **pure et déterministe** (aucun DOM/Three.js), RNG
  seedé, itération stable — condition du multijoueur futur.
- `src/render/` : Three.js r160 vendorisé ; `src/render/codex/` : stack unités
  détaillé (adapter documenté, routage par `CODEX_UNIT_IDS`, réversible).
- `data/factions/*.json` : toutes les stats vivent dans les données.
- `tests/` : 111 tests Node (`node tests/run.mjs`) ; `tools/cdp-scripts/` :
  bancs de capture CDP (Chrome piloté).
- Handle de debug `window.__COE` exposé uniquement en local ou avec `?debug=1`.

## Crédits

Conception, code et direction artistique : projet **Clash of Explorers**
(développement mené avec des agents Mistral Vibe). Stack unités détaillé :
livraison « Codex V7 » (agents Codex) intégrée et adaptée. Tous les contenus
sont originaux. Tous droits réservés — pas de licence open source à ce stade.
