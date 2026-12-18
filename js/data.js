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

  const EILEEN_GUIDE = [
    {
      id: 'ei-block',
      icon: 'clock',
      title: 'Bloque diario (~75 a 95 min sin prisas)',
      detail: '10–15 min calentamiento articular + 45–50 min fuerza/isométricos + 15–20 min HIIT bajo impacto + 10 min estiramientos.'
    },
    {
      id: 'ei-rest',
      icon: 'timer',
      title: 'Descanso entre cambios de ejercicio',
      detail: '2 a 3 minutos para tomar agua, acomodar silla o mochila y recuperar bien el aire.'
    },
    {
      id: 'ei-tempo',
      icon: 'activity',
      title: 'Velocidad (Tempo) en casa',
      detail: 'Bajar controlado en 2–3 segundos y subir firme. Usa mochila con libros/botellas, botellones, silla, pared y cama o sillón.'
    },
    {
      id: 'ei-prog',
      icon: 'sparkles',
      title: 'Progresión paso a paso',
      detail: 'Cuando un ejercicio se sienta fácil, agrega un libro o botella extra a la mochila.'
    }
  ];

  const EILEEN_HIIT_TUE_EXERCISES = [
    'Sentadilla sin salto + paso lateral rápido',
    'Escaladores lentos con manos en silla/cama',
    'Golpes al aire rápidos (jab-cross)',
    'Marcha rápida subiendo bien las rodillas sin saltar'
  ];

  const EILEEN_HIIT_WED_EXERCISES = [
    'Step Jacks (abriendo un pie a cada lado sin saltar, brazos arriba)',
    'Sentadilla rápida a silla + subir en puntas de pies',
    'Escaladores en silla/cama a ritmo constante',
    'Patada trasera de glúteo de pie alternando piernas',
    'Boxeo al aire rápido (rectos y ganchos)'
  ];

  // Fixed Monday-Friday schedule for Eileen
  const EILEEN_DAYS = {
    1: {
      dayIndex: 1,
      dayName: 'Lunes',
      shortTag: 'Glúteo A',
      code: 'LUNES',
      title: 'Pierna y Glúteo A',
      muscles: 'Enfoque Glúteo · Femoral · Estabilidad',
      badge: './assets/stickers/eileen/badge-glute.png',
      sticker: './assets/stickers/eileen/eileen-yoga.gif',
      banner: './assets/photos/banner-legs.jpg',
      tagline: 'Activación profunda de glúteo, cadena posterior e isométrico final.',
      exercises: [
        {
          id: 'ei-mon-1',
          name: 'Hip Thrust en cama o sillón (con mochila en la cadera)',
          sets: '4 × 12–15 reps',
          restLabel: 'Descanso: 90s',
          restSec: 90,
          category: 'Glúteo principal',
          note: 'Espalda alta apoyada en el borde de la cama. Haz una pausa isométrica de 2 segundos apretando glúteos arriba en cada rep.',
          video: {
            youtubeId: 'fECm0V7ePFk',
            title: '¿Cómo hacer un Hip Thrust en casa?',
            channel: 'Melanie Martillo',
            localFile: 'hip-thrust-cama.mp4'
          }
        },
        {
          id: 'ei-mon-2',
          name: 'Peso Muerto Rumano con mochila o botellones',
          sets: '4 × 12–15 reps',
          restLabel: 'Descanso: 90s',
          restSec: 90,
          category: 'Femoral y Glúteo',
          note: 'Rodillas semiflexionadas, empuja la cadera hacia atrás manteniendo el peso pegado a las piernas.',
          video: {
            youtubeId: '8qNrTuZ0rXM',
            title: 'Peso Muerto Rumano (RDL) correctamente',
            channel: 'ATHLEAN-X Español',
            localFile: 'peso-muerto-rumano.mp4'
          }
        },
        {
          id: 'ei-mon-3',
          video: {"youtubeId":"S0oUDi076k8","title":"Puente de Glúteo a 1 pierna","channel":"Victor Pody","localFile":"puente-gluteo-una-pierna.mp4"},
          name: 'Puente de glúteo a una pierna (en el suelo)',
          sets: '3 × 10–12 reps por pierna',
          restLabel: 'Descanso: 60s',
          restSec: 60,
          category: 'Unilateral',
          note: 'Sube la cadera controlando que no se caiga hacia los lados.'
        },
        {
          id: 'ei-mon-4',
          video: {"youtubeId":"Crj27awElqw","title":"Abducción lateral de cadera","channel":"Scottish Rite Español","localFile":"abduccion-cadera-lado.mp4"},
          name: 'Abducción de cadera acostada de lado',
          sets: '3 × 15–20 reps por lado',
          restLabel: 'Descanso: 60s',
          restSec: 60,
          category: 'Glúteo medio',
          note: 'Elevación lateral de pierna; puedes apoyar una botella o mochila ligera en el muslo.'
        },
        {
          id: 'ei-mon-5',
          video: {"youtubeId":"iZShHQDfEyo","title":"Puente de glúteo isométrico","channel":"Hospital Costa del Sol","localFile":"puente-gluteo-isometrico.mp4"},
          name: 'Isométrico de Glúteo (Puente mantenido arriba)',
          sets: '3 × 40–60 seg',
          restLabel: 'Descanso: 60s',
          restSec: 60,
          category: 'Isométrico',
          note: 'Sostén la cadera arriba apretando glúteos al máximo sin bajar.',
          timerPreset: {
            label: 'Isométrico 50s',
            mode: 'countdown',
            workSec: 50,
            restSec: 0,
            rounds: 1
          }
        },
        {
          id: 'ei-mon-6',
          video: {"youtubeId":"gybGhUGETUk","title":"Marcha en el sitio bajo impacto","channel":"Joanna Soh","localFile":"caminata-en-el-sitio.mp4"},
          name: 'Cierre opcional (15 min)',
          sets: '15 min bajo impacto',
          restLabel: 'Ritmo suave',
          restSec: 0,
          category: 'Recuperación activa',
          isFinisher: true,
          note: 'Caminata rápida en el sitio o pasos suaves de bajo impacto para soltar piernas.'
        }
      ]
    },

    2: {
      dayIndex: 2,
      dayName: 'Martes',
      shortTag: 'Sup A',
      code: 'MARTES',
      title: 'Tren Superior A + HIIT',
      muscles: 'Pecho · Espalda · Hombro · Tríceps · Cardio Bajo Impacto',
      badge: './assets/stickers/badge-pull.png',
      sticker: './assets/stickers/eileen-gym.gif',
      banner: './assets/photos/banner-pull.jpg',
      tagline: 'Postura fuerte, brazos definidos y circuito HIIT sin saltos.',
      exercises: [
        {
          id: 'ei-tue-1',
          name: 'Flexiones inclinadas (manos en mesa o cama)',
          sets: '4 × 8–12 reps',
          restLabel: 'Descanso: 90s',
          restSec: 90,
          category: 'Tren Superior',
          note: 'Cuerpo recto en bloque (mejor que arrodilladas). Con las semanas ve bajando la altura del apoyo.',
          video: {
            youtubeId: 'uCTbmCjiF7Y',
            title: 'Claves para hacer Flexiones Inclinadas',
            channel: 'Instituto de Entrenamiento Personal',
            localFile: 'flexiones-inclinadas.mp4'
          }
        },
        {
          id: 'ei-tue-2',
          video: {"youtubeId":"6sP06AxKAzU","title":"Remo a un brazo con apoyo","channel":"Priscilla_bc","localFile":"remo-un-brazo-mochila.mp4"},
          name: 'Remo a un brazo con mochila o botellón',
          sets: '4 × 12–15 reps por brazo',
          restLabel: 'Descanso: 60–75s',
          restSec: 75,
          category: 'Espalda',
          note: 'Apoya una mano en una silla, espalda recta, jala la mochila hacia tu cadera.'
        },
        {
          id: 'ei-tue-3',
          video: {"youtubeId":"rv8aEOWls5E","title":"Press de hombros sentada","channel":"Priscilla_bc","localFile":"press-hombros-sentada.mp4"},
          name: 'Press de hombros sentada con botellas de agua',
          sets: '3 × 12–15 reps',
          restLabel: 'Descanso: 60s',
          restSec: 60,
          category: 'Hombros',
          note: 'Empuja controlado arriba sin encoger el cuello.'
        },
        {
          id: 'ei-tue-4',
          video: {"youtubeId":"hgLpdwMtEEs","title":"Elevaciones laterales en 1 minuto","channel":"Jesús López Trainer","localFile":"elevaciones-laterales.mp4"},
          name: 'Elevaciones laterales con botellas (500 ml a 1 L)',
          sets: '3 × 15 reps',
          restLabel: 'Descanso: 60s',
          restSec: 60,
          category: 'Hombros',
          note: 'Sube controlado hasta la altura de los hombros.'
        },
        {
          id: 'ei-tue-5',
          video: {"youtubeId":"bR9d6yRH3iA","title":"Cómo hacer fondos de tríceps en silla","channel":"DrVíctorLópez","localFile":"fondos-triceps-silla.mp4"},
          name: 'Fondos de tríceps en silla (rodillas dobladas)',
          sets: '3 × 10–12 reps',
          restLabel: 'Descanso: 60s',
          restSec: 60,
          category: 'Tríceps',
          note: 'Entre más cerca estén los pies de la silla, más fácil es regular la intensidad.'
        },
        {
          id: 'ei-tue-6',
          video: {"youtubeId":"FWaMfMSJy3I","title":"Ejercicio Superman isométrico","channel":"Strong Runner","localFile":"superman-isometrico.mp4"},
          name: 'Isométrico de espalda baja (Superman mantenido)',
          sets: '3 × 25–35 seg',
          restLabel: 'Descanso: 60s',
          restSec: 60,
          category: 'Isométrico',
          note: 'Boca abajo, levanta suavemente pecho y brazos del suelo cuidando la postura.',
          timerPreset: {
            label: 'Isométrico 30s',
            mode: 'countdown',
            workSec: 30,
            restSec: 0,
            rounds: 1
          }
        },
        {
          id: 'ei-tue-7',
          videoBtnLabel: "Ver los 4 ejercicios",
          videos: [{"label":"1. Sentadilla + paso","youtubeId":"uIFy7qiJa8k","title":"Sentadilla lateral bajo impacto","channel":"Karen Zárate","localFile":"hiit-sentadilla-paso-lateral.mp4"},{"label":"2. Escaladores silla","youtubeId":"mp-bnDYy4Iw","title":"Escaladores inclinados en silla/cama","channel":"Silvia Velez PT","localFile":"escaladores-silla.mp4"},{"label":"3. Golpes jab-cross","youtubeId":"CoaUXNA0TNE","title":"Golpes al aire (Jab-Cross)","channel":"Morales Box","localFile":"boxeo-al-aire.mp4"},{"label":"4. Marcha rodillas","youtubeId":"iBpgkuFuENY","title":"Elevación de rodillas sin salto","channel":"Proet Ejercicio","localFile":"marcha-rodillas-altas.mp4"}],
          name: 'Bloque Final – HIIT Bajo Impacto (12 min)',
          sets: '3 rondas · 30s trabajo / 30s descanso · 2 min entre rondas',
          restLabel: '2 min entre rondas',
          restSec: 120,
          category: 'HIIT Bajo Impacto',
          isFinisher: true,
          note: '(1) Sentadilla sin salto + paso lateral rápido · (2) Escaladores lentos con manos en silla/cama · (3) Golpes al aire rápidos (jab-cross) · (4) Marcha rápida subiendo bien las rodillas sin saltar.',
          timerPreset: {
            label: 'HIIT Martes (3 × 30s/30s)',
            mode: 'hiit',
            workSec: 30,
            restSec: 30,
            roundRestSec: 120,
            rounds: 3,
            exercises: EILEEN_HIIT_TUE_EXERCISES
          }
        }
      ]
    },

    3: {
      dayIndex: 3,
      dayName: 'Miércoles',
      shortTag: 'Metab.',
      code: 'MIÉRCOLES',
      title: 'Día Metabólico + Core',
      muscles: 'HIIT Bajo Impacto · Cintura · Espalda Baja',
      badge: './assets/stickers/eileen/badge-hiit.png',
      sticker: './assets/stickers/eileen/eileen-exercise.gif',
      banner: './assets/photos/banner-boxing.jpg',
      tagline: 'Energía metabólica sin impacto seguida de core profundo e isométricos.',
      exercises: [
        {
          id: 'ei-wed-1',
          videoBtnLabel: "Ver los 5 ejercicios",
          videos: [{"label":"1. Step Jacks","youtubeId":"qhy7VjMqsck","title":"Step Jacks sin salto (bajo impacto)","channel":"Cosamin","localFile":"step-jacks.mp4"},{"label":"2. Sentadilla silla","youtubeId":"-wiOP2GC1W0","title":"Cómo hacer sentadilla en silla","channel":"Entrenador de Hábitos","localFile":"sentadilla-silla.mp4"},{"label":"3. Escaladores silla","youtubeId":"mp-bnDYy4Iw","title":"Escaladores inclinados en silla/cama","channel":"Silvia Velez PT","localFile":"escaladores-silla.mp4"},{"label":"4. Patada glúteo","youtubeId":"kafncKkWsvc","title":"Patada trasera de glúteo de pie","channel":"Elite Workout Guide","localFile":"patada-gluteo-pie.mp4"},{"label":"5. Boxeo al aire","youtubeId":"CoaUXNA0TNE","title":"Golpes al aire (Jab-Cross)","channel":"Morales Box","localFile":"boxeo-al-aire.mp4"}],
          name: 'Bloque 1 – Circuito HIIT Bajo Impacto (20–24 min)',
          sets: '4 rondas · 35s trabajo / 25s descanso · 2 min entre rondas',
          restLabel: 'Luego descansa 3–4 min',
          restSec: 180,
          category: 'HIIT Bajo Impacto',
          isFinisher: true,
          note: '(1) Step Jacks sin saltar · (2) Sentadilla rápida a silla + subir en puntas · (3) Escaladores en silla/cama · (4) Patada trasera de glúteo alternando · (5) Boxeo al aire rápido (rectos y ganchos). Descansa 3 a 4 min completos antes del Bloque 2.',
          timerPreset: {
            label: 'HIIT Miércoles (4 × 35s/25s)',
            mode: 'hiit',
            workSec: 35,
            restSec: 25,
            roundRestSec: 120,
            rounds: 4,
            exercises: EILEEN_HIIT_WED_EXERCISES
          }
        },
        {
          id: 'ei-wed-2',
          name: 'Dead Bug (Bicho muerto)',
          sets: '3 × 10–12 reps por lado',
          restLabel: 'Descanso: 60s',
          restSec: 60,
          category: 'Core profundo',
          note: 'Muy lento, espalda baja SIEMPRE pegada al suelo (aprieta la cintura profunda).',
          video: {
            youtubeId: 'BLuJ1J8A6mM',
            title: 'Dead bug paso a paso: abdomen firme',
            channel: 'Vitar Club',
            localFile: 'dead-bug.mp4'
          }
        },
        {
          id: 'ei-wed-3',
          videoBtnLabel: "Ver técnica (2 variantes)",
          videos: [{"label":"En el suelo","youtubeId":"hAqEhJb9oDs","title":"Plancha abdominal técnica correcta","channel":"Coach Bruno Reyes","localFile":"plancha-frontal.mp4"},{"label":"Inclinada (en cama)","youtubeId":"QuLekEa1lIs","title":"Plancha inclinada con manos elevadas","channel":"Wellen","localFile":"plancha-inclinada.mp4"}],
          name: 'Plancha frontal [Isométrico]',
          sets: '3 × 30–45 seg',
          restLabel: 'Descanso: 60s',
          restSec: 60,
          category: 'Isométrico',
          note: 'En el suelo o con manos en la cama si cuesta mantener la espalda recta.',
          timerPreset: {
            label: 'Plancha 40s',
            mode: 'countdown',
            workSec: 40,
            restSec: 0,
            rounds: 1
          }
        },
        {
          id: 'ei-wed-4',
          video: {"youtubeId":"NA5Ms11e6-M","title":"Plancha lateral con apoyo de rodillas","channel":"Madrid Deporte","localFile":"plancha-lateral-rodillas.mp4"},
          name: 'Plancha lateral con rodillas dobladas [Isométrico]',
          sets: '3 × 20–30 seg por lado',
          restLabel: 'Descanso: 60s',
          restSec: 60,
          category: 'Isométrico',
          note: 'Cadera arriba firme, sin hundir la cintura.',
          timerPreset: {
            label: 'Lateral 25s',
            mode: 'countdown',
            workSec: 25,
            restSec: 0,
            rounds: 1
          }
        },
        {
          id: 'ei-wed-5',
          name: 'Bird-Dog (en 4 apoyos)',
          sets: '3 × 10 reps por lado',
          restLabel: 'Descanso: 60s',
          restSec: 60,
          category: 'Espalda baja & Core',
          note: 'Estira brazo y pierna contraria y aguanta 2 segundos arriba sin arquear la espalda baja.',
          video: {
            youtubeId: 'xNictseidIE',
            title: 'Cómo hacer Bird-Dog correctamente',
            channel: 'Emotion Training',
            localFile: 'bird-dog.mp4'
          }
        }
      ]
    },

    4: {
      dayIndex: 4,
      dayName: 'Jueves',
      shortTag: 'Pierna B',
      code: 'JUEVES',
      title: 'Pierna y Glúteo B',
      muscles: 'Enfoque Cuádriceps · Glúteo · Pantorrillas',
      badge: './assets/stickers/eileen/badge-glute.png',
      sticker: './assets/stickers/eileen/eileen-cardio.gif',
      banner: './assets/photos/banner-legs.jpg',
      tagline: 'Piernas firmes, control total y el reto estrella de Wall Sit.',
      exercises: [
        {
          id: 'ei-thu-1',
          videoBtnLabel: "Ver técnica (2 variantes)",
          videos: [{"label":"Sentadilla a silla","youtubeId":"-wiOP2GC1W0","title":"Cómo hacer sentadilla en silla","channel":"Entrenador de Hábitos","localFile":"sentadilla-silla.mp4"},{"label":"Libre con mochila","youtubeId":"s73cLvYOr0Y","title":"Sentadilla frontal con mochila abrazada","channel":"Mar Itzazo Fitness","localFile":"sentadilla-libre-mochila.mp4"}],
          name: 'Sentadilla a silla (o libre con mochila pegada al pecho)',
          sets: '4 × 12–15 reps',
          restLabel: 'Descanso: 90s',
          restSec: 90,
          category: 'Cuádriceps',
          note: 'Baja hasta tocar suavemente la silla con los glúteos y sube firme.'
        },
        {
          id: 'ei-thu-2',
          name: 'Sentadilla Sumo con mochila o botellón al centro',
          sets: '4 × 12–15 reps',
          restLabel: 'Descanso: 90s',
          restSec: 90,
          category: 'Glúteo & Aductores',
          note: 'Piernas bien abiertas, puntas hacia afuera, pecho erguido.',
          video: {
            youtubeId: 'PFh39yoRSes',
            title: 'Así se hacen los Sumo Squats',
            channel: 'Gym Topz',
            localFile: 'sentadilla-sumo.mp4'
          }
        },
        {
          id: 'ei-thu-3',
          video: {"youtubeId":"Xcfs_3DMKlc","title":"Cómo hacer zancadas correctamente","channel":"Bestcycling","localFile":"zancadas-estaticas.mp4"},
          name: 'Zancadas estáticas (asistidas en pared o silla)',
          sets: '3 × 10–12 reps por pierna',
          restLabel: 'Descanso: 75s',
          restSec: 75,
          category: 'Unilateral',
          note: 'Apoya una mano en la pared o silla para equilibrio total y baja controlado.'
        },
        {
          id: 'ei-thu-4',
          video: {"youtubeId":"aAniiWqBuOY","title":"Elevación de talones de pie","channel":"Dr. Oscar Ares","localFile":"elevacion-talones-pie.mp4"},
          name: 'Elevación de talones de pie (Pantorrillas)',
          sets: '4 × 15–20 reps',
          restLabel: 'Descanso: 45–60s',
          restSec: 45,
          category: 'Pantorrillas',
          note: 'Sube en puntas y aguanta 1–2 segundos arriba.'
        },
        {
          id: 'ei-thu-5',
          name: 'Isométrico estrella: Sentadilla en Pared (Wall Sit)',
          sets: '3 × 35–60 seg',
          restLabel: 'Descanso: 75s',
          restSec: 75,
          category: 'Isométrico estrella',
          note: 'Espalda completamente pegada a la pared, rodillas a 90°, sin apoyar las manos en los muslos.',
          video: {
            youtubeId: 'LOOHr7p-_XQ',
            title: 'Cómo hacer Sentadilla a la Pared (Wall Sit)',
            channel: 'Bax Lifts',
            localFile: 'wall-sit.mp4'
          },
          timerPreset: {
            label: 'Wall Sit 45s',
            mode: 'countdown',
            workSec: 45,
            restSec: 0,
            rounds: 1
          }
        },
        {
          id: 'ei-thu-6',
          video: {"youtubeId":"gybGhUGETUk","title":"Marcha en el sitio bajo impacto","channel":"Joanna Soh","localFile":"caminata-en-el-sitio.mp4"},
          name: 'Cierre opcional (15 min)',
          sets: '15 min marcha activa',
          restLabel: 'Ritmo suave',
          restSec: 0,
          category: 'Recuperación activa',
          isFinisher: true,
          note: 'Marcha activa o caminata suave en casa para soltar piernas y recuperar.'
        }
      ]
    },

    5: {
      dayIndex: 5,
      dayName: 'Viernes',
      shortTag: 'Sup B',
      code: 'VIERNES',
      title: 'Tren Superior B + Core',
      muscles: 'Tren Superior · Brazos · Core · Remate HIIT',
      badge: './assets/stickers/eileen/badge-core.png',
      sticker: './assets/stickers/eileen-gym.gif',
      banner: './assets/photos/banner-push.jpg',
      tagline: 'Cierra la semana más fuerte, con super-core y remate bajo impacto.',
      exercises: [
        {
          id: 'ei-fri-1',
          name: 'Flexiones inclinadas',
          sets: '4 × 8–12 reps',
          restLabel: 'Descanso: 90s',
          restSec: 90,
          category: 'Progresión',
          note: 'Intenta hacer 1 o 2 reps más que el martes manteniendo buena técnica.',
          video: {
            youtubeId: 'uCTbmCjiF7Y',
            title: 'Claves para hacer Flexiones Inclinadas',
            channel: 'Instituto de Entrenamiento Personal',
            localFile: 'flexiones-inclinadas.mp4'
          }
        },
        {
          id: 'ei-fri-2',
          video: {"youtubeId":"h1WBkphGkN0","title":"Remo a dos manos con mochila","channel":"Entep Box","localFile":"remo-dos-manos-mochila.mp4"},
          name: 'Remo con mochila a dos manos',
          sets: '4 × 12–15 reps',
          restLabel: 'Descanso: 75s',
          restSec: 75,
          category: 'Espalda',
          note: 'Torso inclinado, espalda recta, jala la mochila hacia el abdomen apretando espalda.'
        },
        {
          id: 'ei-fri-3',
          video: {"youtubeId":"Fgm1Kd86Wl8","title":"Curl de bíceps con botellas/mochila","channel":"Proet Ejercicio","localFile":"curl-biceps-casa.mp4"},
          name: 'Curl de bíceps con mochila o botellones',
          sets: '3 × 12–15 reps',
          restLabel: 'Descanso: 60s',
          restSec: 60,
          category: 'Bíceps',
          note: 'Codos pegados al cuerpo sin balancear la espalda.'
        },
        {
          id: 'ei-fri-4',
          video: {"youtubeId":"KPHhkR6eWM8","title":"Copa de tríceps sobre la cabeza","channel":"DrVíctorLópez","localFile":"copa-triceps-cabeza.mp4"},
          name: 'Copa de tríceps sobre la cabeza (botella grande o mochila ligera)',
          sets: '3 × 12–15 reps',
          restLabel: 'Descanso: 60s',
          restSec: 60,
          category: 'Tríceps',
          note: 'Codos fijos arriba, baja controlado detrás de la cabeza y extiende arriba.'
        },
        {
          id: 'ei-fri-5',
          videoBtnLabel: "Ver los 2 ejercicios",
          videos: [{"label":"1. Plancha frontal","youtubeId":"hAqEhJb9oDs","title":"Plancha abdominal técnica correcta","channel":"Coach Bruno Reyes","localFile":"plancha-frontal.mp4"},{"label":"2. Dead Bug","youtubeId":"BLuJ1J8A6mM","title":"Dead bug paso a paso: abdomen firme","channel":"Vitar Club","localFile":"dead-bug.mp4"}],
          name: 'Superserie rápida de Core (2 vueltas)',
          sets: 'Plancha 30–40 seg + Dead Bug 10/lado',
          restLabel: 'Descanso: 60s entre vueltas',
          restSec: 60,
          category: 'Core',
          note: 'Plancha frontal isométrica (30–40 seg) seguida de Dead Bug (10 reps por lado). Descansa 60s entre vueltas.',
          timerPreset: {
            label: 'Plancha 35s',
            mode: 'countdown',
            workSec: 35,
            restSec: 0,
            rounds: 1
          }
        },
        {
          id: 'ei-fri-6',
          videoBtnLabel: "Ver los 4 ejercicios",
          videos: [{"label":"1. Sentadilla + paso","youtubeId":"uIFy7qiJa8k","title":"Sentadilla lateral bajo impacto","channel":"Karen Zárate","localFile":"hiit-sentadilla-paso-lateral.mp4"},{"label":"2. Escaladores silla","youtubeId":"mp-bnDYy4Iw","title":"Escaladores inclinados en silla/cama","channel":"Silvia Velez PT","localFile":"escaladores-silla.mp4"},{"label":"3. Golpes jab-cross","youtubeId":"CoaUXNA0TNE","title":"Golpes al aire (Jab-Cross)","channel":"Morales Box","localFile":"boxeo-al-aire.mp4"},{"label":"4. Marcha rodillas","youtubeId":"iBpgkuFuENY","title":"Elevación de rodillas sin salto","channel":"Proet Ejercicio","localFile":"marcha-rodillas-altas.mp4"}],
          name: 'Remate HIIT Bajo Impacto (12–15 min)',
          sets: '3 rondas · 35s trabajo / 25s descanso · 2 min entre rondas',
          restLabel: '2 min entre rondas',
          restSec: 120,
          category: 'HIIT Bajo Impacto',
          isFinisher: true,
          note: 'Mismo circuito del martes: (1) Sentadilla sin salto + paso lateral · (2) Escaladores lentos en silla/cama · (3) Golpes al aire rápidos · (4) Marcha rápida subiendo rodillas.',
          timerPreset: {
            label: 'HIIT Viernes (3 × 35s/25s)',
            mode: 'hiit',
            workSec: 35,
            restSec: 25,
            roundRestSec: 120,
            rounds: 3,
            exercises: EILEEN_HIIT_TUE_EXERCISES
          }
        }
      ]
    }
  };

  const EILEEN_HABITS_CONFIG = {
    waterGoalMl: 2500,
    waterMaxMl: 3000,
    sleepItems: [
      { id: 'hours', label: 'Dormir 7.5–8.5 horas' },
      { id: 'stretch', label: '10 min de estiramientos post-entreno' }
    ]
  };

  const EILEEN_CELEBRATION_MESSAGES = [
    '¡Lo lograste, amor! Un paso más fuerte hoy.',
    'Qué orgullo verte cumplir tu rutina con tanta constancia.',
    'Fuerte, constante y hermosa. ¡Otro día ganado juntos!',
    'Cada serie y cada minuto cuentan. Alejandro te aplaude hoy.',
    'Brillaste en tu entreno de hoy. ¡A hidratarte y descansar rico!'
  ];

  const EXPRESS_EXERCISE_IDS = [
    // Alejandro essentials (~30 min)
    'push-1', 'push-2', 'push-3', 'push-5',
    'pull-1', 'pull-2', 'pull-4', 'pull-6',
    'legs-1', 'legs-2', 'legs-3', 'legs-5',
    // Eileen essentials (~30 min)
    'ei-mon-1', 'ei-mon-2', 'ei-mon-3', 'ei-mon-5',
    'ei-tue-1', 'ei-tue-2', 'ei-tue-3', 'ei-tue-7',
    'ei-wed-1', 'ei-wed-2', 'ei-wed-3',
    'ei-thu-1', 'ei-thu-2', 'ei-thu-3', 'ei-thu-5',
    'ei-fri-1', 'ei-fri-2', 'ei-fri-5', 'ei-fri-6'
  ];

  const QUICK_REACTIONS = [
    { id: 'fire', label: 'Con toda', badge: './assets/stickers/badge-fire.png', text: '¡Con toda, amor! Tú puedes' },
    { id: 'heart', label: 'Te amo', badge: './assets/stickers/badge-heart.png', text: '¡Te amo mucho, orgullo verte entrenar!' },
    { id: 'highfive', label: 'Choca 5', badge: './assets/stickers/badge-trophy.png', text: '¡Choca esos 5, qué nivel!' },
    { id: 'water', label: 'Agüita', badge: './assets/stickers/badge-water.png', text: '¡Recuerda tomar agüita y respirar bien!' }
  ];

  window.FitCouple.DATA = {
    EXPRESS_EXERCISE_IDS,
    QUICK_REACTIONS,
    DAYS_META,
    PPL_ROTATION,
    GOLDEN_RULES,
    WORKOUTS,
    HABITS_CONFIG,
    CELEBRATION_MESSAGES,
    EILEEN_GUIDE,
    EILEEN_DAYS,
    EILEEN_HABITS_CONFIG,
    EILEEN_CELEBRATION_MESSAGES,
    EILEEN_HIIT_TUE_EXERCISES,
    EILEEN_HIIT_WED_EXERCISES
  };
})();