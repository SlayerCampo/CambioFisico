(function () {
  const SUPABASE_URL = 'https://tiorcugtgwocchgynanh.supabase.co';
  const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_GGb89kzKeOPn702C7HpZvQ_LYt-cTv_';
  const DEVICE_UNLOCK_KEY = 'fitcouple_device_unlocked_v1';

  let client = null;
  let channel = null;
  let channelReady = false;
  let currentPresencePayload = null;
  let presenceState = { alejandro: null, eileen: null };
  let pendingCounts = { alejandro: 0, eileen: 0 };
  let seenBroadcastIds = new Set();
  let pushTimers = {};
  let pendingPushPayloads = {};
  let chimeCtx = null;

  const clientId = 'dev_' + Math.random().toString(36).slice(2, 10);

  const consumingProfiles = {};

  let callbacks = {
    onProfilesSynced: null,
    onPresenceChange: null,
    onIncomingMessage: null,
    onPendingMessages: null,
    onPendingCountsChange: null,
    onAppWake: null,
    onSilentPoll: null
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
        params: { eventsPerSecond: 5 }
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

      const notes = [880, 1174.66];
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

    merged.completedDays = {
      ...(cloudObj.completedDays || {}),
      ...(localObj.completedDays || {})
    };

    const allDates = new Set([
      ...Object.keys(cloudObj.dailyLogs || {}),
      ...Object.keys(localObj.dailyLogs || {})
    ]);
    merged.dailyLogs = {};
    for (const d of allDates) {
      const cLog = (cloudObj.dailyLogs && cloudObj.dailyLogs[d]) || {};
      const lLog = (localObj.dailyLogs && localObj.dailyLogs[d]) || {};
      const mergedSets = { ...(cLog.setsDone || {}) };
      for (const [k, v] of Object.entries(lLog.setsDone || {})) {
        mergedSets[k] = Math.max(Number(mergedSets[k] || 0), Number(v || 0));
      }
      merged.dailyLogs[d] = {
        ...cLog,
        ...lLog,
        startedAt: lLog.startedAt || cLog.startedAt || undefined,
        checked: { ...(cLog.checked || {}), ...(lLog.checked || {}) },
        setsDone: mergedSets,
        sleep: { ...(cLog.sleep || {}), ...(lLog.sleep || {}) },
        kegel: { ...(cLog.kegel || {}), ...(lLog.kegel || {}) },
        waterMl: Math.max(Number(cLog.waterMl || 0), Number(lLog.waterMl || 0))
      };
    }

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
    if (!navigator.onLine) return { unlocked: wasUnlocked, online: false };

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
      for (const row of data) map[row.profile_id] = row.state || {};
      if (typeof callbacks.onProfilesSynced === 'function') {
        callbacks.onProfilesSynced(map);
      }
      return map;
    } catch (_) {
      return null;
    }
  }

  async function refreshPendingCounts() {
    const sb = initClient();
    if (!sb || !navigator.onLine) return pendingCounts;
    try {
      const { data, error } = await sb
        .from('couple_messages')
        .select('recipient');
      if (error || !Array.isArray(data)) return pendingCounts;
      const counts = { alejandro: 0, eileen: 0 };
      for (const row of data) {
        if (row.recipient === 'alejandro') counts.alejandro++;
        else if (row.recipient === 'eileen') counts.eileen++;
      }
      pendingCounts = counts;
      if (typeof callbacks.onPendingCountsChange === 'function') {
        callbacks.onPendingCountsChange(pendingCounts);
      }
      return pendingCounts;
    } catch (_) {
      return pendingCounts;
    }
  }

  function schedulePushProfile(profileId, stateObj) {
    if (isLocalFile()) return;
    pendingPushPayloads[profileId] = stateObj;
    clearTimeout(pushTimers[profileId]);
    pushTimers[profileId] = setTimeout(() => {
      const latest = pendingPushPayloads[profileId] || stateObj;
      delete pendingPushPayloads[profileId];
      pushProfileNow(profileId, latest);
    }, 550);
  }

  function flushPendingPushes() {
    for (const [profileId, payload] of Object.entries(pendingPushPayloads)) {
      clearTimeout(pushTimers[profileId]);
      delete pendingPushPayloads[profileId];
      pushProfileNow(profileId, payload);
    }
  }

  function hasLocalDiffFromCloud(localObj, cloudObj) {
    try {
      const a = { ...(localObj || {}) };
      const b = { ...(cloudObj || {}) };
      delete a.theme;
      delete b.theme;
      return JSON.stringify(a) !== JSON.stringify(b);
    } catch (_) {
      return false;
    }
  }

  async function pushProfileNow(profileId, stateObj) {
    const sb = initClient();
    if (!sb || !navigator.onLine) return;
    try {
      const { data: sessionData } = await sb.auth.getSession();
      if (!sessionData || !sessionData.session) return;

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
      throw new Error('Necesitas internet para enviar un mensaje.');
    }

    const msgId = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    seenBroadcastIds.add(msgId);

    // 1. Insert into Postgres (trigger automatically enforces max 10 queued per recipient)
    const { data: inserted, error } = await sb
      .from('couple_messages')
      .insert({ sender, recipient, body: cleanText })
      .select('id, sender, recipient, body, created_at')
      .single();

    if (error) {
      throw new Error('No se pudo guardar el mensaje.');
    }

    // 2. Broadcast immediately via Realtime so if partner is active it pops up right away!
    if (channel && channelReady) {
      await channel.send({
        type: 'broadcast',
        event: 'love_note',
        payload: {
          msgId,
          dbId: inserted ? inserted.id : null,
          sender,
          recipient,
          body: cleanText,
          fromClient: clientId,
          createdAt: inserted ? inserted.created_at : new Date().toISOString()
        }
      });
    }

    return true;
  }

  async function ackMessage(dbId) {
    if (!dbId) return;
    const sb = initClient();
    if (!sb || !navigator.onLine) return;
    try {
      await sb.from('couple_messages').delete().eq('id', dbId);
      refreshPendingCounts();
    } catch (_) {}
  }

  // Fetch ALL pending messages (up to 10) for activeProfile and empty them all at once!
  async function consumePendingMessages(activeProfile) {
    if (activeProfile !== 'alejandro' && activeProfile !== 'eileen') return [];
    if (consumingProfiles[activeProfile]) return [];
    const sb = initClient();
    if (!sb || !navigator.onLine) return [];
    consumingProfiles[activeProfile] = true;
    try {
      const { data, error } = await sb
        .from('couple_messages')
        .select('id, sender, recipient, body, created_at')
        .eq('recipient', activeProfile)
        .order('created_at', { ascending: true })
        .order('id', { ascending: true })
        .limit(10);

      if (error || !Array.isArray(data) || data.length === 0) {
        if (pendingCounts[activeProfile] !== 0) {
          pendingCounts[activeProfile] = 0;
          if (typeof callbacks.onPendingCountsChange === 'function') {
            callbacks.onPendingCountsChange(pendingCounts);
          }
        }
        return [];
      }

      const ids = data.map((r) => r.id);
      await sb.from('couple_messages').delete().in('id', ids);

      pendingCounts[activeProfile] = 0;
      if (typeof callbacks.onPendingCountsChange === 'function') {
        callbacks.onPendingCountsChange(pendingCounts);
      }

      if (typeof callbacks.onPendingMessages === 'function') {
        callbacks.onPendingMessages(data);
      }
      return data;
    } catch (_) {
      return [];
    } finally {
      consumingProfiles[activeProfile] = false;
    }
  }

  async function connectRealtimeAndSync() {
    const sb = initClient();
    if (!sb || !navigator.onLine || isLocalFile()) return;

    const { data } = await sb.auth.getSession();
    if (!data || !data.session) return;

    await Promise.all([pullProfiles(), refreshPendingCounts()]);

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

  let lastWakeTs = 0;
  let wakeDelayTimer = null;
  let silentPollInterval = null;

  async function ensureRealtimeConnected() {
    const sb = initClient();
    if (!sb || !navigator.onLine || isLocalFile()) return;
    const { data } = await sb.auth.getSession();
    if (!data || !data.session) return;

    const socketDisconnected =
      sb.realtime && typeof sb.realtime.isConnected === 'function' && !sb.realtime.isConnected();

    // If WebSocket dropped while phone slept, tear down cleanly and reconnect
    if (channel && (socketDisconnected || (channel.state !== 'joined' && channel.state !== 'joining'))) {
      try { await sb.removeChannel(channel); } catch (_) {}
      channel = null;
      channelReady = false;
    }
    if (!channel) {
      await connectRealtimeAndSync();
    } else if (channelReady && currentPresencePayload && document.visibilityState === 'visible') {
      channel.track(currentPresencePayload).catch(() => {});
    }
  }

  function triggerSilentWakeSync() {
    if (isLocalFile() || !navigator.onLine) return;
    if (document.visibilityState !== 'visible') return;

    const now = Date.now();
    if (now - lastWakeTs < 1800) return;
    lastWakeTs = now;

    // Small 350ms pause lets mobile Wi-Fi/4G finish waking up after screen unlock
    clearTimeout(wakeDelayTimer);
    wakeDelayTimer = setTimeout(async () => {
      if (document.visibilityState !== 'visible' || !navigator.onLine) return;
      try {
        await ensureRealtimeConnected();
        await Promise.all([pullProfiles(), refreshPendingCounts()]);
        if (typeof callbacks.onAppWake === 'function') {
          callbacks.onAppWake();
        }
      } catch (_) {}
    }, 350);
  }

  function startSilentHeartbeat() {
    if (silentPollInterval || isLocalFile()) return;
    silentPollInterval = setInterval(async () => {
      if (document.visibilityState !== 'visible' || !navigator.onLine) return;
      try {
        const sb = initClient();
        const socketDown =
          sb && sb.realtime && typeof sb.realtime.isConnected === 'function' && !sb.realtime.isConnected();
        if (!channel || !channelReady || socketDown) {
          await ensureRealtimeConnected();
        }
        if (typeof callbacks.onSilentPoll === 'function') {
          callbacks.onSilentPoll();
        }
      } catch (_) {}
    }, 22000);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      flushPendingPushes();
      if (channel && channelReady) channel.untrack().catch(() => {});
    } else {
      triggerSilentWakeSync();
    }
  });

  window.addEventListener('focus', () => {
    triggerSilentWakeSync();
  });

  window.addEventListener('pageshow', (e) => {
    if (e.persisted) triggerSilentWakeSync();
  });

  window.addEventListener('pagehide', () => {
    flushPendingPushes();
    if (channel && channelReady) channel.untrack().catch(() => {});
  });

  window.addEventListener('online', () => {
    triggerSilentWakeSync();
  });

  startSilentHeartbeat();

  window.FitCouple = window.FitCouple || {};
  window.FitCouple.Realtime = {
    configure(cbs) {
      callbacks = { ...callbacks, ...cbs };
    },
    checkUnlocked,
    unlockWithPassword,
    connectRealtimeAndSync,
    pullProfiles,
    refreshPendingCounts,
    mergeProfileState,
    schedulePushProfile,
    flushPendingPushes,
    hasLocalDiffFromCloud,
    setPresence,
    sendLoveMessage,
    ackMessage,
    consumePendingMessages,
    getPresence() {
      return presenceState;
    },
    getPendingCounts() {
      return pendingCounts;
    },
    playLoveChime
  };
})();