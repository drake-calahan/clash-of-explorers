# MVP — Définition de « satisfait » (Definition of Done)

Statut au 2026-12-26 : **MVP LIVRÉ ET VÉRIFIÉ** (tests Node 32/32 + partie complète
navigateur via CDP, 0 erreur console). Cases cochées = vérifiées par test automatisé
ou capture d'écran (voir `shots/` et `tools/cdp-scripts/`).

## Socle technique
- [x] `Jouer.bat` lance le serveur + le jeu en un double-clic, sans installation.
- [x] Zéro dépendance npm, zéro import réseau à l'exécution (Three.js r160 vendorisé).
- [x] `npm test` passe (32/32 : data, mapgen, combat pur, sim intégrée).

## Carte & terrain
- [x] Carte procédurale par seed, symétrique ponctuelle (équitable 1v1), altitude réelle.
- [x] Terrains : eau, sable, herbe, forêt, colline, roche, neige (rendu distinct).
- [x] Ressources par règles équilibrées + kit de départ garanti par spawn (forêt 5–10 t,
      fer 4–12 t, eau ≤ 15 t, nourriture, or 16–30 t) ; connectivité garantie
      (flood-fill + corridor).
- [x] Altitude affecte combat (+15 % dégâts/hauteur, -15 % en montée) et vitesse.

## Économie
- [x] Récolte par ouvriers avec transport (capacité 10) et dépôt (Ancrage / dropoff /
      chameau de bât mobile).
- [x] Chaîne brut → raffiné : ironOre→iron, goldOre→gold via bâtiments dédiés
      (conversion automatique, cadences par faction).
- [x] Nourriture propre à chaque faction : pêche+chasse (Vikings), rizières (Empire),
      fermes (Royaume), oasis+troupeaux (Perles).
- [x] Population : maisons/tentes (+8/+10), unités consomment du pop, plafond 200.

## Factions (données complètes + jouables)
- [x] 4 factions : vikings 14u/13b, empire 13u/14b, kingdom 13u/14b, desert 13u/13b —
      validées par schéma (`src/data.js`), références croisées vérifiées.
- [x] Ancrages différenciés : château 3500 pv (Royaume), citadelle 3200 pv (Empire) —
      statiques ; Grande Nef 1800 pv et Caravane-Mère 1700 pv — **mobiles**
      (empaqueter 2 s, 1,5 m/s, dépaqueter 2 s). Détruire l'Ancrage adverse = victoire.
- [x] Mécaniques signatures actives et testées : supply (Empire, -25 % vitesse/-20 %
      dégâts hors zone), upkeep + désertion (Royaume), immortels (Perles, revient 1×
      après 15 s à 50 % pv), embuscade/peur + base mobile (Vikings).

## Combat
- [x] Profil de stats complet appliqué (hp, armure, classe, précision, agilité, moral…).
- [x] Chance de toucher bornée 5–95 %, matrice de types (5×6), armure efficace
      (pierce/feu ÷2, magie ignore), altitude, débordement (dos ×1,25), charge (×2),
      brace (annule charge + réfléchit 50 %), embuscade (×1,5), plancher de
      grignotage vs fortification (20 % du brut).
