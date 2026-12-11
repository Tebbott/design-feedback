/* ================= tools: page audits, lenses, grids, motion control ================= */
const lens = $('.lens'), gridov = $('.gridov'), marks = $('.marks');
const toolStyle = h('style', { id: 'fb-tools' });
const TL = { overflow: false, tap: false, contrast: false, outline: false, kill: false, grid: false, base: false, pause: false, lens: 'none', rate: 1, cols: 12, gutter: 24, margin: 24, max: 1200, bl: 8, found: { overflow: [], tap: [], contrast: [] } };
const tp2 = $('[data-p=tools]');

const LENSES = [['none', 'Off'], ['gray', 'Grayscale'], ['squint', 'Squint'], ['invert', 'Invert'], ['dim', 'Low contrast']];
const LENS_CSS = { gray: 'grayscale(1)', squint: 'blur(4px) grayscale(.6)', invert: 'invert(1) hue-rotate(180deg)', dim: 'contrast(.45) brightness(1.15)' };

function sw(id, label, hint, extra) {
  const cb = h('input', { type: 'checkbox', class: 'swi', 'aria-label': label });
  cb.checked = !!TL[id];
  cb.addEventListener('change', () => { TL[id] = cb.checked; applyTools(); });
  return h('div', { class: 'tool' }, h('b', { text: label }), cb, hint ? h('small', { text: hint }) : '', extra || '');
}
function slider(id, label, min, max, step, fmt) {
  const r = h('input', { type: 'range', min, max, step: step || 1, 'aria-label': label }), o = h('output');
  r.value = TL[id]; o.textContent = fmt ? fmt(TL[id]) : TL[id];
  r.addEventListener('input', () => { TL[id] = +r.value; o.textContent = fmt ? fmt(+r.value) : r.value; applyTools(); });
  return [h('span', { text: label }), r, o];
}
const results = {};
function resBox(id) { const d = h('div', { class: 'res' }); results[id] = d; return d; }

function buildTools() {
  tp2.innerHTML = '';
  const lensSeg = h('div', { class: 'seg', style: { gridColumn: '1/-1', marginTop: '6px' } }, LENSES.map(l => h('button', { type: 'button', text: l[1], 'aria-pressed': String(TL.lens === l[0]), onclick: () => { TL.lens = l[0]; $$('button', lensSeg).forEach(b => b.setAttribute('aria-pressed', b.textContent === l[1])); applyTools(); } })));
  tp2.append(
    h('div', { class: 'th2', text: 'Find problems' }),
    sw('overflow', 'Overflow finder', 'Outlines anything wider than the viewport: the usual cause of sideways scroll on phones.', resBox('overflow')),
    sw('tap', 'Tap-target check', 'Buttons, links and inputs smaller than 44 × 44 px.', resBox('tap')),
    sw('contrast', 'Contrast audit', 'Text that fails WCAG AA against its background.', resBox('contrast')),
    sw('outline', 'Outline every element', 'See the real boxes behind the layout.'),
    h('div', { class: 'th2', text: 'See it differently' }),
    h('div', { class: 'tool' }, h('b', { text: 'Lens' }), h('small', { text: 'Squint to check hierarchy; grayscale to check it works without colour.' }), lensSeg),
    h('div', { class: 'th2', text: 'Layout guides' }),
    sw('grid', 'Column grid', 'Overlay columns to check alignment.', h('div', { class: 'sx' }, slider('cols', 'Columns', 1, 24), slider('gutter', 'Gutter', 0, 80, 1, v => v + 'px'), slider('margin', 'Side margin', 0, 200, 1, v => v + 'px'), slider('max', 'Max width', 320, 1920, 10, v => v + 'px'))),
    sw('base', 'Baseline grid', 'Horizontal rhythm lines.', h('div', { class: 'sx' }, slider('bl', 'Line step', 4, 48, 1, v => v + 'px'))),
    h('div', { class: 'th2', text: 'Motion' }),
    sw('pause', 'Pause all animations', 'Freezes CSS animations and transitions where they are.'),
    h('div', { class: 'tool' }, h('b', { text: 'Slow motion' }), h('small', { text: 'Slows every running animation and transition so you can judge easing and timing.' }), h('div', { class: 'sx' }, slider('rate', 'Speed', .1, 2, .05, v => '×' + v))),
    sw('kill', 'Turn off all motion', 'Like prefers-reduced-motion: no animation, no transitions.')
  );
}

