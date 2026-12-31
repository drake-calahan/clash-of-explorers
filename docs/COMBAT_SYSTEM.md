# SYSTÈME DE COMBAT — spécification (MVP)

Chaque unité est simulée individuellement. Tous les calculs sont dans
`src/core/sim/combat.js` (pur, testable sous Node). Les valeurs par unité vivent
dans `data/factions/*.json`.

## 1. Profil de stats d'une unité

| Stat | Signification |
|---|---|
| `hp` | points de vie max |
| `armor` | réduction plate par coup (0–20) |
| `armorClass` | `light` \| `medium` \| `heavy` \| `fortification` \| `beast` \| `spirit` |
| `damage` | dégâts de base par attaque |
| `damageType` | `slash` \| `pierce` \| `blunt` \| `fire` \| `magic` |
| `range` | portée en mètres (mêlée ≈ 1,8) |
| `attackRate` | attaques par seconde |
| `precision` | 0–100, chance de toucher |
| `agility` | 0–100, esquive |
| `moraleMax` | moral max (0–100) |
| `speed` | m/s (modifié par pente, supply, moral) |
| `vision` | rayon de vision en mètres |
| `radius` | rayon de collision |
| `cost` | `{food, wood, iron, gold}` |
| `upkeep` | `{gold, food}` par minute (surtout Royaume) |
| `pop` | population consommée |
| `buildTime` | secondes de production |
| `tags` | `cavalry`, `ranged`, `siege`, `stealth`, `hero`, `worker`, `beast`, `flying`, `brace`, `fear`, `moraleImmune`, `detector`, `healer`… |

## 2. Chance de toucher

```
base = precision / (precision + agility)        // 60 vs 40 → 0,60
modificateurs :
  +0,10  cible en déroute ou ébranlée
  +0,10  attaquant en hauteur (> 2 m au-dessus)
  -0,15  cible dans une forêt (couvert), sauf si attaquant au corps à corps
  -0,05 par tranche de 5 m au-delà de la moitié de la portée (tirs lointains)
borné entre 0,05 et 0,95
```

## 3. Dégâts

```
brut = damage × multType(damageType, armorClass cible)
             × (1 + bonusAltitude + bonusDebordement + bonusCharge)
armure efficace = armor × (pierce → ×0,5 ; fire → ×0,5 ; magic → ×0)
final = max(1, brut - armureEfficace)
// Plancher anti-blocage : contre une fortification, final ≥ 20 % du brut
// (une armée sans siège grignote toujours un bâtiment, mais lentement ;
// le siège contondant reste la voie rapide).
```

Matrice `multType` (attaquant × classe de blindage) :

| damageType | light | medium | heavy | fortification | beast | spirit |
|---|---|---|---|---|---|---|
| slash | 1,25 | 1,0 | 0,75 | 0,8 | 1,0 | 0,5 |
| pierce | 1,0 | 1,0 | 1,25 | 0,75 | 0,75 | 0,25 |
| blunt | 0,75 | 1,0 | 1,25 | **1,5** | 1,25 | 0,5 |
| fire | 1,25 | 1,0 | 0,75 | 1,0 | 1,5 | 1,5 |
| magic | 1,0 | 1,0 | 1,0 | 0,5 | 1,0 | 1,25 |

- **Altitude** : +15 % dégâts et +10 % portée si l'attaquant est > 2 m au-dessus ;
  -15 % dégâts en attaquant en montée. Déplacement en montée : vitesse × 0,6.
- **Débordement (flanking)** : attaque de dos +25 % dégâts et -5 moral/s à la cible ;
  de flank +10 %.
- **Charge** (tags `cavalry`/`beast`) : après ≥ 5 m parcourus à pleine vitesse, la
  première attaque inflige ×2 dégâts. Les piquiers avec tag `brace`, immobiles,
  annulent la charge et renvoient 50 % des dégâts à l'assaillant.
- **Embuscade** (tag `stealth`, attaque depuis invisible ou depuis une forêt) :
  première attaque ×1,5 dégâts + forte perte de moral. Les unités `detector` (éclaireurs,
  volva) révèlent les furtifs dans leur vision.

## 4. Moral

- `morale` courante 0–100, max = `moraleMax`.
- Pertes : dégâts subis (-0,1 × dégâts), allié mort à ≤ 10 m (-8), débordé (-5/s),
  héros mort (-20 à toute l'armée), Ancrage attaqué (-10), aura de peur (`fear`) : -3/s
  à ≤ 8 m.
- Regen : +1/s hors combat depuis 5 s ; +3/s près d'un héros/étendard/Ancrage.
- Seuils : > 60 stable ; 30–60 **ébranlé** (-20 % dégâts, -10 précision) ;
  < 30 **chancelant** (-40 % dégâts) ; 0 → **déroute** : fuit vers l'Ancrage 8 s,
  incontrôlable, puis remonte à 30.
- `moraleImmune` : ne fuit jamais (plancher à 1). L'infanterie lourde de l'Empire et
  les berserkirs en benefit.
- Concrits de l'Empire : `moraleMax` bas (40) — nombreux mais fragiles de moral.

## 5. Mécaniques signatures de faction (combat/ logistique)

| Faction | Mécanique | Effet |
|---|---|---|
| Empire | **Ravitaillement** (`supply`) | Unité à > 40 m d'une source de supply (Ancrage, poste de ravitaillement, entrepôt) : -25 % vitesse, -20 % dégâts, pas de regen de moral. Les postes de ravitaillement étendent la zone. |
| Royaume | **Entretien** (`upkeep`) | Chaque unité militaire consomme or/nourriture par minute. Trésor vide → -30 % dégâts, moral en baisse ; 60 s à zéro → désertion progressive. |
| Perles | **Immortels** | Première mort d'un Immortel : il revient à l'Ancrage après 15 s avec 50 % pv (une fois par unité). |
| Vikings | **Embuscade & peur** | Bonus d'embuscade renforcés en forêt ; les berserkirs ont une aura `fear`. Pas de cavalerie, pas de siège lourd. |

## 6. Bâtiments

`hp`, `armor` (classe `fortification`), empreinte en tuiles, `vision`, `cost`,
`buildTime`, fonctions : `dropoff` (types de ressources acceptés), `trains` (ids
d'unités), `refines` ({input, output, rate}), `aura` (moral/supply), `attack`
(tours : portée/dégâts), `popCap`, `requires` (bâtiments prérequis), `mobile`
(Ancrages vikings/perles : empaquetage 2 s, déplacement 1,5 m/s, dépaquetage 2 s,
production impossible pendant le transport).

## 7. Projectiles

Les unités `ranged` tirent des projectiles visualisés (flèche, bolt, pierre, flamme)
avec arc balistique ; l'impact applique les dégâts au moment de l'arrivée (délai =
distance / vitesseProjectile). Les dégâts de zone (siège, djinn) touchent toutes les
unités dans un rayon.