- [x] Moral : stable/ébranlé/chancelant/déroute (fuite 8 s vers l'Ancrage), auras de
      peur, héros (mort = -20 moral armée), immunités (Garde Impériale, Samouraï,
      Huskarl, Berserkr), conscrits à moral 40.
- [x] Projectiles visualisés avec arc balistique et dégâts à l'impact ; splash pour
      siège/djinn/éléphant.

## Jeu
- [x] Sélection clic / rectangle / double-clic (même type à l'écran), ordres contextuels
      clic droit (déplacer/attaquer/récolter), A+S+H, groupes Ctrl+1..9 (double-tap =
      centrer), Espace = centrer sur l'Ancrage.
- [x] Construction à la souris avec fantôme vert/rouge, prérequis, nearWater, coûts ;
      Maj = enchaîner les placements.
- [x] Production avec file d'attente, coûts, pop, annulation remboursée, point de ralliement.
- [x] Brouillard de guerre (drapé sur le terrain + minimap) ; furtivité/détection.
- [x] IA adverse : économie (rééquilibrage ouvriers par déficit), ordre de construction
      dérivé des données, armée, vagues d'attaque (seuil croissant), défense de base.
      Vérifié : 3 vagues et 374 événements de combat en 300 s simulées.
- [x] UI complète : ressources avec deltas, pop, indicateurs de mécanique (supply/
      upkeep), horloge, panneau de sélection (stats, barres PV/moral, file de
      production), carte de commandes contextuelle avec tooltips, minimap cliquable,
      messages, bandeau d'alerte « Ancrage attaqué », menu (4 cartes de factions,
      lore, seed, taille), écrans VICTOIRE/DÉFAITE avec stats.
- [x] Audio WebAudio synthétisé (tirs, impacts, mort, carillons, cors, alerte) + mute.
- [x] Partie 1v1 complète vérifiée de bout en bout via CDP : victoire par destruction
      de l'Ancrage adverse (t=224 s) et défaite — écrans de fin affichés, 0 erreur console.

## Reprise agentique
- [x] `STATE.md` à jour (état, prochaine étape, carte des fichiers, conventions).
- [x] `docs/LEARNINGS.md` tenu (apprentissages datés de la session).
- [x] `AGENTS.md` du projet à jour ; `docs/DECISIONS.md` journalisé.
- [x] Banc de test CDP réutilisable (`tools/cdp.mjs` + `tools/cdp-scripts/*.mjs`).

## Hors MVP (documenté, non bloquant)
- Multijoueur LAN effectif — architecture host-authoritative dans `docs/NETWORK.md`
  (le core pur déterministe + API de commandes sont prêts ; il manque le transport WS
  et le client mince).
- Campagne, éditeur de carte, naval, formations, vétérané, upgrades de tech, gués.
- Passe d'équilibrage fine (les stats sont cohérentes mais pas tunées par du playtest
  humain intensif) et polish artistique avancé (modèles plus détaillés, animations
  de mort élaborées, décors).

## Passe QoL « jouabilité » (2026-12-27) — livrée et vérifiée
- [x] Aide en jeu `F1` : onglets Règles / Commandes / Codex (recherche, 4 factions,
      stats, coûts, prérequis, efficace contre / vulnérable à) / Conseils / Options ;
      pause automatique pendant la lecture.
- [x] Menu de construction modal `B` : touches `1-9` + clic, coûts, motifs de blocage.
- [x] Ligne de murs par glisser : fantômes par tuile, coût total, validation core
      (`buildLine`), annulation Échap/clic droit.
- [x] Récolte sans menu : clic droit sur ressource ; auto-affectation des nouveaux
      ouvriers (option persistée) ; reprise de récolte après chantier.
- [x] Clic droit contextuel étendu : assister un chantier ami, réparer un bâtiment
      endommagé, poser un point de ralliement (sur ressource = récolte auto).
- [x] File d'ordres `Maj`+clic droit (core + input + test).
- [x] Ouvrier inactif : bouton ⛏ avec compteur + touche `.` (cycle + centrage caméra).
- [x] `F2` toute l'armée / `F4` tous les ouvriers.
- [x] Vitesse de partie `-`/`=` (×0,5–×3, persistée, indicateur HUD).
- [x] Clic droit minimap = ordre de déplacement ; bannière d'alerte cliquable.
- [x] Infobulle de survol (unités, bâtiments, ressources).
- [x] Astuces contextuelles une seule fois (localStorage) + options persistées.
- [x] Correctifs core : anti-gel destination bloquée, `approachPoint`,
      `allowBlockedGoal` (attaques), `snapToTile`, `separationPass`.
- [x] Vérifications : tests Node **39/39**, scenario CDP `qol.mjs` **25/25**,
      `fullgame.mjs` victoire (t≈222 s) + défaite avec écrans de fin, 0 erreur console.
