# PERFORMANCE — mesures (cible : serveur de build, RTX 4070 Ti SUPER 16 Go, Ryzen 7 7800X3D, 32 Go)

Règle : toute mesure indique machine, résolution de rendu effective, graine, caméra,
chauffe (10 s) puis 3 passes de 60 s ; médiane et p95/p99 des temps de trame,
appels de dessin, triangles, textures, particules actives. Cible non mesurée = non validée.

## Baseline 2026-12-29
- Non mesurée dans cette session. Référence historique (STATE.md, 27/12) : ~83k triangles,
  ~60 fps sur RTX 4070 Ti (MVP, carte procédurale, effectif faible) — à re-mesurer
  proprement sur M1 avec la nouvelle scène.
- ⬜ Benchmark stress 120 combattants visible (DA-19) : à outiller
  (tools/cdp-scripts/bench.mjs) après la scène du gué.

## Budgets de conception (03-PRODUCTION.md + look.json)
- Triangles par modèle : fantassin 8000/2000/400 (LOD0/1/2) ; cavalier+monture 16000/4000/800.
- Particules : pool 400 (haut) / 280 (moyen) / 160 (bas) ; à saturation, éliminer d'abord
  feuilles, braises, fumées secondaires — jamais les signaux de combat.
- Ombres : shadowMap 2048/1536/1024 selon profil ; lumières dynamiques bornées aux impacts prioritaires.
- Simulation : tick stable 10 Hz, indépendamment du rendu.
