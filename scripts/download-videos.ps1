# Descarga opcional de clips ligeros (.mp4 <= 480p) con yt-dlp como respaldo local
# Uso: .\scripts\download-videos.ps1
# Requisitos: yt-dlp (winget install yt-dlp.yt-dlp) y opcionalmente ffmpeg

$ErrorActionPreference = "Stop"
$OutDir = Join-Path $PSScriptRoot "..\assets\videos"
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

$Videos = @(
  @{ Id = "IDJ-wKQnYlU"; File = "floor-press.mp4" },
  @{ Id = "xM2FGQuhZAY"; File = "press-militar.mp4" },
  @{ Id = "ZZbQ8x9BW4U"; File = "dominadas-estrictas.mp4" },
  @{ Id = "sr_U0jBE89A"; File = "remo-con-barra.mp4" },
  @{ Id = "E7CiaycXvXU"; File = "pullover-polea.mp4" },
  @{ Id = "q0gg8u2jwFQ"; File = "sentadilla-zercher.mp4" },
  @{ Id = "8qNrTuZ0rXM"; File = "peso-muerto-rumano.mp4" },
  @{ Id = "-3d_wieNNHA"; File = "sentadilla-bulgara.mp4" }
)

foreach ($v in $Videos) {
  $target = Join-Path $OutDir $v.File
  if (Test-Path $target) {
    Write-Host "[OMITIDO] Ya existe $($v.File)" -ForegroundColor DarkGray
    continue
  }
  Write-Host "[DESCARGANDO] $($v.File) ..." -ForegroundColor Magenta
  yt-dlp `
    -f "bv*[height<=480][ext=mp4]+ba[ext=m4a]/b[height<=480][ext=mp4]/b[ext=mp4]" `
    --merge-output-format mp4 `
    --no-playlist `
    -o $target `
    "https://www.youtube.com/watch?v=$($v.Id)"
}

Write-Host "Listo. Revisa el peso de assets/videos antes de hacer push a GitHub (limite 100 MB por archivo)." -ForegroundColor Green