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
)

for FILE in "${!VIDEOS[@]}"; do
  TARGET="$OUT_DIR/$FILE"
  if [[ -f "$TARGET" ]]; then
    echo "[OMITIDO] Ya existe $FILE"
    continue
  fi
  echo "[DESCARGANDO] $FILE..."
  yt-dlp \
    -f "bv*[height<=480][ext=mp4]+ba[ext=m4a]/b[height<=480][ext=mp4]/b[ext=mp4]" \
    --merge-output-format mp4 \
    --no-playlist \
    -o "$TARGET" \
    "https://www.youtube.com/watch?v=${VIDEOS[$FILE]}"
done

echo "Listo. Verifica que cada archivo en assets/videos sea ligero antes de subirlo a GitHub."