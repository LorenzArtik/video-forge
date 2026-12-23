#!/usr/bin/env bash
# Genera la voce Puck per lo short e crea il video finale. Uso: bash aggiungi-voce.sh
set -euo pipefail
cd "$(dirname "$0")"; VF="../../bin/vforge.js"; OUT="output/short-orologio-con-voce.mp4"
SCENE="gancio titolo molla treno scappamento spirale numeri precisione pezzi mani desiderio finale"

command -v node >/dev/null || { echo "Manca Node.js: installalo da https://nodejs.org"; exit 1; }
command -v ffmpeg >/dev/null || { echo "Manca ffmpeg. Su Mac: brew install ffmpeg"; exit 1; }
[ "$(node -p 'parseInt(process.versions.node)')" -ge 18 ] || { echo "Serve Node.js 18 o piu recente (ora: $(node -v))"; exit 1; }
[ -d ../../node_modules/puppeteer ] && [ -d ../../node_modules/three ] || { echo "Installo le dipendenze..."; (cd ../.. && npm install --no-audit --no-fund); }

mancanti=""; for s in $SCENE; do [ -s "audio/$s.wav" ] || mancanti="$mancanti $s"; done
if [ -n "$mancanti" ]; then
  if ! grep -qs '^GEMINI_API_KEY=.' .env && [ -z "${GEMINI_API_KEY:-}" ]; then
    read -r -s -p "Chiave API Gemini (non viene mostrata): " k; echo
    [ -n "$k" ] || { echo "Nessuna chiave inserita."; exit 1; }
    (umask 077; printf 'GEMINI_API_KEY=%s\n' "$k" > .env)
  fi
  echo "Voce da generare:$mancanti"
  node "$VF" tts . --only "$(echo $mancanti | tr ' ' ',')"
else
  echo "Voce gia presente in audio/: la uso cosi com'e."
fi
for s in $SCENE; do [ -s "audio/$s.wav" ] || { echo "Manca ancora audio/$s.wav: mi fermo prima del render."; exit 1; }; done
mkdir -p output; node "$VF" render . --output "$OUT" "$@"
echo; echo "Fatto: $(pwd)/$OUT"
