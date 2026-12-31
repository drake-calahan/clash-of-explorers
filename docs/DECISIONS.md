# DECISIONS — journal daté (une ligne par décision)

Format : `YYYY-MM-DD — décision — motif — (statut)`

- 2026-12-26 — Stack : navigateur, modules ES natifs, **zéro dépendance npm, zéro build** —
  réutilise la chaîne PLASMODE éprouvée (lanceur double-clic, jouable à chaque commit) — (adopté)
- 2026-12-26 — Three.js **r160 vendorisé** dans `vendor/` plutôt que WebGL2 brut ou CDN —
  3D soignée exigée par Thomas (retex prototypes « plats »), mais aucun import réseau à
  l'exécution — (adopté)
- 2026-12-26 — Core de simulation **pur JS déterministe** (RNG seedé, 10 Hz fixe), séparé du
  rendu — testable sous Node + prérequis du multijoueur LAN — (adopté)
- 2026-12-26 — Toutes les stats d'unités/bâtiments dans `data/factions/*.json` validés par
  schéma, jamais en dur dans le moteur — équilibrage et reprise agentique — (adopté)
- 2026-12-26 — Lore : continent **Outremer** apparu par **la Passe** lors de **la Convergence**
  (alignement des trois lunes, tous les 500 ans) ; la base de chaque joueur est son
  **Ancrage** (fragment de la Passe) — détruire l'Ancrage adverse = victoire — (adopté)
- 2026-12-26 — 4 factions asymétriques complètes dès le MVP (13 unités / 12 bâtiments
  chacune) plutôt qu'une faction peaufinée — demande explicite, asymétrie = pilier n°1 — (adopté)
- 2026-12-26 — Ancrages : château statique (Royaume, Empire) vs base **mobile** (Vikings :
  Grande Nef ; Perles : Caravane-Mère) — demande explicite + identité de faction — (adopté)
- 2026-12-26 — Mécaniques signatures : **supply** (Empire), **upkeep** (Royaume),
  **immortels** (Perles), **embuscade/peur** (Vikings) — traductions ludiques des faiblesses
  imposées par Thomas — (adopté)
- 2026-12-26 — Raffinage obligatoire brut→finais (ironOre→iron, goldOre→gold) via bâtiments
  dédiés, conversion automatique — « étapes de raffinage intermédiaires » demandées — (adopté)
- 2026-12-26 — Carte procédurale **symétrique ponctuellement** pour l'équité 1v1 — (adopté)
- 2026-12-26 — LAN : architecture **host-authoritative** (le serveur Node fait tourner le
  core headless, les navigateurs sont clients minces) documentée dans `docs/NETWORK.md`,
  implémentation **hors MVP** sauf si le solo est déjà solide — (proposé)
- 2026-12-26 — Équilibrage ancres (après test de victoire CDP) : citadelle 3200 pv/armure 8,
  château 3500/9, Grande Nef 1800/5, Caravane 1700/4 ; slash vs fortification ×0,8 +
  plancher de grignotage 20 % du brut — une armée sans siège peut gagner mais lentement,
  le siège contondant reste la voie rapide — (adopté)
- 2026-12-26 — Spawns à 25 % du bord + falloff `clamp(1.15 - dist²)` + connectivité
  garantie par flood-fill/corridor — les coins de carte sont océan, les bases sur terre — (adopté)
- 2026-12-26 — Banc de test CDP zero-dep (Node 24 WebSocket/fetch natifs) avec
  `Network.setCacheDisabled` systématique et handle `window.__COE` pour fast-forward —
  (adopté)
- 2026-12-27 — Passe QoL « jouabilité » : toute action fréquente sans menu — clic droit
  contextuel étendu (récolte, assister, réparer, ralliement), menu B modal (1-9),
  murs en ligne par glisser, file d'ordres Maj+clic, ouvrier inactif (`.` + bouton),
  F2/F4, vitesse -/=, aide F1 à 5 onglets avec codex calculés depuis les données — (adopté)
- 2026-12-27 — `approachPoint` (entity.js) pour les ordres d'interaction avec un
  bâtiment (build/réparation/dépôt) : centre de tuile libre dans la portée, le plus
  proche de l'unité — le pathfinding seul ne garantit pas la portée — (adopté)
- 2026-12-27 — `findPath` redirige une destination bloquée (anti-gel des ordres de
  déplacement) MAIS option `allowBlockedGoal` conservée pour les approaches d'attaque
  (collision + effectiveRange gèrent l'arrêt au bord du bâtiment) — (adopté)
- 2026-12-27 — Construction alignée sur la grille (`snapToTile` dans le core, build +
  buildLine) : voisins libres toujours à 1–2 m du rect, placement déterministe — (adopté)
- 2026-12-27 — L'overlay d'aide F1 **met la simulation en pause** (solo) ; le menu B
  ne pause pas (choix rapide) ; préférences dans localStorage (`coe_settings`,
  `coe_tips_seen`) — (adopté)
- 2026-12-27 — Chrome de test CDP lancé avec flags anti-backgrounding (fenêtre
  occludée = entrées muettes + rAF throttle) ; jamais de `taskkill //IM chrome.exe`
  global (préserve le Chrome personnel) — (adopté)
