#!/usr/bin/env bash
set -euo pipefail

OUT_DIR="$(cd "$(dirname "$0")/.." && pwd)/assets/videos"
mkdir -p "$OUT_DIR"

declare -A VIDEOS=(
  ["floor-press.mp4"]="IDJ-wKQnYlU"
  ["press-militar.mp4"]="xM2FGQuhZAY"
  ["dominadas-estrictas.mp4"]="ZZbQ8x9BW4U"
  ["remo-con-barra.mp4"]="sr_U0jBE89A"
  ["pullover-polea.mp4"]="E7CiaycXvXU"
  ["sentadilla-zercher.mp4"]="q0gg8u2jwFQ"
  ["peso-muerto-rumano.mp4"]="8qNrTuZ0rXM"
  ["sentadilla-bulgara.mp4"]="-3d_wieNNHA"
  ["hip-thrust-cama.mp4"]="fECm0V7ePFk"
  ["flexiones-inclinadas.mp4"]="uCTbmCjiF7Y"
  ["dead-bug.mp4"]="BLuJ1J8A6mM"
  ["bird-dog.mp4"]="xNictseidIE"
  ["sentadilla-sumo.mp4"]="PFh39yoRSes"
  ["wall-sit.mp4"]="LOOHr7p-_XQ"
)

for FILE in "${!VIDEOS[@]}"; do
  TARGET="$OUT_DIR/$FILE"
  if [[ -f "$TARGET" ]]; then
    echo "[OMITIDO] Ya existe $FILE"
    continue
  fi
  echo "[DESCARGANDO] $FILE..."
  yt-dlp --js-runtimes node -f "18/b[height<=480][ext=mp4]/b[ext=mp4]/b" --no-playlist -o "$TARGET" "https://www.youtube.com/watch?v=${VIDEOS[$FILE]}"
done
echo "Listo."