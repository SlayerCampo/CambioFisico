const crypto = require('node:crypto');

function safeEqual(a, b) {
  const ha = crypto.createHash('sha256').update(String(a || '')).digest();
  const hb = crypto.createHash('sha256').update(String(b || '')).digest();
  return crypto.timingSafeEqual(ha, hb);
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const expectedPass = (process.env.APP_ACCESS_PASSWORD || '').trim().toLowerCase();
  const supaUrl = (process.env.SUPABASE_URL || '').trim();
  const supaKey = (process.env.SUPABASE_PUBLISHABLE_KEY || '').trim();
  const coupleEmail = (process.env.SUPABASE_COUPLE_EMAIL || '').trim();
  const couplePassword = (process.env.SUPABASE_COUPLE_PASSWORD || '').trim();

  if (!expectedPass || !supaUrl || !supaKey || !coupleEmail || !couplePassword) {
    return res.status(500).json({ error: 'Configuración del servidor incompleta.' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch (_) {
      body = {};
    }
  }

  const submitted = String((body && body.password) || '').trim().toLowerCase();

  if (!submitted || !safeEqual(submitted, expectedPass)) {
    await new Promise((r) => setTimeout(r, 450));
    return res.status(401).json({ error: 'Contraseña incorrecta. Intenta de nuevo.' });
  }

  try {
    const authRes = await fetch(`${supaUrl}/auth/v1/token?grant_type=password`, {
      method: 'POST',
      headers: {
        apikey: supaKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        email: coupleEmail,
        password: couplePassword
      })
    });

    const data = await authRes.json();
    if (!authRes.ok || !data.access_token || !data.refresh_token) {
      return res.status(502).json({ error: 'No se pudo iniciar sesión en la nube.' });
    }

    return res.status(200).json({
      ok: true,
      access_token: data.access_token,
      refresh_token: data.refresh_token
    });
  } catch (_) {
    return res.status(500).json({ error: 'Error de conexión con la base de datos.' });
  }
};