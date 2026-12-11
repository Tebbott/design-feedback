/* ================= shell: host, sidebar, tabs, pick mode, keyboard ================= */
const host = h('div', { id: 'fb-host' });
host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483000;pointer-events:none';
const root = host.attachShadow({ mode: 'open' });
// Smooth-scroll libraries (Lenis etc.) listen on window and would scroll the page instead of the panel.
['wheel', 'touchmove'].forEach(t => host.addEventListener(t, e => e.stopPropagation(), { passive: true }));
const $ = (s, r) => (r || root).querySelector(s);
const $$ = (s, r) => [].slice.call((r || root).querySelectorAll(s));
const TABS = [['notes', 'Notes', 'msg'], ['tweak', 'Tweak', 'sliders'], ['tools', 'Tools', 'tools'], ['design', 'Design', 'image']];

root.innerHTML = '<style>' + SHELL_CSS + '</style>' +
  '<div class="lens" hidden></div><div class="gridov" hidden></div><div class="marks"></div>' +
  '<div class="mbox" hidden></div><div class="pbox" hidden></div><div class="selbox" hidden><span></span></div><div class="flash" hidden></div>' +
  '<div class="pins"></div><div class="hl" hidden><span></span></div><div class="banner" hidden></div>' +
  '<aside class="side shut" aria-label="Feedback sidebar"><div class="grip" title="Drag to resize"></div>' +
  '<header class="hd"><span class="logo"></span><b>Feedback</b><span class="vp"></span><span class="sp"></span>' +
  '<button class="ib" data-a="menu" title="Options" aria-label="Options">' + ic('dots') + '</button>' +
  '<button class="ib" data-a="shut" title="Collapse sidebar ( \\ )" aria-label="Collapse sidebar">' + ic('right') + '</button></header>' +
  '<div class="menu" hidden>' +
  '<label><input type="checkbox" data-m="dark"> Dark sidebar</label>' +
  '<label><input type="checkbox" data-m="push"> Scale the page to fit beside the sidebar (same layout as full width)</label>' +
  '<label><input type="checkbox" data-m="pins"> Show note pins on the page</label>' +
  '<p><kbd>\\</kbd> sidebar &nbsp;<kbd>N</kbd> add note &nbsp;<kbd>T</kbd> pick element &nbsp;<kbd>Esc</kbd> cancel<br>' +
  '<kbd>Alt</kbd>+<kbd>&uarr;</kbd><kbd>&darr;</kbd><kbd>&larr;</kbd><kbd>&rarr;</kbd> parent / child / siblings<br>' +
  '<kbd>Ctrl</kbd>+<kbd>Z</kbd> undo tweak &nbsp;<kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd> redo</p></div>' +
  '<nav class="tabs" role="tablist">' + TABS.map(t => '<button class="tab" role="tab" data-tab="' + t[0] + '">' + ic(t[2], 15) + '<span>' + t[1] + '</span><i class="bd"></i></button>').join('') + '</nav>' +
  '<div class="panes">' + TABS.map(t => '<section class="pane" role="tabpanel" data-p="' + t[0] + '" hidden></section>').join('') + '</div></aside>' +
  '<button class="rail" title="Open feedback ( \\ )" aria-label="Open feedback sidebar"><span class="logo"></span>' + ic('left', 15) + '<i class="bd"></i></button>';

const side = $('.side'), rail = $('.rail'), banner = $('.banner'), hl = $('.hl'), hlSpan = $('.hl span');
const pinsEl = $('.pins'), selbox = $('.selbox'), mbox = $('.mbox'), pbox = $('.pbox');
const pushStyle = h('style', { id: 'fb-push' });
const pickStyle = h('style', { text: 'html.fb-on, html.fb-on * { cursor: crosshair !important; }' });

function setBadge(tab, n) { const b = $('.tab[data-tab=' + tab + '] .bd'); b.textContent = n ? String(n) : ''; }
function applyDark() { host.classList.toggle('dk', UI.dark == null ? matchMedia('(prefers-color-scheme: dark)').matches : UI.dark); }

function applyOpen() {
  side.classList.toggle('shut', !UI.open);
  rail.classList.toggle('hide', UI.open);
  side.style.setProperty('--w', UI.w + 'px');
  root.host.style.setProperty('--sw', UI.open ? UI.w + 'px' : '0px');
  const push = UI.open && UI.push && innerWidth > 640;
  // Squeezing the page made layouts that no visitor sees, because media queries still saw the whole window.
  // Scaling it instead keeps the full-width layout: (width - sidebar) / pz is the original width.
  const cw = document.documentElement.clientWidth;
  pz = push ? (cw - UI.w) / cw : 1;
  pushW = push ? UI.w : 0;
  pushStyle.textContent = push ? 'html{zoom:' + pz + ' !important;margin-right:' + (UI.w / pz) + 'px !important}' : '';
  host.style.zoom = 1 / pz; // the tool itself stays full size
  if (typeof TL === 'object' && (TL.grid || TL.base)) applyTools();
  fixSoon();
  $('.rail .bd').textContent = railCount();
  followTransition();
}
/* html{margin-right} shrinks the flow, but position:fixed things (headers, floating buttons) stay anchored to the window and
   would sit under the sidebar. Nudge any fixed element that reaches the sidebar's strip, and put it back when it closes. */
