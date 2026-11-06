/* Zoom Lab. Plain script, no build step. */
(() => {
  'use strict';

  const JS_VERSION = '2026-11-06.1';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const root = $('#pg-root');
  const vv = window.visualViewport;
  const viewportMeta = $('#vp');
  const coarse = matchMedia('(pointer: coarse)').matches;
  const scale = () => (vv ? vv.scale : 1);
  const fmt = (s) => `${s.toFixed(2)}×`;
  const isField = (el) =>
    !!el && el instanceof Element && !!el.closest('input:not([type=checkbox]):not([type=radio]), textarea, select, [contenteditable]');

  // The active test run. Declared first: the zoom badge and touch handlers read it.
  let run = null;

  // ---------------------------------------------------------------- log
  const logEl = $('#log');
  const t0 = performance.now();
  const logLines = [];
  function log(msg) {
    const s = ((performance.now() - t0) / 1000).toFixed(1).padStart(6);
    logLines.unshift(`${s}s  ${msg}`);
    logLines.length = Math.min(logLines.length, 60);
    logEl.textContent = logLines.join('\n');
  }

  // ---------------------------------------------------------------- settings
  const DEFAULTS = {
    ta: 'auto', svgpe: false, dtjs: false, gesture: false,
    unzoomResize: false, unzoomLoad: false, meta: 'default', input16: false,
  };
  const PRESETS = {
    none: {},
    current: { ta: 'panxy-btn', dtjs: true, gesture: true, unzoomResize: true, input16: true },
    proposed: { ta: 'manip', dtjs: true, gesture: true, unzoomResize: true, unzoomLoad: true, input16: true },
    cssonly: { ta: 'manip', input16: true },
  };
  const settings = { ...DEFAULTS, ...PRESETS.current };
  const params = new URLSearchParams(location.search);
  for (const k of Object.keys(DEFAULTS)) {
    if (!params.has(k)) continue;
    settings[k] = typeof DEFAULTS[k] === 'boolean' ? params.get(k) === '1' : params.get(k);
  }
  const META_BASE = 'width=device-width, initial-scale=1';
  const META = {
    default: META_BASE,
    max1: `${META_BASE}, maximum-scale=1`,
    noscale: `${META_BASE}, maximum-scale=1, user-scalable=no`,
  };

  function summary() {
    const on = (b) => (b ? 'on' : 'off');
    const ta = { auto: 'auto', panxy: 'pan-x pan-y', 'panxy-btn': 'pan-x pan-y + manipulation on buttons', manip: 'manipulation', none: 'none' }[settings.ta];
    return [
      `touch-action: ${ta}`,
      `2nd-tap guard: ${on(settings.dtjs)}`,
      `gesture cancel: ${on(settings.gesture)}`,
      `icons ignore touch: ${on(settings.svgpe)}`,
      `reset after zoom: ${on(settings.unzoomResize)}`,
      `reset on load: ${on(settings.unzoomLoad)}`,
      `viewport: ${settings.meta}`,
      `16px fields: ${on(settings.input16)}`,
    ].join(' · ');
  }

  function writeUrl() {
    const q = new URLSearchParams();
    for (const k of Object.keys(DEFAULTS)) {
      const v = settings[k];
      q.set(k, typeof v === 'boolean' ? (v ? '1' : '0') : v);
    }
    history.replaceState(null, '', `?${q}${location.hash}`);
  }

  function apply() {
    for (const c of [...root.classList]) if (c.startsWith('ta-')) root.classList.remove(c);
    root.classList.add(`ta-${settings.ta}`);
    root.classList.toggle('svgpe', settings.svgpe);
    root.classList.toggle('input16', settings.input16);
    for (const el of $$('[data-setting]')) {
      const k = el.dataset.setting;
      if (el.type === 'checkbox') el.checked = !!settings[k];
      else if (el.type === 'radio') el.checked = el.value === settings[k];
    }
    writeUrl();
    $('#configSummary').textContent = summary();
  }

  document.addEventListener('change', (e) => {
    const el = e.target.closest?.('[data-setting]');
    if (!el) return;
    const k = el.dataset.setting;
    const before = settings.meta;
    settings[k] = el.type === 'checkbox' ? el.checked : el.value;
    apply();
    log(`setting ${k} → ${settings[k]}`);
    // A theme sets its viewport tag before first layout; reload so this one does too.
    if (k === 'meta' && settings.meta !== before) location.reload();
  });
  for (const b of $$('[data-preset]')) {
    b.addEventListener('click', () => {
      const before = settings.meta;
      Object.assign(settings, DEFAULTS, PRESETS[b.dataset.preset]);
      apply();
      log(`preset: ${b.textContent}`);
      if (settings.meta !== before) location.reload();
    });
  }

  // ---------------------------------------------------------------- zoom badge
  const pill = $('#zoomPill');
  function updatePill() {
    const s = scale();
    pill.textContent = `zoom ${fmt(s)}`;
    pill.classList.toggle('zoomed', s > 1.01);
    // Fixed elements ride the layout viewport; follow the visual one and undo the zoom.
    if (vv) pill.style.transform = `translate(${vv.offsetLeft + 8 / s}px, ${vv.offsetTop + 8 / s}px) scale(${1 / s})`;
    if (run) run.maxScale = Math.max(run.maxScale, s);
  }
  pill.addEventListener('click', () => unzoom('badge tap'));
  updatePill();

  // ---------------------------------------------------------------- unzoom
  // Same trick as the real app: cap the viewport at 1 briefly, then restore the theme's tag.
  let unzooming = null;
  function unzoom(reason) {
    if (unzooming) return unzooming;
    const before = scale();
    if (before <= 1.01) return Promise.resolve({ before, after: before, skipped: true });
    const original = viewportMeta.content;
    viewportMeta.content = /maximum-scale/.test(original) ? original : `${original}, maximum-scale=1`;
    unzooming = new Promise((resolve) => {
      setTimeout(() => {
        viewportMeta.content = original;
        setTimeout(() => {
          const after = scale();
          log(`reset (${reason}): ${fmt(before)} → ${fmt(after)} ${after <= 1.01 ? 'worked' : 'DID NOT WORK'}`);
          unzooming = null;
          resolve({ before, after, skipped: false });
        }, 500);
      }, 300);
    });
    return unzooming;
  }

  let resizeTimer = 0;
  vv?.addEventListener('scroll', updatePill);
  vv?.addEventListener('resize', () => {
    updatePill();
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      if (settings.unzoomResize && !isField(document.activeElement)) unzoom('after zoom');
    }, 300);
  });

  // Reset on load: at script start, on load, and on a back/forward-cache restore.
  function loadCheck(label) {
    log(`${label}: zoom ${fmt(scale())}`);
    if (settings.unzoomLoad) unzoom(label);
  }
  loadCheck('script start');
  window.addEventListener('load', () => loadCheck('load event'), { once: true });
  window.addEventListener('pageshow', (e) => {
    if (e.persisted) loadCheck('pageshow (bfcache)');
  });

  // ---------------------------------------------------------------- JS guards
  for (const type of ['gesturestart', 'gesturechange']) {
    root.addEventListener(type, (e) => {
      if (!settings.gesture) return;
      e.preventDefault();
      if (type === 'gesturestart') log('gesturestart cancelled (page pinch blocked)');
    });
  }

  const DOUBLE_TAP_MS = 500;
  const TAP_SLOP_PX = 10;
  let lastTap = 0;
  let start = { x: 0, y: 0 };
  root.addEventListener('touchstart', (e) => {
    const t = e.touches[0];
    if (t) start = { x: t.clientX, y: t.clientY };
  }, { capture: true, passive: true });
  root.addEventListener('touchend', (e) => {
    // Test bookkeeping runs whatever the settings.
    if (run?.t.tapTarget && e.target.closest?.(run.t.tapTarget)) run.taps++;
    if (!settings.dtjs || inspecting) return;
    const t = e.changedTouches[0];
    const moved = !t || Math.hypot(t.clientX - start.x, t.clientY - start.y) > TAP_SLOP_PX;
    const quick = e.timeStamp - lastTap < DOUBLE_TAP_MS;
    lastTap = moved ? 0 : e.timeStamp;
    if (!quick || moved || e.touches.length > 0 || isField(e.target)) return;
    e.preventDefault();
    e.target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    if (run) run.replayed++;
    log(`2nd tap cancelled, click sent to <${e.target.tagName.toLowerCase()}>`);
  }, { capture: true, passive: false });

  // ---------------------------------------------------------------- inspector
  let inspecting = false;
  const inspectOut = $('#inspectOut');
  $('#inspectToggle').addEventListener('change', (e) => {
    inspecting = e.target.checked;
    inspectOut.textContent = inspecting ? 'Inspector on. Tap anything in the widget.' : 'Inspector off.';
  });
  const ALL = ['pan-x', 'pan-y', 'pinch-zoom', 'double-tap-zoom'];
  function parseTA(v) {
    if (v === 'auto') return new Set(ALL);
    if (v === 'none') return new Set();
    if (v === 'manipulation') return new Set(['pan-x', 'pan-y', 'pinch-zoom']);
    const out = new Set();
    for (const tok of v.split(/\s+/)) {
      if (/^pan-(x|left|right)$/.test(tok)) out.add('pan-x');
      if (/^pan-(y|up|down)$/.test(tok)) out.add('pan-y');
      if (tok === 'pinch-zoom') out.add('pinch-zoom');
    }
    return out;
  }
  const desc = (n) =>
    n.tagName.toLowerCase() + (n.id ? `#${n.id}` : '') + (n.classList[0] ? `.${n.classList[0]}` : '');
  function inspect(el) {
    let allowed = new Set(ALL);
    const rows = [];
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const v = getComputedStyle(n).touchAction;
      const set = parseTA(v);
      allowed = new Set([...allowed].filter((x) => set.has(x)));
      if (n === el || v !== 'auto' || n === root) rows.push(`${n === el ? 'tapped  ' : 'ancestor'}  ${desc(n)}  →  ${v}`);
    }
    const yes = (k) => (allowed.has(k) ? 'allowed' : 'blocked');
    inspectOut.textContent = [
      ...rows,
      '(ancestors set to auto are hidden; auto adds no limits)',
      '',
      'Effective result, combining all of the above (per spec):',
      `  pan x: ${yes('pan-x')}   pan y: ${yes('pan-y')}`,
      `  pinch zoom: ${yes('pinch-zoom')}`,
      `  double-tap zoom: ${yes('double-tap-zoom')}`,
      '',
      'Safari doesn\'t always follow the spec for double-tap, so check with Test 1.',
    ].join('\n');
  }

  // ---------------------------------------------------------------- click routing
  root.addEventListener('click', (e) => {
    if (inspecting) {
      e.preventDefault();
      e.stopPropagation();
      inspect(e.target);
      return;
    }
    if (run?.t.tapTarget && e.target.closest?.(run.t.tapTarget)) run.clicks++;
  }, true);

  // ---------------------------------------------------------------- cube
  const canvas = $('#scene');
  const ctx = canvas.getContext('2d');
  let yaw = 0.7, pitch = -0.45, cubeZoom = 1, tint = '#c9a24a';
  const V = [[-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1], [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1]];
  const F = [[0, 1, 2, 3], [5, 4, 7, 6], [4, 0, 3, 7], [1, 5, 6, 2], [4, 5, 1, 0], [3, 2, 6, 7]];
  const hexToRgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  let frame = 0;
  const redraw = () => { if (!frame) frame = requestAnimationFrame(draw); };

  function draw() {
    frame = 0;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    // Centre in the visible stage: above the drawer on phones, right of it on desktop.
    const wide = matchMedia('(min-width: 900px)').matches;
    const cx = w / 2, cy = wide ? h * 0.5 : h * 0.36;
    const size = Math.min(w, h) * 0.17 * cubeZoom;
    const cyw = Math.cos(yaw), syw = Math.sin(yaw), cp = Math.cos(pitch), sp = Math.sin(pitch);
    const P = V.map(([x, y, z]) => {
      const x1 = x * cyw + z * syw, z1 = -x * syw + z * cyw;
      const y2 = y * cp - z1 * sp, z2 = y * sp + z1 * cp;
      return [x1, y2, z2];
    });
    const [r, g, b] = hexToRgb(tint);
    const faces = F.map((f) => {
      const [a, bb, c] = f.map((i) => P[i]);
      const u = [bb[0] - a[0], bb[1] - a[1], bb[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const len = Math.hypot(...n) || 1;
      const light = Math.abs((n[0] * -0.4 + n[1] * -0.6 + n[2] * -0.7) / len);
      const z = f.reduce((s, i) => s + P[i][2], 0) / 4;
      return { f, z, light };
    }).sort((p, q) => q.z - p.z);
    // Shadow
    ctx.fillStyle = 'rgba(60,40,20,0.12)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + size * 2.1, size * 1.6, size * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    for (const { f, light } of faces) {
      ctx.beginPath();
      f.forEach((i, k) => {
        const [x, y, z] = P[i];
        const persp = 4 / (4 + z);
        const px = cx + x * size * persp, py = cy + y * size * persp;
        if (k) ctx.lineTo(px, py); else ctx.moveTo(px, py);
      });
      ctx.closePath();
      const k = 0.45 + 0.55 * light;
      ctx.fillStyle = `rgb(${r * k | 0},${g * k | 0},${b * k | 0})`;
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
  }
  new ResizeObserver(redraw).observe(canvas);

  // Pointer input: one finger rotates, two fingers resize. pan-y on the canvas means a
  // vertical drag scrolls the page instead, exactly like the real widget.
  const pointers = new Map();
  let pinchDist = 0;
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
    }
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    p.x = e.clientX; p.y = e.clientY;
    if (pointers.size === 1) {
      yaw += dx * 0.01;
      pitch = Math.max(-1.4, Math.min(1.4, pitch + dy * 0.01));
    } else if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (pinchDist) cubeZoom = Math.max(0.4, Math.min(3, cubeZoom * (d / pinchDist)));
      pinchDist = d;
    }
    redraw();
  });
  const endPointer = (e) => { pointers.delete(e.pointerId); pinchDist = 0; };
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('wheel', (e) => {
    if (!e.ctrlKey) return; // trackpad pinch on desktop
    e.preventDefault();
    cubeZoom = Math.max(0.4, Math.min(3, cubeZoom * Math.exp(-e.deltaY * 0.01)));
    redraw();
  }, { passive: false });

  $('#zoomIn').addEventListener('click', () => { cubeZoom = Math.min(3, cubeZoom * 1.2); redraw(); });
  $('#zoomOut').addEventListener('click', () => { cubeZoom = Math.max(0.4, cubeZoom / 1.2); redraw(); });
  $('#resetView').addEventListener('click', () => { yaw = 0.7; pitch = -0.45; cubeZoom = 1; redraw(); });

  // ---------------------------------------------------------------- dummy data + UI
  const DATA = {
    bracelets: [
      { name: 'Gold Bead 4mm', finish: 'Gold-filled', price: 58, color: '#c9a24a' },
      { name: 'Rose Bead 3mm', finish: 'Rose gold', price: 52, color: '#d49a8a' },
      { name: 'Navy Cord', finish: 'Waxed cotton', price: 38, color: '#2f3e5c' },
      { name: 'Onyx Bead', finish: 'Stone', price: 64, color: '#2b2b2b' },
      { name: 'Pearl Strand', finish: 'Freshwater', price: 72, color: '#e4dccb' },
      { name: 'Silver Cuff', finish: 'Sterling', price: 96, color: '#b9bcc2' },
      { name: 'Turquoise Mix', finish: 'Stone', price: 61, color: '#4fa3a0' },
      { name: 'Lapis Bead', finish: 'Stone', price: 61, color: '#2c4a9a' },
      { name: 'Coral Cord', finish: 'Waxed cotton', price: 38, color: '#e07a5f' },
      { name: 'Sage Bead', finish: 'Enamel', price: 48, color: '#8fa889' },
    ],
    stacks: [
      { name: 'Weekend Stack', finish: '3 pieces', price: 148, color: '#a0785a' },
      { name: 'Neutral Trio', finish: '3 pieces', price: 162, color: '#d8cbb5' },
      { name: 'Ocean Set', finish: '4 pieces', price: 199, color: '#3f7f99' },
      { name: 'Everyday Gold', finish: '2 pieces', price: 110, color: '#c9a24a' },
    ],
  };
  const PLUS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>';
  let tab = 'bracelets';
  let stack = 0, bag = 0;
  const cards = $('#cards');

  function renderCards() {
    const q = $('#search').value.trim().toLowerCase();
    const items = DATA[tab].filter((it) => it.name.toLowerCase().includes(q));
    cards.innerHTML = items.map((it) => {
      const i = DATA[tab].indexOf(it);
      return `<div class="card">
        <button type="button" class="card-body" data-open="${i}">
          <span class="swatch" style="--c:${it.color}"></span>
          <span class="card-name">${it.name}</span>
          <span class="card-meta">${it.finish} · $${it.price}</span>
        </button>
        <button type="button" class="icon-btn add" data-add="${i}" aria-label="Add ${it.name} to stack">${PLUS}</button>
      </div>`;
    }).join('') || '<p class="plain-text drawer-label">No matches.</p>';
  }

  cards.addEventListener('click', (e) => {
    const add = e.target.closest('[data-add]');
    if (add) {
      const it = DATA[tab][add.dataset.add];
      stack++;
      tint = it.color;
      $('#stackCount').textContent = `${stack} item${stack === 1 ? '' : 's'}`;
      toast(`Added ${it.name}`);
      redraw();
      return;
    }
    const open = e.target.closest('[data-open]');
    if (open) openDetails(DATA[tab][open.dataset.open]);
  });

  for (const b of $$('[role=tab]')) {
    b.addEventListener('click', () => {
      tab = b.dataset.tab;
      for (const o of $$('[role=tab]')) o.setAttribute('aria-selected', String(o === b));
      renderCards();
    });
  }
  $('#search').addEventListener('input', renderCards);
  $('#search').addEventListener('focusin', () => { if (run) run.focused = true; });

  // Drawer: tap or drag the handle.
  const drawer = $('#browse');
  const handle = $('#browseHandle');
  const setDrawer = (state) => {
    drawer.dataset.state = state;
    handle.setAttribute('aria-expanded', String(state === 'expanded'));
    handle.setAttribute('aria-label', state === 'expanded' ? 'Collapse browse panel' : 'Expand browse panel');
  };
  let dragY = null;
  handle.addEventListener('pointerdown', (e) => { dragY = e.clientY; handle.setPointerCapture(e.pointerId); });
  handle.addEventListener('pointerup', (e) => {
    if (dragY === null) return;
    const dy = e.clientY - dragY;
    dragY = null;
    if (dy < -30) setDrawer('expanded');
    else if (dy > 30) setDrawer('peek');
    else setDrawer(drawer.dataset.state === 'expanded' ? 'peek' : 'expanded');
  });
  handle.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    setDrawer(drawer.dataset.state === 'expanded' ? 'peek' : 'expanded');
  });

  // Details sheet
  const sheet = $('#details');
  let current = null, qty = 1;
  function openDetails(it) {
    current = it;
    qty = 1;
    $('#qty').textContent = '1';
    $('#dName').textContent = it.name;
    $('#dFinish').textContent = it.finish;
    $('#dSwatch').style.setProperty('--c', it.color);
    $('#dPrice').textContent = `$${it.price}`;
    $('#dDesc').textContent =
      `${it.name} is placeholder content. In the real widget this sheet holds product copy, care notes and reviews. ` +
      'Double-tap this paragraph for Test 2.';
    sheet.hidden = false;
  }
  $('#dClose').addEventListener('click', () => { sheet.hidden = true; });
  $('#qPlus').addEventListener('click', () => { qty = Math.min(9, qty + 1); $('#qty').textContent = qty; });
  $('#qMinus').addEventListener('click', () => { qty = Math.max(1, qty - 1); $('#qty').textContent = qty; });
  $('#addToBag').addEventListener('click', () => {
    bag += qty;
    $('#bagCount').textContent = bag;
    toast(`${qty} × ${current.name} added to bag`);
    sheet.hidden = true;
  });
  $('#shareBtn').addEventListener('click', () => toast('Share link copied (not really)'));
  $('#bagBtn').addEventListener('click', () => toast(`${bag} item${bag === 1 ? '' : 's'} in bag`));

  let toastTimer = 0;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => t.classList.remove('show'), 1600);
  }

  // ---------------------------------------------------------------- tests
  const TESTS = {
    t1: {
      title: 'Double-tap a button', secs: 8, tapTarget: 'button',
      prompt: 'Recording. Double-tap any + button quickly.',
      evaluate(r) {
        const zoomed = r.maxScale > 1.01;
        if (r.taps < 2) return { status: 'inconclusive', detail: `Only ${r.taps} tap(s) on a button were recorded. Double-tap faster, right on a button.` };
        const lost = r.taps - r.clicks;
        let detail = `taps ${r.taps}, clicks ${r.clicks}${r.replayed ? ` (${r.replayed} sent by the 2nd-tap guard)` : ''}, max zoom ${fmt(r.maxScale)}.`;
        if (zoomed) detail += ' The page zoomed.';
        if (lost > 0) detail += ` ${lost} tap(s) produced no click.`;
        return { status: zoomed || lost > 0 ? 'fail' : 'pass', detail };
      },
    },
    t2: {
      title: 'Double-tap plain text', secs: 8, tapTarget: '.plain-text',
      prompt: 'Recording. Double-tap the "Your stack" title, the drawer hint, or a details description.',
      evaluate(r) {
        if (r.taps < 2) return { status: 'inconclusive', detail: `Only ${r.taps} tap(s) on text were recorded.` };
        const zoomed = r.maxScale > 1.01;
        return { status: zoomed ? 'fail' : 'pass', detail: `taps ${r.taps}, max zoom ${fmt(r.maxScale)}.${zoomed ? ' The page zoomed.' : ''}` };
      },
    },
    t3: {
      title: 'Pinch page vs. cube', secs: 12,
      prompt: 'Recording. Pinch outward on the drawer, then on the cube.',
      evaluate(r) {
        const zoomed = r.maxScale > 1.01;
        const cubeMoved = Math.abs(cubeZoom - r.cubeStart) > 0.05;
        return {
          status: zoomed ? 'fail' : 'pass',
          detail: `max zoom ${fmt(r.maxScale)}; cube size ${r.cubeStart.toFixed(2)} → ${cubeZoom.toFixed(2)}${cubeMoved ? '' : ' (unchanged: did the cube pinch get blocked, or did you skip it?)'}.`,
        };
      },
    },
    t4: { title: 'Zoom survives a reload' },
    t5: {
      title: 'Focusing a small field', secs: 15,
      prompt: 'Recording. Tap Search in the drawer, type a letter, then tap outside to close the keyboard.',
      evaluate(r) {
        if (!r.focused) return { status: 'inconclusive', detail: 'The search field was never focused.' };
        const zoomed = r.maxScale > 1.01;
        return { status: zoomed ? 'fail' : 'pass', detail: `max zoom ${fmt(r.maxScale)}, at the end ${fmt(r.endScale)}.` };
      },
    },
    t6: { title: 'Reset an existing zoom' },
  };

  const outOf = (id) => $(`#${id} .test-out`);
  const btnOf = (id) => $(`#${id} [data-run]`);

  function startTest(id) {
    if (run) finishTest();
    if (id === 't4') return armReload();
    if (id === 't6') return resetTest();
    const t = TESTS[id];
    run = {
      id, t, startScale: scale(), maxScale: scale(), endScale: scale(),
      taps: 0, clicks: 0, replayed: 0, focused: false, cubeStart: cubeZoom, left: t.secs,
    };
    run.poll = setInterval(() => { if (run) run.maxScale = Math.max(run.maxScale, scale()); }, 100);
    run.tick = setInterval(() => {
      run.left--;
      btnOf(id).textContent = `Stop (${run.left}s)`;
      if (run.left <= 0) finishTest();
    }, 1000);
    btnOf(id).textContent = `Stop (${run.left}s)`;
    const out = outOf(id);
    out.className = 'test-out running';
    out.textContent = t.prompt + (run.startScale > 1.01 ? ' (The page is already zoomed; tap the zoom badge to reset first.)' : '');
    log(`test ${id} started`);
  }

  function finishTest() {
    const r = run;
    run = null;
    clearInterval(r.poll);
    clearInterval(r.tick);
    btnOf(r.id).textContent = 'Run again';
    // Let any zoom animation settle before reading the final value.
    setTimeout(() => {
      r.maxScale = Math.max(r.maxScale, scale());
      r.endScale = scale();
      record(r.id, r.t.evaluate(r));
    }, 600);
  }

  function record(id, res) {
    const out = outOf(id);
    out.className = 'test-out done';
    out.innerHTML = `<span class="badge ${res.status}">${res.status.toUpperCase()}</span>`;
    out.append(res.detail);
    if (res.extra) out.append(res.extra);
    results.push({ time: new Date().toLocaleTimeString(), test: `${id} · ${TESTS[id].title}`, status: res.status, detail: res.detail, config: summary() });
    saveResults();
    renderResults();
    log(`test ${id}: ${res.status}`);
  }

  for (const b of $$('[data-run]')) {
    b.addEventListener('click', () => {
      if (run && run.id === b.dataset.run) finishTest();
      else startTest(b.dataset.run);
    });
  }

  // Test 4 runs across a reload, so its state lives in sessionStorage.
  const T4_KEY = 'zoomlab.t4';
  const store = {
    get(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
    del(k) { try { sessionStorage.removeItem(k); } catch { /* ignore */ } },
  };
  function armReload() {
    const out = outOf('t4');
    out.className = 'test-out running';
    out.textContent = 'Armed. Zoom the page in now, then tap Reload now. ';
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'run';
    b.textContent = 'Reload now';
    b.addEventListener('click', () => {
      store.set(T4_KEY, { beforeReload: scale() });
      location.hash = 't4';
      location.reload();
    });
    out.append(b);
  }
  const t4 = store.get(T4_KEY);
  if (t4) {
    store.del(T4_KEY);
    const atStart = scale();
    window.addEventListener('load', () => {
      const atLoad = scale();
      setTimeout(() => {
        const after = scale();
        const restored = atStart > 1.01 || atLoad > 1.01;
        let status, detail = `before reload ${fmt(t4.beforeReload)}; script start ${fmt(atStart)}; load ${fmt(atLoad)}; 1.5 s later ${fmt(after)}. Reset on load was ${settings.unzoomLoad ? 'on' : 'off'}.`;
        if (t4.beforeReload <= 1.01) {
          status = 'inconclusive';
          detail += ' The page wasn\'t zoomed before the reload.';
        } else if (!restored) {
          status = 'pass';
          detail += ' Safari didn\'t bring the zoom back this time.';
        } else {
          status = after <= 1.01 ? 'pass' : 'fail';
          detail += after <= 1.01 ? ' Safari brought the zoom back, and it was reset.' : ' Safari brought the zoom back, and it stayed.';
        }
        record('t4', { status, detail });
      }, 1500);
    }, { once: true });
  }

  async function resetTest() {
    const out = outOf('t6');
    const before = scale();
    if (before <= 1.01) {
      out.className = 'test-out done';
      out.innerHTML = '<span class="badge inconclusive">NOT ZOOMED</span>Zoom the page in first (pick <b>No protection</b> if your settings block it), then run this again.';
      return;
    }
    out.className = 'test-out running';
    out.textContent = `Zoom is ${fmt(before)}. Trying the reset…`;
    const r = await unzoom('test 6');
    record('t6', {
      status: r.after <= 1.01 ? 'pass' : 'fail',
      detail: `zoom ${fmt(r.before)} → ${fmt(r.after)} after adding maximum-scale=1 for 300 ms (viewport: ${settings.meta}).`,
    });
  }

  // Results persist for the tab session so Test 4's reload doesn't wipe them.
  const RES_KEY = 'zoomlab.results';
  const results = store.get(RES_KEY) || [];
  const saveResults = () => store.set(RES_KEY, results);
  function renderResults() {
    const tb = $('#results');
    if (!results.length) {
      tb.innerHTML = '<tr class="empty"><td colspan="5">No results yet.</td></tr>';
      return;
    }
    tb.innerHTML = '';
    for (const r of results.slice().reverse()) {
      const tr = document.createElement('tr');
      for (const v of [r.time, r.test, null, r.detail, r.config]) {
        const td = document.createElement('td');
        if (v === null) td.innerHTML = `<span class="badge ${r.status}">${r.status.toUpperCase()}</span>`;
        else td.textContent = v;
        tr.append(td);
      }
      tb.append(tr);
    }
  }
  $('#copyResults').addEventListener('click', async () => {
    const text = [
      `Zoom Lab results · page ${window.PAGE_VERSION}`,
      navigator.userAgent,
      '',
      ...results.map((r) => `- ${r.time} | ${r.test} | ${r.status.toUpperCase()} | ${r.detail} | ${r.config}`),
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      toast('Results copied');
    } catch {
      window.prompt('Copy the results:', text);
    }
  });
  $('#clearResults').addEventListener('click', () => {
    results.length = 0;
    saveResults();
    renderResults();
    for (const id of Object.keys(TESTS)) { outOf(id).textContent = ''; outOf(id).className = 'test-out'; }
  });

  // ---------------------------------------------------------------- versions
  function renderVersions() {
    const css = getComputedStyle(document.documentElement).getPropertyValue('--css-version').trim().replace(/["']/g, '');
    const html = window.PAGE_VERSION || '(missing)';
    const res = (part) => {
      const e = performance.getEntriesByType('resource').find((x) => x.name.includes(part));
      if (!e || e.transferSize === undefined) return 'unknown';
      if (e.transferSize === 0) return e.decodedBodySize > 0 ? 'from browser cache' : 'unknown';
      return `downloaded (${Math.max(1, Math.round(e.transferSize / 1024))} KB)`;
    };
    const nav = performance.getEntriesByType('navigation')[0];
    const match = css === html && JS_VERSION === html;
    const rows = [
      ['HTML', html, nav ? `${nav.type}${nav.transferSize === 0 ? ', from cache' : ''}` : ''],
      ['CSS', css || '(not loaded)', res('demo.css')],
      ['JS', JS_VERSION, res('demo.js')],
    ];
    const box = $('#versions');
    box.innerHTML = '';
    for (const [name, v, how] of rows) {
      const k = document.createElement('span');
      k.textContent = name;
      const val = document.createElement('span');
      val.textContent = `${v}${how ? `  (${how})` : ''}`;
      box.append(k, val);
    }
    const k = document.createElement('span');
    k.textContent = 'Match';
    const val = document.createElement('span');
    val.className = match ? 'ok' : 'bad';
    val.textContent = match ? 'yes, all three files are from the same version' : 'NO, a file is stale. Load a fresh copy.';
    box.append(k, val);
    const q = new URLSearchParams(location.search);
    q.set('bust', Date.now().toString(36));
    $('#bustLink').href = `?${q}#cache`;
    $('#footVer').textContent = html;
  }

  // ---------------------------------------------------------------- boot
  if (!coarse) $('#deviceNote').hidden = false;
  apply();
  renderCards();
  renderResults();
  redraw();
  window.addEventListener('load', renderVersions, { once: true });
  log(`ready · ${coarse ? 'touch' : 'mouse'} device · viewport tag: ${viewportMeta.content}`);
})();
