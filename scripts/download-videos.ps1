# Descarga todos los clips ligeros (.mp4 360p/480p con audio incluido) usando yt-dlp
# Uso: .\scripts\download-videos.ps1

$ErrorActionPreference = "Stop"
$OutDir = Join-Path $PSScriptRoot "..\assets\videos"
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null

$Videos = @(
  # Alejandro
  @{ Id = "IDJ-wKQnYlU"; File = "floor-press.mp4" },
  @{ Id = "xM2FGQuhZAY"; File = "press-militar.mp4" },
  @{ Id = "ZZbQ8x9BW4U"; File = "dominadas-estrictas.mp4" },
  @{ Id = "sr_U0jBE89A"; File = "remo-con-barra.mp4" },
  @{ Id = "E7CiaycXvXU"; File = "pullover-polea.mp4" },
  @{ Id = "q0gg8u2jwFQ"; File = "sentadilla-zercher.mp4" },
  @{ Id = "8qNrTuZ0rXM"; File = "peso-muerto-rumano.mp4" },
  @{ Id = "-3d_wieNNHA"; File = "sentadilla-bulgara.mp4" },
  # Eileen (peso-muerto-rumano.mp4 se comparte)
  @{ Id = "fECm0V7ePFk"; File = "hip-thrust-cama.mp4" },
  @{ Id = "uCTbmCjiF7Y"; File = "flexiones-inclinadas.mp4" },
  @{ Id = "BLuJ1J8A6mM"; File = "dead-bug.mp4" },
  @{ Id = "xNictseidIE"; File = "bird-dog.mp4" },
  @{ Id = "PFh39yoRSes"; File = "sentadilla-sumo.mp4" },
  @{ Id = "LOOHr7p-_XQ"; File = "wall-sit.mp4" }
)

foreach ($v in $Videos) {
  $target = Join-Path $OutDir $v.File
  if (Test-Path $target) {
    Write-Host "[OMITIDO] Ya existe $($v.File)" -ForegroundColor DarkGray
    continue
  }
  Write-Host "[DESCARGANDO] $($v.File) ..." -ForegroundColor Magenta
  yt-dlp `
    --js-runtimes node `
    -f "18/b[height<=480][ext=mp4]/b[ext=mp4]/b" `
    --no-playlist `
    -o $target `
    "https://www.youtube.com/watch?v=$($v.Id)"
}
Write-Host "Listo." -ForegroundColor Green