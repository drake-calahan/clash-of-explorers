# ÉCONOMIE — spécification (MVP)

## Ressources

| Ressource | Id | Source | Usage |
|---|---|---|---|
| Nourriture | `food` | propre à chaque faction (voir plus bas) | unités, entretien, certaines technologies |
| Bois | `wood` | arbres (forêts) | bâtiments, certaines unités, engines de siège |
| Minerai de fer | `ironOre` | filons de fer (collines/rochers) | **brut** — à raffiner |
| Minerai d'or | `goldOre` | filons d'or (montagnes) | **brut** — à raffiner |
| Fer | `iron` | raffinage du `ironOre` | unités avancées, siège, améliorations |
| Or | `gold` | raffinage du `goldOre` + commerce | élites, mercenaires, entretien (Royaume) |

La chaîne **brut → raffiné** est le cœur de la profondeur économique : on ne dépense
jamais de minerai brut, seulement du fer/or raffiné dans des bâtiments dédiés.

## Récolte

- Les ouvriers (`worker`) récoltent : capacité de transport 10 unités par voyage.
- Vitesses de base : nourriture 0,8/s, bois 0,7/s, minerai 0,5/s (modifiables par
  bâtiment de faction).
- Dépôt : à l'Ancrage ou à tout bâtiment avec `dropoff` acceptant le type.
- Les nœuds de ressources ont une quantité finie (arbre = 100 bois, filon = 800 minerais,
  etc.) ; ils s'épuisent et disparaissent.

## Raffinage (étape intermédiaire obligatoire)

| Bâtiment (exemple) | Conversion | Cadence |
|---|---|---|
| Bas-fourneau / forge de tourbe | 2 `ironOre` → 1 `iron` | 1 fer / 3 s |
| Haut fourneau (Royaume) | 2 `ironOre` → 1 `iron` | 1 fer / 2 s (meilleur) |
| Fosse de fusion (Perles) | 2 `ironOre` → 1 `iron` | 1 fer / 3,5 s |
| Fonderie impériale | 2 `ironOre` → 1 `iron` | 1 fer / 2,5 s |
| Comptoir / Hôtel des Monnaies / Souk | 2 `goldOre` → 1 `gold` | 1 or / 4 s (variantes) |

Le raffinage est automatique tant que le bâtiment est debout et alimenté en brut
(le brut est stocké globalement au joueur, pas besoin de micro par bâtiment).

## Nourriture : chaque faction a sa méthode

| Faction | Méthode | Bâtiment | Particularité |
|---|---|---|---|
| Vikings | **Pêche + chasse** | Cabane de pêche (à poser près de l'eau), Cabane de chasse | la pêche ne s'épuise pas (nœud infini en eau) ; la chasse exploite le gibier (nœuds finis) |
| Empire | **Rizières** | Rizière (plot cultivé) | rendement élevé mais nécessite des ouvriers affectés ; plusieurs rizières = économie solide |
| Royaume | **Fermes de blé** | Ferme | rendement moyen, simple, fiable |
| Perles | **Jardins d'oasis + troupeaux** | Jardin irrigué (près de l'eau), Enclos à chèvres | le jardin est très productif près d'un point d'eau ; les troupeaux donnent un trickle continu |

En plus, chaque carte a des nœuds neutres de nourriture (baies, gibier) exploitables par
tous en appoint.

## Mécaniques logistiques signatures

- **Empire — Ravitaillement** : voir COMBAT_SYSTEM.md §5. Les postes de ravitaillement
  et entrepôts projettent une zone de supply de 40 m. But : forcer l'Empire à étirer une
  logistique derrière son armée — sa « complexité logistique ».
- **Royaume — Entretien** : chaque unité militaire a un `upkeep` en or (et parfois
  nourriture) par minute, prélevé en continu. Armée nombreuse = trésor qui fond. C'est
  leur « capacité à les entretenir » limitée.
- **Vikings — Mobilité de l'Ancrage** : la Grande Nef se déplace (base mobile) ;
  économie légère, peu de bâtiments, pas de siège lourd.
- **Perles — Caravane mobile** : la Caravane-Mère est mobile ; les chameaux de bât
  (`packBeast`) servent de points de dépôt mobiles avancés.

## Population

- Chaque unité consomme `pop` ; le plafond vient des maisons/tentes (`popCap`).
- Plafond absolu : 200. Les Ancrages fournissent un peu de pop de base (10).

## Équilibrage de la carte (génération)

- Carte symétrique (symétrie ponctuelle) pour l'équité 1v1 : chaque base a accès à des
  ressources équivalentes (même nombre de forêts, filons, points d'eau à distance
  comparable).
- Règles de placement : forêts sur sol herbeux pentu doux ; fer dans les collines ;
  or dans les montagnes ; points d'eau en bas des pentes ; gibier en lisière de forêt ;
  chaque base de départ a : 1 zone de forêt proche, 1 filon de fer proche, 1 point d'eau
  ou zone de nourriture proche, 1 filon d'or à distance moyenne.
