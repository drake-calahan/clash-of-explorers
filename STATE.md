# STATE — Clash of Explorers (reprise à froid)

> **⚡ PRODUCTION V2 — état au 2026-12-30** — Branche `production-v2` (publiée sur `main`).
> **Phases 1-4 TERMINÉES** (audit, vertical slice, cycles de critique visuelle 0-11,
> **107/107 modèles**). **Phase 5 (gameplay règles v1) : socle livré et prouvé**
> (stèles/Convergence, formations, détails d'attaque, moral détaillé — 111/111 tests).
> **Intégration « Codex V7 » : stack unités détaillé généralisé à 53/53 unités**
> (géométrie procédurale + skinning + animation IK + matériaux forge, TD-006).
> **Démo vidéo** : `PRODUCTION/demos/Demo-Outremer-2026-12-30.mp4` (30 s, 720p).
> **Jeu jouable en ligne** : GitHub Pages (voir README.md).
> Pilotage : édition sur miroir local, exécution/tests/captures sur serveur de build
> via SSH (Détails ops hors dépôt, non publics). Sync : `~/work/sync-pull.sh` / `sync-push.sh`.
> **Point de reprise exact : `PRODUCTION/NEXT_SESSION.md`** — plan : `PRODUCTION/MASTER_PLAN.md`,
> backlog : `PRODUCTION/BACKLOG.md`, sprint : `PRODUCTION/CURRENT_SPRINT.md`,
> décisions : `PRODUCTION/TECHNICAL_DECISIONS.md` (TD-001..006), registre 107 assets :
> `PRODUCTION/ASSET_REGISTRY.json`, revue visuelle : `PRODUCTION/VISUAL_REVIEW.md` (cycles 0-11).
> Tests : **111/111** (`node tests/run.mjs`) · 0 erreur console sur toutes les captures.
> Le reste de ce fichier décrit l'état V1 (MVP + QoL + passe artistique du 27/12), historique.

Dernière mise à jour : 2026-12-27 (sessions QoL + playtest + direction artistique, agent Mistral Vibe sur serveur de build).

## État global : **MVP + QoL + PASSE ARTISTIQUE LIVRÉS ET VÉRIFIÉS** ✅

Direction artistique documentée dans `docs/ART_DIRECTION.md` (palettes héraldiques,
recette lumière « heure dorée », langage d'effets, menu direction A retenue) :
atmosphère chaude, effets en sprites doux additifs, identité de faction 3D renforcée
(tabards, boucliers, ornements d'ancres), menu refondu à emblèmes SVG, HUD à emblème
de faction, anneaux de sélection aux couleurs de faction.

- Tests Node : **39/39 verts** (`node tests/run.mjs`)
- Navigateur (CDP, Chrome réel) : **0 erreur console** ;
  - `tools/cdp-scripts/qol.mjs` : **25/25 vérifications QoL** (aide F1, menu B, murs en
    ligne par glisser, file Maj+clic, ouvrier inactif, F2/F4, vitesse, minimap, survol,
    ralliement, réparation, alerte cliquable) ;
  - `tools/cdp-scripts/playtest.mjs` : **20/20** — session de jeu réaliste complète
    (aide → construction → ralliement sur arbre → auto-récolte → vitesse → attack-move) ;
  - `tools/cdp-scripts/fog.mjs` : **5/5** — brouillard rafraîchi + ressources masquées
    hors vision (bugs trouvés au playtest, corrigés) ;
  - `tools/cdp-scripts/fullgame.mjs` : partie 1v1 complète — victoire par destruction de
    l'Ancrage adverse (t≈222 s) **et** défaite, écrans de fin affichés ;
  - `tools/cdp-scripts/smoke.mjs` : boot + menu OK.
- Definition of Done : `docs/MVP_CHECKLIST.md` (MVP + section QoL cochées).

## Ce qui existe (inventaire fonctionnel)

- **Lore** : Outremer, le Continent-Miroir, apparu par la Passe lors de la Convergence
  (`docs/LORE.md`). La base de chaque joueur est son **Ancrage** ; le détruire = victoire.
- **4 factions asymétriques complètes** (données validées par schéma) :
  vikings 14 unités/13 bâtiments, empire 13/14, kingdom 13/14, desert 13/13
  (`data/factions/*.json`, design dans `docs/FACTIONS.md`).
- **Carte procédurale** symétrique ponctuelle, altitude, 7 biomes, ressources équilibrées
  (kit de départ garanti), connectivité garantie (`src/core/mapgen.js`).
- **Économie** : récolte avec transport/dépôt, raffinage brut→finais obligatoire
  (fer, or), nourriture propre à chaque faction, population (`docs/ECONOMY.md`).
- **Combat avancé** : chance de toucher, 5 types de dégâts × 6 classes d'armure, altitude,
  débordement, charge, brace, embuscade, moral (ébranlé/chancelant/déroute), auras de
  peur, furtivité/détection, projectiles à impact avec splash (`docs/COMBAT_SYSTEM.md`).
- **Mécaniques signatures** : supply (Empire), upkeep + désertion (Royaume), immortels
  avec respawn (Perles), bases mobiles + embuscade (Vikings) — toutes testées.
- **IA adverse** : économie avec rééquilibrage des ouvriers, ordre de construction dérivé
  des données, armée, vagues d'attaque, défense.
- **Présentation** : rendu 3D Three.js r160 (terrain coloré, eau animée, ombres, ciel
  dégradé, brouillard de guerre drapé), unités/bâtiments procéduraux par archétype,
  projectiles, particules, cadavres ; HUD complet (ressources, sélection, commandes,
  tooltips, minimap, messages, alertes), menu avec 4 cartes de factions, écrans de fin ;
  audio WebAudio synthétisé ; input souris/clavier complet (sélection, ordres, placement
  avec fantôme, groupes Ctrl+1..9, caméra STR).

## Passe QoL « jouabilité » (2026-12-27) — inventaire

- **Aide en jeu `F1`** (`src/ui/help.js`) : 5 onglets — Règles (objectif, ressources &
  raffinage, pop, matrice dégâts×armure, moral, mécaniques de faction, brouillard),
  Commandes (table complète), **Codex** (toutes unités/bâtiments des 4 factions,
  recherche, stats, coûts, prérequis, « efficace contre / vulnérable à » calculés depuis
  `TYPE_MULT`), Conseils, Options. **Met la simulation en pause** pendant la lecture.
- **Menu de construction modal `B`** (`src/ui/buildMenu.js`) : liste des bâtiments avec
  touches `1-9` + clic, coûts, motifs de blocage (prérequis/ressources), mention
  « glisser = ligne » pour les murs.
- **Ligne de murs par glisser** (`src/input.js` + commande core `buildLine`) :
  fantômes par tuile (Bresenham), coût total affiché, valider/annuler.
- **Ordres sans menu** : clic droit sur ressource = récolter ; sur chantier ami =
  assister ; sur bâtiment ami endommagé = réparer ; bâtiment de production sélectionné +
  clic droit = **point de ralliement** (sur une ressource = récolte auto des nouvelles
  unités) ; `Maj`+clic droit = **file d'ordres**.
- **Ouvriers** : auto-affectation à la production (core, option), bouton ⛏ + touche `.`
  (ouvrier inactif suivant + centrage), `F4` tous les ouvriers, `F2` toute l'armée,
  reprise de récolte après chantier.
- **Confort** : vitesse `-`/`=` (×0,5–×3, persistée), clic droit minimap = ordre,
  bannière d'alerte cliquable (centre sur la menace), infobulle de survol monde,
  astuces contextuelles une seule fois (`src/ui/tips.js`, localStorage `coe_tips_seen`),
  préférences persistées (`src/settings.js`, localStorage `coe_settings`).
- **Correctifs core de la passe** (voir LEARNINGS.md) : gel des unités sur destination
  bloquée (`findPath` redirige), `approachPoint` pour build/réparation/dépôt (portée
  d'interaction vs centres de tuiles), `allowBlockedGoal` pour les approaches d'attaque,
  `snapToTile` à la construction, `separationPass` (poussée symétrique toutes unités).

## Lancer / tester

```bash
Jouer.bat            # double-clic : serveur + Chrome (http://127.0.0.1:47822)
node server.js       # ou manuel
npm test             # 32 tests Node du core
node tools/cdp-scripts/smoke.mjs    # banc CDP (Chrome --remote-debugging-port=9333 requis)
node tools/cdp-scripts/fullgame.mjs # partie complète victoire/défaite
```

## Prochaines étapes suggérées (post-MVP, par ordre de valeur)

1. **Playtest humain + passe d'équilibrage** (les stats sont cohérentes mais non tunées ;
   voir `docs/FACTIONS.md` matrice des matchups pour les intentions).
2. **Multijoueur LAN** : architecture host-authoritative documentée dans
   `docs/NETWORK.md` — il manque le transport WebSocket (zero-dep RFC 6455 minimal ou
   npm `ws`) et le client mince `src/net/`. Le core pur déterministe + l'API de
   commandes + `serialize()` sont prêts.
3. **Polish artistique** : modèles plus détaillés, animations de mort, décors de biome,
   transitions de caméra, musique d'ambiance.
4. **Profondeur de jeu** : gués, formations, vétérané, upgrades de tech, naval,
   éditeur de carte, campagne.
5. **Perf** : au-delà de ~150 unités, envisager spatial hash persistant et culling ;
   mesuré OK jusqu'ici (83k triangles, ~60 fps sur RTX 4070 Ti).

## Conventions (rappel)

- Docs en français, code/identifiants en anglais, UI en français.
- `src/core/` pur (aucun DOM/three) — condition des tests Node et du futur LAN.
- Stats jamais en dur dans le moteur : tout passe par `data/factions/*.json`.
- Après chaque écriture de doc long : scanner les caractères parasites (commande dans
  `docs/LEARNINGS.md`).
- Décisions structurantes → `docs/DECISIONS.md` ; apprentissages → `docs/LEARNINGS.md`.

## Points d'attention / pièges connus

- **Cache navigateur** : toujours `Network.setCacheDisabled` dans le banc CDP et
  `no-store` côté serveur, sinon le Chrome de test exécute du code périmé.
- **Fenêtre Chrome de test masquée** : une fenêtre occludée/minimisée **ignore les
  events clavier/souris CDP et throttle le rAF** (écrans de fin retardés, touches muettes).
  Lancer le Chrome de test avec `--disable-backgrounding-occluded-windows
  --disable-renderer-backgrounding --disable-background-timer-throttling` (voir
  `Jouer.bat`/commandes de la session QoL). Ne JAMAIS faire `taskkill //IM chrome.exe`
  (tue toutes les instances Chrome de la machine — Thomas utilise Firefox, mais la
  règle vaut partout) : cibler le PID du process `--remote-debugging-port=9333`.
- **Touche F1 en CDP** : interceptée par le navigateur dans certains états de focus ;
  les tests valident le câblage avec un `KeyboardEvent` synthétique (code `F1`).
- **Three.js** : `group.add(x)` retourne le groupe (pas l'enfant) ; matériaux du cache
  `mat()` partagés → cloner par entité avant de modifier opacité/couleur.
- **Projectiles** : ne pas oublier les filtres de type dans les boucles d'entités
  (updateFog a planté sur ce point).
- **Pathfinding** : ne jamais laisser un waypoint final dans un bâtiment pour un ordre
  de déplacement (gel) ; les approaches d'attaque sur bâtiment doivent au contraire
  garder `allowBlockedGoal` (collision + portée gèrent l'arrêt) — voir LEARNINGS.md.
- Le handle `window.__COE` (state, execute, tick, debug) est un outil de debug/test ;
  à retirer ou gate derrière `?debug=1` avant toute publication.
- `Jouer.bat` suppose `chrome` dans le PATH ; le serveur de test CDP tourne sur le port
  9333 avec le profil `.profil-cdp/` (à supprimer si gênant).
