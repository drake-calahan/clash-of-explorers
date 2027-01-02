# Clash of Explorers — Outremer

**[Jouer à Outremer](https://drake-calahan.github.io/clash-of-explorers/)** · Astra 01 · Stratégie en temps réel en 3D · Solo contre IA

Choisissez les Vikings, le Royaume, l’Empire ou les Perles du Désert. Détruisez l’Ancrage adverse ou tenez deux stèles du Gué des Trois Lunes pendant 240 secondes cumulées.

![Les Vikings sur la rive est du Gué des Trois Lunes face à l’Empire](docs/astra-gue.jpg)

## Votre première bataille

1. Choisissez **Fer de lance** pour commencer au contact. La Garde et le Soutien avancent au centre. La Percée ouvre le flanc sud depuis l’ouest ou le flanc nord depuis l’est.
2. Cliquez sur **Garde**, puis faites un clic droit sur **Nord**, **Gué** ou **Sud**. Un double clic sur un détachement centre la caméra sur ses soldats.
3. À 15 secondes, les stèles s’éveillent. Gardez au moins deux points de population de combattants éligibles dans le cercle pendant dix secondes sans opposition pour prendre une stèle neutre. Contestez une stèle ennemie pour la retirer du décompte adverse.
4. Dès 25 secondes, cliquez sur la stèle à renforcer, puis choisissez un détachement à droite. Les renforts partent de la base. Prévoyez six places libres.

En **Fondation**, commencez par récolter des ressources et constituer votre armée. Les stèles s’éveillent à huit minutes. En **escarmouche procédurale**, il n’y a pas de stèles. Protégez votre Ancrage.

## Commandes

| Action | Commande |
|---|---|
| Sélectionner une unité ou un groupe | Clic gauche ou rectangle |
| Déplacer, attaquer ou récolter | Clic droit |
| Avancer en combattant | A puis clic droit |
| Enchaîner les ordres | Maj pendant l’ordre |
| Rassembler la sélection de l’armée | F2 |
| Revenir à la base | Espace |
| Construire | B avec un ouvrier sélectionné |
| Suivre un combattant ou revenir à la vue tactique | C |
| Déplacer, tourner, zoomer | WASD, Q et E, molette |
| Mettre en pause et sauvegarder sur cet appareil | P |
| Couper ou rétablir le son | M |
| Consulter l’aide et les fiches des factions | F1 |

L’**Atelier des unités** présente les 53 unités et permet de comparer les animations, avancer image par image ou observer le moment du contact.

## Configuration et lancement local

Utilisez un navigateur de bureau avec WebGL et accélération graphique. Les réglages Élevés, Équilibrés et Légers se choisissent au menu. Les sauvegardes restent dans votre navigateur pour l’adresse utilisée.

Avec Node.js 18 ou plus récent, lancez `node server.js` puis ouvrez [le jeu local](http://127.0.0.1:47822/). Le jeu utilise des modules ES et Three.js r160 fourni dans ce dépôt. La simulation avance à dix pas par seconde.

- `npm test` vérifie la simulation, les poses, la sauvegarde, les deux rives, les ouvertures économiques et les aides.
- `npm run matrix -- beta-26` rejoue les seize rencontres entre factions.
- `npm run portable` crée le fichier autonome `../Outremer-Astra-01.html`.

## Crédits

Conception, code et direction artistique du projet **Clash of Explorers**, développé avec des agents Mistral Vibe. Modèles et animation des unités issus de « Codex V7 », intégrés et adaptés avec des agents Codex. Tous droits réservés sur les contenus du projet. Three.js r160 © 2010–2023 Three.js Authors, licence MIT.
