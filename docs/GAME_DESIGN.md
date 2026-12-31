# GAME DESIGN — Clash of Explorers (MVP)

STR 3D tactique temps réel, inspiration Age of Empires / StarCraft II / Cossacks.
Partie 1v1 sur carte générée procéduralement. Solo contre IA ; option multijoueur LAN.

## Pillars (les 5 commandements)

1. **Asymétrie d'abord.** Quatre factions réellement différentes : économie, roster,
   mécanique signature. Aucune faction n'est « la même avec des skins ».
2. **Simulation jusqu'au soldat.** Chaque unité est une entité individuelle avec un
   profil de stats complet (vie, armure, précision, agilité, moral, mobilité…).
   Pas de « squads » abstraits.
3. **Le terrain est tactique.** Altitude (bonus de portée/dégâts en hauteur, malus en
   montée), forêts (couvert, embuscade), gués et défilés (points de passage), eau
   (infranchissable sauf gué).
4. **Économie à étages.** Ressources brutes → raffinage intermédiaire → ressources
   finas. Nourriture propre à chaque faction. Chaque faction a sa mécanique
   logistique signature (voir ECONOMY.md).
5. **Une partie se gagne en détruisant l'Ancrage ennemi.** Pas de points, pas de
   timer : on rase la base adverse. 20 à 40 minutes visées.

## Boucle de jeu (core loop)

1. Explorer la carte (brouillard de guerre), repérer ressources et position adverse.
2. Récolter (nourriture selon faction, bois, minerais) → déposer → raffiner.
3. Construire la chaîne de bâtiments → débloquer unités et technologies.
4. Constituer une armée, contrôler le terrain (hauteurs, forêts, gués).
5. Détruire l'Ancrage adverse avant qu'il ne détruise le vôtre.

## Contrôles (clavier + souris)

| Action | Commande |
|---|---|
| Sélection | Clic gauche, glisser = rectangle, double-clic = tout le type à l'écran |
| Ordre contextuel | Clic droit (déplacer / attaquer / récolter / assister un chantier / réparer / poser un ralliement selon la cible) |
| File d'ordres | `Maj` + clic droit = ajoute l'ordre à la file (déplacements, attaques) |
| Attaque-déplacement | `A` puis clic droit |
| Stop / Tenir position | `S` / `H` |
| Construire | `B` = menu modal (touches `1-9` ou clic), puis placement (fantôme vert/rouge) |
| Ligne de murs | Mur choisi dans le menu `B` → **glisser** pour tracer la ligne (fantômes + coût total), relâcher pour construire |
| Aide en jeu | `F1` = overlay (Règles / Commandes / Codex / Conseils / Options), pause automatique |
| Ouvrier inactif | `.` (ou bouton ⛏ de la barre du haut) = ouvrier inactif suivant + caméra centrée |
| Sélections rapides | `F2` = toute l'armée, `F4` = tous les ouvriers |
| Groupes de contrôle | `Ctrl+1..9` assigner, `1..9` rappeler (double-tap = centrer) |
| Caméra | `WASD` / bords d'écran = panoramique, molette = zoom, `Q`/`E` = rotation, glisser bouton du milieu = inclinaison |
| Centre sur la base | `Espace` ; clic sur la bannière d'alerte = centre sur la menace |
| Ordre via minimap | Clic droit sur la minimap = déplacement de la sélection |
| Vitesse de partie | `-` / `=` (×0,5 à ×3), indicateur dans la barre du haut |
| Pause (solo) | `P` |
| Infobulles | Survol d'une unité / bâtiment / ressource = fiche rapide (PV, état, quantité) |

## Caméra

Caméra STR classique : vue inclinée (~55°), zoom de la vue rapprochée « soldat » à la
vue stratégique de toute la carte, rotation libre. Pas de vue FPS dans le MVP.

## Conditions de victoire

- **Victoire** : l'Ancrage adverse est détruit.
- **Défaite** : votre Ancrage est détruit.
- Si un joueur n'a plus aucune unité ni bâtiment producteur, il peut encore gagner si
  son Ancrage tient — mais c'est rare.

## Ce qui est DANS le MVP / HORS MVP

Dans : carte procédurale symétrique 1v1, 4 factions jouables complètes (données),
économie complète avec raffinage, combat avancé (morale, armure, précision, altitude,
débordement, charge), IA adverse simple mais crédible, brouillard de guerre, UI complète,
sauvegarde de rejouabilité (seed de carte partageable).

Hors MVP (architecturé pour, documenté dans docs/NETWORK.md et STATE.md) : multijoueur
LAN effectif, campagne, éditeur de carte, naval, formations avancées, vétérané.
