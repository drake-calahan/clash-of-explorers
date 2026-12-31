# DIRECTION ARTISTIQUE — Clash of Explorers

Date : 2026-12-27 · Session « focus rendu visuel » · Référence : planche
héraldique fournie par Thomas (4 factions, unités elites + ancres, chips de
couleurs). Ce document fixe les tokens et les recettes ; le code s'y réfère.

## 1. Intention

« Heure dorée héroïque » : une lumière chaude de fin d'après-midi, des ombres
douces et longues, des couleurs héraldiques saturées qui se détachent sur un
terrain neutre chaud. L'interface est un grimoire de campagne : parchemin
sombre, or, serif de titre. Chaque faction doit être reconnaissable **en un
coup d'œil** par sa couleur de champ + son accent + sa silhouette.

## 2. Palettes de faction (tokens)

| Faction | Champ (`color`) | Accent | Métal | Bois | Lecture |
|---|---|---|---|---|---|
| Jarls de la Grande Nef | `#3a6ea5` bleu nuit | `#c9a227` or | `#9aa0a8` acier | `#6b4f2e` | voiles rayées, boucliers ronds, haches |
| Empire Céleste | `#b03a2e` rouge laque | `#e6c35c` or impérial | `#b08a3a` bronze | `#7a3b2e` | lamelles, pagodes, bannières rouges |
| Royaume des Marches | `#2e6b34` vert forêt | `#d8d8d8` argent | `#c0c0c8` acier poli | `#6a5a3a` | caparaçons, donjons, bannières vertes |
| Tribus des Perles | `#c98a2b` orange safran | `#7b3fa0` pourpre | `#d8b04a` or | `#8a6a3a` | robes, turbans, dais pourpre et or |

Règle d'or : **le champ porte l'identité** (tabard, voile, bannière, dais),
**l'accent signe le prestige** (élites, héros, ornements d'ancre). Jamais de
vert saturé « gamey » hors palette (l'ancien anneau de sélection `#4aff6a`
est proscrit).

## 3. Lumière & atmosphère (recette scene.js)

- Soleil clé chaud `0xffe8c0`, intensité ~3.0, angle bas (ombres longues).
- Hémisphère ciel `0xd8e0ea` / sol `0x6a5a40`, intensité ~1.1 (rebond chaud).
- Fill chaud `0xffd9a0` ~0.45 en contre-jour.
- Ciel : zénith bleu profond `0x3a5a8a`, horizon crème chaud `0xe8dcc0` ;
  fog de scène assorti à l'horizon.
- Tone mapping ACES, exposition ~1.25. Eau : bleu-vert profond, reflets doux.
- Ombres PCF soft 2048, biais existants conservés.

## 4. Langage d'effets (effects.js)

- **Étincelles** (coup, perforation) : sprites ronds doux (texture radiale
  canvas), blending **additif**, courte vie, gravité forte.
- **Magie / feu / djinn** : additif, teintes cyan/violet/orange, montée lente.
- **Poussière** (pas, chantier, impact contondant) : blending normal, gris-chaud,
  grossit en vieillissant, opacité qui fond.
- **Mort** : bouffée de poussière + éclats sombres.
- Plus de particules carrées à arêtes dures.
- Traînées de projectiles : petit sprite additif qui suit le projectile.

## 5. Système UI (menu = vitrine, HUD = cockpit)

- Panneaux « parchemin sombre » `rgba(24,19,14,0.92)`, bord `#4a3c28`,
  or `#c9a227` / `#e6c35c`, texte `#e8dcc0` / secondaire `#b8a888`.
- Titres : Georgia serif, capitales, letter-spacing large, or. Corps : Segoe UI.
- Chips de faction : deux carrés côte à côte (champ + accent), comme la planche
  de référence.
- Emblèmes : SVG inline (écu + sigle simple par faction), zéro image externe.
- HUD cockpit : motion quasi nulle ; états focus visibles ; contraste ≥ 4.5:1
  sur les textes de contrôle ; aucun sens porté par la couleur seule.

## 6. Menu — deux directions composées (procédure ux-taste)

**A. « Héraldique » (recommandée).** Grille de 4 panneaux façon planche de
référence : emblème écu + chips + nom de faction + rôle en une ligne + 3 faits
(2 forces, 1 faiblesse). Titre serif or centré au-dessus, lore en une phrase,
sélecteurs (adversaire, graine, taille) et bouton d'action sous la grille.
Fond parchemin sombre avec vignette radiale discrète. Lecture : titre →
panneaux (gauche→droite) → action. Mobile : une colonne, panneaux empilés.
Compromis : moins « immersif » qu'un fond 3D, mais contraste garanti et coût
nul.

**B. « Cinématique ».** Le moteur 3D tourne en fond plein écran (vue lentique
sur une base), titre par-dessus, panneau de choix compact à droite. Plus
immersif, mais : contraste texte/fond 3D difficile à garantir (plancher
ui-ux), renderer actif pendant le menu (coût), et la lisibilité des 4 factions
en pâtit.

**Choix : A.** Fidèle à la planche de référence, lisible, performant, et le
plancher d'accessibilité reste tenable. B reste une évolution possible quand
le menu aura un mode « attract » dédié.

**Budget motion (A)** : entrée du titre en fondu ≤ 1,1 s une fois au
chargement ; survol des cartes (lift 2 px + bord or) ; survol/appui des
boutons. Rien d'autre ne bouge. `prefers-reduced-motion` : états finaux
immédiats, aucun fondu.

## 7. Identité 3D par faction (meshFactory)

- **Unités** : tabard au champ de faction plus large, bouclier dont la face
  porte le champ + boss à l'accent, panache à l'accent pour les élites,
  cape à l'accent pour les héros (déjà partiellement en place — renforcer la
  lisibilité à zoom STR : silhouettes elites ~15 % plus grandes).
- **Ancres** (façon planche) :
  - Grande Nef : voile au champ avec bordures et emblème discoïdal à l'accent,
    rangée de boucliers alternés champ/accent (existant), tête de dragon.
  - Citadelle Céleste : anneau armillaire doré (torus) autour de l'orbe,
    bannières rouges aux tours.
  - Château-Ancre : bannières vertes sur les 4 tours (existant 1 bannière → 4).
  - Caravane-Mère : dais rayé pourpre/or (couronne de cônes alternés).
- **Bâtiments de production** : mât de bannière au champ de faction (la fonction
  `addBanner` existe, l'étendre).
- **Anneau de sélection** : couleur du champ de faction (plus `#4aff6a`),
  opacité 0.85.

## 8. Vérification (session 2026-12-27)

Vérifié à l'écran (captures `shots/art2-*`, `art3-*`) : menu héraldique (emblèmes,
chips, focus clavier, 320 px sans débordement), 4 ancres avec ornements de faction,
atmosphère chaude (lumière, ombres longues, eau plus claire), baies rouges,
brouillard rafraîchi + ressources masquées, particules douces additives visibles
en combat (`art2-fx-final.png`), portrait de sélection à emblème.
Batterie complète verte après changements : Node 39/39, qol 25/25, playtest 20/20,
fog 5/5, fullgame victoire+défaite, smoke 0 erreur console.
Non vérifié : rendu à 200 % de zoom navigateur (le jeu vise le desktop 1600×900) ;
perceptibilité des traînées de projectiles en plein vol (implémentées, non isolées
en capture).