/* ---------- apply ---------- */
let held = [];
function applyRate() {
  try {
    const all = document.getAnimations();
    all.forEach(a => { a.playbackRate = TL.rate; });
    if (TL.pause) all.forEach(a => { if (a.playState === 'running') { a.pause(); held.push(a); } });
    else { held.forEach(a => { try { a.play(); } catch (e) { /* finished */ } }); held = []; }
  } catch (e) { /* no Web Animations */ }
}
function applyTools() {
  toolStyle.textContent = (TL.outline ? '*:not(#fb-host){outline:1px solid rgba(236,9,141,.4)!important;outline-offset:-1px}' : '') + (TL.kill ? '*,*::before,*::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}' : '');
  lens.hidden = TL.lens === 'none'; lens.style.backdropFilter = lens.style.webkitBackdropFilter = LENS_CSS[TL.lens] || '';
  gridov.hidden = !(TL.grid || TL.base);
  gridov.innerHTML = ''; gridov.style.cssText = '';
  if (TL.grid) {
    const cw = document.documentElement.clientWidth, gw = Math.min(TL.max, cw);
    gridov.style.cssText = 'display:grid;grid-template-columns:repeat(' + TL.cols + ',1fr);column-gap:' + TL.gutter + 'px;padding:0 ' + TL.margin + 'px;box-sizing:border-box;zoom:' + pz + ';left:' + (cw - gw) / 2 + 'px;right:auto;width:' + gw + 'px';
    gridov.innerHTML = '<i></i>'.repeat(TL.cols);
  }
  if (TL.base) {
    gridov.append(h('div', { style: { position: 'fixed', inset: '0', background: 'repeating-linear-gradient(to bottom,transparent 0,transparent ' + (TL.bl - 1) + 'px,rgba(236,9,141,.28) ' + (TL.bl - 1) + 'px,rgba(236,9,141,.28) ' + TL.bl + 'px)' } }));
  }
  applyRate();
  scanSoon();
}
['animationstart', 'transitionrun'].forEach(ev => document.addEventListener(ev, () => { if (TL.rate !== 1 || TL.pause) applyRate(); }, true));

/* ---------- scanners ---------- */
const visibleEl = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden'; };
function scan() {
  const all = [].slice.call(document.body.querySelectorAll('*')).filter(e => !host.contains(e) && e.id !== 'fb-host');
  if (TL.overflow) {
    const cw = document.documentElement.clientWidth;
    TL.found.overflow = all.filter(e => { if (!visibleEl(e) || /^(HTML|BODY)$/.test(e.tagName)) return false; const r = e.getBoundingClientRect(); return r.right > cw * pz + 1 || r.left < -1; }).slice(0, 60);
  } else TL.found.overflow = [];
  if (TL.tap) TL.found.tap = all.filter(e => e.matches('a[href],button,input:not([type=hidden]),select,textarea,[role=button],[role=link],[onclick],summary') && visibleEl(e)).filter(e => { const r = e.getBoundingClientRect(); return r.width / pz < 43.5 || r.height / pz < 43.5; }).slice(0, 80);
  else TL.found.tap = [];
  if (TL.contrast) TL.found.contrast = all.filter(e => hasText(e) && visibleEl(e) && getComputedStyle(e).backgroundImage === 'none').filter(e => { const c = contrastOf(e); return !c.aa; }).slice(0, 80);
  else TL.found.contrast = [];
  ['overflow', 'tap', 'contrast'].forEach(k => {
    const box = results[k]; if (!box) return;
    box.innerHTML = '';
    if (!TL[k]) return;
    const n = TL.found[k].length;
    box.append(h('b', { style: { color: n ? 'var(--bad)' : 'var(--ok)' }, text: n ? n + ' found' : 'None found' }));
    TL.found[k].slice(0, 8).forEach(e => box.append(h('button', { type: 'button', title: 'Pick this element in the Tweak tab', text: shortLabel(e), onclick: () => { e.scrollIntoView({ block: 'center' }); selectEl(e); } })));
  });
}
const scanSoon = (() => { let t; return () => { clearTimeout(t); t = setTimeout(scan, 120); }; })();
addEventListener('resize', () => { if (TL.overflow || TL.tap || TL.contrast) scanSoon(); });
setInterval(() => { if (UI.open && UI.tab === 'tools' && (TL.overflow || TL.tap)) scan(); }, 2500);

/* ---------- draw boxes on the page every tick ---------- */
let lastMarks = '';
function toolsTick() {
  let html = '';
  if (UI.open || TL.overflow || TL.tap || TL.contrast) {
    [['overflow', ''], ['tap', ' tap'], ['contrast', ' con']].forEach(k => {
      if (!TL[k[0]]) return;
      TL.found[k[0]].forEach(e => { if (!document.contains(e)) return; const r = e.getBoundingClientRect(); if (r.bottom < 0 || r.top > innerHeight) return; html += '<div class="mk' + k[1] + '" style="left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px"></div>'; });
    });
  }
  if (html !== lastMarks) { marks.innerHTML = html; lastMarks = html; }
}
