# ART DIRECTION — Production V2 (pointer + tokens)

Document de référence complet : `docs/ART_DIRECTION.md` (V1, passe du 27/12) +
paquet production-v2 `05-DIRECTION-VISUELLE.md` (arbitrages V2 qui priment) +
`direction/look.json` (tokens chiffrés) + `Clash-of-Explorers-Prompt-DA.md` (prompt intégral).

## Signature
HEROIC HARD FANTASY — CINEMATIC REALISM, interprété en temps réel procédural (TD-004).
Références d'ambition : Dawn of War IV (intensité), Age of Empires IV (lisibilité des
civilisations), Total War (masse), Company of Heroes (impacts et conséquences).
Tout contenu est original.

## Tokens (look.json, sRGB hex, lighting linéaire, ACES)
- Caméra tactique : pitch 55° depuis l'horizontale ; fantassin 32–48 px à 1080p ;
  pas de DOF ni motion blur en jeu (réservés aux vues de prestige).
- Lumière : exposition 1,25 ; clé #ffe8c0 intensité 3 (soleil rasant) ; hémisphère
  #d8e0ea / #6a5a40 intensité 1,1 ; rim #ffd9a0 0,45 ; eau #235866 ; brume #e8dcc0.
- Rugosités : silver 0,24–0,46 ; brass 0,30–0,55 ; wool 0,80–0,97 ; lacquer 0,25–0,44 ;
  rock 0,74–0,97 ; wetStone 0,28–0,50. Métal metallic 1, diélectrique 0.
- Factions : Jarls #3a6ea5/#c9a227 · Empire #b03a2e/#e6c35c · Marches #2e6b34/#d8d8d8 ·
  Perles #c98a2b/#7b3fa0. En miroir : même matières, propriétaire distingué par bordure,
  pavillon à motif et forme d'anneau.
- UI : encre #18130e, ivoire #e8dcc0, laiton #e6c35c, secondaire #b8a888 ; barre haute
  44–52 px ; bandeau bas 100–132 px hors minimap ; transitions 90–160 ms ; contraste
  texte ≥ 4,5:1 ; reduced-motion (shake off, transitions off) ; pas d'emoji en icône.
- Effets : pool 400 particules ; explosion majeure : flash 0–70 ms, flammes 50–300 ms,
  débris 50–900 ms, poussière 150–900 ms, fumée 0,4–3 s (additif réservé à l'émission,
  la fumée absorbe la lumière) ; réponses de surface : metal→étincelles tangentes,
  wood→éclisses dans le fil, water→couronne+onde, earth→poussière basse.
- Profils : low (shadow 1024, 0 flash local, foliage 0,35, 160 particules) /
  medium (1536, 1, 0,65, 280) / high (2048, 2, 1,0, 400).
- Signaux protégés à tous les niveaux de qualité : orders, selection, brace, charge,
  morale, aoe, fog, steles.

## Règles de lecture (contrat)
3 secondes, son coupé, zoom normal : identifier camp sélectionné, mouvement dominant,
menace, issue du contact. 20 secondes : comprendre pourquoi la première charge a échoué.
Toute réussite obtenue uniquement en gros plan reste une étude.
