# Short "Perché un orologio di lusso costa tanto"

Short verticale 1080×1920, 2 minuti e mezzo, per *Scienza senza i*. Orologio 3D originale (lo stesso di `../orologio-3d`), grafica, sottotitoli ed effetti sonori generati da codice.

## Aggiungere la voce

Dalla radice di Video Forge, dopo `npm install`:

```bash
echo "GEMINI_API_KEY=la-tua-chiave" > examples/short-orologio/.env
```

```bash
cd examples/short-orologio && node ../../bin/vforge.js tts
```

```bash
node ../../bin/vforge.js render
```

`tts` crea un WAV per scena in `audio/` con la voce Puck. Al render successivo tutto si adatta da solo: durata delle scene, animazioni, sottotitoli ed effetti seguono le pause reali della voce, e la musica si abbassa sotto il parlato.

Anche con una voce registrata a mano funziona: basta mettere in `audio/` un WAV a 16 bit per scena, con il nome della scena (`gancio.wav`, `titolo.wav`, …).

## Comandi utili

Anteprima nel browser, senza render:

```bash
node ../../bin/vforge.js preview
```

Un solo pezzo (secondi), per provare una modifica:

```bash
node ../../bin/vforge.js render --from 48 --to 56 --output prova.mp4
```

Fotogrammi singoli:

```bash
node ../../bin/vforge.js render --stills gancio@1.5,scappamento@9.6
```

Opzioni: `--workers N` (browser in parallelo, 3 di base), `--gl-scale 0.75` (3D più leggero senza GPU), `--draft`, `--no-subtitles`.

## Dove mettere le mani

| File | Contenuto |
|---|---|
| `project.vforge.json` | copione, voce, volumi, stile dei sottotitoli |
| `COPIONE.md` | testo pulito con tempi, note di scena e fonti |
| `scenes/*.html` | testi a schermo di ogni scena |
| `film/scenes.mjs` | regia: camera, animazioni, grafica |
| `film/timeline.mjs` | eventi sonori e rallentatore dello scappamento |
| `film/sfx.mjs` | sintesi degli effetti sonori |
| `film/rig.mjs` | orologio 3D pilotato dal tempo |

Le animazioni si agganciano alle parole con `c('parola')`. Se togli dal copione una parola usata così, il render si ferma e dice quale manca.
