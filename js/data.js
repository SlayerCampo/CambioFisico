(function () {
  const DAYS_META = [
    { index: 1, short: 'Lun', full: 'Lunes' },
    { index: 2, short: 'Mar', full: 'Martes' },
    { index: 3, short: 'Mié', full: 'Miércoles' },
    { index: 4, short: 'Jue', full: 'Jueves' },
    { index: 5, short: 'Vie', full: 'Viernes' },
    { index: 6, short: 'Sáb', full: 'Sábado' },
    { index: 0, short: 'Dom', full: 'Domingo' }
  ];

  // Exact 3-week rotating PPL cycle (Mon=1 .. Fri=5)
  const PPL_ROTATION = {
    1: { 1: 'push', 2: 'pull', 3: 'legs', 4: 'push', 5: 'pull' },
    2: { 1: 'legs', 2: 'push', 3: 'pull', 4: 'legs', 5: 'push' },
    3: { 1: 'pull', 2: 'legs', 3: 'push', 4: 'pull', 5: 'legs' }
  };

  const GOLDEN_RULES = [
    {
      id: 'tempo',
      icon: 'activity',
      title: 'Tempo controlado',
      detail: '2–3 seg bajada controlada · subida explosiva con intención.'
    },
    {
      id: 'breath',
      icon: 'wind',
      title: 'Respiración inteligente',
      detail: 'Exhalar controlado en el esfuerzo, sin inflar el abdomen al límite.'
    },
    {
      id: 'timeblock',
      icon: 'clock',
      title: 'Bloqueo de tiempo (2h máx)',
      detail: '15 min calentamiento + 70 min pesas + 30 min cardio y extras.'
    }
  ];

  const WORKOUTS = {
    push: {
      id: 'push',
      code: 'DÍA A',
      shortLabel: 'Empuje',
      title: 'Empuje + Saco',
      muscles: 'Pecho · Hombro · Tríceps · Boxeo',
      accentClass: 'theme-push',
      badge: './assets/stickers/badge-push.png',
      sticker: './assets/stickers/couple-boxing.gif',
      banner: './assets/photos/banner-push.jpg',
      bannerSecondary: './assets/photos/banner-boxing.jpg',
      tagline: 'Fuerza explosiva en tren superior y precisión en el saco.',
      exercises: [
        {
          id: 'push-1',
          name: 'Floor Press con barra (sin rack)',
          sets: '4 × 6–10 reps',
          category: 'Compuesto',
          note: 'Acostado en el suelo, pausa 1 seg cuando el tríceps toca el piso y empuja explosivo.',
          video: {
            youtubeId: 'IDJ-wKQnYlU',
            title: 'Cómo hacer Floor Press con barra sin rack',
            channel: 'Ninolift',
            localFile: 'floor-press.mp4'
          }
        },
        {
          id: 'push-2',
          name: 'Press Militar de pie con barra',
          sets: '4 × 6–10 reps',
          category: 'Compuesto',
          note: 'Glúteos y abdomen firmes, no arquear espalda baja.',
          video: {
            youtubeId: 'xM2FGQuhZAY',
            title: 'Press Militar con Barra de Pie',
            channel: 'PowerExplosive',
            localFile: 'press-militar.mp4'
          }
        },
        {
          id: 'push-3',
          name: 'Flexiones declinadas (pies elevados) + Serrato',
          sets: '3 series al RIR 1 (casi al fallo)',
          category: 'Pecho superior',
          note: 'Pies en silla o cama para pecho superior. Al subir del todo, empuja un extra separando omóplatos para activar el serrato ("músculo del boxeador").'
        },
        {
          id: 'push-4',
          name: 'Elevaciones laterales con discos (2.5 lb o 5 lb)',
          sets: '4 × 12–15 reps',
          category: 'Anchura en V',
          note: 'Sube 30° hacia adelante sin encoger hombros para construir anchura en V.'
        },
        {
          id: 'push-5',
          name: 'Tríceps en Copa con disco (25 lb)',
          sets: '3 × 10–12 reps',
          category: 'Tríceps',
          note: 'Codos fijos arriba, estira al máximo atrás y sube controlando.'
        },
        {
          id: 'push-6',
          name: 'Extensión de tríceps en polea alta',
          sets: '2 × 12–15 reps',
          category: 'Tríceps',
          note: 'Codos pegados a las costillas, contracción máxima abajo.'
        },
        {
          id: 'push-7',
          name: 'Bloque Final – Saco de Boxeo',
          sets: '6 rounds × 3 min (1 min descanso)',
          category: 'Cardio & Boxeo',
          isFinisher: true,
          note: 'Alternar ritmo constante con combinaciones explosivas girando la cadera.',
          timerPreset: {
            label: 'Timer Saco (6 × 3m / 1m)',
            mode: 'rounds',
            workSec: 180,
            restSec: 60,
            rounds: 6
          }
        }
      ]
    },

    pull: {
      id: 'pull',
      code: 'DÍA B',
      shortLabel: 'Tirón',
      title: 'Tirón + Cuerda',
      muscles: 'Espalda · Trapecio · Bíceps · Antebrazo',
      accentClass: 'theme-pull',
      badge: './assets/stickers/badge-pull.png',
      sticker: './assets/stickers/couple-abs.gif',
      banner: './assets/photos/banner-pull.jpg',
      tagline: 'Espalda densa en V, agarre de acero y ritmo fluido en cuerda.',
      exercises: [
        {
          id: 'pull-1',
          name: 'Dominadas estrictas (Progresión)',
          sets: '5 × 4 reps (meta: 5×5, 5×6 → 10+)',
          category: 'Compuesto',
          note: 'Desde colgado completo, retracción escapular y pecho hacia la barra.',
          video: {
            youtubeId: 'ZZbQ8x9BW4U',
            title: 'Dominadas perfectas en 3 pasos',
            channel: 'Oswal Candela',
            localFile: 'dominadas-estrictas.mp4'
          }
        },
        {
          id: 'pull-2',
          name: 'Remo con barra',
          sets: '4 × 8–10 reps',
          category: 'Compuesto',
          note: 'Torso a 45°, jala la barra hacia el ombligo para atacar dorsal bajo.',
          video: {
            youtubeId: 'sr_U0jBE89A',
            title: 'Cómo hacer remos con barra en 5 pasos',
            channel: 'Jeremy Ethier en Español',
            localFile: 'remo-con-barra.mp4'
          }
        },
        {
          id: 'pull-3',
          name: 'Pull-over en polea alta (brazos rectos)',
          sets: '4 × 12–15 reps',
          category: 'Dorsales',
          note: 'Brazos casi estirados, jala hacia los muslos apretando dorsales.',
          video: {
            youtubeId: 'E7CiaycXvXU',
            title: 'Pullover en polea alta — técnica correcta',
            channel: 'Javi NewBody',
            localFile: 'pullover-polea.mp4'
          }
        },
        {
          id: 'pull-4',
          name: 'Face Pull en polea alta (o Pájaros con discos 2.5/5 lb)',
          sets: '3 × 15 reps',
          category: 'Hombro posterior',
          note: 'Jala hacia la frente abriendo codos para hombro posterior y salud del hombro.'
        },
        {
          id: 'pull-5',
          name: 'Encogimientos con barra (Trapecio)',
          sets: '3 × 12–15 reps',
          category: 'Trapecio',
          note: 'Sube hombros a las orejas, aguanta 2 seg arriba con control.'
        },
        {
          id: 'pull-6',
          name: 'Superserie de Brazo',
          sets: '3 series seguidas',
          category: 'Bíceps + Braquiorradial',
          note: 'Curl de bíceps con barra (10–12 reps) + Curl invertido con barra (12–15 reps) sin soltar la concentración.'
        },
        {
          id: 'pull-7',
          name: 'Antebrazos / Agarre (elige 2)',
          sets: '3 series',
          category: 'Agarre',
          note: 'Cuelgue pasivo en barra (meta 60s), agarre de pinza con discos, o curl de muñeca con barra (15–20 reps).',
          timerPreset: {
            label: 'Timer Cuelgue 60s',
            mode: 'countdown',
            workSec: 60,
            restSec: 0,
            rounds: 1
          }
        },
        {
          id: 'pull-8',
          name: 'Bloque Final – Cuerda + Pantorrillas',
          sets: '15–20 min + 4 × 15–20 reps',
          category: 'Cardio & Gemelos',
          isFinisher: true,
          note: 'Salto de cuerda 15–20 min (2 min salto / 1 min descanso) + Elevación de talones a una pierna en escalón con disco (4 × 15–20 reps).',
          timerPreset: {
            label: 'Timer Cuerda (6 × 2m / 1m)',
            mode: 'rounds',
            workSec: 120,
            restSec: 60,
            rounds: 6
          }
        }
      ]
    },

    legs: {
      id: 'legs',
      code: 'DÍA C',
      shortLabel: 'Pierna',
      title: 'Pierna + Abdomen',
      muscles: 'Cuádriceps · Femoral · Glúteo · Core',
      accentClass: 'theme-legs',
      badge: './assets/stickers/badge-legs.png',
      sticker: './assets/stickers/couple-hero.gif',
      banner: './assets/photos/banner-legs.jpg',
      tagline: 'Base sólida, piernas potentes y core blindado.',
      exercises: [
        {
          id: 'legs-1',
          name: 'Sentadilla (Alternar versión)',
          sets: '4 × 8–10 reps',
          category: 'Compuesto',
          note: 'Alternar entre Sentadilla en espalda (peso seguro para subir/bajar) y Sentadilla Zercher (barra en pliegue de codos con toalla para cargar peso máximo).',
          video: {
            youtubeId: 'q0gg8u2jwFQ',
            title: 'Explicación completa — Sentadilla Zercher',
            channel: 'Sergio Tejeda',
            localFile: 'sentadilla-zercher.mp4'
          }
        },
        {
          id: 'legs-2',
          name: 'Peso Muerto Rumano (RDL) con barra',
          sets: '4 × 8–10 reps',
          category: 'Cadena posterior',
          note: 'Empuja cadera atrás con barra pegada a las piernas hasta estirar femoral.',
          video: {
            youtubeId: '8qNrTuZ0rXM',
            title: 'Peso Muerto Rumano (RDL) correctamente',
            channel: 'ATHLEAN-X Español',
            localFile: 'peso-muerto-rumano.mp4'
          }
        },
        {
          id: 'legs-3',
          name: 'Sentadilla Búlgara con discos',
          sets: '3 × 10–12 reps por pierna',
          category: 'Unilateral',
          note: 'Empeine trasero en silla o cama, baja controlado manteniendo estabilidad.',
          video: {
            youtubeId: '-3d_wieNNHA',
            title: 'Cómo realizar la Sentadilla Búlgara desde 0',
            channel: 'Helys Fit',
            localFile: 'sentadilla-bulgara.mp4'
          }
        },
        {
          id: 'legs-4',
          name: 'Pantorrillas + Tibial Anterior',
          sets: '5 × 12–15 + 3 × 20 reps',
          category: 'Pierna baja',
          note: 'Elevación de talones a una pierna en escalón con disco 25 lb (5 × 12–15 reps, 2 seg arriba) + Elevación de puntas de pie contra pared para tibial anterior (3 × 20 reps).'
        },
        {
          id: 'legs-5',
          name: 'Bloque Final – Circuito Abdomen (3 vueltas)',
          sets: '3 vueltas · Opcional 15 min parque',
          category: 'Core & Cardio',
          isFinisher: true,
          note: '1) Elevación de rodillas/piernas colgado en barra: 10–15 reps lentas. 2) Plancha frontal contracción máxima: 45–60 seg. 3) Giros rusos con disco (5 lb): 20 reps totales. Opcional: 15 min caminata rápida o trote suave en el parque.',
          timerPreset: {
            label: 'Timer Plancha 60s',
            mode: 'countdown',
            workSec: 60,
            restSec: 0,
            rounds: 1
          }
        }
      ]
    }
  };

  const HABITS_CONFIG = {
    waterGoalMl: 3500,
    waterMaxMl: 4000,
    sleepItems: [
      { id: 'wake', label: 'Despertar a hora fija' },
      { id: 'sun', label: '15 min de luz solar al despertar' },
      { id: 'naps', label: 'Sin siestas largas' },
      { id: 'screens', label: 'Cero pantallas antes de dormir' }
    ],
    kegelItems: [
      { id: 'slow', label: '10 contracciones lentas (5s sostener / 5s relajar, respirando normal)' },
      { id: 'fast', label: '10 contracciones rápidas (1s sostener / 2s relajar, respirando normal)' }
    ],
    neckInfo: {
      weeklyGoal: 2,
      description: '3 × 15–25 flexión y extensión en borde de cama (primero sin peso, luego con disco de 2.5 lb).'
    }
  };

  const CELEBRATION_MESSAGES = [
    '¡Un día más cerca de diciembre en tu mejor versión!',
    'Disciplina, constancia y amor propio. Eileen está orgullosa de ti.',
    'Cada repetición cuenta. Juntos construyendo su mejor versión.',
    'Entreno completado. Hoy ganaste la batalla más importante: cumplirte.',
    'Más fuerte, más enfocado y un paso más cerca de la meta.'
  ];

  window.FitCouple = window.FitCouple || {};
  window.FitCouple.DATA = {
    DAYS_META,
    PPL_ROTATION,
    GOLDEN_RULES,
    WORKOUTS,
    HABITS_CONFIG,
    CELEBRATION_MESSAGES
  };
})();