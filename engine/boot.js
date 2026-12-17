window.__AGY_LAZY_BOOT__ = function(ctx, forceReplay = false) {
  const {
    BOOT_ASSETS,
    escapeHtml,
    getState,
    resolveMediaUrl,
    sanitizeCssUrl,
    clearBootTimers,
    stopBootAudio,
    applyVoiceToneFilter,
    teardownBootOverlay,
    scheduleRevealWhenReady,
  } = ctx;
  function mountBootSequence(forceReplay = false) {
    const st = getState();
    if (!forceReplay && (!st.bootIntro || window.__AGY_BOOT_PLAYED__)) {
      return;
    }
    teardownBootOverlay();

    const safeEsc = typeof escapeHtml === 'function'
      ? escapeHtml
      : (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const playerName = String(
      st.bootPlayerName || (st.bootOperatorName && st.bootOperatorName !== 'OPERATOR' ? st.bootOperatorName : '') || 'Player'
    ).trim() || 'Player';
    const playerUid = String(st.bootPlayerUid || st.bootOperatorUid || 'AGY-0001').trim() || 'AGY-0001';
    const playerTitle = String(st.bootPlayerTitle || 'Shadow Monarch').trim() || 'Shadow Monarch';
    const sfxEnabled = st.bootSfxEnabled !== false;
    const sfxVolNorm = Math.max(0, Math.min(1, (st.bootSfxVol ?? 66) / 100));
    const sfxStyle = st.bootSfxStyle || 'real';
    const sfxGritNorm = Math.max(0, Math.min(1, (st.bootSfxGrit ?? 72) / 100));
    const sfxRevNorm = Math.max(0, Math.min(1, (st.bootSfxReverb ?? 65) / 100));
    const sfxRevScale = 0.58 + sfxRevNorm * 0.85;
    const bootVoiceVolNorm = Math.max(0, Math.min(1, (st.bootVoiceVol ?? 92) / 100));
    const voiceMode = st.bootVoiceMode || 'scifi';
    const voiceTone = st.bootVoiceTone || 'normal';
    const voicePitchPct = Math.max(65, Math.min(125, Number(st.bootVoicePitch) || 100));
    const voiceRate = voicePitchPct / 100;
    const customVoices = st.bootVoices || {};
    const customSfxFiles = st.bootSfxFiles || {};
    function pickBootVoiceUrl(num) {
      const c = customVoices['v' + num];
      if (c && c.url) return resolveMediaUrl(c.url);
      if (voiceMode === 'male') return resolveMediaUrl(`assets/voice/system_male_voice${num}.wav`);
      if (voiceMode === 'raw') return resolveMediaUrl(`assets/voice/akari_raw/akari_voice${num}.mp3`);
      if (voiceMode === 'tawa') return resolveMediaUrl(`assets/voice/tawa_voice${num}.mp3`);
      return resolveMediaUrl(`assets/voice/akari_scifi_voice${num}.mp3`);
    }
    const defaultSfxMap = {
      os: 'assets/sfx/sfx_os_boot.mp3',
      transition: 'assets/sfx/sfx_transition.mp3',
      scan: 'assets/sfx/sfx_ui_scan.mp3',
      impact: 'assets/sfx/sfx_impact.mp3'
    };
    const sfxUrls = {};
    ['os', 'transition', 'scan', 'impact'].forEach((k) => {
      const c = customSfxFiles[k];
      sfxUrls[k] = resolveMediaUrl((c && c.url) ? c.url : defaultSfxMap[k]);
    });
    const isRealSfx = sfxStyle === 'real';

    const rawBootBg = st.bootBg;
    const customBootBg = typeof rawBootBg === 'string'
      ? rawBootBg.trim()
      : (rawBootBg && rawBootBg.url ? String(rawBootBg.url).trim() : '');
    const isBootVideo = Boolean(
      customBootBg && (
        (rawBootBg && typeof rawBootBg === 'object' && rawBootBg.kind === 'video') ||
        /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(customBootBg) ||
        /^data:video\//i.test(customBootBg)
      )
    );
    const defaultBootBgUrl = resolveMediaUrl(BOOT_ASSETS.starfieldBg || 'assets/starfield-boot-bg.jpg');
    const resolvedBootBgUrl = resolveMediaUrl(customBootBg || BOOT_ASSETS.starfieldBg || 'assets/starfield-boot-bg.jpg');
    const starfieldUrl = sanitizeCssUrl(isBootVideo ? defaultBootBgUrl : resolvedBootBgUrl);
    const iconColorUrl = resolveMediaUrl(BOOT_ASSETS.agyColorIcon || 'assets/agy-icon-color.png');
    const voiceUrls = {
      1: pickBootVoiceUrl(1),
      2: pickBootVoiceUrl(2),
      3: pickBootVoiceUrl(3),
      4: pickBootVoiceUrl(4)
    };
    const voiceDurs = { 1: 0, 2: 0, 3: 0, 4: 0 };
    [2, 3, 4].forEach((n) => {
      try {
        if (!voiceUrls[n]) return;
        const probe = new Audio();
        probe.preload = 'metadata';
        probe.onloadedmetadata = () => {
          if (Number.isFinite(probe.duration) && probe.duration > 0) {
            voiceDurs[n] = probe.duration;
          }
          probe.src = '';
        };
        probe.src = voiceUrls[n];
      } catch (e) {}
    });

    const bootStyle = document.createElement('style');
    bootStyle.id = 'agy-boot-styles';
    bootStyle.textContent = `
      #agy-boot-overlay {
        position: fixed;
        inset: 0;
        z-index: 2147483000;
        background: #000000;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        padding: 22px 30px;
        font-family: ui-monospace, 'JetBrains Mono', 'Cascadia Mono', Consolas, monospace;
        color: #f4f4f5;
        overflow: hidden;
        transition: background-color 0.6s ease, opacity 0.65s ease;
        user-select: none;
      }
      #agy-boot-overlay.hud-mode { background: #050507; }
      #agy-boot-overlay.done { opacity: 0; pointer-events: none; }
      #agy-boot-overlay.done.instant { display: none; transition: none; }

      #agy-boot-overlay .agy-boot-starfield {
        position: absolute;
        inset: -8px;
        z-index: 0;
        background: url("${starfieldUrl}") center center / cover no-repeat;
        filter: blur(1.2px) brightness(0.62) contrast(1.08);
        opacity: 0;
        transition: opacity 0.85s ease;
        pointer-events: none;
      }
      #agy-boot-overlay.hud-mode .agy-boot-starfield { opacity: 0.55; }
      #agy-boot-overlay .agy-boot-bg-video {
        position: absolute;
        inset: -8px;
        width: calc(100% + 16px);
        height: calc(100% + 16px);
        object-fit: cover;
        z-index: 0;
        filter: blur(1.2px) brightness(0.62) contrast(1.08);
        opacity: 0;
        transition: opacity 0.85s ease;
        pointer-events: none;
      }
      #agy-boot-overlay.hud-mode .agy-boot-bg-video { opacity: 0.55; }
      #agy-boot-overlay .agy-boot-vignette {
        position: absolute;
        inset: 0;
        z-index: 0;
        background: radial-gradient(circle at 50% 48%, rgba(4,4,6,0.25) 20%, rgba(4,4,6,0.74) 100%);
        opacity: 0;
        transition: opacity 0.85s ease;
        pointer-events: none;
      }
      #agy-boot-overlay.hud-mode .agy-boot-vignette { opacity: 1; }
      #agy-boot-overlay .agy-splash-sheen {
        position: absolute;
        inset: -30%;
        z-index: 3;
        pointer-events: none;
        transform: translateX(-85%);
        background: linear-gradient(112deg, transparent 38%, rgba(255,255,255,0.06) 48%, rgba(255,255,255,0.14) 50%, rgba(255,255,255,0.05) 52%, transparent 62%);
      }
      #agy-boot-overlay .agy-splash-sheen.run { animation: agyDiagSheen 1.25s cubic-bezier(0.25,0.1,0.25,1) forwards; }
      @keyframes agyDiagSheen { from { transform: translateX(-85%); } to { transform: translateX(85%); } }

      #agy-boot-overlay .agy-hud-scanline {
        position: absolute; left: 0; right: 0; height: 46px; z-index: 4; pointer-events: none; opacity: 0;
        background: linear-gradient(180deg, transparent, rgba(56,189,248,0.18), transparent);
      }
      #agy-boot-overlay .agy-hud-scanline.sweep { animation: agyHudScan 0.85s ease-out forwards; }
      @keyframes agyHudScan {
        0% { top: 8%; opacity: 0; }
        25% { opacity: 1; }
        100% { top: 92%; opacity: 0; }
      }

      #agy-flash-curtain {
        position: fixed;
        inset: 0;
        z-index: 2147483001;
        pointer-events: none;
        opacity: 0;
        background: radial-gradient(circle at 82% 85%, rgba(255,255,255,0.96) 0%, rgba(212,212,216,0.78) 48%, rgba(161,161,170,0.55) 100%);
      }
      #agy-flash-curtain.burst { animation: agyFlashBurst 1.15s cubic-bezier(0.22,1,0.36,1) forwards; }
      @keyframes agyFlashBurst { 0% { opacity: 0; } 28% { opacity: 0.92; } 100% { opacity: 0; } }

      #agy-boot-overlay .agy-boot-header,
      #agy-boot-overlay .agy-boot-footer {
        position: relative; z-index: 5; display: flex; justify-content: space-between;
        font-size: 10.5px; letter-spacing: 0.14em; color: #71717a; opacity: 0; transition: opacity 0.45s ease;
      }
      #agy-boot-overlay .agy-boot-header { align-items: flex-start; }
      #agy-boot-overlay .agy-boot-footer { align-items: center; padding-bottom: 18px; }
      #agy-boot-overlay.hud-mode .agy-boot-header,
      #agy-boot-overlay.hud-mode .agy-boot-footer { opacity: 1; }

      #agy-boot-overlay .agy-boot-brand { display: flex; flex-direction: column; gap: 3px; }
      #agy-boot-overlay .agy-boot-brand strong {
        font-size: 14px; color: #f0f9ff; letter-spacing: 0.16em;
        font-family: 'Segoe UI', system-ui, -apple-system, sans-serif; font-weight: 700;
        text-shadow: 0 0 10px rgba(56, 189, 248, 0.72);
      }
      #agy-boot-overlay .agy-boot-brand .sub-line { font-size: 9px; color: #7dd3fc; letter-spacing: 0.22em; }
      #agy-boot-overlay .agy-boot-rev { margin-top: 10px; font-size: 9.5px; color: #64748b; display: flex; align-items: center; gap: 8px; }
      #agy-boot-overlay .agy-boot-rev .blue-rev { color: #38bdf8; text-shadow: 0 0 8px rgba(56,189,248,0.6); }

      #agy-boot-overlay .agy-boot-skip {
        cursor: pointer; background: rgba(14, 116, 204, 0.12); border: 1px solid rgba(125, 211, 252, 0.38); color: #bae6fd;
        padding: 4px 10px; font-family: inherit; font-size: 10.5px; letter-spacing: 0.16em; transition: all 0.15s ease;
        box-shadow: 0 0 10px rgba(56, 189, 248, 0.18);
      }
      #agy-boot-overlay .agy-boot-skip:hover { color: #ffffff; border-color: #7dd3fc; box-shadow: 0 0 16px rgba(56, 189, 248, 0.55); }

      #agy-boot-overlay .agy-boot-stage-wrap {
        position: relative; z-index: 5; flex: 1; display: flex; align-items: center; justify-content: center;
      }
      #agy-boot-overlay .agy-boot-stage {
        display: none; flex-direction: column; align-items: center; text-align: center; max-width: 560px; width: 100%;
      }
      #agy-boot-overlay .agy-boot-stage.active { display: flex; }

      #agy-boot-overlay .agy-stagger-char {
        display: inline-block; opacity: 0; transform: translateY(2px); filter: blur(1.5px);
        animation: agyCharFadeIn 0.24s cubic-bezier(0.22,1,0.36,1) forwards;
      }
      #agy-boot-overlay .agy-stagger-space { display: inline-block; width: 0.32em; }
      @keyframes agyCharFadeIn { to { opacity: 1; transform: translateY(0); filter: blur(0); } }
      #agy-boot-overlay .wipe-out { opacity: 0; transition: opacity 0.28s ease; }
      #agy-boot-overlay .stage-fade-out { opacity: 0 !important; transform: scale(1.06); transition: opacity 0.58s ease, transform 0.58s cubic-bezier(0.22,1,0.36,1); }
      #agy-boot-overlay .agy-welcome-reveal { opacity: 0; transform: translateY(6px); animation: agyWelcomeIn 0.48s cubic-bezier(0.22,1,0.36,1) forwards; }
      @keyframes agyWelcomeIn { to { opacity: 1; transform: translateY(0); } }

      #agy-boot-overlay .agy-splash-logo {
        width: 68px; height: 68px; object-fit: contain; margin-bottom: 16px; opacity: 0;
        filter: drop-shadow(0 0 22px rgba(255,255,255,0.18)); animation: agySplashFade 2.5s ease forwards;
      }
      #agy-boot-overlay .agy-splash-wordmark {
        font-family: 'Segoe UI', system-ui, sans-serif; font-size: 15px; font-weight: 700; letter-spacing: 0.42em;
        color: #ffffff; margin-bottom: 5px; opacity: 0; animation: agySplashFade 2.5s ease 0.15s forwards;
      }
      #agy-boot-overlay .agy-splash-caption {
        font-size: 9px; letter-spacing: 0.36em; color: #71717a; opacity: 0; animation: agySplashFade 2.5s ease 0.25s forwards;
      }
      @keyframes agySplashFade {
        0% { opacity: 0; transform: scale(0.95); }
        20% { opacity: 1; transform: scale(1); }
        76% { opacity: 1; }
        100% { opacity: 0; }
      }

      #agy-boot-overlay .agy-hud-title {
        font-family: 'Segoe UI', 'Leelawadee UI', 'Noto Sans Thai', system-ui, sans-serif; font-size: 24px; font-weight: 600; letter-spacing: 0.08em; color: #f0f9ff;
        text-shadow: 0 0 12px rgba(56, 189, 248, 0.65);
      }
      #agy-boot-overlay .agy-hud-subtitle { font-size: 10.5px; letter-spacing: 0.34em; color: #7dd3fc; margin-bottom: 18px; text-shadow: 0 0 8px rgba(56,189,248,0.45); }
      #agy-boot-overlay .agy-hud-btn {
        position: relative; overflow: hidden; cursor: pointer; background: rgba(14, 116, 204, 0.16);
        border: 1px solid rgba(125, 211, 252, 0.68); color: #f0f9ff; padding: 9px 26px;
        font-family: inherit; font-size: 11px; letter-spacing: 0.2em; transition: border-color 0.2s ease, color 0.2s ease, box-shadow 0.2s ease;
        box-shadow: 0 0 14px rgba(56, 189, 248, 0.24), inset 0 0 12px rgba(37, 99, 235, 0.22);
      }
      #agy-boot-overlay .agy-hud-btn::before {
        content: ''; position: absolute; inset: 0; background: linear-gradient(90deg, #38bdf8, #bae6fd, #38bdf8); transform: scaleX(0); transform-origin: left center;
        transition: transform 0.28s cubic-bezier(0.22,1,0.36,1); z-index: 0;
      }
      #agy-boot-overlay .agy-hud-btn span { position: relative; z-index: 1; }
      #agy-boot-overlay .agy-hud-btn:hover::before,
      #agy-boot-overlay .agy-hud-btn.triggered::before { transform: scaleX(1); }
      #agy-boot-overlay .agy-hud-btn:hover,
      #agy-boot-overlay .agy-hud-btn.triggered { color: #020817; border-color: #e0f2fe; box-shadow: 0 0 22px rgba(56, 189, 248, 0.78); }
      #agy-boot-overlay .agy-hud-hint { margin-top: 12px; font-size: 9.5px; color: #93c5fd; opacity: 0.78; letter-spacing: 0.12em; }

      #agy-boot-overlay .agy-sys-box {
        position: relative;
        width: min(460px, 92vw);
        margin-bottom: 10px;
        padding: 4px 6px;
        border-left: 2px solid rgba(56, 189, 248, 0.72);
        border-right: 2px solid rgba(56, 189, 248, 0.72);
        box-shadow: inset 10px 0 18px -12px rgba(56, 189, 248, 0.55), inset -10px 0 18px -12px rgba(56, 189, 248, 0.55);
      }
      #agy-boot-overlay .agy-sys-box::before,
      #agy-boot-overlay .agy-sys-box::after {
        content: '';
        position: absolute;
        left: -16px;
        right: -16px;
        height: 4px;
        background: linear-gradient(90deg, rgba(56,189,248,0.18), #38bdf8 12%, #e0f2fe 50%, #38bdf8 88%, rgba(56,189,248,0.18));
        border-radius: 2px;
        box-shadow: 0 0 10px #38bdf8, 0 0 24px rgba(37, 99, 235, 0.9), 0 0 4px #ffffff;
        pointer-events: none;
      }
      #agy-boot-overlay .agy-sys-box::before { top: -2px; }
      #agy-boot-overlay .agy-sys-box::after { bottom: -2px; }

      #agy-boot-overlay .agy-sys-panel,
      #agy-boot-overlay .agy-id-table {
        width: 100%;
        padding: 16px 20px 18px 20px;
        display: flex;
        flex-direction: column;
        align-items: center;
        text-align: center;
        gap: 8px;
        font-size: 11px;
        background: radial-gradient(circle at 50% 18%, rgba(14, 116, 204, 0.24) 0%, rgba(2, 8, 22, 0.88) 76%),
                    repeating-linear-gradient(135deg, rgba(56, 189, 248, 0.04) 0 1px, transparent 1px 18px),
                    rgba(3, 10, 26, 0.88);
        border: 1px solid rgba(186, 230, 253, 0.62);
        box-shadow: inset 0 0 26px rgba(37, 99, 235, 0.28), 0 0 22px rgba(56, 189, 248, 0.22);
      }
      #agy-boot-overlay .agy-sys-head {
        width: 100%;
        display: flex;
        align-items: stretch;
        gap: 8px;
        margin-bottom: 8px;
        padding-bottom: 8px;
        border-bottom: 1px solid rgba(125, 211, 252, 0.22);
      }
      #agy-boot-overlay .agy-sys-excl {
        width: 32px;
        height: 30px;
        display: flex;
        align-items: center;
        justify-content: center;
        border: 1px solid rgba(186, 230, 253, 0.62);
        background: rgba(14, 116, 204, 0.14);
        box-shadow: inset 0 0 10px rgba(56, 189, 248, 0.22), 0 0 8px rgba(56, 189, 248, 0.25);
        flex-shrink: 0;
      }
      #agy-boot-overlay .agy-sys-excl span {
        width: 19px;
        height: 19px;
        border-radius: 50%;
        border: 1.5px solid #e0f2fe;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 12px;
        font-weight: 700;
        color: #f0f9ff;
        text-shadow: 0 0 8px #38bdf8;
        box-shadow: 0 0 8px rgba(56, 189, 248, 0.55);
      }
      #agy-boot-overlay .agy-sys-notif {
        flex: 1;
        display: flex;
        align-items: center;
        justify-content: center;
        border: 1px solid rgba(186, 230, 253, 0.62);
        background: rgba(14, 116, 204, 0.12);
        color: #f0f9ff;
        font-size: 12.5px;
        font-weight: 700;
        letter-spacing: 0.30em;
        text-shadow: 0 0 10px rgba(56, 189, 248, 0.9), 0 0 2px #ffffff;
        box-shadow: inset 0 0 12px rgba(56, 189, 248, 0.20), 0 0 10px rgba(56, 189, 248, 0.22);
      }
      #agy-boot-overlay .agy-id-rows { width: 100%; display: flex; flex-direction: column; gap: 9px; margin-bottom: 12px; }
      #agy-boot-overlay .agy-id-row {
        width: 100%;
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding-bottom: 5px;
        border-bottom: 1px solid rgba(56, 189, 248, 0.14);
      }
      #agy-boot-overlay .agy-id-row:last-child { padding-bottom: 0; border-bottom: none; }
      #agy-boot-overlay .agy-id-row span:first-child { color: #93c5fd; letter-spacing: 0.12em; text-shadow: 0 0 6px rgba(56, 189, 248, 0.35); }
      #agy-boot-overlay .agy-id-row span:last-child { color: #f0f9ff; font-weight: 600; letter-spacing: 0.14em; text-shadow: 0 0 8px rgba(56, 189, 248, 0.62); }

      #agy-boot-overlay .agy-icon-morph-box { position: relative; width: 112px; height: 112px; margin: 8px 0 14px; display: flex; align-items: center; justify-content: center; }
      #agy-boot-overlay .agy-icon-outline-svg { position: absolute; inset: 0; width: 100%; height: 100%; transition: opacity 0.45s ease; }
      #agy-boot-overlay .agy-icon-outline-svg.fade-stroke { opacity: 0; }
      #agy-boot-overlay .agy-icon-outline-path { fill: none; stroke: url(#agyBootStrokeGrad); stroke-width: 3.2; stroke-linecap: round; stroke-linejoin: round; filter: drop-shadow(0 0 6px rgba(255,255,255,0.28)); }
      #agy-boot-overlay .agy-icon-outline-path.trace { animation: agyTraceOutline 1.05s cubic-bezier(0.35,0.05,0.25,1) forwards; }
      @keyframes agyTraceOutline { to { stroke-dashoffset: 0; } }
      #agy-boot-overlay .agy-icon-color-fill {
        position: absolute; inset: 0; width: 100%; height: 100%; display: block; object-fit: fill;
        clip-path: inset(85% 0 0 0); opacity: 0;
        transition: clip-path 1.05s cubic-bezier(0.35,0.05,0.25,1), opacity 0.12s ease, filter 0.45s ease;
      }
      #agy-boot-overlay .agy-icon-color-fill.filled { clip-path: inset(13% 0 0 0); opacity: 1; filter: drop-shadow(0 0 14px rgba(59,130,246,0.28)); }

      #agy-boot-overlay .agy-dot-grid-small { font-size: 10px; letter-spacing: 0.48em; color: #7dd3fc; opacity: 0.75; line-height: 1.8; }
      #agy-boot-overlay .agy-hex-column {
        position: absolute; right: 36px; top: 50%; transform: translateY(-50%); font-size: 9.5px; line-height: 1.85;
        color: rgba(125, 211, 252, 0.38); letter-spacing: 0.16em; text-align: right; pointer-events: none; opacity: 0; transition: opacity 0.3s ease;
      }
      #agy-boot-overlay .agy-hex-column.visible { opacity: 1; }

      #agy-boot-overlay .agy-verify-ring-stage { position: relative; width: 310px; height: 310px; display: flex; align-items: center; justify-content: center; margin: 4px 0; }
      #agy-boot-overlay .agy-arc-svg { position: absolute; inset: 0; width: 100%; height: 100%; animation: agySpinCW 4.2s linear infinite; filter: drop-shadow(0 0 10px rgba(56, 189, 248, 0.75)); }
      #agy-boot-overlay .agy-arc-svg-inner { position: absolute; inset: 24px; width: calc(100% - 48px); height: calc(100% - 48px); animation: agySpinCCW 5.5s linear infinite; }
      #agy-boot-overlay .agy-orbit-dots { position: absolute; inset: 36px; border-radius: 50%; animation: agySpinCW 3.4s linear infinite; }
      #agy-boot-overlay .agy-orbit-dot { position: absolute; width: 5px; height: 5px; border-radius: 50%; background: #38bdf8; box-shadow: 0 0 8px #38bdf8; }
      #agy-boot-overlay .agy-orbit-dot.w { background: #e0f2fe; width: 3.5px; height: 3.5px; }
      @keyframes agySpinCW { to { transform: rotate(360deg); } }
      @keyframes agySpinCCW { to { transform: rotate(-360deg); } }

      #agy-boot-overlay .agy-welcome-eyebrow { font-size: 14px; font-weight: 700; letter-spacing: 0.28em; color: #bae6fd; margin-bottom: 10px; text-shadow: 0 0 8px rgba(56,189,248,0.6); }
      #agy-boot-overlay .agy-welcome-solid-box {
        background: rgba(14, 116, 204, 0.24); color: #f0f9ff; border: 1px solid rgba(186, 230, 253, 0.75);
        padding: 5px 20px; font-family: 'Segoe UI', system-ui, sans-serif;
        font-size: 17px; font-weight: 800; letter-spacing: 0.18em; margin-bottom: 16px;
        text-shadow: 0 0 12px rgba(56, 189, 248, 0.9); box-shadow: 0 0 24px rgba(56, 189, 248, 0.36), inset 0 0 12px rgba(56, 189, 248, 0.22);
      }
      #agy-boot-overlay .agy-welcome-flare-wrap { position: relative; width: 240px; height: 54px; display: flex; align-items: center; justify-content: center; margin-bottom: 8px; }
      #agy-boot-overlay .agy-welcome-flare-wrap img { width: 46px; height: 46px; object-fit: contain; position: relative; z-index: 2; filter: drop-shadow(0 0 14px rgba(56,189,248,0.55)); }

      #agy-boot-overlay .agy-bottom-progress-track {
        position: absolute; left: 50%; transform: translateX(-50%); width: 33.33vw; max-width: 440px;
        bottom: 4px; height: 2px; background: rgba(56, 189, 248, 0.18);
      }
      #agy-boot-overlay .agy-bottom-progress-bar { width: 0%; height: 100%; background: linear-gradient(90deg, #38bdf8, #e0f2fe); box-shadow: 0 0 10px #38bdf8; transition: width 0.55s cubic-bezier(0.22,1,0.36,1); }
      #agy-boot-overlay .agy-eq-bars { display: inline-flex; align-items: flex-end; gap: 2px; height: 11px; margin-right: 10px; }
      #agy-boot-overlay .agy-eq-bars span { width: 2px; background: #60a5fa; animation: agyEqPulse 0.9s ease-in-out infinite alternate; }
      #agy-boot-overlay .agy-eq-bars span:nth-child(2) { animation-delay: 0.2s; }
      #agy-boot-overlay .agy-eq-bars span:nth-child(3) { animation-delay: 0.4s; }
      @keyframes agyEqPulse { from { height: 3px; opacity: 0.45; } to { height: 11px; opacity: 1; } }
    `;
    document.head.appendChild(bootStyle);

    const flashCurtain = document.createElement('div');
    flashCurtain.id = 'agy-flash-curtain';
    document.body.appendChild(flashCurtain);

    const overlay = document.createElement('section');
    overlay.id = 'agy-boot-overlay';
    overlay.setAttribute('aria-label', 'Boot Sequence');
    overlay.innerHTML = `
      <div class="agy-boot-starfield"></div>
      ${isBootVideo ? `<video class="agy-boot-bg-video" id="agy-boot-bg-video" autoplay muted loop playsinline preload="auto" src="${safeEsc(resolvedBootBgUrl)}"></video>` : ''}
      <div class="agy-boot-vignette"></div>
      <div class="agy-splash-sheen" id="agy-splash-sheen"></div>
      <div class="agy-hud-scanline" id="agy-hud-scanline"></div>

      <header class="agy-boot-header">
        <div class="agy-boot-brand">
          <strong>ANTIGRAVITY</strong>
          <span class="sub-line">SYNTHESIZE INTELLIGENCE</span>
          <div class="agy-boot-rev">
            <span>REV 0.1.9</span>
            <span>•</span>
            <span class="blue-rev" id="agy-hud-clock">WEB PROFILE 00:00:00</span>
          </div>
        </div>
        <button class="agy-boot-skip" id="agy-boot-skip" type="button">SKIP ▸</button>
      </header>

      <div class="agy-boot-stage-wrap">
        <div class="agy-boot-stage active" id="agy-stage-0">
          <img class="agy-splash-logo" id="agy-splash-logo" src="${iconColorUrl}" alt="Antigravity" />
          <div class="agy-splash-wordmark">ANTIGRAVITY</div>
          <div class="agy-splash-caption">SYNTHESIZE INTELLIGENCE</div>
        </div>

        <div class="agy-boot-stage" id="agy-stage-1">
          <div class="agy-sys-box">
            <div class="agy-sys-panel">
              <div class="agy-sys-head">
                <div class="agy-sys-excl"><span>!</span></div>
                <div class="agy-sys-notif">AUTHORIZATION</div>
              </div>
              <div style="margin-bottom:2px"><span class="agy-hud-title" data-stagger="26">ขอสิทธิ์การเข้าถึง</span></div>
              <div class="agy-hud-subtitle" data-stagger="14">ACCESS PERMISSION REQUIRED</div>
              <button class="agy-hud-btn" id="agy-btn-grant" type="button">
                <span>อนุญาต &nbsp; GRANT ACCESS</span>
              </button>
              <div class="agy-hud-hint">กด Enter / Space หรือคลิกปุ่มเพื่อดำเนินการต่อ • Press Enter / Space to continue</div>
            </div>
          </div>
        </div>

        <div class="agy-boot-stage" id="agy-stage-2">
          <div class="agy-sys-box">
            <div class="agy-id-table">
              <div class="agy-sys-head">
                <div class="agy-sys-excl"><span>!</span></div>
                <div class="agy-sys-notif">NOTIFICATION</div>
              </div>
              <div style="margin-bottom:2px"><span class="agy-hud-title" data-stagger="26">ยืนยันตัวตน</span></div>
              <div class="agy-hud-subtitle" data-stagger="14" style="margin-bottom:10px">IDENTITY VERIFICATION</div>
              <div class="agy-id-rows">
                <div class="agy-id-row"><span>ผู้เล่น / Player</span><span>${safeEsc(playerName)}</span></div>
                <div class="agy-id-row"><span>รหัสประจำตัว / UID</span><span>${safeEsc(playerUid)}</span></div>
                <div class="agy-id-row"><span>ชื่อฉายา / RANK</span><span>${safeEsc(playerTitle)}</span></div>
                <div class="agy-id-row"><span>ระดับสิทธิ์ / LEVEL</span><span>∞</span></div>
              </div>
              <button class="agy-hud-btn" id="agy-btn-confirm" type="button">
                <span>ยืนยันตัวตน &nbsp; CONFIRM IDENTITY</span>
              </button>
              <div class="agy-hud-hint">กด Enter / Space หรือคลิกปุ่มเพื่อยืนยัน • Press Enter / Space to confirm</div>
            </div>
          </div>
        </div>

        <div class="agy-boot-stage" id="agy-stage-morph">
          <div class="agy-sys-box">
            <div class="agy-sys-panel">
              <div class="agy-sys-head">
                <div class="agy-sys-excl"><span>!</span></div>
                <div class="agy-sys-notif">SYSTEM SYNC</div>
              </div>
              <div style="margin-bottom:2px"><span class="agy-hud-title" id="agy-morph-title" data-stagger="16">กำลังรับคำขอเข้าถึง</span></div>
              <div class="agy-hud-subtitle" id="agy-morph-sub" data-stagger="10" style="margin-bottom:8px">ACCESS REQUEST RECEIVED</div>
              <div class="agy-icon-morph-box">
                <svg class="agy-icon-outline-svg" id="agy-icon-outline-svg" viewBox="0 0 256 256">
                  <defs>
                    <linearGradient id="agyBootStrokeGrad" x1="10%" y1="90%" x2="88%" y2="12%">
                      <stop offset="0%" stop-color="#3b82f6" />
                      <stop offset="38%" stop-color="#22c55e" />
                      <stop offset="68%" stop-color="#f59e0b" />
                      <stop offset="86%" stop-color="#ef4444" />
                      <stop offset="100%" stop-color="#3b82f6" />
                    </linearGradient>
                  </defs>
                  <path
                    id="agy-boot-outline-path"
                    class="agy-icon-outline-path"
                    d="M 116.50,42.00 Q 111.00,44.00 105.00,49.50 Q 99.00,55.00 94.00,64.00 Q 89.00,73.00 74.50,119.50 Q 60.00,166.00 53.50,178.00 Q 47.00,190.00 40.00,198.00 Q 33.00,206.00 32.50,209.00 Q 32.00,212.00 34.00,213.50 Q 36.00,215.00 39.00,215.00 Q 42.00,215.00 49.00,211.00 Q 56.00,207.00 64.50,198.00 Q 73.00,189.00 82.50,173.00 Q 92.00,157.00 98.00,149.50 Q 104.00,142.00 110.00,138.50 Q 116.00,135.00 125.50,134.50 Q 135.00,134.00 141.50,137.00 Q 148.00,140.00 152.50,144.50 Q 157.00,149.00 169.00,168.50 Q 181.00,188.00 187.50,195.50 Q 194.00,203.00 200.50,208.00 Q 207.00,213.00 210.00,214.00 Q 213.00,215.00 216.50,214.50 Q 220.00,214.00 221.00,213.00 Q 222.00,212.00 221.50,208.50 Q 221.00,205.00 212.00,194.00 Q 203.00,183.00 197.00,170.00 Q 191.00,157.00 182.50,127.00 Q 174.00,97.00 166.50,78.50 Q 159.00,60.00 153.50,53.50 Q 148.00,47.00 144.00,44.50 Q 140.00,42.00 131.00,41.00 Q 122.00,40.00 116.50,42.00 Z"
                  />
                </svg>
                <img id="agy-boot-color-fill" class="agy-icon-color-fill" src="${iconColorUrl}" alt="Antigravity" />
              </div>
              <div class="agy-dot-grid-small">ANTIGRAVITY<br />· · · · · · · · · ·</div>
            </div>
          </div>
        </div>

        <div class="agy-boot-stage" id="agy-stage-5">
          <div class="agy-sys-box">
            <div class="agy-sys-panel">
              <div class="agy-sys-head">
                <div class="agy-sys-excl"><span>!</span></div>
                <div class="agy-sys-notif">SYSTEM VERIFIED</div>
              </div>
              <div class="agy-verify-ring-stage">
                <svg class="agy-arc-svg" viewBox="0 0 320 320">
                  <circle cx="160" cy="160" r="146" fill="none" stroke="#7dd3fc" stroke-width="3.2" stroke-dasharray="430 140 160 220" stroke-linecap="round" />
                  <circle cx="160" cy="14" r="4.5" fill="#e0f2fe" />
                </svg>
                <svg class="agy-arc-svg-inner" viewBox="0 0 264 264">
                  <circle cx="132" cy="132" r="122" fill="none" stroke="rgba(56,189,248,0.34)" stroke-width="1" stroke-dasharray="6 10" />
                </svg>
                <div class="agy-orbit-dots">
                  <div class="agy-orbit-dot" style="top:12%;left:32%"></div>
                  <div class="agy-orbit-dot w" style="top:28%;right:14%"></div>
                  <div class="agy-orbit-dot" style="bottom:18%;left:22%"></div>
                  <div class="agy-orbit-dot w" style="bottom:24%;right:28%"></div>
                </div>
                <div>
                  <div class="agy-hud-title" data-stagger="24" style="font-size:17px;letter-spacing:0.06em;margin-bottom:6px">เสร็จสิ้น · ยืนยันตัวตนแล้ว</div>
                  <div class="agy-hud-subtitle" data-stagger="14" style="margin-bottom:0;font-size:9px;letter-spacing:0.24em">READ COMPLETE · VERIFIED</div>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div class="agy-boot-stage" id="agy-stage-6">
          <div class="agy-sys-box">
            <div class="agy-sys-panel">
              <div class="agy-sys-head">
                <div class="agy-sys-excl"><span>!</span></div>
                <div class="agy-sys-notif">SYSTEM READY</div>
              </div>
              <div class="agy-welcome-eyebrow" data-stagger="28">WELCOME TO</div>
              <div class="agy-welcome-solid-box agy-welcome-reveal" style="animation-delay:240ms">ANTIGRAVITY</div>
              <div class="agy-welcome-flare-wrap agy-welcome-reveal" style="animation-delay:360ms">
                <img src="${iconColorUrl}" alt="Antigravity" />
              </div>
              <div class="agy-dot-grid-small agy-welcome-reveal" style="margin-bottom:8px;animation-delay:460ms">A N T I G R A V I T Y</div>
              <div class="agy-hud-hint agy-welcome-reveal" style="color:#bae6fd;letter-spacing:0.14em;animation-delay:540ms">ยินดีต้อนรับ ${safeEsc(playerName)} • SESSION READY</div>
            </div>
          </div>
        </div>
      </div>

      <div class="agy-hex-column" id="agy-hex-column"></div>

      <footer class="agy-boot-footer">
        <div style="display:flex;align-items:center">
          <div class="agy-eq-bars"><span></span><span></span><span></span></div>
          <span id="agy-boot-step-label">[ 01 / 06 ] AUTHORIZATION</span>
        </div>
        <span id="agy-boot-status-bottom">AWAITING OPERATOR CONSENT</span>
        <span>ID CONFIRMED : ${safeEsc(playerUid)}</span>
        <div class="agy-bottom-progress-track">
          <div class="agy-bottom-progress-bar" id="agy-bottom-progress"></div>
        </div>
      </footer>
    `;
    document.body.appendChild(overlay);

    const bootBgVideo = document.getElementById('agy-boot-bg-video');
    if (bootBgVideo) {
      bootBgVideo.onerror = () => {
        try { bootBgVideo.remove(); } catch (e) {}
      };
      bootBgVideo.play().catch(() => {});
    }

    const splashSheen = document.getElementById('agy-splash-sheen');
    const hudScanline = document.getElementById('agy-hud-scanline');
    const stepLabel = document.getElementById('agy-boot-step-label');
    const statusBottom = document.getElementById('agy-boot-status-bottom');
    const bottomProgress = document.getElementById('agy-bottom-progress');
    const hexColumn = document.getElementById('agy-hex-column');
    const hudClock = document.getElementById('agy-hud-clock');
    const morphTitle = document.getElementById('agy-morph-title');
    const morphSub = document.getElementById('agy-morph-sub');
    const iconOutlineSvg = document.getElementById('agy-icon-outline-svg');
    const outlinePath = document.getElementById('agy-boot-outline-path');
    const colorFillImg = document.getElementById('agy-boot-color-fill');
    let outlineTotalLen = 673;
    try {
      outlineTotalLen = Math.ceil((outlinePath && outlinePath.getTotalLength()) || 673);
    } catch (e) {
      outlineTotalLen = 673;
    }
    outlinePath.style.strokeDasharray = `${outlineTotalLen}`;
    outlinePath.style.strokeDashoffset = `${outlineTotalLen}`;

    let currentStage = 0;
    let bootActx = null;
    let sfxMaster = null;
    let sfxGrit = null;
    let sfxNoiseBuf = null;
    let ambientNodes = null;
    let activeRealAudios = [];
    const bootStartMs = performance.now();

    function stopRealAudios(immediate = false) {
      const list = activeRealAudios.slice();
      activeRealAudios = [];
      list.forEach((a) => {
        try {
          if (immediate) {
            a.pause();
            a.src = '';
          } else {
            const startVol = a.volume;
            const steps = 8;
            let step = 0;
            const id = setInterval(() => {
              step++;
              try {
                a.volume = Math.max(0, startVol * (1 - step / steps));
                if (step >= steps) {
                  clearInterval(id);
                  a.pause();
                  a.src = '';
                }
              } catch (e) { clearInterval(id); }
            }, 90);
          }
        } catch (e) {}
      });
    }

    function playRealSfx(slotKey, opts = {}) {
      if (!sfxEnabled || sfxVolNorm <= 0) return false;
      const url = sfxUrls[slotKey];
      if (!url) return false;
      const delayMs = Math.max(0, Math.round((opts.delay || 0) * 1000));
      const launch = () => {
        try {
          const a = new Audio(url);
          a.volume = Math.max(0, Math.min(1, sfxVolNorm * (opts.vol !== undefined ? opts.vol : 0.9)));
          if (opts.rate && opts.rate !== 1) {
            try { a.preservesPitch = false; } catch (e) {}
            a.playbackRate = Math.max(0.5, Math.min(2.0, opts.rate));
          }
          if (opts.offset && opts.offset > 0) {
            a.addEventListener('loadedmetadata', () => {
              try {
                if (Number.isFinite(a.duration) && opts.offset < a.duration - 0.1) {
                  a.currentTime = opts.offset;
                }
              } catch (e) {}
            }, { once: true });
          }
          const cleanup = () => {
            const idx = activeRealAudios.indexOf(a);
            if (idx >= 0) activeRealAudios.splice(idx, 1);
          };
          a.addEventListener('ended', cleanup, { once: true });
          a.addEventListener('error', cleanup, { once: true });
          activeRealAudios.push(a);
          a.play().catch(cleanup);
          if (opts.duration && opts.duration > 0) {
            const tid = setTimeout(() => {
              try { a.pause(); a.src = ''; } catch (e) {}
              cleanup();
            }, Math.round(opts.duration * 1000));
            window.__AGY_BOOT_TIMERS__.push(tid);
          }
        } catch (e) {}
      };
      if (delayMs > 0) {
        window.__AGY_BOOT_TIMERS__.push(setTimeout(launch, delayMs));
      } else {
        launch();
      }
      return true;
    }

    function stopBootSfx(immediate = false) {
      stopRealAudios(immediate);
      if (ambientNodes) {
        try {
          const { gain, oscs, ctx } = ambientNodes;
          const now = ctx.currentTime;
          gain.gain.cancelScheduledValues(now);
          if (immediate) {
            gain.gain.setValueAtTime(0.0001, now);
            oscs.forEach((o) => { try { o.stop(now + 0.02); } catch (e) {} });
          } else {
            gain.gain.setValueAtTime(Math.max(0.0001, gain.gain.value), now);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.9);
            oscs.forEach((o) => { try { o.stop(now + 0.95); } catch (e) {} });
          }
        } catch (e) {}
        ambientNodes = null;
      }
      if (immediate && bootActx) {
        const oldCtx = bootActx;
        bootActx = null;
        sfxMaster = null;
        sfxGrit = null;
        sfxNoiseBuf = null;
        setTimeout(() => { try { oldCtx.close(); } catch (e) {} }, 120);
      }
    }
    if (typeof window.__AGY_BOOT_SFX_STOP__ === 'function') {
      try { window.__AGY_BOOT_SFX_STOP__(true); } catch (e) {}
    }
    window.__AGY_BOOT_SFX_STOP__ = stopBootSfx;

    function makeDriveCurve(drive = 4.2) {
      const n = 2048;
      const curve = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const x = (i * 2) / n - 1;
        curve[i] = Math.tanh(x * drive);
      }
      return curve;
    }

    function ensureSfx() {
      if (!sfxEnabled || sfxVolNorm <= 0) return null;
      try {
        if (!bootActx) {
          bootActx = new (window.AudioContext || window.webkitAudioContext)();
          const now = bootActx.currentTime;
          const comp = bootActx.createDynamicsCompressor();
          comp.threshold.setValueAtTime(-11, now);
          comp.knee.setValueAtTime(10, now);
          comp.ratio.setValueAtTime(4.2, now);
          comp.attack.setValueAtTime(0.004, now);
          comp.release.setValueAtTime(0.16, now);

          sfxMaster = bootActx.createGain();
          sfxMaster.gain.setValueAtTime(sfxVolNorm * 2.95, now);
          sfxMaster.connect(comp);
          comp.connect(bootActx.destination);

          // Gritty analog cinema saturation bus driven by user style + grit slider
          const drive = sfxStyle === 'smooth'
            ? (1.0 + sfxGritNorm * 1.4)
            : (sfxStyle === 'cyber' ? (1.5 + sfxGritNorm * 3.0) : (1.8 + sfxGritNorm * 4.8));
          const shaper = bootActx.createWaveShaper();
          shaper.curve = makeDriveCurve(drive);
          shaper.oversample = '2x';
          const gritTone = bootActx.createBiquadFilter();
          gritTone.type = 'lowpass';
          gritTone.frequency.setValueAtTime(sfxStyle === 'smooth' ? 3200 : (sfxStyle === 'cyber' ? 5400 : 4600), now);
          const gritOut = bootActx.createGain();
          gritOut.gain.setValueAtTime(sfxStyle === 'smooth' ? 0.72 : 0.95, now);
          shaper.connect(gritTone);
          gritTone.connect(gritOut);
          gritOut.connect(sfxMaster);
          sfxGrit = shaper;

          const len = Math.floor(bootActx.sampleRate * 2);
          sfxNoiseBuf = bootActx.createBuffer(1, len, bootActx.sampleRate);
          const data = sfxNoiseBuf.getChannelData(0);
          for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
        }
        if (bootActx.state === 'suspended') {
          bootActx.resume().catch(() => {});
        }
        return bootActx;
      } catch (e) {
        return null;
      }
    }

    function startAmbientDrone() {
      if (ambientNodes || !sfxEnabled || sfxVolNorm <= 0 || sfxRevNorm <= 0.05) return;
      const ctx = ensureSfx();
      if (!ctx || !sfxMaster || !sfxGrit) return;
      try {
        const now = ctx.currentTime;
        const lpf = ctx.createBiquadFilter();
        lpf.type = 'lowpass';
        lpf.frequency.setValueAtTime(sfxStyle === 'smooth' ? 120 : 145, now);
        lpf.Q.setValueAtTime(sfxStyle === 'smooth' ? 1.2 : 2.4, now);

        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(0.018 + sfxRevNorm * 0.036, now + 1.2);

        const baseWave = sfxStyle === 'smooth' ? 'sine' : 'sawtooth';
        const osc1 = ctx.createOscillator();
        osc1.type = baseWave;
        osc1.frequency.setValueAtTime(sfxStyle === 'smooth' ? 55 : 36.71, now);

        const osc2 = ctx.createOscillator();
        osc2.type = sfxStyle === 'smooth' ? 'triangle' : 'sawtooth';
        osc2.frequency.setValueAtTime(sfxStyle === 'smooth' ? 82.41 : 55.0, now);
        osc2.detune.setValueAtTime(-9, now);

        const osc3 = ctx.createOscillator();
        osc3.type = baseWave;
        osc3.frequency.setValueAtTime(sfxStyle === 'smooth' ? 110.2 : 73.42, now);
        osc3.detune.setValueAtTime(11, now);

        const lfo = ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.setValueAtTime(0.22, now);
        const lfoGain = ctx.createGain();
        lfoGain.gain.setValueAtTime(48, now);
        lfo.connect(lfoGain);
        lfoGain.connect(lpf.frequency);

        osc1.connect(lpf);
        osc2.connect(lpf);
        osc3.connect(lpf);
        lpf.connect(gain);
        gain.connect(sfxStyle === 'smooth' ? sfxMaster : sfxGrit);

        osc1.start(now);
        osc2.start(now);
        osc3.start(now);
        lfo.start(now);
        ambientNodes = { ctx, gain, oscs: [osc1, osc2, osc3, lfo] };
      } catch (e) {}
    }

    function playNoiseSweep(fStart, fPeak, fEnd, dur, vol = 0.08, q = 3.0, delay = 0, gritty = false) {
      const ctx = ensureSfx();
      if (!ctx || !sfxMaster || !sfxNoiseBuf) return;
      try {
        const t0 = ctx.currentTime + delay;
        const src = ctx.createBufferSource();
        src.buffer = sfxNoiseBuf;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.setValueAtTime(q, t0);
        bp.frequency.setValueAtTime(fStart, t0);
        bp.frequency.exponentialRampToValueAtTime(fPeak, t0 + dur * 0.42);
        bp.frequency.exponentialRampToValueAtTime(fEnd, t0 + dur);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.06, dur * 0.22));
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        src.connect(bp);
        bp.connect(g);
        g.connect(gritty && sfxGrit ? sfxGrit : sfxMaster);
        src.start(t0);
        src.stop(t0 + dur + 0.05);
      } catch (e) {}
    }

    function playTone(fStart, fEnd, dur, vol = 0.06, type = 'sawtooth', delay = 0, pan = 0, gritty = false) {
      const ctx = ensureSfx();
      if (!ctx || !sfxMaster) return;
      try {
        const t0 = ctx.currentTime + delay;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(fStart, t0);
        if (fEnd !== fStart) {
          osc.frequency.exponentialRampToValueAtTime(Math.max(20, fEnd), t0 + dur);
        }
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(vol, t0 + Math.min(0.018, dur * 0.14));
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
        osc.connect(g);
        const dest = gritty && sfxGrit ? sfxGrit : sfxMaster;
        if (typeof ctx.createStereoPanner === 'function' && pan !== 0) {
          const p = ctx.createStereoPanner();
          p.pan.setValueAtTime(Math.max(-1, Math.min(1, pan)), t0);
          g.connect(p);
          p.connect(dest);
        } else {
          g.connect(dest);
        }
        osc.start(t0);
        osc.stop(t0 + dur + 0.05);
      } catch (e) {}
    }

    // Hans Zimmer / Dune-style raw detuned cinematic sci-fi brass horn ("BRAAAM")
    function playBraaam(rootHz = 73.42, dur = 1.8, vol = 0.14, delay = 0) {
      const ctx = ensureSfx();
      if (!ctx || !sfxGrit) return;
      const scaledDur = dur * sfxRevScale;
      const wave = sfxStyle === 'smooth' ? 'triangle' : 'sawtooth';
      const targetVol = sfxStyle === 'smooth' ? vol * 0.65 : (sfxStyle === 'cyber' ? vol * 0.85 : vol);
      try {
        const t0 = ctx.currentTime + delay;
        const lpf = ctx.createBiquadFilter();
        lpf.type = 'lowpass';
        lpf.Q.setValueAtTime(sfxStyle === 'smooth' ? 1.4 : 3.2, t0);
        lpf.frequency.setValueAtTime(130, t0);
        lpf.frequency.exponentialRampToValueAtTime(sfxStyle === 'cyber' ? 1850 : 1150, t0 + Math.min(0.28, scaledDur * 0.24));
        lpf.frequency.exponentialRampToValueAtTime(210, t0 + scaledDur);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(targetVol, t0 + Math.min(0.14, scaledDur * 0.14));
        g.gain.setValueAtTime(targetVol * 0.82, t0 + scaledDur * 0.55);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + scaledDur);

        const detunes = sfxStyle === 'smooth' ? [-6, 0, 6] : [-15, 0, 14];
        detunes.forEach((d) => {
          const osc = ctx.createOscillator();
          osc.type = wave;
          osc.frequency.setValueAtTime(sfxStyle === 'smooth' ? rootHz * 2 : rootHz, t0);
          osc.detune.setValueAtTime(d, t0);
          osc.connect(lpf);
          osc.start(t0);
          osc.stop(t0 + scaledDur + 0.06);
        });
        const sub = ctx.createOscillator();
        sub.type = 'triangle';
        sub.frequency.setValueAtTime(rootHz * 0.5, t0);
        sub.connect(lpf);
        sub.start(t0);
        sub.stop(t0 + scaledDur + 0.06);

        lpf.connect(g);
        g.connect(sfxStyle === 'smooth' ? sfxMaster : sfxGrit);
      } catch (e) {}
    }

    // Heavy theatrical sub-bass drop + raw metallic transient slam
    function playCinemaImpact(fTop = 145, fBot = 32, dur = 0.85, vol = 0.22, delay = 0) {
      const d = dur * sfxRevScale;
      const isSmooth = sfxStyle === 'smooth';
      playTone(fTop, fBot, d, isSmooth ? vol * 0.65 : vol, 'sine', delay, 0, !isSmooth);
      if (!isSmooth) {
        playTone(fTop * 0.65, fBot * 0.85, d * 0.7, vol * 0.45, 'sawtooth', delay, 0, true);
        playNoiseSweep(2800, 900, 140, 0.11, vol * 0.55, 1.4, delay, true);
      }
    }

    // Raw inharmonic monolith metallic bell/gong strike (solemn & ancient sci-fi)
    function playMetalStrike(baseHz = 293.66, dur = 2.0, vol = 0.075, delay = 0, pan = 0) {
      const d = dur * sfxRevScale;
      const ratios = sfxStyle === 'smooth' ? [1, 1.5, 2.0, 3.0] : [1, 1.498, 2.756, 4.07];
      const weights = [1.0, 0.62, 0.34, 0.18];
      ratios.forEach((r, i) => {
        playTone(baseHz * r, baseHz * r * 0.994, d * (1 - i * 0.14), vol * weights[i], i === 0 ? 'triangle' : 'sine', delay + i * 0.008, pan, sfxStyle !== 'smooth' && i > 0);
      });
    }

    // Crisp mechanical relay snap (tactile steel switch)
    function playMechSnap(vol = 0.09, delay = 0, pan = 0) {
      playNoiseSweep(4200, 1800, 520, 0.032, vol, 2.2, delay, true);
      playTone(1350, 320, 0.038, vol * 0.65, 'square', delay, pan, true);
    }

    function playClickSfx(freq = 640, dur = 0.06, vol = 0.05) {
      playMechSnap(vol * 1.4, 0);
      playTone(freq, freq * 1.3, dur, vol, 'sawtooth', 0, 0, true);
    }

    function playSplashPowerOn() {
      if (isRealSfx) {
        playRealSfx('os', { vol: 0.92, rate: 1.0 });
        return;
      }
      playCinemaImpact(92, 34, 1.4, 0.18, 0);
      playBraaam(73.42, 2.1, 0.15, 0.18);
      playMetalStrike(293.66, 1.9, 0.055, 0.32, -0.2);
      playNoiseSweep(120, 950, 220, 1.6, 0.06, 2.2, 0.05, true);
    }

    function playSheenWhoosh() {
      if (isRealSfx) {
        playRealSfx('transition', { vol: 0.8, rate: 1.06 });
        return;
      }
      playNoiseSweep(260, 5200, 480, 1.12, 0.12, 3.4, 0, true);
      playMetalStrike(880, 0.95, 0.055, 0.14, 0.3);
      playTone(146.83, 73.42, 0.75, 0.08, 'sawtooth', 0.08, -0.25, true);
    }

    function playScanlineSweep() {
      if (isRealSfx) {
        playRealSfx('transition', { vol: 0.55, rate: 1.18 });
        return;
      }
      playNoiseSweep(3400, 1250, 190, 0.82, 0.10, 4.8, 0, true);
      playTone(1640, 220, 0.78, 0.055, 'sawtooth', 0, 0, true);
    }

    function playHudActivate() {
      if (isRealSfx) {
        playRealSfx('scan', { vol: 0.78, rate: 0.96 });
        return;
      }
      startAmbientDrone();
      playCinemaImpact(140, 34, 0.7, 0.24, 0);
      playMechSnap(0.11, 0.02, -0.3);
      playMechSnap(0.09, 0.09, 0.3);
      playBraaam(73.42, 1.25, 0.12, 0.05);
    }

    function playHoverBlip() {
      if (isRealSfx) {
        playRealSfx('scan', { vol: 0.26, rate: 1.48, duration: 0.14 });
        return;
      }
      playMechSnap(0.048, 0);
      playTone(920, 1380, 0.042, 0.036, 'sawtooth', 0, 0, true);
    }

    function playCyberConfirm(heavy = false) {
      if (isRealSfx) {
        if (heavy) {
          playRealSfx('impact', { vol: 0.92, rate: 0.95 });
        } else {
          playRealSfx('scan', { vol: 0.86, rate: 1.06 });
        }
        return;
      }
      startAmbientDrone();
      playMechSnap(0.13, 0);
      playTone(440, 880, 0.075, 0.075, 'sawtooth', 0.01, 0, true);
      playTone(659.25, 1318.5, 0.11, 0.06, 'square', 0.055, 0, true);
      if (heavy) {
        playCinemaImpact(155, 32, 0.65, 0.24, 0.02);
        playBraaam(73.42, 1.15, 0.13, 0.06);
        playNoiseSweep(380, 2600, 420, 0.42, 0.095, 2.8, 0.03, true);
      }
    }

    function playWipeWhoosh() {
      if (isRealSfx) {
        playRealSfx('transition', { vol: 0.56, rate: 1.24 });
        return;
      }
      playNoiseSweep(1900, 520, 130, 0.32, 0.095, 2.2, 0, true);
      playTone(340, 110, 0.26, 0.055, 'sawtooth', 0, 0, true);
    }

    function playIdTableMaterialize() {
      if (isRealSfx) {
        playRealSfx('scan', { vol: 0.45, rate: 1.22, duration: 0.35 });
        return;
      }
      playMechSnap(0.075, 0.06, -0.35);
      playTone(587.33, 587.33, 0.12, 0.04, 'sawtooth', 0.06, -0.35, true);
      playMechSnap(0.075, 0.15, 0);
      playTone(739.99, 739.99, 0.12, 0.04, 'sawtooth', 0.15, 0, true);
      playMechSnap(0.085, 0.24, 0.35);
      playTone(880.0, 880.0, 0.18, 0.048, 'sawtooth', 0.24, 0.35, true);
    }

    // Raw high-voltage plasma laser etching the Antigravity A outline
    function playVectorLaserTrace() {
      if (isRealSfx) {
        playRealSfx('transition', { vol: 0.78, rate: 0.9 });
        return;
      }
      const ctx = ensureSfx();
      if (!ctx || !sfxGrit) return;
      try {
        const t0 = ctx.currentTime;
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(175, t0);
        osc.frequency.exponentialRampToValueAtTime(920, t0 + 1.02);

        // FM grit modulator for crackling high-voltage plasma texture
        const mod = ctx.createOscillator();
        mod.type = 'square';
        mod.frequency.setValueAtTime(58, t0);
        mod.frequency.exponentialRampToValueAtTime(145, t0 + 1.02);
        const modGain = ctx.createGain();
        modGain.gain.setValueAtTime(42, t0);
        mod.connect(modGain);
        modGain.connect(osc.frequency);

        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.Q.setValueAtTime(6.5, t0);
        bp.frequency.setValueAtTime(580, t0);
        bp.frequency.exponentialRampToValueAtTime(3400, t0 + 1.02);

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t0);
        g.gain.linearRampToValueAtTime(0.13, t0 + 0.09);
        g.gain.setValueAtTime(0.115, t0 + 0.86);
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.06);

        osc.connect(bp);
        bp.connect(g);
        g.connect(sfxGrit);
        osc.start(t0);
        mod.start(t0);
        osc.stop(t0 + 1.1);
        mod.stop(t0 + 1.1);
      } catch (e) {}
      playNoiseSweep(900, 4400, 1400, 1.02, 0.085, 6.0, 0, true);
    }

    function playCoreFillSwell() {
      if (isRealSfx) {
        playRealSfx('scan', { vol: 0.82, rate: 0.88 });
        return;
      }
      playBraaam(110, 1.2, 0.13, 0);
      playTone(146.83, 440, 1.05, 0.08, 'sawtooth', 0, -0.25, true);
      playTone(220, 659.25, 1.05, 0.065, 'sawtooth', 0.06, 0.25, true);
      playNoiseSweep(340, 3200, 820, 1.05, 0.085, 3.2, 0, true);
    }

    function playVerifiedRingChime() {
      if (isRealSfx) {
        playRealSfx('impact', { vol: 0.88, rate: 0.84 });
        playRealSfx('scan', { vol: 0.56, rate: 1.12, delay: 0.08 });
        return;
      }
      playCinemaImpact(135, 32, 0.8, 0.24, 0);
      playMechSnap(0.14, 0.01);
      playBraaam(73.42, 2.4, 0.15, 0.03);
      playMetalStrike(293.66, 2.3, 0.095, 0.04, -0.25);
      playMetalStrike(440.0, 2.1, 0.07, 0.11, 0.25);
    }

    function playWelcomeArrival() {
      if (isRealSfx) {
        playRealSfx('transition', { vol: 0.85, rate: 0.86 });
        playRealSfx('os', { vol: 0.68, rate: 1.04, offset: 4.9, duration: 2.7 });
        return;
      }
      playCinemaImpact(155, 30, 0.95, 0.26, 0);
      playBraaam(73.42, 2.4, 0.16, 0.02);
      playBraaam(110.0, 2.1, 0.11, 0.18);
      playMetalStrike(293.66, 1.8, 0.075, 0.24, -0.25);
      playMetalStrike(440.0, 1.7, 0.065, 0.36, 0.25);
      playMetalStrike(587.33, 1.6, 0.055, 0.48, 0);
      playNoiseSweep(280, 3600, 520, 0.95, 0.095, 2.6, 0.04, true);
    }

    function playFlashBurst() {
      if (isRealSfx) {
        playRealSfx('impact', { vol: 1.0, rate: 0.78 });
        playRealSfx('transition', { vol: 0.86, rate: 0.95 });
        return;
      }
      playNoiseSweep(180, 5600, 160, 1.15, 0.16, 1.8, 0, true);
      playCinemaImpact(180, 26, 1.2, 0.28, 0.04);
      playMetalStrike(587.33, 1.15, 0.07, 0.05, 0.25);
      playMetalStrike(440.0, 1.25, 0.06, 0.09, -0.25);
    }

    function playSkipZip() {
      if (isRealSfx) {
        playRealSfx('scan', { vol: 0.55, rate: 1.5, duration: 0.18 });
        return;
      }
      playMechSnap(0.1, 0);
      playTone(820, 160, 0.1, 0.085, 'sawtooth', 0, 0, true);
      playNoiseSweep(2400, 620, 180, 0.12, 0.075, 2.5, 0, true);
    }

    function playTawaVoice(slotNum) {
      stopBootAudio();
      const src = voiceUrls[slotNum];
      if (!src || bootVoiceVolNorm <= 0) return;
      try {
        const audio = new Audio();
        if (!/^(?:data|blob|file):/i.test(src)) audio.crossOrigin = 'anonymous';
        audio.src = src;
        audio.volume = bootVoiceVolNorm;
        const disconnectFx = typeof applyVoiceToneFilter === 'function'
          ? applyVoiceToneFilter(audio, voicePitchPct, voiceTone)
          : null;
        if (disconnectFx) {
          audio.addEventListener('ended', disconnectFx, { once: true });
          audio.addEventListener('error', disconnectFx, { once: true });
        }
        window.__AGY_BOOT_AUDIO__ = audio;
        audio.play().catch(() => {});
      } catch (e) {}
    }

    function triggerScanline() {
      hudScanline.classList.remove('sweep');
      void hudScanline.offsetWidth;
      hudScanline.classList.add('sweep');
      playScanlineSweep();
    }

    function startHexStream(active) {
      if (window.__AGY_BOOT_HEX__) {
        clearInterval(window.__AGY_BOOT_HEX__);
        window.__AGY_BOOT_HEX__ = null;
      }
      hexColumn.classList.toggle('visible', active);
      if (!active) return;
      let tickIdx = 0;
      const gen = () => {
        const lines = [];
        for (let i = 0; i < 6; i++) {
          const val = Math.floor(Math.random() * 0xffff).toString(16).toUpperCase().padStart(4, '0');
          lines.push(`0x${val} :: READ`);
        }
        hexColumn.innerHTML = lines.join('<br>');
        if (!isRealSfx) {
          const freq = 1180 + ((tickIdx * 197) % 940);
          const pan = tickIdx % 2 === 0 ? 0.35 : 0.65;
          playTone(freq, freq * 0.92, 0.024, 0.026, 'square', 0, pan, true);
        }
        tickIdx++;
      };
      gen();
      window.__AGY_BOOT_HEX__ = setInterval(gen, 110);
    }

    function applyCharStagger(el, stepMs = 24, baseDelayMs = 0) {
      if (!el) return;
      const raw = el.dataset.rawText || el.textContent.trim();
      el.dataset.rawText = raw;
      el.innerHTML = '';
      const graphemes = (typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function')
        ? Array.from(new Intl.Segmenter('th', { granularity: 'grapheme' }).segment(raw), (s) => s.segment)
        : Array.from(raw);
      graphemes.forEach((ch, idx) => {
        if (ch === ' ') {
          const sp = document.createElement('span');
          sp.className = 'agy-stagger-space';
          el.appendChild(sp);
        } else {
          const span = document.createElement('span');
          span.className = 'agy-stagger-char';
          span.textContent = ch;
          const delayMs = baseDelayMs + idx * stepMs;
          span.style.animationDelay = `${delayMs}ms`;
          el.appendChild(span);
          if (!isRealSfx && idx % 3 === 0 && idx < 24) {
            const f = 1480 + ((idx * 113) % 720);
            playTone(f, f * 0.85, 0.022, 0.022, 'square', delayMs / 1000, ((idx % 5) - 2) * 0.14, true);
          }
        }
      });
    }

    function showStage(idx, withCharAnim = true) {
      currentStage = idx;
      const ids = ['agy-stage-0', 'agy-stage-1', 'agy-stage-2', 'agy-stage-morph', 'agy-stage-morph', 'agy-stage-5', 'agy-stage-6'];
      const targetId = ids[idx];
      ['agy-stage-0', 'agy-stage-1', 'agy-stage-2', 'agy-stage-morph', 'agy-stage-5', 'agy-stage-6'].forEach((id) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.classList.remove('wipe-out', 'stage-fade-out');
        el.classList.toggle('active', id === targetId);
      });
      if (withCharAnim && idx > 0) {
        const activeEl = document.getElementById(targetId);
        if (activeEl) {
          activeEl.querySelectorAll('[data-stagger]').forEach((el, tIdx) => {
            applyCharStagger(el, parseInt(el.getAttribute('data-stagger') || '24', 10), tIdx * 90);
          });
        }
      }
      const meta = [
        ['[ 00 / 06 ] INITIALIZING', 'LOADING KERNEL...', 10],
        ['[ 01 / 06 ] AUTHORIZATION', 'AWAITING OPERATOR CONSENT', 24],
        ['[ 02 / 06 ] IDENTITY CHECK', `UID ${playerUid} / LEVEL ∞ READY`, 42],
        ['[ 03 / 06 ] ACCESS VECTOR', 'SYNCHRONIZING NEURAL CORE', 58],
        ['[ 04 / 06 ] PERMISSION STREAM', 'STREAMING CLEARANCE KEYS', 74],
        ['[ 05 / 06 ] VERIFY', 'PERMISSION AUTHORIZED', 90],
        ['[ 06 / 06 ] WELCOME', `${playerName} SESSION ACTIVE`, 100]
      ];
      stepLabel.textContent = meta[idx][0];
      statusBottom.textContent = meta[idx][1];
      bottomProgress.style.width = `${meta[idx][2]}%`;
    }

    function stopBootBgVideo() {
      const bv = document.getElementById('agy-boot-bg-video');
      if (bv) {
        try {
          bv.pause();
          bv.removeAttribute('src');
          bv.load();
        } catch (e) {}
      }
    }

    function finishBoot(instant = false) {
      clearBootTimers();
      startHexStream(false);
      window.__AGY_BOOT_FINISHED__ = true;
      if (instant) {
        stopBootAudio();
        stopBootSfx(true);
        stopBootBgVideo();
        playSkipZip();
        overlay.classList.add('done', 'instant');
        scheduleRevealWhenReady(false);
        return;
      }
      stopBootSfx(false);
      playFlashBurst();
      flashCurtain.classList.remove('burst');
      void flashCurtain.offsetWidth;
      flashCurtain.classList.add('burst');
      window.__AGY_BOOT_TIMERS__.push(
        setTimeout(() => {
          overlay.classList.add('done');
          scheduleRevealWhenReady(false);
          window.__AGY_BOOT_TIMERS__.push(setTimeout(() => {
            overlay.style.display = 'none';
            stopBootSfx(true);
            stopBootBgVideo();
          }, 950));
        }, 340)
      );
    }

    function runAutoSequenceAfterConfirm() {
      morphTitle.dataset.rawText = 'กำลังรับคำขอเข้าถึง';
      morphTitle.textContent = 'กำลังรับคำขอเข้าถึง';
      morphSub.dataset.rawText = 'ACCESS REQUEST RECEIVED';
      morphSub.textContent = 'ACCESS REQUEST RECEIVED';
      iconOutlineSvg.classList.remove('fade-stroke');
      colorFillImg.classList.remove('filled');
      outlinePath.classList.remove('trace');
      outlinePath.style.strokeDashoffset = String(outlineTotalLen);
      showStage(3, true);
      void outlinePath.offsetWidth;
      outlinePath.classList.add('trace');
      playVectorLaserTrace();

      let fillPhaseStarted = false;
      const startColorFillStage = () => {
        if (fillPhaseStarted || !overlay.isConnected || overlay.classList.contains('done')) return;
        fillPhaseStarted = true;

        // Fill immediately on stroke completion while swapping the caption concurrently
        morphTitle.dataset.rawText = 'เริ่มอ่านสิทธิ์การใช้งาน';
        morphTitle.textContent = 'เริ่มอ่านสิทธิ์การใช้งาน';
        morphSub.dataset.rawText = 'PERMISSION READ STARTED';
        morphSub.textContent = 'PERMISSION READ STARTED';
        showStage(4, true);
        startHexStream(true);
        void colorFillImg.offsetWidth;
        colorFillImg.classList.add('filled');
        playCoreFillSwell();

        window.__AGY_BOOT_TIMERS__.push(setTimeout(() => {
          iconOutlineSvg.classList.add('fade-stroke');
          playTone(1320, 1760, 0.35, 0.02, 'sine', 0);
        }, 520));

        const adjDur = (n) => (voiceDurs[n] > 0 ? Math.round((voiceDurs[n] / voiceRate) * 1000) : 0);
        const tStage5 = Math.max(1250, Math.min(9500, adjDur(2) > 0 ? adjDur(2) - 1450 : 2350));
        const v3Hold = Math.max(2100, Math.min(12500, adjDur(3) > 0 ? adjDur(3) + 150 : 5300));
        const tStage5Fade = tStage5 + Math.max(1500, v3Hold - 550);
        const tStage6 = tStage5 + v3Hold;
        const v4Hold = Math.max(2100, Math.min(10500, adjDur(4) > 0 ? adjDur(4) + 250 : 2650));
        const tFinish = tStage6 + v4Hold;

        window.__AGY_BOOT_TIMERS__.push(setTimeout(() => {
          startHexStream(false);
          showStage(5, true);
          triggerScanline();
          playVerifiedRingChime();
          playTawaVoice(3);
        }, tStage5));

        window.__AGY_BOOT_TIMERS__.push(setTimeout(() => {
          const st5 = document.getElementById('agy-stage-5');
          if (st5) st5.classList.add('stage-fade-out');
          playWipeWhoosh();
        }, tStage5Fade));

        window.__AGY_BOOT_TIMERS__.push(setTimeout(() => {
          showStage(6, true);
          playWelcomeArrival();
          playTawaVoice(4);
        }, tStage6));

        window.__AGY_BOOT_TIMERS__.push(setTimeout(() => finishBoot(false), tFinish));
      };

      outlinePath.addEventListener('animationend', startColorFillStage, { once: true });
      window.__AGY_BOOT_TIMERS__.push(setTimeout(startColorFillStage, 1080));
    }

    window.__AGY_BOOT_CLOCK__ = setInterval(() => {
      const sec = Math.floor((performance.now() - bootStartMs) / 1000);
      const mm = String(Math.floor(sec / 60)).padStart(2, '0');
      const ss = String(sec % 60).padStart(2, '0');
      hudClock.textContent = `WEB PROFILE 00:${mm}:${ss}`;
    }, 250);

    showStage(0, false);
    playSplashPowerOn();
    window.__AGY_BOOT_TIMERS__.push(setTimeout(() => {
      splashSheen.classList.remove('run');
      void splashSheen.offsetWidth;
      splashSheen.classList.add('run');
      playSheenWhoosh();
    }, 1050));

    window.__AGY_BOOT_TIMERS__.push(setTimeout(() => {
      overlay.classList.add('hud-mode');
      showStage(1, true);
      playHudActivate();
      triggerScanline();
    }, 2600));

    const grantBtn = document.getElementById('agy-btn-grant');
    const confirmBtn = document.getElementById('agy-btn-confirm');
    const skipBtn = document.getElementById('agy-boot-skip');
    [grantBtn, confirmBtn, skipBtn].forEach((btn) => {
      if (btn) btn.addEventListener('mouseenter', playHoverBlip);
    });

    grantBtn.addEventListener('click', (e) => {
      if (currentStage !== 1) return;
      e.currentTarget.classList.add('triggered');
      playCyberConfirm(false);
      playTawaVoice(1);
      const st1 = document.getElementById('agy-stage-1');
      window.__AGY_BOOT_TIMERS__.push(setTimeout(() => {
        if (st1) st1.classList.add('wipe-out');
        playWipeWhoosh();
      }, 240));
      window.__AGY_BOOT_TIMERS__.push(setTimeout(() => {
        showStage(2, true);
        playIdTableMaterialize();
      }, 580));
    });

    confirmBtn.addEventListener('click', (e) => {
      if (currentStage !== 2) return;
      e.currentTarget.classList.add('triggered');
      playCyberConfirm(true);
      playTawaVoice(2);
      const st2 = document.getElementById('agy-stage-2');
      window.__AGY_BOOT_TIMERS__.push(setTimeout(() => {
        if (st2) st2.classList.add('wipe-out');
        playWipeWhoosh();
      }, 240));
      window.__AGY_BOOT_TIMERS__.push(setTimeout(() => runAutoSequenceAfterConfirm(), 580));
    });

    skipBtn.addEventListener('click', () => finishBoot(true));

    window.__AGY_BOOT_KEYDOWN__ = (e) => {
      if (overlay.classList.contains('done')) return;
      if (e.key === 'Enter' || e.key === ' ') {
        if (currentStage === 1) {
          e.preventDefault();
          e.stopPropagation();
          const btn = document.getElementById('agy-btn-grant');
          if (btn) btn.click();
        } else if (currentStage === 2) {
          e.preventDefault();
          e.stopPropagation();
          const btn = document.getElementById('agy-btn-confirm');
          if (btn) btn.click();
        }
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        finishBoot(true);
      }
    };
    window.addEventListener('keydown', window.__AGY_BOOT_KEYDOWN__, true);
    window.__AGY_BOOT_PLAYED__ = true;
  }
  return mountBootSequence(forceReplay);
};
