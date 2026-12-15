// Lazy-loaded Background Music (BGM) Player — MP3 + YouTube + YouTube Playlist + Spotify
// Loaded on-demand via Local HTTP Media Server (0 MB RAM when BGM is disabled).
window.__AGY_LAZY_BGM__ = function initBgmEngine(ctx) {
  if (window.__AGY_BGM_API__ && window.__AGY_BGM_CTX__ === ctx) {
    return window.__AGY_BGM_API__;
  }
  const {
    canonicalMediaKey,
    isSameMediaUrl,
    getState,
    resolveMediaUrl,
    applyTheme,
  } = ctx;

  function clearBgmUnlock() {
    if (window.__AGY_BGM_UNLOCK_AC__) {
      try { window.__AGY_BGM_UNLOCK_AC__.abort(); } catch (e) {}
      window.__AGY_BGM_UNLOCK_AC__ = null;
    }
  }

  function isBootOverlayVisible() {
    const ov = document.getElementById('agy-boot-overlay');
    return Boolean(ov && ov.style.display !== 'none' && !ov.classList.contains('done'));
  }

  function computeBgmVolume(st) {
    const base = Math.max(0, Math.min(1, ((st && st.bgmVol !== undefined) ? st.bgmVol : 35) / 100));
    return isBootOverlayVisible() ? base * 0.22 : base;
  }

  function emitBgmStatus(text, isError) {
    try {
      window.dispatchEvent(new CustomEvent('agy-bgm-status', {
        detail: { text: String(text || ''), isError: Boolean(isError) }
      }));
    } catch (e) {}
  }

  function isOnlineTrack(track) {
    if (!track || !track.url) return false;
    const u = String(track.url);
    return track.source === 'yt' || track.source === 'spotify' || u.startsWith('yt:') || u.startsWith('sp:');
  }

  function getActiveBgmTrack(st) {
    if (st && st.bgmTrack && st.bgmTrack.url) {
      if (Array.isArray(st.bgmList)) {
        const hit = st.bgmList.find((it) => isSameMediaUrl(it.url, st.bgmTrack.url));
        if (hit) {
          return Object.assign({}, hit, st.bgmTrack, {
            videoId: st.bgmTrack.videoId || hit.videoId || '',
            searchQuery: st.bgmTrack.searchQuery || hit.searchQuery || '',
            source: st.bgmTrack.source || hit.source || 'file',
            artist: st.bgmTrack.artist || hit.artist || ''
          });
        }
      }
      return st.bgmTrack;
    }
    if (st && Array.isArray(st.bgmList) && st.bgmList[0] && st.bgmList[0].url) {
      return st.bgmList[0];
    }
    return null;
  }

  function sendYtCommand(func, args) {
    const frame = document.getElementById('agy-bgm-yt-frame');
    if (!frame || !frame.contentWindow) return;
    try {
      frame.contentWindow.postMessage(JSON.stringify({
        event: 'command',
        func,
        args: Array.isArray(args) ? args : []
      }), '*');
    } catch (e) {}
  }

  function sendYtListeningHandshake() {
    const frame = document.getElementById('agy-bgm-yt-frame');
    if (!frame || !frame.contentWindow) return;
    try {
      frame.contentWindow.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), '*');
      sendYtCommand('addEventListener', ['onStateChange']);
      sendYtCommand('addEventListener', ['onError']);
    } catch (e) {}
  }

  function clearYtHandshakeTimers() {
    if (Array.isArray(window.__AGY_YT_TIMERS__)) {
      window.__AGY_YT_TIMERS__.forEach((t) => clearTimeout(t));
    }
    window.__AGY_YT_TIMERS__ = [];
  }

  function stopLocalBgmAudio() {
    clearBgmUnlock();
    const a = window.__AGY_BGM_AUDIO__;
    window.__AGY_BGM_AUDIO__ = null;
    if (a) {
      try {
        a.pause();
        a.removeAttribute('src');
        a.load();
      } catch (e) {}
    }
  }

  function stopYtBgmPlayer() {
    clearYtHandshakeTimers();
    window.__AGY_BGM_YT_VID__ = '';
    window.__AGY_BGM_YT_STATE__ = -1;
    window.__AGY_BGM_YT_READY__ = false;
    const frame = document.getElementById('agy-bgm-yt-frame');
    if (frame) {
      try { frame.remove(); } catch (e) {}
    }
  }

  function stopBgmAudio() {
    stopLocalBgmAudio();
    stopYtBgmPlayer();
    window.__AGY_BGM_CUR_KEY__ = '';
    window.__AGY_BGM_RESOLVE_TOKEN__ = (window.__AGY_BGM_RESOLVE_TOKEN__ || 0) + 1;
  }

  function syncBgmDucking() {
    const target = computeBgmVolume(getState());
    const a = window.__AGY_BGM_AUDIO__;
    if (a && !a.paused) {
      try {
        if (Math.abs(a.volume - target) > 0.015) a.volume = target;
      } catch (e) {}
    }
    if (window.__AGY_BGM_YT_VID__) {
      const ytVol = Math.round(target * 100);
      if (window.__AGY_BGM_YT_LAST_VOL__ !== ytVol) {
        window.__AGY_BGM_YT_LAST_VOL__ = ytVol;
        sendYtCommand('setVolume', [ytVol]);
      }
    }
  }

  function isBgmPlaying() {
    const st = getState();
    if (!st.bgmEnabled || window.__AGY_BGM_MANUAL_PAUSED__) return false;
    const a = window.__AGY_BGM_AUDIO__;
    if (a && !a.paused) return true;
    if (window.__AGY_BGM_YT_VID__) {
      return window.__AGY_BGM_YT_STATE__ === 1 || window.__AGY_BGM_YT_STATE__ === 3 || !window.__AGY_BGM_YT_READY__;
    }
    return false;
  }

  function stepBgmTrack(delta) {
    const cur = getState();
    const list = Array.isArray(cur.bgmList) ? cur.bgmList : [];
    if (list.length === 0) return null;
    const active = getActiveBgmTrack(cur);
    const curKey = active ? canonicalMediaKey(active.url) : '';
    let idx = list.findIndex((it) => canonicalMediaKey(it.url) === curKey);
    if (idx < 0) idx = 0;
    const nextIdx = ((idx + (delta || 1)) % list.length + list.length) % list.length;
    const nextItem = list[nextIdx];
    if (!nextItem) return null;
    window.__AGY_BGM_MANUAL_PAUSED__ = false;
    applyTheme({ bgmTrack: nextItem, bgmEnabled: true });
    emitBgmStatus(`กำลังเล่น: ${nextItem.name}`, false);
    return nextItem;
  }

  async function matchSpotifyTrackToYoutube(track, excludeIds) {
    const base = window.__AGY_MEDIA_BASE_URL__ ? String(window.__AGY_MEDIA_BASE_URL__).replace(/\/+$/, '') : '';
    if (!base || !track) return '';
    const query = (track.searchQuery || `${track.name || ''} official audio`).trim();
    if (!query) return '';
    try {
      const res = await fetch(`${base}/music/match`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query, excludeIds: Array.isArray(excludeIds) ? excludeIds : [] })
      });
      const data = await res.json();
      if (data && data.ok && data.videoId) {
        return String(data.videoId);
      }
    } catch (e) {}
    return '';
  }

  function persistMatchedVideoId(trackUrl, videoId) {
    if (!trackUrl || !videoId) return;
    const cur = getState();
    let changed = false;
    const nextList = (Array.isArray(cur.bgmList) ? cur.bgmList : []).map((it) => {
      if (isSameMediaUrl(it.url, trackUrl) && it.videoId !== videoId) {
        changed = true;
        return Object.assign({}, it, { videoId });
      }
      return it;
    });
    const patch = {};
    if (changed) patch.bgmList = nextList;
    if (cur.bgmTrack && isSameMediaUrl(cur.bgmTrack.url, trackUrl) && cur.bgmTrack.videoId !== videoId) {
      patch.bgmTrack = Object.assign({}, cur.bgmTrack, { videoId });
      changed = true;
    }
    if (changed) {
      applyTheme(patch, { debounceSave: true });
    }
  }

  function prefetchNextSpotifyTrack(st, activeTrack) {
    if (!st || !Array.isArray(st.bgmList) || st.bgmList.length <= 1 || !activeTrack) return;
    const curKey = canonicalMediaKey(activeTrack.url);
    const idx = st.bgmList.findIndex((it) => canonicalMediaKey(it.url) === curKey);
    if (idx < 0) return;
    const nextItem = st.bgmList[(idx + 1) % st.bgmList.length];
    if (!nextItem || nextItem.source !== 'spotify' || nextItem.videoId) return;
    if (window.__AGY_BGM_PREFETCHING__ === nextItem.url) return;
    window.__AGY_BGM_PREFETCHING__ = nextItem.url;
    matchSpotifyTrackToYoutube(nextItem, []).then((vid) => {
      if (window.__AGY_BGM_PREFETCHING__ === nextItem.url) window.__AGY_BGM_PREFETCHING__ = '';
      if (vid) persistMatchedVideoId(nextItem.url, vid);
    }).catch(() => {
      if (window.__AGY_BGM_PREFETCHING__ === nextItem.url) window.__AGY_BGM_PREFETCHING__ = '';
    });
  }

  function mountYtIframe(videoId) {
    stopLocalBgmAudio();
    clearYtHandshakeTimers();
    const prev = document.getElementById('agy-bgm-yt-frame');
    if (prev) {
      try { prev.remove(); } catch (e) {}
    }
    const iframe = document.createElement('iframe');
    iframe.id = 'agy-bgm-yt-frame';
    iframe.setAttribute('allow', 'autoplay; encrypted-media; picture-in-picture');
    iframe.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    iframe.setAttribute('aria-hidden', 'true');
    iframe.tabIndex = -1;
    iframe.style.cssText = 'position:fixed;left:-9999px;bottom:0;width:2px;height:2px;border:0;opacity:0.01;pointer-events:none;z-index:-1;';
    const origin = (window.location && window.location.origin && /^https?:\/\//i.test(window.location.origin))
      ? `&origin=${encodeURIComponent(window.location.origin)}`
      : '';
    iframe.src = `https://www.youtube.com/embed/${encodeURIComponent(videoId)}?enablejsapi=1&autoplay=1&playsinline=1&controls=0&rel=0&modestbranding=1${origin}`;
    window.__AGY_BGM_YT_VID__ = videoId;
    window.__AGY_BGM_YT_STATE__ = 3;
    window.__AGY_BGM_YT_READY__ = false;
    window.__AGY_BGM_YT_LAST_VOL__ = -1;

    iframe.addEventListener('load', () => {
      if (window.__AGY_BGM_YT_VID__ !== videoId) return;
      const vol = Math.round(computeBgmVolume(getState()) * 100);
      sendYtListeningHandshake();
      const t1 = setTimeout(() => {
        if (window.__AGY_BGM_YT_VID__ !== videoId) return;
        sendYtListeningHandshake();
        sendYtCommand('setVolume', [vol]);
        if (!window.__AGY_BGM_MANUAL_PAUSED__) sendYtCommand('playVideo', []);
      }, 280);
      const t2 = setTimeout(() => {
        if (window.__AGY_BGM_YT_VID__ !== videoId) return;
        if (!window.__AGY_BGM_YT_READY__) sendYtListeningHandshake();
        sendYtCommand('setVolume', [Math.round(computeBgmVolume(getState()) * 100)]);
        if (!window.__AGY_BGM_MANUAL_PAUSED__) sendYtCommand('playVideo', []);
      }, 950);
      window.__AGY_YT_TIMERS__ = [t1, t2];
    });

    (document.body || document.documentElement).appendChild(iframe);
  }

  function handleYtEmbedError(errorCode) {
    const cur = getState();
    const active = getActiveBgmTrack(cur);
    if (!cur.bgmEnabled || !active) return;
    const badVid = window.__AGY_BGM_YT_VID__;
    window.__AGY_BGM_ERR_STREAK__ = (window.__AGY_BGM_ERR_STREAK__ || 0) + 1;

    if (active.source === 'spotify' && badVid) {
      const map = window.__AGY_BGM_FAILED_VIDS__ || (window.__AGY_BGM_FAILED_VIDS__ = {});
      const key = canonicalMediaKey(active.url);
      const failed = Array.isArray(map[key]) ? map[key] : (map[key] = []);
      if (!failed.includes(badVid)) failed.push(badVid);
      if (failed.length <= 2) {
        emitBgmStatus(`คลิปติดลิขสิทธิ์ฝัง (code ${errorCode}) — กำลังหาแหล่งเล่นสำรองให้ "${active.name}"...`, false);
        const token = ++window.__AGY_BGM_RESOLVE_TOKEN__;
        matchSpotifyTrackToYoutube(active, failed).then((altVid) => {
          if (token !== window.__AGY_BGM_RESOLVE_TOKEN__) return;
          if (altVid && getState().bgmEnabled) {
            persistMatchedVideoId(active.url, altVid);
            mountYtIframe(altVid);
            emitBgmStatus(`กำลังเล่น: ${active.name}`, false);
          } else if (Array.isArray(getState().bgmList) && getState().bgmList.length > 1 && window.__AGY_BGM_ERR_STREAK__ < 6) {
            stepBgmTrack(1);
          } else {
            emitBgmStatus(`เพลง "${active.name}" ถูกเจ้าของลิขสิทธิ์ปิดการเล่นฝัง`, true);
          }
        });
        return;
      }
    }

    if (Array.isArray(cur.bgmList) && cur.bgmList.length > 1 && window.__AGY_BGM_ERR_STREAK__ < 6) {
      emitBgmStatus(`ข้าม "${active.name}" (ถูกจำกัดการฝัง code ${errorCode}) → เพลงถัดไป`, false);
      setTimeout(() => {
        if (getState().bgmEnabled) stepBgmTrack(1);
      }, 350);
    } else {
      emitBgmStatus(`ไม่สามารถเล่นเพลงนี้ได้ (YouTube code ${errorCode})`, true);
    }
  }

  function ensureYtMessageListener() {
    if (window.__AGY_YT_MSG_AC__) return;
    const ac = new AbortController();
    window.__AGY_YT_MSG_AC__ = ac;
    window.addEventListener('message', (ev) => {
      if (!ev || typeof ev.origin !== 'string' || !/^https:\/\/www\.youtube(?:-nocookie)?\.com$/i.test(ev.origin)) return;
      let data = ev.data;
      if (typeof data === 'string') {
        try { data = JSON.parse(data); } catch (e) { return; }
      }
      if (!data || typeof data !== 'object' || !window.__AGY_BGM_YT_VID__) return;

      if (data.event === 'onReady' || data.event === 'initialDelivery') {
        window.__AGY_BGM_YT_READY__ = true;
        const vol = Math.round(computeBgmVolume(getState()) * 100);
        window.__AGY_BGM_YT_LAST_VOL__ = vol;
        sendYtCommand('setVolume', [vol]);
        if (!window.__AGY_BGM_MANUAL_PAUSED__) sendYtCommand('playVideo', []);
      }

      if (data.event === 'onError') {
        handleYtEmbedError(data.info);
        return;
      }

      let pState = null;
      if (data.event === 'onStateChange' && typeof data.info === 'number') {
        pState = data.info;
      } else if (data.event === 'infoDelivery' && data.info && typeof data.info.playerState === 'number') {
        pState = data.info.playerState;
      }
      if (pState !== null) {
        window.__AGY_BGM_YT_READY__ = true;
        const prevState = window.__AGY_BGM_YT_STATE__;
        window.__AGY_BGM_YT_STATE__ = pState;
        if (pState === 1) {
          window.__AGY_BGM_ERR_STREAK__ = 0;
          syncBgmDucking();
          if (prevState !== 1) {
            emitBgmStatus('', false);
            prefetchNextSpotifyTrack(getState(), getActiveBgmTrack(getState()));
          }
        } else if (pState === 0 && prevState !== 0) {
          const cur = getState();
          if (!cur.bgmEnabled) return;
          if (cur.bgmLoop === 'all' && Array.isArray(cur.bgmList) && cur.bgmList.length > 1) {
            stepBgmTrack(1);
          } else {
            sendYtCommand('seekTo', [0, true]);
            sendYtCommand('playVideo', []);
          }
        }
      }
    }, { signal: ac.signal });
  }

  function syncBgmAudio(stOverride) {
    const st = stOverride || getState();
    const activeTrack = getActiveBgmTrack(st);
    const activeUrl = activeTrack ? activeTrack.url : '';
    if (!st.bgmEnabled || !activeUrl) {
      window.__AGY_BGM_MANUAL_PAUSED__ = false;
      stopBgmAudio();
      return;
    }

    const trackKey = canonicalMediaKey(activeUrl);

    if (isOnlineTrack(activeTrack)) {
      ensureYtMessageListener();
      stopLocalBgmAudio();
      const targetVid = activeTrack.videoId || (activeUrl.startsWith('yt:') ? activeUrl.slice(3).trim() : '');
      const needNewTrack = window.__AGY_BGM_CUR_KEY__ !== trackKey || (!window.__AGY_BGM_YT_VID__ && targetVid);

      if (needNewTrack) {
        window.__AGY_BGM_CUR_KEY__ = trackKey;
        if (targetVid) {
          mountYtIframe(targetVid);
          prefetchNextSpotifyTrack(st, activeTrack);
        } else {
          stopYtBgmPlayer();
          const token = (window.__AGY_BGM_RESOLVE_TOKEN__ || 0) + 1;
          window.__AGY_BGM_RESOLVE_TOKEN__ = token;
          emitBgmStatus(`กำลังจับคู่เสียง "${activeTrack.name}"...`, false);
          matchSpotifyTrackToYoutube(activeTrack, []).then((vid) => {
            if (token !== window.__AGY_BGM_RESOLVE_TOKEN__) return;
            const latest = getState();
            if (!latest.bgmEnabled) return;
            if (vid) {
              persistMatchedVideoId(activeTrack.url, vid);
              mountYtIframe(vid);
              emitBgmStatus(`กำลังเล่น: ${activeTrack.name}`, false);
              prefetchNextSpotifyTrack(latest, Object.assign({}, activeTrack, { videoId: vid }));
            } else {
              emitBgmStatus(`ไม่พบเสียงสำหรับ "${activeTrack.name}" — ข้ามเพลงถัดไป`, true);
              if (Array.isArray(latest.bgmList) && latest.bgmList.length > 1) {
                setTimeout(() => stepBgmTrack(1), 400);
              }
            }
          });
        }
      } else {
        syncBgmDucking();
        if (window.__AGY_BGM_MANUAL_PAUSED__) {
          sendYtCommand('pauseVideo', []);
        } else if (window.__AGY_BGM_YT_STATE__ === 2) {
          sendYtCommand('playVideo', []);
        }
      }
      return;
    }

    stopYtBgmPlayer();
    const resolved = resolveMediaUrl(activeUrl);
    if (!resolved) {
      stopBgmAudio();
      return;
    }
    let audio = window.__AGY_BGM_AUDIO__;
    const needNewTrack = !audio || window.__AGY_BGM_CUR_KEY__ !== trackKey;
    if (needNewTrack) {
      stopLocalBgmAudio();
      audio = new Audio(resolved);
      audio.preload = 'auto';
      audio.volume = computeBgmVolume(st);
      audio.loop = (st.bgmLoop !== 'all') || !(Array.isArray(st.bgmList) && st.bgmList.length > 1);
      audio.addEventListener('ended', () => {
        const cur = getState();
        if (!cur.bgmEnabled || cur.bgmLoop !== 'all' || !Array.isArray(cur.bgmList) || cur.bgmList.length <= 1) return;
        stepBgmTrack(1);
      });
      window.__AGY_BGM_AUDIO__ = audio;
      window.__AGY_BGM_CUR_KEY__ = trackKey;
    } else {
      audio.volume = computeBgmVolume(st);
      audio.loop = (st.bgmLoop !== 'all') || !(Array.isArray(st.bgmList) && st.bgmList.length > 1);
    }

    if (window.__AGY_BGM_MANUAL_PAUSED__) {
      if (!audio.paused) {
        try { audio.pause(); } catch (e) {}
      }
      return;
    }
    if (audio.paused) {
      const p = audio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          clearBgmUnlock();
          const ac = new AbortController();
          window.__AGY_BGM_UNLOCK_AC__ = ac;
          const retry = () => {
            clearBgmUnlock();
            if (!window.__AGY_BGM_MANUAL_PAUSED__ && window.__AGY_BGM_AUDIO__ && getState().bgmEnabled) {
              window.__AGY_BGM_AUDIO__.volume = computeBgmVolume(getState());
              window.__AGY_BGM_AUDIO__.play().catch(() => {});
            }
          };
          window.addEventListener('pointerdown', retry, { once: true, capture: true, signal: ac.signal });
          window.addEventListener('keydown', retry, { once: true, capture: true, signal: ac.signal });
        });
      }
    }
  }

  function toggleBgmPlayPause() {
    const st = getState();
    const activeTrack = getActiveBgmTrack(st);
    if (!activeTrack) return false;
    if (!st.bgmEnabled) {
      window.__AGY_BGM_MANUAL_PAUSED__ = false;
      applyTheme({ bgmEnabled: true, bgmTrack: activeTrack });
      return true;
    }
    if (isOnlineTrack(activeTrack)) {
      if (!window.__AGY_BGM_MANUAL_PAUSED__ && window.__AGY_BGM_YT_VID__) {
        window.__AGY_BGM_MANUAL_PAUSED__ = true;
        window.__AGY_BGM_YT_STATE__ = 2;
        sendYtCommand('pauseVideo', []);
        return false;
      }
      window.__AGY_BGM_MANUAL_PAUSED__ = false;
      if (window.__AGY_BGM_YT_VID__) {
        sendYtCommand('playVideo', []);
        window.__AGY_BGM_YT_STATE__ = 1;
      } else {
        syncBgmAudio(st);
      }
      return true;
    }
    const a = window.__AGY_BGM_AUDIO__;
    if (a && !a.paused) {
      window.__AGY_BGM_MANUAL_PAUSED__ = true;
      try { a.pause(); } catch (e) {}
      return false;
    }
    window.__AGY_BGM_MANUAL_PAUSED__ = false;
    syncBgmAudio(st);
    return true;
  }

  async function syncMusicFromLink(rawUrl, options) {
    const opts = options || {};
    const base = window.__AGY_MEDIA_BASE_URL__ ? String(window.__AGY_MEDIA_BASE_URL__).replace(/\/+$/, '') : '';
    if (!base) {
      return { ok: false, error: 'Media Server ยังไม่พร้อม (กรุณารีสตาร์ท Daemon)' };
    }
    const cleanUrl = String(rawUrl || '').trim();
    if (!cleanUrl) {
      return { ok: false, error: 'กรุณาวางลิงก์ YouTube หรือ Spotify' };
    }
    try {
      const res = await fetch(`${base}/music/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ url: cleanUrl })
      });
      const data = await res.json();
      if (!data || !data.ok || !Array.isArray(data.tracks) || data.tracks.length === 0) {
        return { ok: false, error: (data && data.error) || 'ไม่พบเพลงจากลิงก์นี้' };
      }
      const incoming = data.tracks.map((t, i) => ({
        url: String(t.url || (t.videoId ? `yt:${t.videoId}` : '')),
        name: String(t.name || t.title || 'Track'),
        source: String(t.source || (data.provider === 'spotify' ? 'spotify' : 'yt')),
        videoId: String(t.videoId || ''),
        searchQuery: String(t.searchQuery || ''),
        artist: String(t.artist || ''),
        addedAt: Date.now() + i
      })).filter((t) => t.url);

      if (incoming.length === 0) {
        return { ok: false, error: 'ไม่พบเพลงที่รองรับจากลิงก์นี้' };
      }

      const cur = getState();
      let nextList;
      if (opts.append) {
        const existing = Array.isArray(cur.bgmList) ? cur.bgmList.slice() : [];
        const seen = new Set(existing.map((it) => canonicalMediaKey(it.url)));
        incoming.forEach((it) => {
          const k = canonicalMediaKey(it.url);
          if (!seen.has(k)) {
            seen.add(k);
            existing.push(it);
          }
        });
        nextList = existing;
      } else {
        const localOnly = (Array.isArray(cur.bgmList) ? cur.bgmList : []).filter((it) => !isOnlineTrack(it));
        nextList = incoming.concat(localOnly);
      }

      const firstTrack = incoming[0];
      const nextLoop = incoming.length > 1 ? 'all' : cur.bgmLoop;
      window.__AGY_BGM_MANUAL_PAUSED__ = false;
      window.__AGY_BGM_ERR_STREAK__ = 0;
      applyTheme({
        bgmList: nextList,
        bgmTrack: firstTrack,
        bgmEnabled: true,
        bgmLoop: nextLoop
      });
      return {
        ok: true,
        provider: data.provider,
        kind: data.kind,
        playlistName: data.playlistName || firstTrack.name,
        count: incoming.length,
        firstTrack
      };
    } catch (e) {
      return { ok: false, error: 'เชื่อมต่อตัวดึงเพลงไม่สำเร็จ กรุณาลองใหม่อีกครั้ง' };
    }
  }

  const api = {
    syncBgmAudio,
    stopBgmAudio,
    syncBgmDucking,
    toggleBgmPlayPause,
    isBgmPlaying,
    stepBgmTrack,
    syncMusicFromLink
  };
  window.__AGY_BGM_CTX__ = ctx;
  window.__AGY_BGM_API__ = api;
  return api;
};
