# Aggiungere l'audio allo short

Il video è già completo di musica, effetti e sottotitoli: manca solo la voce. Aggiungendola, tutto il resto si riadatta da solo.

## Cosa serve

- **Node.js 18 o più recente** (controlla con `node -v`)
- **ffmpeg** (su Mac: `brew install ffmpeg`)
- **Una chiave API Gemini valida**, da https://aistudio.google.com/apikey

## Strada rapida: un comando

Apri il Terminale **dentro la cartella `video-forge`** (su Mac: scrivi `cd `, trascina la cartella nella finestra, premi Invio), poi:

```bash
bash examples/short-orologio/aggiungi-voce.sh
```

Lo script controlla che ci sia tutto, chiede la chiave se manca (la salva solo in `examples/short-orologio/.env`), genera la voce **Puck** e crea il video:

`examples/short-orologio/output/short-orologio-con-voce.mp4`

## Con Claude Code

Apri Claude Code nella cartella `video-forge` e incolla:

> Leggi examples/short-orologio/AGGIUNGERE-AUDIO.md e COPIONE.md. Genera la voce Puck per lo short, controlla la durata di ogni WAV, fai il render e dimmi se qualche scena risulta troppo lenta o se il totale supera i 3 minuti.

## A mano, passo per passo

1. Installa le dipendenze (dalla cartella `video-forge`):

```bash
npm install
```

2. Entra nel progetto e salva la chiave:

```bash
cd examples/short-orologio
```

```bash
echo "GEMINI_API_KEY=la-tua-chiave" > .env
```

3. Genera la voce, un WAV per scena nella cartella `audio/`:

```bash
node ../../bin/vforge.js tts
```

4. Guarda e ascolta il montaggio nel browser (apri l'indirizzo che appare, http://localhost:3333):

```bash
node ../../bin/vforge.js preview
```

5. Crea il video finale:

```bash
node ../../bin/vforge.js render --output output/short-orologio-con-voce.mp4
```

## Usare la tua voce, o un altro programma

Metti in `audio/` un file WAV a **16 bit** per scena, con questi nomi esatti, poi ripeti i passi 4 e 5:

`gancio.wav` `titolo.wav` `molla.wav` `treno.wav` `scappamento.wav` `spirale.wav` `numeri.wav` `precisione.wav` `pezzi.wav` `mani.wav` `desiderio.wav` `finale.wav`

Il testo di ogni scena è in `COPIONE.md`. Se hai MP3 o M4A, convertili così:

```bash
ffmpeg -i gancio.mp3 -ac 1 -ar 24000 -c:a pcm_s16le audio/gancio.wav
```

Leggi il testo com'è scritto: le animazioni sono agganciate alle singole parole.

## Regolazioni (in `project.vforge.json`)

| Voglio… | Cambio |
|---|---|
| voce più alta o più bassa | `audio.voiceVolume` (aggiungilo, es. `1.2`) |
| musica più alta sotto la voce | `audio.backgroundMusic.volume` (ora `0.16`) |
| effetti più alti | `audio.effectsVolume` (ora `0.45`) |
| un tono diverso | `audio.tts.style`, poi rigenera la voce |
| rifare una sola scena | cancella il suo WAV e rilancia `bash aggiungi-voce.sh` |

## Se qualcosa non va

- **`API key not valid`**: la chiave è sbagliata o revocata. Creane una nuova e correggi `.env`.
- **`404` o `model not found`**: Google ha cambiato nome al modello vocale. Aggiungi `"model": "nome-nuovo"` dentro `audio.tts`.
- **Il video supera i 3 minuti** (limite degli Shorts): la voce è lenta. In `audio.tts.style` chiedi un ritmo più rapido e rigenera.
- **`Parola assente nella scena…`**: hai tolto dal copione una parola a cui è legata un'animazione. Rimettila, oppure cambia la parola indicata in `film/scenes.mjs` e `film/timeline.mjs`.
- **Render lento**: aggiungi `--gl-scale 0.75`.