let pushW = 0;
const FX = new Map();
function fixFixed() {
  FX.forEach((o, el) => { el.style.right = o.r; el.style.maxWidth = o.m; });
  FX.clear();
  if (!pushW) return;
  const vw = innerWidth, bodyStatic = getComputedStyle(document.body).position === 'static';
  const all = document.body ? document.body.getElementsByTagName('*') : [];
  for (let i = 0; i < all.length; i++) {
    const el = all[i];
    if (el.nodeType !== 1 || el.id === 'fb-host') continue;
    const c = getComputedStyle(el);
    // fixed, or absolute against the window (no positioned ancestor): both ignore the page margin
    if (c.position !== 'fixed' && !(c.position === 'absolute' && el.offsetParent === document.body && bodyStatic)) continue;
    const r = el.getBoundingClientRect();
    if (!r.width || r.right < vw - pushW + 2 || r.left >= vw - pushW) continue;
    FX.set(el, { r: el.style.right, m: el.style.maxWidth });
    el.style.setProperty('right', (parseFloat(c.right) + pushW / pz) + 'px', 'important');
    if (r.width >= vw * .9 || (c.left === '0px' && parseFloat(c.right) === 0)) el.style.setProperty('max-width', document.documentElement.clientWidth + 'px', 'important');
  }
}
const fixSoon = (() => { let q = 0; return () => { clearTimeout(q); q = setTimeout(() => { if (pushW || FX.size) { fixFixed(); } }, 60); }; })();
setInterval(() => { if (pushW) fixFixed(); }, 2000); // headers that turn fixed on scroll, lazily built menus
/* pins and outlines follow the page while it slides */
function followTransition() {
  const t0 = Date.now();
  (function f() { tick(); if (Date.now() - t0 < 450) requestAnimationFrame(f); })();
}
function setOpen(v) { UI.open = v; saveUI(); applyOpen(); if (!v) { setPick(null); } }
function setTab(id) {
  if (id === 'design' && $('.tab[data-tab=design]').hidden) id = 'notes';
  UI.tab = id; saveUI();
  $$('.tab').forEach(b => b.setAttribute('aria-selected', b.getAttribute('data-tab') === id));
  $$('.pane').forEach(p => { p.hidden = p.getAttribute('data-p') !== id; });
  if (id === 'tweak') twShow();
  tick();
}
function openTab(id) { UI.open = true; setTab(id); applyOpen(); }

side.addEventListener('click', e => {
  const t = e.target.closest ? e.target.closest('[data-tab],[data-a]') : null;
  if (!t) return;
  if (t.hasAttribute('data-tab')) return setTab(t.getAttribute('data-tab'));
  const a = t.getAttribute('data-a');
  if (a === 'shut') setOpen(false);
  if (a === 'menu') { const m = $('.menu'); m.hidden = !m.hidden; }
});
rail.addEventListener('click', () => setOpen(true));
$$('.menu input').forEach(i => {
  const k = i.getAttribute('data-m');
  i.checked = k === 'dark' ? host.classList.contains('dk') : !!UI[k];
  i.addEventListener('change', () => { UI[k] = i.checked; saveUI(); applyDark(); applyOpen(); });
});

/* drag the left edge to resize */
(function () {
  const g = $('.grip');
  g.addEventListener('pointerdown', e => { g.setPointerCapture(e.pointerId); g.classList.add('on'); side.classList.add('rs'); });
  g.addEventListener('pointermove', e => { if (!g.classList.contains('on')) return; UI.w = clamp(Math.round(innerWidth - e.clientX), 300, Math.min(760, innerWidth - 40)); applyOpen(); });
  g.addEventListener('pointerup', () => { g.classList.remove('on'); side.classList.remove('rs'); saveUI(); });
})();

function updateVp() { $('.vp').textContent = document.documentElement.clientWidth + ' × ' + innerHeight + (pz < 1 ? ' · ' + Math.round(pz * 100) + '%' : ''); }

