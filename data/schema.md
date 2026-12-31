# SCHEMA — format des données de factions (`data/factions/*.json`)

Source de vérité des stats. Chargés et validés par `src/data.js` au démarrage
(et dans les tests Node). Tout champ manquant ou invalide = erreur de chargement.

## Fichier faction

```jsonc
{
  "id": "vikings",                    // identifiant unique (clé de sauvegarde)
  "name": "Les Jarls de la Grande Nef",
  "shortName": "Vikings",
  "color": "#3a6ea5",                 // couleur d'équipe (hex)
  "accent": "#c9a227",                // couleur secondaire (UI, étendards)
  "description": "…",
  "anchor": "great_nef",              // defId du bâtiment Ancrage de départ
  "bonuses": ["…"],                   // listes de textes (UI)
  "units": [ … ],                     // voir ci-dessous
  "buildings": [ … ]
}
```

## Unité (`units[]`)

```jsonc
{
  "id": "huskarl",                    // unique dans la faction
  "name": "Huskarl",
  "role": "elite_infantry",           // libre (UI)
  "desc": "…",
  "cost": { "food": 60, "wood": 0, "iron": 20, "gold": 10 },
  "upkeep": { "gold": 0.5, "food": 0 },   // par minute (0 si absent)
  "pop": 2,
  "buildTime": 18,                    // secondes
  "hp": 160, "armor": 8, "armorClass": "heavy",
  "damage": 22, "damageType": "slash",
  "range": 1.8, "attackRate": 1.1,    // attaques/seconde
  "precision": 70, "agility": 40,
  "moraleMax": 100, "moraleImmune": false,
  "speed": 3.2, "vision": 14, "radius": 0.45,
  "tags": ["elite"],                  // voir COMBAT_SYSTEM.md §1
  "requires": ["warrior_hall"],       // defIds de bâtiments requis (optionnel)
  "trainsAt": ["warrior_hall"],       // bâtiments qui la produisent
  "projectile": "arrow",              // si ranged : arrow|bolt|stone|fire|magic (optionnel)
  "splash": 0,                        // rayon de dégâts de zone (siège) (optionnel)
  "gather": { "rate": 0.8, "capacity": 10 },  // si worker (optionnel)
  "aura": { "type": "fear|morale|supply|healMorale", "radius": 8, "value": 3 }, // optionnel
  "respawn": { "delay": 15, "hpPct": 0.5 },   // immortels (optionnel)
  "mobileDropoff": true               // chameau de bât (optionnel)
}
```

## Bâtiment (`buildings[]`)

```jsonc
{
  "id": "great_nef",
  "name": "La Grande Nef",
  "desc": "…",
  "cost": { "food": 0, "wood": 400, "iron": 0, "gold": 0 },
  "buildTime": 30,
  "hp": 2500, "armor": 6, "armorClass": "fortification",
  "footprint": { "w": 5, "h": 7 },    // tuiles (1 tuile = 2 m)
  "vision": 18,
  "popCap": 10,
  "isAnchor": true,                   // condition de victoire
  "mobile": { "speed": 1.5, "packTime": 2 },  // base mobile (optionnel)
  "dropoff": ["food", "wood", "ironOre", "goldOre", "iron", "gold"], // optionnel
  "trains": ["thrall", "bondir"],     // defIds d'unités (optionnel)
  "refines": { "input": "ironOre", "output": "iron", "ratio": 2, "rate": 0.33 }, // output/s (optionnel)
  "aura": { "type": "morale|supply", "radius": 40, "value": 3 }, // optionnel
  "attack": { "range": 16, "damage": 12, "damageType": "pierce", "attackRate": 0.5 }, // tours (optionnel)
  "produces": { "resource": "food", "rate": 0.5 }, // trickle passif (troupeaux) (optionnel)
  "requires": ["lumber_camp"],        // prérequis de construction (optionnel)
  "nearWater": true,                  // doit être posé près de l'eau (pêche, oasis) (optionnel)
  "tags": ["dropsite"]
}
```

## Ressources (rappel)

`food`, `wood`, `ironOre`, `goldOre`, `iron`, `gold`. Seuls `iron` et `gold` (raffinés)
et `food`/`wood` sont dépensables dans les coûts. Les `*Ore` s'accumulent puis sont
convertis automatiquement par les bâtiments `refines`.

## Nœuds de ressources (générés par la carte, pas dans les JSON de faction)

`tree` (wood 100), `iron_vein` (ironOre 800), `gold_vein` (goldOre 500),
`berry` (food 150), `deer` (food 200, fuit), `fish` (food infini, en eau),
`stone` (wood? non — décor/rocher bloquant).
