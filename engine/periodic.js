window.__AGY_LAZY_PERIODIC__ = function(ctx) {
  const { getState, resolveMediaUrl, escapeHtml } = ctx;
  const esc = typeof escapeHtml === 'function'
    ? escapeHtml
    : (s) => String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  // Complete 118-element IUPAC dataset: [atomicNumber, symbol, nameEn, row, col]
  // Rows 1-7: main table (cols 1-18). Row 9: Lanthanides (cols 4-18). Row 10: Actinides (cols 4-18).
  const ELEMENTS = [
    [1,'H','Hydrogen',1,1],[2,'He','Helium',1,18],
    [3,'Li','Lithium',2,1],[4,'Be','Beryllium',2,2],[5,'B','Boron',2,13],[6,'C','Carbon',2,14],[7,'N','Nitrogen',2,15],[8,'O','Oxygen',2,16],[9,'F','Fluorine',2,17],[10,'Ne','Neon',2,18],
    [11,'Na','Sodium',3,1],[12,'Mg','Magnesium',3,2],[13,'Al','Aluminium',3,13],[14,'Si','Silicon',3,14],[15,'P','Phosphorus',3,15],[16,'S','Sulfur',3,16],[17,'Cl','Chlorine',3,17],[18,'Ar','Argon',3,18],
    [19,'K','Potassium',4,1],[20,'Ca','Calcium',4,2],[21,'Sc','Scandium',4,3],[22,'Ti','Titanium',4,4],[23,'V','Vanadium',4,5],[24,'Cr','Chromium',4,6],[25,'Mn','Manganese',4,7],[26,'Fe','Iron',4,8],[27,'Co','Cobalt',4,9],[28,'Ni','Nickel',4,10],[29,'Cu','Copper',4,11],[30,'Zn','Zinc',4,12],[31,'Ga','Gallium',4,13],[32,'Ge','Germanium',4,14],[33,'As','Arsenic',4,15],[34,'Se','Selenium',4,16],[35,'Br','Bromine',4,17],[36,'Kr','Krypton',4,18],
    [37,'Rb','Rubidium',5,1],[38,'Sr','Strontium',5,2],[39,'Y','Yttrium',5,3],[40,'Zr','Zirconium',5,4],[41,'Nb','Niobium',5,5],[42,'Mo','Molybdenum',5,6],[43,'Tc','Technetium',5,7],[44,'Ru','Ruthenium',5,8],[45,'Rh','Rhodium',5,9],[46,'Pd','Palladium',5,10],[47,'Ag','Silver',5,11],[48,'Cd','Cadmium',5,12],[49,'In','Indium',5,13],[50,'Sn','Tin',5,14],[51,'Sb','Antimony',5,15],[52,'Te','Tellurium',5,16],[53,'I','Iodine',5,17],[54,'Xe','Xenon',5,18],
    [55,'Cs','Cesium',6,1],[56,'Ba','Barium',6,2],[72,'Hf','Hafnium',6,4],[73,'Ta','Tantalum',6,5],[74,'W','Tungsten',6,6],[75,'Re','Rhenium',6,7],[76,'Os','Osmium',6,8],[77,'Ir','Iridium',6,9],[78,'Pt','Platinum',6,10],[79,'Au','Gold',6,11],[80,'Hg','Mercury',6,12],[81,'Tl','Thallium',6,13],[82,'Pb','Lead',6,14],[83,'Bi','Bismuth',6,15],[84,'Po','Polonium',6,16],[85,'At','Astatine',6,17],[86,'Rn','Radon',6,18],
    [87,'Fr','Francium',7,1],[88,'Ra','Radium',7,2],[104,'Rf','Rutherfordium',7,4],[105,'Db','Dubnium',7,5],[106,'Sg','Seaborgium',7,6],[107,'Bh','Bohrium',7,7],[108,'Hs','Hassium',7,8],[109,'Mt','Meitnerium',7,9],[110,'Ds','Darmstadtium',7,10],[111,'Rg','Roentgenium',7,11],[112,'Cn','Copernicium',7,12],[113,'Nh','Nihonium',7,13],[114,'Fl','Flerovium',7,14],[115,'Mc','Moscovium',7,15],[116,'Lv','Livermorium',7,16],[117,'Ts','Tennessine',7,17],[118,'Og','Oganesson',7,18],
    [57,'La','Lanthanum',9,4],[58,'Ce','Cerium',9,5],[59,'Pr','Praseodymium',9,6],[60,'Nd','Neodymium',9,7],[61,'Pm','Promethium',9,8],[62,'Sm','Samarium',9,9],[63,'Eu','Europium',9,10],[64,'Gd','Gadolinium',9,11],[65,'Tb','Terbium',9,12],[66,'Dy','Dysprosium',9,13],[67,'Ho','Holmium',9,14],[68,'Er','Erbium',9,15],[69,'Tm','Thulium',9,16],[70,'Yb','Ytterbium',9,17],[71,'Lu','Lutetium',9,18],
    [89,'Ac','Actinium',10,4],[90,'Th','Thorium',10,5],[91,'Pa','Protactinium',10,6],[92,'U','Uranium',10,7],[93,'Np','Neptunium',10,8],[94,'Pu','Plutonium',10,9],[95,'Am','Americium',10,10],[96,'Cm','Curium',10,11],[97,'Bk','Berkelium',10,12],[98,'Cf','Californium',10,13],[99,'Es','Einsteinium',10,14],[100,'Fm','Fermium',10,15],[101,'Md','Mendelevium',10,16],[102,'No','Nobelium',10,17],[103,'Lr','Lawrencium',10,18]
  ];

  const ELEMENT_BY_NAME = new Map();
  const ELEMENT_BY_SYM = new Map();
  ELEMENTS.forEach((e) => {
    const obj = { num: e[0], sym: e[1], name: e[2], row: e[3], col: e[4] };
    ELEMENT_BY_NAME.set(obj.name.toLowerCase(), obj);
    ELEMENT_BY_SYM.set(obj.sym.toLowerCase(), obj);
  });
  // Alternate spelling aliases
  ELEMENT_BY_NAME.set('aluminum', ELEMENT_BY_NAME.get('aluminium'));
  ELEMENT_BY_NAME.set('caesium', ELEMENT_BY_NAME.get('cesium'));
  ELEMENT_BY_NAME.set('sulphur', ELEMENT_BY_NAME.get('sulfur'));

  const ELEMENT_ACCENTS = {
    H:  { bg: 'rgba(37, 99, 235, 0.34)',  border: '#60a5fa', solid: '#3b82f6', glow: 'rgba(59, 130, 246, 0.45)',  text: '#dbeafe', role: 'Everyday help • รวดเร็ว ใช้งานทั่วไป' },
    C:  { bg: 'rgba(147, 51, 234, 0.36)', border: '#c084fc', solid: '#a855f7', glow: 'rgba(168, 85, 247, 0.45)', text: '#f3e8ff', role: 'Most complex work • งานซับซ้อนขั้นสูง' },
    Ne: { bg: 'rgba(236, 72, 153, 0.34)', border: '#f472b6', solid: '#ec4899', glow: 'rgba(236, 72, 153, 0.45)', text: '#fce7f3', role: 'Balanced flagship • สมดุล ฉลาด รวดเร็ว' },
    Ar: { bg: 'rgba(13, 148, 136, 0.36)', border: '#2dd4bf', solid: '#14b8a6', glow: 'rgba(20, 184, 166, 0.45)', text: '#ccfbf1', role: 'Code & deep analysis • วิเคราะห์โค้ดลึก' },
    He: { bg: 'rgba(14, 165, 233, 0.34)', border: '#38bdf8', solid: '#0ea5e9', glow: 'rgba(14, 165, 233, 0.45)', text: '#e0f2fe', role: 'Ultra-light speed • เบาและไวสุดขีด' },
    O:  { bg: 'rgba(234, 88, 12, 0.34)',  border: '#fb923c', solid: '#f97316', glow: 'rgba(249, 115, 22, 0.45)', text: '#ffedd5', role: 'Creative synthesis • สร้างสรรค์' },
    Si: { bg: 'rgba(202, 138, 4, 0.34)',  border: '#facc15', solid: '#eab308', glow: 'rgba(234, 179, 8, 0.45)',  text: '#fef9c3', role: 'Systems & logic • ตรรกะและระบบ' }
  };
  const FALLBACK_ACCENTS = [
    { bg: 'rgba(56, 189, 248, 0.34)', border: '#38bdf8', solid: '#0284c7', glow: 'rgba(56, 189, 248, 0.42)', text: '#e0f2fe', role: 'Released model • พร้อมใช้งาน' },
    { bg: 'rgba(168, 85, 247, 0.34)', border: '#c084fc', solid: '#9333ea', glow: 'rgba(168, 85, 247, 0.42)', text: '#f3e8ff', role: 'Released model • พร้อมใช้งาน' },
    { bg: 'rgba(20, 184, 166, 0.34)', border: '#2dd4bf', solid: '#0d9488', glow: 'rgba(20, 184, 166, 0.42)', text: '#ccfbf1', role: 'Released model • พร้อมใช้งาน' },
    { bg: 'rgba(245, 158, 11, 0.34)', border: '#fbbf24', solid: '#d97706', glow: 'rgba(245, 158, 11, 0.42)', text: '#fef3c7', role: 'Released model • พร้อมใช้งาน' }
  ];

  function getAccent(sym, num) {
    return ELEMENT_ACCENTS[sym] || FALLBACK_ACCENTS[num % FALLBACK_ACCENTS.length];
  }

  // ==================== SFX HELPER (USES USER'S PIXABAY MP3s) ====================
  let lastHoverSfxAt = 0;
  function playPeriodicSfx(slotKey, volMul = 0.7, rate = 1.0, duration = 0) {
    try {
      const st = getState();
      if (st.bootSfxEnabled === false) return;
      const volNorm = Math.max(0, Math.min(1, (st.bootSfxVol ?? 80) / 100));
      if (volNorm <= 0) return;
      const customSfx = st.bootSfxFiles || {};
      const defaults = {
        os: 'assets/sfx/sfx_os_boot.mp3',
        transition: 'assets/sfx/sfx_transition.mp3',
        scan: 'assets/sfx/sfx_ui_scan.mp3',
        impact: 'assets/sfx/sfx_impact.mp3'
      };
      const raw = (customSfx[slotKey] && customSfx[slotKey].url) ? customSfx[slotKey].url : defaults[slotKey];
      const url = resolveMediaUrl(raw);
      if (!url) return;
      const a = new Audio(url);
      a.volume = Math.max(0, Math.min(1, volNorm * volMul));
      if (rate !== 1) {
        try { a.preservesPitch = false; } catch (e) {}
        a.playbackRate = rate;
      }
      a.play().catch(() => {});
      if (duration > 0) {
        setTimeout(() => { try { a.pause(); a.src = ''; } catch (e) {} }, Math.round(duration * 1000));
      }
    } catch (e) {}
  }

  // ==================== ANTIGRAVITY REACT MODEL CONTEXT BRIDGE ====================
  function isModelContextCandidate(obj) {
    return Boolean(
      obj &&
      typeof obj === 'object' &&
      Array.isArray(obj.modelOptions) &&
      typeof obj.setSelectedModel === 'function'
    );
  }

  function findModelContext(triggerBtn) {
    if (!triggerBtn) return null;
    try {
      let fiber = null;
      let el = triggerBtn;
      for (let depth = 0; el && depth < 6 && !fiber; depth++) {
        const fk = Object.keys(el).find(
          (k) => k.startsWith('__reactFiber$') || k.startsWith('__reactInternalInstance$')
        );
        if (fk) fiber = el[fk];
        else el = el.parentElement;
      }
      if (!fiber) return null;
      let cur = fiber;
      let guard = 0;
      while (cur && guard < 180) {
        guard++;
        const p = cur.memoizedProps;
        if (p) {
          if (isModelContextCandidate(p.value)) return p.value;
          if (isModelContextCandidate(p)) return p;
        }
        let dep = cur.dependencies && cur.dependencies.firstContext;
        let depGuard = 0;
        while (dep && depGuard < 32) {
          const ctxVal = dep.context && dep.context._currentValue;
          if (isModelContextCandidate(ctxVal)) return ctxVal;
          dep = dep.next;
          depGuard++;
        }
        let st = cur.memoizedState;
        let stGuard = 0;
        while (st && stGuard < 32) {
          const val = st.memoizedState;
          if (isModelContextCandidate(val)) return val;
          if (Array.isArray(val) && isModelContextCandidate(val[0])) return val[0];
          st = st.next;
          stGuard++;
        }
        cur = cur.return;
      }
    } catch (e) {}
    return null;
  }

  function parseModelLabel(rawLabel) {
    const label = String(rawLabel || '').trim();
    let effort = '';
    let base = label;
    const parenMatch = label.match(/^(.*?)\s*\(([^)]+)\)\s*$/);
    if (parenMatch) {
      const candidate = parenMatch[2].trim();
      if (/^(low|medium|med|high|minimal|max|thinking|fast|standard)$/i.test(candidate)) {
        base = parenMatch[1].trim();
        effort = candidate.charAt(0).toUpperCase() + candidate.slice(1).toLowerCase();
        if (effort === 'Med') effort = 'Medium';
      }
    } else {
      const tailMatch = label.match(/^(.*?)\s+(Low|Medium|High|Minimal|Max)$/i);
      if (tailMatch) {
        base = tailMatch[1].trim();
        effort = tailMatch[2].charAt(0).toUpperCase() + tailMatch[2].slice(1).toLowerCase();
      }
    }

    // Detect chemical element name in model label (e.g., "Gemini 4 Neon", "Gemini 4 Carbon", "Hydrogen")
    let matchedEl = null;
    const words = base.toLowerCase().split(/[^a-z]+/).filter(Boolean);
    for (let i = words.length - 1; i >= 0; i--) {
      const found = ELEMENT_BY_NAME.get(words[i]);
      if (found) {
        matchedEl = found;
        break;
      }
    }
    return { label, base, effort, element: matchedEl };
  }

  function readLiveCatalog(triggerBtn) {
    const modelCtx = findModelContext(triggerBtn);
    const bySymbol = new Map();
    const otherModels = [];
    let activeLabel = '';

    if (!modelCtx) {
      return { modelCtx: null, bySymbol, otherModels, activeLabel: (triggerBtn && triggerBtn.textContent || '').trim() };
    }

    const rawOpts = [];
    const seen = new Set();
    const pushOpt = (opt) => {
      if (!opt || !opt.label) return;
      const key = String(opt.modelId || opt.value || opt.label);
      if (seen.has(key)) return;
      seen.add(key);
      rawOpts.push(opt);
    };

    if (Array.isArray(modelCtx.modelSorts)) {
      for (const sort of modelCtx.modelSorts) {
        if (!Array.isArray(sort && sort.groups)) continue;
        for (const grp of sort.groups) {
          if (!Array.isArray(grp && grp.options)) continue;
          for (const opt of grp.options) pushOpt(opt);
        }
      }
    }
    if (Array.isArray(modelCtx.modelOptions)) {
      for (const opt of modelCtx.modelOptions) pushOpt(opt);
    }

    const sel = modelCtx.selectedModel || null;
    const selKey = sel ? String(sel.value || sel.modelId || sel.label || '') : '';
    if (sel && sel.label) activeLabel = String(sel.label).trim();

    const effortOrder = { Minimal: 0, Low: 1, Medium: 2, High: 3, Max: 4 };

    rawOpts.forEach((opt) => {
      const label = String(opt.label || '').trim();
      const optKey = String(opt.value || opt.modelId || label);
      const isSelected = Boolean(selKey && optKey === selKey) || Boolean(activeLabel && label === activeLabel);
      const parsed = parseModelLabel(label);
      const entry = {
        opt,
        label,
        base: parsed.base,
        effort: parsed.effort,
        description: String(opt.description || '').trim(),
        disabled: Boolean(opt.disabled),
        selected: isSelected
      };

      if (parsed.element) {
        const sym = parsed.element.sym;
        if (!bySymbol.has(sym)) {
          bySymbol.set(sym, {
            element: parsed.element,
            baseTitle: parsed.base,
            description: entry.description,
            variants: [],
            selected: false
          });
        }
        const grp = bySymbol.get(sym);
        grp.variants.push(entry);
        if (entry.selected) grp.selected = true;
        if (!grp.description && entry.description) grp.description = entry.description;
      } else {
        otherModels.push(entry);
      }
    });

    bySymbol.forEach((grp) => {
      grp.variants.sort((a, b) => (effortOrder[a.effort] ?? 9) - (effortOrder[b.effort] ?? 9));
    });

    return { modelCtx, bySymbol, otherModels, activeLabel };
  }

  function triggerNativeDropdown(trigger) {
    if (!trigger) return;
    window.__AGY_PERIODIC_BYPASS__ = true;
    setTimeout(() => { window.__AGY_PERIODIC_BYPASS__ = false; }, 350);
    try {
      trigger.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, button: 0, isPrimary: true }));
      trigger.dispatchEvent(new MouseEvent('mousedown', { bubbles: true, cancelable: true, button: 0 }));
      trigger.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, cancelable: true, button: 0, isPrimary: true }));
      trigger.dispatchEvent(new MouseEvent('mouseup', { bubbles: true, cancelable: true, button: 0 }));
      trigger.click();
    } catch (e) {
      try { trigger.click(); } catch (_) {}
    }
  }

  // ==================== SHADOW DOM OVERLAY ====================
  const HOST_ID = 'agy-periodic-picker-host';

  function closePeriodicModal() {
    const host = document.getElementById(HOST_ID);
    if (host) {
      const sr = host.shadowRoot;
      const root = sr && sr.getElementById('pt-backdrop');
      if (root) {
        root.classList.remove('open');
        setTimeout(() => { if (host.isConnected) host.remove(); }, 160);
      } else {
        host.remove();
      }
    }
    if (window.__AGY_PERIODIC_ESC__) {
      window.removeEventListener('keydown', window.__AGY_PERIODIC_ESC__, true);
      window.__AGY_PERIODIC_ESC__ = null;
    }
  }

  function openPeriodicModal(triggerBtn) {
    const existing = document.getElementById(HOST_ID);
    if (existing) {
      closePeriodicModal();
      return;
    }

    const catalog = readLiveCatalog(triggerBtn);
    if (!catalog.modelCtx || (catalog.bySymbol.size === 0 && catalog.otherModels.length === 0)) {
      // Fallback cleanly to Antigravity's native menu if React context is unavailable
      triggerNativeDropdown(triggerBtn);
      return;
    }

    playPeriodicSfx('transition', 0.65, 1.08);

    const host = document.createElement('div');
    host.id = HOST_ID;
    host.style.cssText = 'position:fixed;inset:0;z-index:2147482500;pointer-events:auto;';
    const shadow = host.attachShadow({ mode: 'open' });

    const sysBubbleKey = ctx.SYSTEM_BUBBLE_KEY || 'System Window';
    const isSys = getState().bubbleName === sysBubbleKey;

    const releasedCount = catalog.bySymbol.size;
    let activeSym = null;
    catalog.bySymbol.forEach((grp, sym) => {
      if (grp.selected) activeSym = sym;
    });

    shadow.innerHTML = `
      <style>
        * { box-sizing: border-box; margin: 0; padding: 0; }
        #pt-backdrop {
          position: fixed;
          inset: 0;
          background: rgba(3, 5, 10, 0.72);
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 18px;
          font-family: 'Segoe UI', 'Leelawadee UI', system-ui, -apple-system, sans-serif;
          color: #f4f4f5;
          opacity: 0;
          transition: opacity 0.16s ease;
        }
        #pt-backdrop.open { opacity: 1; }
        #pt-panel {
          position: relative;
          width: min(1040px, 96vw);
          max-height: 92vh;
          overflow: hidden;
          display: flex;
          flex-direction: column;
          background: ${isSys
            ? 'radial-gradient(circle at 50% 10%, rgba(14,116,204,0.22) 0%, rgba(3,10,26,0.95) 72%), repeating-linear-gradient(135deg, rgba(56,189,248,0.03) 0 1px, transparent 1px 18px), rgba(2,8,20,0.97)'
            : 'radial-gradient(circle at 50% 0%, rgba(56, 189, 248, 0.08), transparent 55%), rgba(12, 14, 20, 0.97)'};
          border: 1px solid ${isSys ? 'rgba(186, 230, 253, 0.58)' : 'rgba(255, 255, 255, 0.14)'};
          ${isSys ? 'border-top: 3px solid #7dd3fc; border-bottom: 3px solid #7dd3fc;' : ''}
          border-radius: ${isSys ? '4px' : '18px'};
          box-shadow: ${isSys
            ? '0 28px 80px rgba(0,0,0,0.9), 0 0 28px rgba(56,189,248,0.34), inset 0 0 28px rgba(37,99,235,0.22)'
            : '0 28px 80px rgba(0, 0, 0, 0.85), 0 0 0 1px rgba(255, 255, 255, 0.05) inset'};
          transform: scale(0.97) translateY(8px);
          transition: transform 0.18s cubic-bezier(0.22, 1, 0.36, 1);
        }
        #pt-backdrop.open #pt-panel { transform: scale(1) translateY(0); }

        .pt-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          padding: 12px 18px;
          border-bottom: 1px solid ${isSys ? 'rgba(125, 211, 252, 0.28)' : 'rgba(255, 255, 255, 0.08)'};
          background: ${isSys ? 'rgba(6, 20, 48, 0.90)' : 'rgba(18, 20, 28, 0.9)'};
        }
        .pt-brand {
          display: flex;
          align-items: center;
          gap: 10px;
          font-size: 14px;
          font-weight: 600;
          color: ${isSys ? '#f0f9ff' : '#f8fafc'};
          ${isSys ? 'text-shadow: 0 0 10px rgba(56, 189, 248, 0.72);' : ''}
        }
        .pt-sparkle {
          width: 18px;
          height: 18px;
          color: #60a5fa;
          flex-shrink: 0;
        }
        .pt-active-pill {
          font-size: 11.5px;
          padding: 3px 10px;
          border-radius: 999px;
          background: rgba(59, 130, 246, 0.16);
          border: 1px solid rgba(96, 165, 250, 0.35);
          color: #bfdbfe;
          max-width: 300px;
          overflow: hidden;
          text-overflow: ellipsis;
          white-space: nowrap;
        }
        .pt-header-actions {
          display: flex;
          align-items: center;
          gap: 8px;
        }
        .pt-btn {
          background: rgba(255, 255, 255, 0.06);
          border: 1px solid rgba(255, 255, 255, 0.14);
          color: #d4d4d8;
          border-radius: 8px;
          padding: 5px 10px;
          font-size: 11.5px;
          cursor: pointer;
          transition: background 0.14s ease, color 0.14s ease, border-color 0.14s ease;
        }
        .pt-btn:hover {
          background: rgba(255, 255, 255, 0.14);
          color: #ffffff;
          border-color: rgba(255, 255, 255, 0.28);
        }
        .pt-close {
          width: 28px;
          height: 28px;
          padding: 0;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 14px;
        }

        .pt-body {
          position: relative;
          padding: 14px 18px 12px 18px;
          overflow: auto;
        }
        .pt-grid {
          display: grid;
          grid-template-columns: 20px repeat(18, minmax(36px, 1fr));
          grid-template-rows: 16px repeat(7, 44px) 10px repeat(2, 44px);
          gap: 4px;
          align-items: stretch;
          user-select: none;
        }
        .pt-col-hdr {
          font-size: 9.5px;
          color: #52525b;
          display: flex;
          align-items: center;
          justify-content: center;
          font-family: ui-monospace, Consolas, monospace;
        }
        .pt-row-hdr {
          font-size: 9.5px;
          color: #52525b;
          display: flex;
          align-items: center;
          justify-content: center;
          font-family: ui-monospace, Consolas, monospace;
        }
        .pt-cavity {
          grid-column: 4 / 14;
          grid-row: 2 / 5;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 7px;
          pointer-events: none;
          text-align: center;
        }
        .pt-cavity-title {
          font-size: 20px;
          font-weight: 700;
          letter-spacing: 0.04em;
          background: linear-gradient(90deg, #93c5fd, #e9d5ff, #5eead4);
          -webkit-background-clip: text;
          background-clip: text;
          color: transparent;
        }
        .pt-legend {
          display: flex;
          align-items: center;
          gap: 16px;
          font-size: 11.5px;
          color: #a1a1aa;
        }
        .pt-legend span {
          display: inline-flex;
          align-items: center;
          gap: 6px;
        }
        .pt-dot-solid {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          background: #60a5fa;
          box-shadow: 0 0 8px rgba(96, 165, 250, 0.7);
        }
        .pt-dot-hollow {
          width: 8px;
          height: 8px;
          border-radius: 50%;
          border: 1.5px solid #71717a;
        }
        .pt-cavity-hint {
          font-size: 10.5px;
          color: #71717a;
        }

        .pt-gap-marker {
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 9px;
          color: #52525b;
          border: 1px dashed rgba(255, 255, 255, 0.09);
          border-radius: 7px;
          font-family: ui-monospace, Consolas, monospace;
        }

        .pt-cell {
          position: relative;
          border-radius: ${isSys ? '3px' : '7px'};
          border: 1px solid ${isSys ? 'rgba(56, 189, 248, 0.18)' : 'rgba(255, 255, 255, 0.07)'};
          background: ${isSys ? 'rgba(14, 116, 204, 0.06)' : 'rgba(255, 255, 255, 0.025)'};
          color: #52525b;
          cursor: pointer;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          transition: transform 0.14s ease, border-color 0.14s ease, background 0.14s ease, box-shadow 0.14s ease;
        }
        .pt-cell:hover {
          transform: scale(1.1);
          z-index: 5;
          border-color: rgba(255, 255, 255, 0.28);
          color: #a1a1aa;
          background: rgba(255, 255, 255, 0.07);
        }
        .pt-cell .pt-num {
          position: absolute;
          top: 3px;
          left: 4px;
          font-size: 8px;
          line-height: 1;
          opacity: 0.7;
          font-family: ui-monospace, Consolas, monospace;
        }
        .pt-cell .pt-sym {
          font-size: 13.5px;
          font-weight: 600;
          line-height: 1;
          margin-top: 4px;
        }
        .pt-cell.released {
          color: #ffffff;
          border-width: 1.5px;
        }
        .pt-cell.released:hover {
          transform: scale(1.14);
          z-index: 8;
        }
        .pt-cell.selected {
          box-shadow: 0 0 0 2px #ffffff, 0 0 18px var(--pt-glow, rgba(96, 165, 250, 0.7));
          z-index: 6;
        }
        .pt-cell.selected::after {
          content: '';
          position: absolute;
          top: 4px;
          right: 4px;
          width: 5px;
          height: 5px;
          border-radius: 50%;
          background: #ffffff;
        }

        /* Floating Element Detail Popover */
        #pt-popover {
          position: fixed;
          z-index: 20;
          min-width: 245px;
          max-width: 310px;
          background: ${isSys ? 'rgba(3, 12, 30, 0.97)' : 'rgba(16, 18, 26, 0.98)'};
          border: 1px solid ${isSys ? 'rgba(186, 230, 253, 0.58)' : 'rgba(255, 255, 255, 0.18)'};
          ${isSys ? 'border-top: 2px solid #7dd3fc; border-bottom: 2px solid #7dd3fc;' : ''}
          border-radius: ${isSys ? '4px' : '14px'};
          padding: 13px 14px;
          box-shadow: ${isSys ? '0 18px 48px rgba(0, 0, 0, 0.92), 0 0 22px rgba(56, 189, 248, 0.30)' : '0 18px 48px rgba(0, 0, 0, 0.85)'};
          display: none;
          flex-direction: column;
          gap: 11px;
        }
        #pt-popover.visible { display: flex; }
        .pt-pop-top {
          display: flex;
          align-items: center;
          gap: 12px;
        }
        .pt-pop-badge {
          width: 48px;
          height: 48px;
          border-radius: 10px;
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          border: 1.5px solid rgba(255, 255, 255, 0.2);
          background: rgba(255, 255, 255, 0.06);
        }
        .pt-pop-badge .n {
          position: absolute;
          top: 4px;
          left: 6px;
          font-size: 9.5px;
          opacity: 0.8;
          font-family: ui-monospace, Consolas, monospace;
        }
        .pt-pop-badge .s {
          font-size: 20px;
          font-weight: 700;
          margin-top: 4px;
        }
        .pt-pop-title {
          font-size: 14.5px;
          font-weight: 600;
          color: #ffffff;
          margin-bottom: 2px;
        }
        .pt-pop-sub {
          font-size: 11.5px;
          color: #a1a1aa;
          line-height: 1.35;
        }
        .pt-effort-label {
          font-size: 10.5px;
          color: #a1a1aa;
          margin-bottom: 6px;
          letter-spacing: 0.04em;
        }
        .pt-effort-row {
          display: flex;
          gap: 6px;
          flex-wrap: wrap;
        }
        .pt-effort-pill {
          flex: 1;
          min-width: 62px;
          padding: 6px 10px;
          border-radius: 8px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.05);
          color: #d4d4d8;
          font-size: 12px;
          font-weight: 500;
          cursor: pointer;
          transition: all 0.14s ease;
          text-align: center;
        }
        .pt-effort-pill:hover:not(:disabled) {
          background: rgba(255, 255, 255, 0.15);
          color: #ffffff;
          border-color: rgba(255, 255, 255, 0.35);
        }
        .pt-effort-pill:disabled {
          opacity: 0.4;
          cursor: not-allowed;
        }

        .pt-footer {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
          padding: 11px 18px 13px 18px;
          border-top: 1px solid rgba(255, 255, 255, 0.08);
          background: rgba(14, 16, 22, 0.92);
        }
        .pt-footer-label {
          font-size: 11.5px;
          color: #71717a;
          margin-right: 4px;
        }
        .pt-other-pill {
          padding: 5px 11px;
          border-radius: 999px;
          border: 1px solid rgba(255, 255, 255, 0.14);
          background: rgba(255, 255, 255, 0.05);
          color: #d4d4d8;
          font-size: 11.5px;
          cursor: pointer;
          transition: all 0.14s ease;
        }
        .pt-other-pill:hover:not(:disabled) {
          background: rgba(255, 255, 255, 0.14);
          color: #ffffff;
          border-color: rgba(255, 255, 255, 0.32);
        }
        .pt-other-pill.selected {
          background: rgba(59, 130, 246, 0.25);
          border-color: #60a5fa;
          color: #ffffff;
          font-weight: 600;
        }
        .pt-other-pill:disabled {
          opacity: 0.4;
          cursor: not-allowed;
        }
      </style>

      <div id="pt-backdrop">
        <div id="pt-panel" role="dialog" aria-label="Model Periodic Table">
          <div class="pt-header">
            <div class="pt-brand">
              <svg class="pt-sparkle" viewBox="0 0 24 24" fill="currentColor"><path d="M12 1C12 7.2 7.2 12 1 12c6.2 0 11 4.8 11 11 0-6.2 4.8-11 11-11-6.2 0-11-4.8-11-11z"/></svg>
              <span>Model Periodic Table • ตารางธาตุเลือกโมเดล</span>
              ${catalog.activeLabel ? `<span class="pt-active-pill" title="${esc(catalog.activeLabel)}">กำลังใช้: ${esc(catalog.activeLabel)}</span>` : ''}
            </div>
            <div class="pt-header-actions">
              <button type="button" class="pt-btn" id="pt-native-btn">เมนูเดิม (Native)</button>
              <button type="button" class="pt-btn pt-close" id="pt-close-btn" title="ปิด (Esc)">✕</button>
            </div>
          </div>

          <div class="pt-body">
            <div class="pt-grid" id="pt-grid"></div>
          </div>

          <div class="pt-footer" id="pt-footer">
            <span class="pt-footer-label">โมเดลอื่นๆ (Other models):</span>
          </div>
        </div>
        <div id="pt-popover"></div>
      </div>
    `;

    document.body.appendChild(host);
    const backdrop = shadow.getElementById('pt-backdrop');
    const gridEl = shadow.getElementById('pt-grid');
    const footerEl = shadow.getElementById('pt-footer');
    const popoverEl = shadow.getElementById('pt-popover');
    const closeBtn = shadow.getElementById('pt-close-btn');
    const nativeBtn = shadow.getElementById('pt-native-btn');

    // Build column headers (1..18)
    for (let c = 1; c <= 18; c++) {
      const h = document.createElement('div');
      h.className = 'pt-col-hdr';
      h.style.gridColumn = String(c + 1);
      h.style.gridRow = '1';
      h.textContent = String(c);
      gridEl.appendChild(h);
    }
    // Build row headers (1..7, Ln, An)
    for (let r = 1; r <= 7; r++) {
      const h = document.createElement('div');
      h.className = 'pt-row-hdr';
      h.style.gridColumn = '1';
      h.style.gridRow = String(r + 1);
      h.textContent = String(r);
      gridEl.appendChild(h);
    }
    [['Ln', 10], ['An', 11]].forEach(([lbl, gr]) => {
      const h = document.createElement('div');
      h.className = 'pt-row-hdr';
      h.style.gridColumn = '1';
      h.style.gridRow = String(gr);
      h.textContent = lbl;
      gridEl.appendChild(h);
    });

    // Center title & legend inside cavity
    const cavity = document.createElement('div');
    cavity.className = 'pt-cavity';
    cavity.innerHTML = `
      <div class="pt-cavity-title">Gemini 4</div>
      <div class="pt-legend">
        <span><i class="pt-dot-solid"></i> ${releasedCount} พร้อมใช้งาน (Released)</span>
        <span><i class="pt-dot-hollow"></i> เร็วๆ นี้ (Coming soon)</span>
      </div>
      <div class="pt-cavity-hint">คลิกธาตุที่มีสีเพื่อเลือกโมเดลและระดับการคิด (Thinking level)</div>
    `;
    gridEl.appendChild(cavity);

    // 57-71 & 89-103 range markers in Group 3
    [['57–71', 7], ['89–103', 8]].forEach(([txt, gr]) => {
      const m = document.createElement('div');
      m.className = 'pt-gap-marker';
      m.style.gridColumn = '4';
      m.style.gridRow = String(gr);
      m.textContent = txt;
      gridEl.appendChild(m);
    });

    function selectOption(opt) {
      if (!opt || opt.disabled || !catalog.modelCtx) return;
      try {
        catalog.modelCtx.setSelectedModel(opt);
        playPeriodicSfx('impact', 0.78, 1.05);
      } catch (e) {}
      closePeriodicModal();
    }

    let pinnedPop = false;
    function showPopoverFor(elObj, anchorEl, pin = false) {
      if (pin) pinnedPop = true;
      const grp = catalog.bySymbol.get(elObj.sym);
      const accent = getAccent(elObj.sym, elObj.num);

      if (grp) {
        const variantsHtml = grp.variants.map((v, idx) => {
          const pillLabel = v.effort || 'Standard';
          const selStyle = v.selected
            ? `background:${accent.bg};border-color:${accent.border};color:#ffffff;font-weight:600;box-shadow:0 0 12px ${accent.glow};`
            : '';
          return `<button type="button" class="pt-effort-pill" data-vidx="${idx}" ${v.disabled ? 'disabled' : ''} style="${selStyle}">${esc(pillLabel)}</button>`;
        }).join('');
        popoverEl.innerHTML = `
          <div class="pt-pop-top">
            <div class="pt-pop-badge" style="background:${accent.bg};border-color:${accent.border};color:${accent.text};box-shadow:0 0 18px ${accent.glow};">
              <span class="n">${elObj.num}</span>
              <span class="s">${elObj.sym}</span>
            </div>
            <div>
              <div class="pt-pop-title">${esc(grp.baseTitle)}</div>
              <div class="pt-pop-sub">${esc(grp.description || accent.role)}</div>
            </div>
          </div>
          <div>
            <div class="pt-effort-label">ระดับการคิด (Thinking level) — คลิกเพื่อสลับทันที</div>
            <div class="pt-effort-row">${variantsHtml}</div>
          </div>
        `;
        popoverEl.querySelectorAll('.pt-effort-pill').forEach((btn) => {
          btn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            const v = grp.variants[parseInt(btn.dataset.vidx, 10)];
            if (v) selectOption(v.opt);
          });
        });
      } else {
        popoverEl.innerHTML = `
          <div class="pt-pop-top">
            <div class="pt-pop-badge">
              <span class="n">${elObj.num}</span>
              <span class="s" style="color:#a1a1aa">${elObj.sym}</span>
            </div>
            <div>
              <div class="pt-pop-title">${esc(elObj.name)}</div>
              <div class="pt-pop-sub">Coming soon • ยังไม่เปิดใช้งาน</div>
            </div>
          </div>
        `;
      }

      popoverEl.classList.add('visible');
      const rect = anchorEl.getBoundingClientRect();
      const pw = popoverEl.offsetWidth || 260;
      const ph = popoverEl.offsetHeight || 130;
      let left = rect.right + 10;
      if (left + pw > window.innerWidth - 14) {
        left = rect.left - pw - 10;
      }
      if (left < 14) left = Math.max(14, Math.min(window.innerWidth - pw - 14, rect.left));
      let top = rect.top - 10;
      if (top + ph > window.innerHeight - 14) {
        top = window.innerHeight - ph - 14;
      }
      if (top < 14) top = 14;
      popoverEl.style.left = `${Math.round(left)}px`;
      popoverEl.style.top = `${Math.round(top)}px`;
    }

    // Build all 118 element cells
    ELEMENTS.forEach((raw) => {
      const elObj = { num: raw[0], sym: raw[1], name: raw[2], row: raw[3], col: raw[4] };
      const grp = catalog.bySymbol.get(elObj.sym);
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = 'pt-cell' + (grp ? ' released' : '') + (grp && grp.selected ? ' selected' : '');
      cell.style.gridColumn = String(elObj.col + 1);
      cell.style.gridRow = String(elObj.row + 1);
      cell.innerHTML = `<span class="pt-num">${elObj.num}</span><span class="pt-sym">${elObj.sym}</span>`;

      if (grp) {
        const accent = getAccent(elObj.sym, elObj.num);
        cell.style.background = accent.bg;
        cell.style.borderColor = accent.border;
        cell.style.color = accent.text;
        cell.style.setProperty('--pt-glow', accent.glow);
      }

      cell.addEventListener('mouseenter', () => {
        if (grp) {
          const now = Date.now();
          if (now - lastHoverSfxAt > 95) {
            lastHoverSfxAt = now;
            playPeriodicSfx('scan', 0.24, 1.45, 0.13);
          }
        }
        if (!pinnedPop) showPopoverFor(elObj, cell, false);
      });

      cell.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (grp) {
          if (grp.variants.length === 1) {
            selectOption(grp.variants[0].opt);
          } else {
            playPeriodicSfx('scan', 0.5, 1.15, 0.2);
            showPopoverFor(elObj, cell, true);
          }
        } else {
          playPeriodicSfx('scan', 0.22, 0.85, 0.12);
          showPopoverFor(elObj, cell, true);
        }
      });

      gridEl.appendChild(cell);
    });

    // Build Other Models footer pills
    if (catalog.otherModels.length === 0) {
      const none = document.createElement('span');
      none.className = 'pt-footer-label';
      none.textContent = 'ไม่มีโมเดลเพิ่มเติม';
      footerEl.appendChild(none);
    } else {
      catalog.otherModels.forEach((m) => {
        const pill = document.createElement('button');
        pill.type = 'button';
        pill.className = 'pt-other-pill' + (m.selected ? ' selected' : '');
        pill.disabled = m.disabled;
        pill.textContent = m.label;
        pill.title = m.description || m.label;
        pill.addEventListener('click', () => selectOption(m.opt));
        footerEl.appendChild(pill);
      });
    }

    // Dismiss popover on empty panel click; dismiss modal on backdrop / close / Esc
    shadow.getElementById('pt-panel').addEventListener('click', (ev) => {
      if (!ev.target.closest('.pt-cell')) {
        pinnedPop = false;
        popoverEl.classList.remove('visible');
      }
    });
    backdrop.addEventListener('click', (ev) => {
      if (ev.target === backdrop) closePeriodicModal();
    });
    closeBtn.addEventListener('click', closePeriodicModal);
    nativeBtn.addEventListener('click', () => {
      closePeriodicModal();
      setTimeout(() => triggerNativeDropdown(triggerBtn), 40);
    });

    window.__AGY_PERIODIC_ESC__ = (ev) => {
      if (ev.key === 'Escape') {
        ev.preventDefault();
        ev.stopPropagation();
        closePeriodicModal();
      }
    };
    window.addEventListener('keydown', window.__AGY_PERIODIC_ESC__, true);

    requestAnimationFrame(() => backdrop.classList.add('open'));
  }

  return openPeriodicModal;
};
