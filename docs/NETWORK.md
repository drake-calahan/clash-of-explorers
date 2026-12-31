# NETWORK — option multijoueur LAN (architecture, hors MVP)

## Principe retenu : host-authoritative

- `server.js` (Node) fait tourner le **core de simulation headless** (les modules de
  `src/core/` sont purs, donc importables sous Node) à 10 Hz.
- Les navigateurs sont des **clients minces** : ils envoient des **commandes**
  (mêmes objets que `src/core/commands.js`) et reçoivent des **snapshots** d'état
  (JSON) à ~5–10 Hz, qu'ils interpolent pour le rendu.
- Transport : WebSocket. Zéro dépendance visée → implémentation RFC 6455 minimale
  côté serveur (~150 lignes) ; repli possible sur le paquet npm `ws` si besoin.
- LAN : lancer avec `HOST=0.0.0.0 node server.js` (ou `npm run lan`), les joueurs
  ouvrent `http://<ip-du-serveur>:47822`.

## Pourquoi pas de lockstep déterministe (pour l'instant)

Le core est déterministe (RNG seedé), donc le lockstep est possible à terme, mais il
exige une synchronisation d'horloge et une gestion des désynchronisations robuste.
Le host-authoritative est plus simple à fiabiliser pour un MVP LAN : un seul endroit
exécute la simulation, les clients ne font qu'afficher.

## État

- [ ] Non implémenté (hors MVP). Le core est déjà conçu pour : commandes validées
  côté simulation, état sérialisable en JSON, RNG seedé.
- [ ] À faire quand le solo est validé : serveur WS minimal, boucle de sim headless
  dans `server.js`, client `src/net/client.js`, lobby simple (choix faction), test à
  deux navigateurs sur la même machine.