/* ---------- pick mode (note | tweak) ---------- */
let pick = null, hover = null;
function hoverLabel(el) {
  const c = getComputedStyle(el), r = el.getBoundingClientRect();
  let s = shortLabel(el) + '  ·  ' + Math.round(r.width / pz) + '×' + Math.round(r.height / pz);
  if (hasText(el)) s += '  ·  ' + c.fontFamily.split(',')[0].replace(/["']/g, '') + ' ' + c.fontSize + ' / ' + c.fontWeight;
  return s;
}
function boxFor(el) {
  const r = el.getBoundingClientRect();
  hl.hidden = false;
  hl.style.cssText = 'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px';
  hl.classList.toggle('low', r.top < 34);
  hl.classList.toggle('tw', pick === 'tweak');
  hlSpan.textContent = hoverLabel(el);
}
function setPick(mode) {
  pick = mode && pick !== mode ? mode : null;
  document.documentElement.classList.toggle('fb-on', !!pick);
  banner.hidden = !pick; hl.hidden = true; hover = null;
  banner.innerHTML = pick === 'note' ? 'Click anything to leave a note &nbsp;·&nbsp; <b>Esc</b> to stop' : 'Click an element to tweak it &nbsp;·&nbsp; <b>Esc</b> to cancel';
  if (pick) { if (!UI.open) { UI.open = true; applyOpen(); } setTab(pick === 'note' ? 'notes' : 'tweak'); }
  notesBar(); twPickBtn();
  tick();
}
const inUI = e => (e.composedPath ? e.composedPath() : []).indexOf(host) > -1;
document.addEventListener('mousemove', e => {
  if (!pick) return;
  if (inUI(e)) { hl.hidden = true; hover = null; return; }
  hover = e.target; boxFor(hover);
}, true);
['mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart'].forEach(ev => document.addEventListener(ev, e => { if (pick && !inUI(e)) e.stopPropagation(); }, true));
document.addEventListener('click', e => {
  if (!pick || inUI(e)) return;
  e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
  if (pick === 'note') return noteClick(e);
  selectEl(e.target); setPick(null);
}, true);

/* ---------- keyboard ---------- */
document.addEventListener('keydown', e => {
  const t = (e.composedPath && e.composedPath()[0]) || e.target;
  const typing = t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);
  if (e.key === 'Escape') {
    if (pick) { setPick(null); e.stopPropagation(); return; }
    if (typeof draft !== 'undefined' && draft) { closeDraft(); return; }
    return;
  }
  if (typing || e.ctrlKey && !e.shiftKey && e.key.toLowerCase() !== 'z' || e.metaKey && e.key.toLowerCase() !== 'z') return;
  const k = e.key.toLowerCase();
  if (!e.ctrlKey && !e.metaKey && !e.altKey) {
    if (e.key === '\\') { setOpen(!UI.open); e.preventDefault(); return; }
    if (!UI.open) return;
    if (k === 'n') { setPick('note'); e.preventDefault(); }
    if (k === 't') { setPick('tweak'); e.preventDefault(); }
    return;
  }
  if (!UI.open || UI.tab !== 'tweak') return;
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); e.shiftKey ? twRedo() : twUndo(); return; }
  if (e.altKey && TW.el) {
    const m = { ArrowUp: 'parent', ArrowDown: 'child', ArrowLeft: 'prev', ArrowRight: 'next' }[e.key];
    if (m) { e.preventDefault(); twNav(m); }
  }
}, true);

/* ---------- tick: keep pins and selection glued to the page ---------- */
let vizUntil = 0;
function showViz() { vizUntil = Date.now() + 1800; }
function placeSel() {
  const e = TW.el;
  if (!UI.open || UI.tab !== 'tweak' || !e || !document.contains(e)) { selbox.hidden = mbox.hidden = pbox.hidden = true; return; }
  const r = e.getBoundingClientRect();
  if (!r.width && !r.height) { selbox.hidden = true; return; }
  selbox.hidden = false;
  selbox.style.cssText = 'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px';
  selbox.classList.toggle('low', r.top < 34);
  $('span', selbox).textContent = shortLabel(e) + '  ·  ' + Math.round(r.width / pz) + '×' + Math.round(r.height / pz);
  const on = Date.now() < vizUntil;
  mbox.hidden = pbox.hidden = !on;
  if (on) {
    const c = getComputedStyle(e), f = n => (parseFloat(c[n]) || 0) * pz;
    mbox.style.cssText = 'left:' + (r.left - f('marginLeft')) + 'px;top:' + (r.top - f('marginTop')) + 'px;width:' + (r.width + f('marginLeft') + f('marginRight')) + 'px;height:' + (r.height + f('marginTop') + f('marginBottom')) + 'px;border-width:' + ['marginTop', 'marginRight', 'marginBottom', 'marginLeft'].map(n => Math.max(0, f(n)) + 'px').join(' ');
    pbox.style.cssText = 'left:' + (r.left + f('borderLeftWidth')) + 'px;top:' + (r.top + f('borderTopWidth')) + 'px;width:' + (r.width - f('borderLeftWidth') - f('borderRightWidth')) + 'px;height:' + (r.height - f('borderTopWidth') - f('borderBottomWidth')) + 'px;border-width:' + ['paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft'].map(n => f(n) + 'px').join(' ');
  }
}
function tick() { updateVp(); placePins(); placeSel(); toolsTick(); if (pick && hover && document.contains(hover)) boxFor(hover); }
const tickSoon = raf(tick);
setInterval(() => { if (UI.open || pick) tick(); }, 250);
addEventListener('scroll', tickSoon, { passive: true });
addEventListener('resize', () => { applyOpen(); tickSoon(); if (typeof dApply === 'function' && dState.on && dEntry) dApply(); });
