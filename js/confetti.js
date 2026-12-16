(function () {
  let canvas = null;
  let rafId = null;

  function drawHeart(ctx, x, y, size, rotation, color, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = color;
    ctx.beginPath();
    const s = size * 0.5;
    ctx.moveTo(0, s * 0.35);
    ctx.bezierCurveTo(-s, -s * 0.55, -s * 1.4, s * 0.45, 0, s * 1.45);
    ctx.bezierCurveTo(s * 1.4, s * 0.45, s, -s * 0.55, 0, s * 0.35);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function launchCelebration(intensity = 'full') {
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (!canvas) {
      canvas = document.createElement('canvas');
      canvas.id = 'celebration-canvas';
      canvas.setAttribute('aria-hidden', 'true');
      document.body.appendChild(canvas);
    }
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = window.innerWidth;
    const h = window.innerHeight;
    canvas.width = Math.floor(w * dpr);
    canvas.height = Math.floor(h * dpr);
    canvas.style.width = `${w}px`;
    canvas.style.height = `${h}px`;
    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const colors = ['#E11D48', '#FB7185', '#FDA4AF', '#F5C27B', '#F43F5E', '#FFF1F2'];
    const count = intensity === 'mini' ? 32 : 85;
    const particles = [];

    for (let i = 0; i < count; i++) {
      const isHeart = i % 3 === 0 || intensity === 'mini';
      const spreadX = w * 0.5 + (Math.random() - 0.5) * (intensity === 'mini' ? 140 : w * 0.55);
      const startY = intensity === 'mini' ? h * 0.65 : h * 0.42 + (Math.random() - 0.5) * 80;
      particles.push({
        x: spreadX,
        y: startY,
        vx: (Math.random() - 0.5) * (intensity === 'mini' ? 8 : 13),
        vy: -(Math.random() * (intensity === 'mini' ? 8 : 12) + 4),
        gravity: 0.24 + Math.random() * 0.08,
        drag: 0.985,
        size: isHeart ? 8 + Math.random() * 7 : 6 + Math.random() * 6,
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.2,
        color: colors[Math.floor(Math.random() * colors.length)],
        isHeart,
        life: 1,
        decay: 0.0085 + Math.random() * 0.007
      });
    }

    function frame() {
      ctx.clearRect(0, 0, w, h);
      let alive = 0;
      for (const p of particles) {
        p.vx *= p.drag;
        p.vy = p.vy * p.drag + p.gravity;
        p.x += p.vx;
        p.y += p.vy;
        p.rotation += p.vRot;
        p.life -= p.decay;
        if (p.life <= 0 || p.y > h + 40) continue;
        alive++;
        const alpha = Math.max(0, Math.min(1, p.life * 1.4));
        if (p.isHeart) {
          drawHeart(ctx, p.x, p.y, p.size, p.rotation, p.color, alpha);
        } else {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);
          ctx.globalAlpha = alpha;
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size * 0.5, -p.size * 0.3, p.size, p.size * 0.55);
          ctx.restore();
        }
      }
      if (alive > 0) {
        rafId = requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, w, h);
        rafId = null;
      }
    }

    rafId = requestAnimationFrame(frame);
  }

  window.FitCouple = window.FitCouple || {};
  window.FitCouple.Confetti = { launchCelebration };
})();