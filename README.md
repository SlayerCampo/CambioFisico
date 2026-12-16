# Alejandro & Eileen · Entrenamiento en Pareja

Aplicación web estática **Mobile-First** con estética *Romantic Gym* diseñada para entrenar en casa, con persistencia en `localStorage` y lista para desplegarse directamente en **GitHub Pages** sin pasos de compilación.

## Características principales

- **Dos perfiles dedicados:**
  - **Alejandro:** Rutina completa con ciclo **PPL Rotativo de 3 Semanas**, detección automática del día actual (Lunes–Viernes + tarjeta especial de descanso en Sábado/Domingo), selector manual, barra de progreso en tiempo real, registro opcional de pesos/notas por ejercicio, cronómetro de descansos y rounds (Saco 6×3m/1m, Cuerda 6×2m/1m, Plancha 60s), racha de días entrenados, historial semanal y animación de celebración al finalizar el día.
  - **Eileen:** Pantalla *"Próximamente · En construcción con amor"* con stickers personalizados y botón interactivo para mandar ánimo a Alejandro en tiempo real.
- **Videos técnicos con respaldo local:** Modal limpio con YouTube Embed (`youtube-nocookie.com`) y pestaña de respaldo **MP4 Local (`yt-dlp`)** que reproduce `./assets/videos/<ejercicio>.mp4`.
- **Tracker de hábitos diarios:** Hidratación (meta 3.5–4 L con recordatorio de electrolitos), sueño y ciclo circadiano (8–9 h), ejercicios de Kegel (5 min diarios) y trabajo opcional de cuello (2 veces/semana).
- **100% estática y sin dependencias externas pesadas:** Funciona en GitHub Pages, servidor local o abriendo `index.html` directamente.

## Despliegue en GitHub Pages

1. Sube esta carpeta a un repositorio en GitHub (por ejemplo `CambioFisico`).
2. Entra a **Settings → Pages**.
3. En **Build and deployment → Source**, elige **Deploy from a branch**, selecciona `main` y la carpeta `/ (root)`.
4. Guarda y en menos de 1 minuto tu app estará activa en `https://<tu-usuario>.github.io/<tu-repo>/`.
5. En tu celular (iOS Safari o Android Chrome), elige **"Agregar a pantalla de inicio"** para usarla como app instalada.

## Respaldo opcional de videos locales con `yt-dlp`

Si algún video de YouTube no carga por restricciones del navegador o quieres usarlos sin internet, puedes descargar versiones ligeras (`<= 480p`) dentro de `assets/videos/`:

**Windows (PowerShell):**
```powershell
.\scripts\download-videos.ps1
```

**macOS / Linux:**
```bash
chmod +x ./scripts/download-videos.sh
./scripts/download-videos.sh
```

> **Consejo para GitHub:** Mantén cada `.mp4` por debajo de 15–20 MB (y siempre por debajo del límite de 100 MB de GitHub) o añade `assets/videos/*.mp4` a `.gitignore` si solo los usarás en modo local.