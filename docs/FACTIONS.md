# LES 4 FACTIONS — design complet

Les stats chiffrées (coûts, pv, dégâts…) sont la source de vérité machine dans
`data/factions/*.json` ; ce document porte l'identité, les mécaniques et les rôles.
Minimum contractuel : **12 unités et 10 bâtiments par faction** (nous visons 13/12).

---

## 1. VIKINGS — « Les Jarls de la Grande Nef »

**Fantaisie** : explorateurs, guerriers polyvalents et courageux, qui inspirent la peur.
Pragmatiques, experts de l'embuscade et de la guérilla. **Pas de cavalerie, pas de siège
lourd, peu de bâtiments** — tout est léger, mobile, rustique.

- **Ancrage** : *la Grande Nef* — drakkar terrestre **mobile** (s'empaquète, avance à
  1,5 m/s, se redéploie). PV moyens, armure légère.
- **Nourriture** : pêche (cabane près de l'eau, nœud infini) + chasse (gibier fini).
- **Signature combat** : embuscade (bonus renforcés en forêt), aura de peur des
  berserkirs, unités polyvalentes cac/tir (jax + javelines).
- **Faiblesses** : pas de cavalerie (mobilité stratégique faible), pas de siège lourd
  (difficulté à raser un château), bâtiments peu résistants.

### Unités (13)

| Unité | Rôle | Notes |
|---|---|---|
| Thrall | ouvrier / levée | récolteur, combattant faible |
| Bondir (levée à lance) | infanterie de base bon marché | nombre, moral correct |
| Lanceur de hache | tirailleur cac/tir | haches de jet, polyvalent |
| Archer nordique | tir | arc court, précis |
| Seaxman (eskirmisher) | polyvalente cac/tir | seax + javelines, agile |
| Éclaireur (ranger) | reco / furtif | `stealth`+`detector`, embuscade |
| Meute de guerre (chiens) | bête rapide | `beast`, harcèlement, pas de cavalerie |
| Hirdman (épée) | infanterie médiane | polyvalent solide |
| Pierrier léger | siège léger | anti-bâtiment léger uniquement |
| Volva (voyante) | soutien | révèle les furtifs, buff moral |
| **Huskarl** | élite infanterie lourde | hache à deux mains, blindé, moral immunisé |
| **Berserkr** | élite choc | dégâts énormes, aura `fear`, peu d'armure |
| **Valkyrie** | élite volante | `flying`, frappe magique, aura de moral |

### Bâtiments (12)

Grande Nef (Ancrage mobile) · Longhouse (pop) · Cabane de pêche · Cabane de chasse ·
Camp de bûcherons · Forge de tourbe (fer) · Comptoir des fourrures (or + trickle) ·
Salle des Hirdmen (caserne) · Tour de guet · Sanctuaire des Asir (volva/valkyrie) ·
Cache d'embuscade (zone furtive) · Palissade (+ porte)

---

## 2. GRAND EMPIRE — « L'Empire Céleste »

**Fantaisie** : mix chinois/japonais. Troupes de base nombreuses, ordonnées, méthodiques,
**moral faible** ; génie et technologie avancés **une fois l'arbre techno passé**.
Infanterie lourde au **moral infaillible**. Early game difficile, plein potentiel locked
derrière une **logistique lourde**.

- **Ancrage** : *la Citadelle Céleste* — forteresse-observatoire **statique**, énorme,
  très résistante, lente à construire.
- **Nourriture** : rizières (rendement élevé, ouvrier requis).
- **Signature** : mécanique **Ravitaillement** (supply) — l'armée doit rester à ≤ 40 m
  d'une source de supply ; postes de ravitaillement à étirer derrière l'armée.
- **Faiblesses** : early game fragile (concrits à moral bas), dépendance logistique,
  cher en temps de construction.

### Unités (13)

| Unité | Rôle | Notes |
|---|---|---|
| Paysan-ouvrier | ouvrier | récolteur |
| Concrit à lance (levée) | infanterie de masse | très bon marché, `moraleMax` 40 |
| Archer de levée | tir de masse | bon marché, peu précis |
| Éclaireur à cheval | reco mobile | cavalerie légère |
| Ingénieur | ouvrier avancé | construit/répare vite, sert le siège |
| Lancier du Feu | tir incendie | poudre naissante, `fire` |
| Garde Impériale | infanterie lourde | **`moraleImmune`**, lente, tanky |
| Mandarin (commandant) | héros | aura moral + supply |
| **Chu Ko Nu** | élite tir | arbalète répétitive, cadence élevée |
| **Samouraï** | élite cac | lourd, `moraleImmune`, polyvalent |
| **Ninja** | élite furtif | `stealth`, anti-élite/anti-siège |
| Trébuchet à traction | siège | `blunt` anti-fortification |
| Moine guerrier | infanterie religieuse | soin de moral de zone |

### Bâtiments (12)

Citadelle Céleste (Ancrage) · Rizière · Caserne de levée · Académie d'ingénierie ·
Fonderie impériale (fer) · Hôtel des Monnaies (or) · **Poste de ravitaillement**
(supply) · Entrepôt (dropoff + supply) · Atelier de siège · Dojo-Temple (samouraï/ninja) ·
Tour de guet · Muraille (+ porte)

---

## 3. ROYAUME — « Le Royaume des Marches »

**Fantaisie** : hommes d'armes, mercenaires, levée de paysans, grands archers,
arbalétriers, piquiers lourds, chevaliers lourds. **Meilleures unités et bâtiments en
stats pures**, mais **mobilité faible** et **entretien coûteux**.

- **Ancrage** : *le Château-Ancre* — château de pierre **statique**, le bâtiment le plus
  résistant du jeu.
- **Nourriture** : fermes de blé (fiables, moyennes).
- **Signature** : mécanique **Entretien** (upkeep) — chaque unité militaire consomme de
  l'or (parfois nourriture) par minute ; trésor vide = armée qui faiblit puis déserte.
- **Faiblesses** : lentes, chères à entretenir, dépendantes de l'or raffiné.

### Unités (13)

| Unité | Rôle | Notes |
|---|---|---|
| Serf (paysan) | ouvrier | récolteur |
| Levée de paysans (fourches) | masse bon marché | très faible stats |
| Homme d'armes | infanterie médiane | solide, polyvalent |
| Grand archer (longbow) | tir | meilleur archer du jeu, cadence |
| Arbalétrier | tir anti-armure | `pierce`, recharge lente |
| Piquier lourd | anti-cavalerie | `brace`, annule les charges |
| Éclaireur à cheval | reco | cavalerie légère |
| Aumônier | soutien | rend du moral de zone |
| Ingénieur militaire | ouvrier avancé | répare/construit vite |
| **Chevalier lourd** | élite cavalerie | la meilleure cavalerie, upkeep élevé |
| **Mercenaire (compagnie franche)** | élite mercenaire | coût or uniquement, stats hautes |
| Mangonneau | siège | `blunt` lourd anti-fortification |
| Connétable (maréchal) | héros | aura moral + ordre |

### Bâtiments (12)

Château-Ancre (Ancrage) · Ferme · Manoir (pop) · Camp de bûcherons · Haut fourneau
(fer, meilleur ratio) · Hôtel des Monnaies royal (or) · Caserne · Champ de tir
(archers/arbalétriers) · Écurie (cavalerie) · Atelier de siège · Chapelle (aura moral) ·
Mur de pierre + Tour (+ porte)

---

## 4. PERLES DU DÉSERT — « Les Tribus des Perles »

**Fantaisie** : orient persan. Immortels, djinns, levée de tribus nomades agiles et
mystérieuses. **Mobilité et early game agressif**.

- **Ancrage** : *la Caravane-Mère* — tente-monde **mobile** portée par des chameaux.
- **Nourriture** : jardins d'oasis irrigués (près de l'eau, très productifs) + enclos à
  chèvres (trickle continu).
