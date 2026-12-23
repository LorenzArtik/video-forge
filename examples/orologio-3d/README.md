# Levante 300 — orologio automatico 3D smontabile

Pagina WebGL (three.js, nessun build step) con un orologio subacqueo di fantasia, funzionante e smontabile: 55 componenti, vista esplosa, sezione, vassoio dei pezzi.

- `js/geo.js` kernel geometrico: contorni da campi di distanza 2D, estrusioni con smusso, ingranaggi in fase
- `js/escapement.js` scappamento ad ancora risolto per contatto (nessuna compenetrazione dente/paletta)
- `js/parts.js` componenti, schede descrittive, ordine di smontaggio
- `js/mats.js` materiali e finiture procedurali, luci di studio
- `js/main.js` cinematica, viste, interazione

Servono un server statico e la rete (three.js e i font arrivano da CDN):

```bash
npx serve examples/orologio-3d
```
