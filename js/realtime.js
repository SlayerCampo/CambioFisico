(function () {
  const SUPABASE_URL = 'https://tiorcugtgwocchgynanh.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_GGb89kzKeOPn702C7HpZvQ_LYt-cTv_';
  const DEVICE_UNLOCK_KEY = 'fitcouple_device_unlocked_v1';
  const LAST_MSG_KEY = 'fitcouple_last_msg_id_v1';

  let client = null;
  let channel = null;
  let channelReady = false;
  let currentPresencePayload = null;
  let presenceState = { alejandro: null, eileen: null };
  let seenBroadcastIds = new Set();
  let pushTimers = {};
  let chimeCtx = null;

  const clientId = 'dev_' + Math.random().toString(36).slice(2, 10);

  let callbacks = {
    onProfilesSynced: null,
    onPresenceChange: null,
    onIncomingMessage: null,
    onAuthStateChange: null
  };

  function isLocalFile() {
    return window.location.protocol === 'file:';
  }

  function initClient() {
    if (client) return client;
    if (!window.supabase || typeof window.supabase.createClient !== 'function') {
      return null;
    }
    client = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
        storageKey: 'fitcouple_supa_auth_v1'
      },
      realtime: {
        params: {
          eventsPerSecond: 5
        }
      }
    });
    return client;
  }

  function playLoveChime() {
    try {
      if (navigator.vibrate) navigator.vibrate([45, 35, 75]);
    } catch (_) {}
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return;
      if (!chimeCtx) chimeCtx = new Ctx();
      if (chimeCtx.state === 'suspended') chimeCtx.resume();

      const notes = [880, 1174.66]; // Warm A5 -> D6 chime
      notes.forEach((freq, idx) => {
        const t = chimeCtx.currentTime + idx * 0.13;
        const osc = chimeCtx.createOscillator();
        const gain = chimeCtx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.001, t);
        gain.gain.exponentialRampToValueAtTime(0.14, t + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
        osc.connect(gain);
        gain.connect(chimeCtx.destination);
        osc.start(t);
        osc.stop(t + 0.3);
      });
    } catch (_) {}
  }

  function mergeProfileState(localObj, cloudObj) {
    if (!cloudObj || typeof cloudObj !== 'object') return localObj;
    const merged = { ...cloudObj, ...localObj };

    // Union of completedDays (never lose a streak day!)
    merged.completedDays = {
      ...(cloudObj.completedDays || {}),
      ...(localObj.completedDays || {})
    };

    // Merge dailyLogs per dateKey
    const allDates = new Set([
      ...Object.keys(cloudObj.dailyLogs || {}),
      ...Object.keys(localObj.dailyLogs || {})
    ]);
    merged.dailyLogs = {};
    for (const d of allDates) {
      const cLog = (cloudObj.dailyLogs && cloudObj.dailyLogs[d]) || {};
      const lLog = (localObj.dailyLogs && localObj.dailyLogs[d]) || {};
      merged.dailyLogs[d] = {
        ...cLog,
        ...lLog,
        checked: { ...(cLog.checked || {}), ...(lLog.checked || {}) },
        sleep: { ...(cLog.sleep || {}), ...(lLog.sleep || {}) },
        kegel: { ...(cLog.kegel || {}), ...(lLog.kegel || {}) },
        waterMl: Math.max(Number(cLog.waterMl || 0), Number(lLog.waterMl || 0))
      };
    }

    // Merge exerciseNotes
    merged.exerciseNotes = {
      ...(cloudObj.exerciseNotes || {}),
      ...(localObj.exerciseNotes || {})
    };

    if (typeof cloudObj.backpackNote === 'string' && !localObj.backpackNote) {
      merged.backpackNote = cloudObj.backpackNote;
    }

    return merged;
  }

  async function checkUnlocked() {
    if (isLocalFile()) return { unlocked: true, online: false };

    const sb = initClient();
    const wasUnlocked = localStorage.getItem(DEVICE_UNLOCK_KEY) === '1';

    if (!sb) return { unlocked: wasUnlocked, online: false };

    if (!navigator.onLine) {
      return { unlocked: wasUnlocked, online: false };
    }

    try {
      const { data } = await sb.auth.getSession();
      if (data && data.session) {
        localStorage.setItem(DEVICE_UNLOCK_KEY, '1');
        return { unlocked: true, online: true };
      }
      return { unlocked: false, online: true };
    } catch (_) {
      return { unlocked: wasUnlocked, online: false };
    }
  }

  async function unlockWithPassword(password) {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/unlock`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_PUBLISHABLE_KEY
      },
      body: JSON.stringify({ password })
    });

    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.access_token || !data.refresh_token) {
      throw new Error(data.error || 'Contraseña incorrecta.');
    }

    const sb = initClient();
    if (!sb) throw new Error('Cliente Supabase no disponible.');

    const { error } = await sb.auth.setSession({
      access_token: data.access_token,
      refresh_token: data.refresh_token
    });
    if (error) throw new Error('No se pudo activar la sesión.');

    localStorage.setItem(DEVICE_UNLOCK_KEY, '1');
    await connectRealtimeAndSync();
    return true;
  }

  async function pullProfiles() {
    const sb = initClient();
    if (!sb || !navigator.onLine) return null;
    try {
      const { data, error } = await sb
        .from('couple_profiles')
        .select('profile_id, state, updated_at');
      if (error || !Array.isArray(data)) return null;

      const map = {};
      for (const row of data) {
        map[row.profile_id] = row.state || {};
      }
      if (typeof callbacks.onProfilesSynced === 'function') {
        callbacks.onProfilesSynced(map);
      }
      return map;
    } catch (_) {
      return null;
    }
  }

  function schedulePushProfile(profileId, stateObj) {
    if (isLocalFile()) return;
    clearTimeout(pushTimers[profileId]);
    pushTimers[profileId] = setTimeout(() => {
      pushProfileNow(profileId, stateObj);
    }, 650);
  }

  async function pushProfileNow(profileId, stateObj) {
    const sb = initClient();
    if (!sb || !navigator.onLine) return;
    try {
      const { data: sessionData } = await sb.auth.getSession();
      if (!sessionData || !sessionData.session) return;

      // Clean copy without UI-only theme field
      const clean = { ...stateObj };
      delete clean.theme;

      await sb
        .from('couple_profiles')
        .update({
          state: clean,
          updated_at: new Date().toISOString()
        })
        .eq('profile_id', profileId);

      if (channel && channelReady) {
        channel.send({
          type: 'broadcast',
          event: 'profile_updated',
          payload: { profileId, fromClient: clientId }
        });
      }
    } catch (_) {}
  }

  function computePresenceFromChannel() {
    if (!channel) return;
    const raw = channel.presenceState() || {};
    const next = { alejandro: null, eileen: null };

    for (const entries of Object.values(raw)) {
      if (!Array.isArray(entries)) continue;
      for (const item of entries) {
        if (!item || item.status !== 'training') continue;
        if (item.profile === 'alejandro') {
          next.alejandro = { workout: item.workout || 'Entrenando', since: item.at || Date.now() };
        } else if (item.profile === 'eileen') {
          next.eileen = { workout: item.workout || 'Entrenando', since: item.at || Date.now() };
        }
      }
    }

    presenceState = next;
    if (typeof callbacks.onPresenceChange === 'function') {
      callbacks.onPresenceChange(presenceState);
    }
  }

  async function setPresence(view, workoutTitle) {
    if (view === 'alejandro' || view === 'eileen') {
      currentPresencePayload = {
        profile: view,
        status: 'training',
        workout: workoutTitle || 'En su rutina',
        at: Date.now()
      };
    } else {
      currentPresencePayload = null;
    }

    if (!channel || !channelReady) return;

    try {
      if (currentPresencePayload && document.visibilityState === 'visible') {
        await channel.track(currentPresencePayload);
      } else {
        await channel.untrack();
      }
    } catch (_) {}
  }

  async function sendLoveMessage(sender, recipient, text) {
    const cleanText = String(text || '').trim().slice(0, 220);
    if (!cleanText) return false;

    const sb = initClient();
    if (!sb || !navigator.onLine) {
      throw new Error('Necesitas internet para enviar un mensaje en vivo.');
    }

    const msgId = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    seenBroadcastIds.add(msgId);

    // 1. Broadcast instantly via Realtime (< 300ms)
    if (channel && channelReady) {
      await channel.send({
        type: 'broadcast',
        event: 'love_note',
        payload: {
          msgId,
          sender,
          recipient,
          body: cleanText,
          fromClient: clientId,
          createdAt: new Date().toISOString()
        }
      });
    }

    // 2. Persist in Postgres for catch-up if partner opens app shortly after
    await sb.from('couple_messages').insert({
      sender,
      recipient,
      body: cleanText
    });

    return true;
  }

  async function checkRecentMessages(activeProfile) {
    if (!activeProfile || activeProfile === 'menu') return;
    const sb = initClient();
    if (!sb || !navigator.onLine) return;
    try {
      const lastSeenId = Number(localStorage.getItem(LAST_MSG_KEY) || '0');
      const tenMinAgo = new Date(Date.now() - 10 * 60 * 1000).toISOString();
      const { data } = await sb
        .from('couple_messages')
        .select('id, sender, recipient, body, created_at')
        .eq('recipient', activeProfile)
        .gt('id', lastSeenId)
        .gte('created_at', tenMinAgo)
        .order('id', { ascending: false })
        .limit(1);

      if (data && data.length > 0) {
        const msg = data[0];
        localStorage.setItem(LAST_MSG_KEY, String(msg.id));
        if (typeof callbacks.onIncomingMessage === 'function') {
          callbacks.onIncomingMessage({
            sender: msg.sender,
            recipient: msg.recipient,
            body: msg.body
          });
        }
      }
    } catch (_) {}
  }

  async function connectRealtimeAndSync() {
    const sb = initClient();
    if (!sb || !navigator.onLine || isLocalFile()) return;

    const { data } = await sb.auth.getSession();
    if (!data || !data.session) return;

    await pullProfiles();

    if (channel) return;

    channel = sb.channel('couple-live-room', {
      config: {
        presence: { key: clientId },
        broadcast: { self: false }
      }
    });

    channel
      .on('presence', { event: 'sync' }, computePresenceFromChannel)
      .on('presence', { event: 'join' }, computePresenceFromChannel)
      .on('presence', { event: 'leave' }, computePresenceFromChannel)
      .on('broadcast', { event: 'love_note' }, ({ payload }) => {
        if (!payload || payload.fromClient === clientId) return;
        if (payload.msgId && seenBroadcastIds.has(payload.msgId)) return;
        if (payload.msgId) seenBroadcastIds.add(payload.msgId);
        playLoveChime();
        if (typeof callbacks.onIncomingMessage === 'function') {
          callbacks.onIncomingMessage(payload);
        }
      })
      .on('broadcast', { event: 'profile_updated' }, ({ payload }) => {
        if (!payload || payload.fromClient === clientId) return;
        pullProfiles();
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          channelReady = true;
          if (currentPresencePayload && document.visibilityState === 'visible') {
            await channel.track(currentPresencePayload);
          }
        }
      });
  }

  document.addEventListener('visibilitychange', () => {
    if (!channel || !channelReady) return;
    if (document.visibilityState === 'hidden') {
      channel.untrack().catch(() => {});
    } else if (currentPresencePayload) {
      channel.track(currentPresencePayload).catch(() => {});
      pullProfiles();
    }
  });

  window.addEventListener('pagehide', () => {
    if (channel && channelReady) {
      channel.untrack().catch(() => {});
    }
  });

  window.addEventListener('online', () => {
    connectRealtimeAndSync();
  });

  window.FitCouple = window.FitCouple || {};
  window.FitCouple.Realtime = {
    configure(cbs) {
      callbacks = { ...callbacks, ...cbs };
    },
    checkUnlocked,
    unlockWithPassword,
    connectRealtimeAndSync,
    pullProfiles,
    mergeProfileState,
    schedulePushProfile,
    setPresence,
    sendLoveMessage,
    checkRecentMessages,
    getPresence() {
      return presenceState;
    },
    playLoveChime
  };
})();