- **Signature** : **Immortels** (reviennent une fois à la mort), cavalerie d'archers
  nomades (hit & run), djinn volant (`fire`/`magic`, peur), chameaux de bât = dépôts
  mobiles.
- **Faiblesses** : unités coûtent cher à l'unité, bâtiments fragiles, dépendants de
  l'eau pour l'économie.

### Unités (13)

| Unité | Rôle | Notes |
|---|---|---|
| Nomade | ouvrier | récolteur rapide |
| Lancier du désert | infanterie de base | agile |
| Archer à pied | tir | correct |
| Cavalier nomade (horse archer) | cavalerie tir | hit & run, `cavalry`+`ranged` |
| Chamelier | anti-cavalerie mobile | les chevaux ennemies fuient (malus moral) |
| Chameau de bât | logistique | `packBeast` : dépôt mobile |
| Assassin des sables | furtif | `stealth`, anti-ouvriers |
| Prêtre du feu (mage) | soutien | buff `fire`, soin moral |
| Satrap (chef) | héros | aura mobilité + moral |
| **Immortel** | élite infanterie | **revient une fois à la mort** (15 s, 50 % pv) |
| **Djinn** | élite volante | `flying`, `fire`/`magic`, aura `fear` |
| Éléphant de guerre | bête de choc | `beast`, terreur, anti-bâtiment |
| Frondeur bédouin | tirailleur | pierres, harass |

### Bâtiments (12)

Caravane-Mère (Ancrage mobile) · Tente (pop, bon marché) · Jardin irrigué (oasis) ·
Enclos à chèvres · Campement (dropoff) · Fosse de fusion (fer) · Souk (or + commerce) ·
Camp d'entraînement (infanterie) · Écurie nomade (cavalerie) · Temple du feu
(djinn/mage) · Tour de guet légère · Palissade de dunes (+ porte)

---

## Matrice des matchups (intention de design)

| Attaquant \ Défenseur | Vikings | Empire | Royaume | Perles |
|---|---|---|---|---|
| **Vikings** | — | embuscades contre la logistique | raids sur l'or (upkeep) | course de mobilité |
| **Empire** | masse + supply contre guérilla | — | siège contre château (long) | contrôle du terrain |
| **Royaume** | chevaliers contre infanterie | piquiers/archers contre masse | — | tank contre hit & run |
| **Perles** | hit & run contre lenteur | early rush avant la tech | raid sur les fermes | — |
