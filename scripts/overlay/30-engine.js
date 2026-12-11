/* ================= tweak engine: rules -> one injected stylesheet, history, export ================= */
const STATES = ['normal', 'hover', 'focus', 'active'];
const TW = { rules: {}, texts: [], undo: [], redo: [], el: null, sel: '', scope: 'el', custom: '', state: 'normal', media: '', mode: UI.tw || 'element', sent: null, ctl: [] };
const twSheet = h('style', { id: 'fb-tweaks' });
const kfSheet = h('style', { id: 'fb-kf' });
const TW_KEY = 'fb-tw:' + location.pathname;

const rkey = (sel, media, state) => sel + '\u0001' + media + '\u0001' + state;
const getRule = t => TW.rules[rkey(t.sel, t.media, t.state)];
const stateSel = (sel, st) => st === 'normal' ? sel : sel.split(',').map(s => s.trim() + ':' + st + ',' + s.trim() + '.fb-st-' + st).join(',');

function groups() {
  const m = {};
  Object.keys(TW.rules).forEach(k => { const r = TW.rules[k]; (m[r.media] = m[r.media] || []).push(r); });
  const w = s => +((/(\d+)/.exec(s) || [0, 0])[1]);
  return Object.keys(m).sort((a, b) => {
    if (!a) return -1; if (!b) return 1;
    const ma = /min-/.test(a), mb = /min-/.test(b);
    if (ma !== mb) return ma ? -1 : 1;
    return ma ? w(a) - w(b) : w(b) - w(a);
  }).map(k => ({ media: k, rules: m[k].sort((x, y) => STATES.indexOf(x.state) - STATES.indexOf(y.state)) }));
}
function twCSS(pretty) {
  const out = [];
  groups().forEach(g => {
    const ind = g.media ? '  ' : '';
    const body = g.rules.map(r => {
      const d = Object.keys(r.d);
      if (!d.length) return '';
      if (pretty) {
        const sel = r.state === 'normal' ? r.sel : r.sel.split(',').map(s => s.trim() + ':' + r.state).join(', ');
        return ind + sel + ' {\n' + d.map(p => ind + '  ' + p + ': ' + r.d[p] + ';').join('\n') + '\n' + ind + '}';
      }
      return stateSel(r.sel, r.state) + '{' + d.map(p => p + ':' + r.d[p] + ' !important').join(';') + '}';
    }).filter(Boolean).join(pretty ? '\n' : '');
    if (!body) return;
    out.push(g.media ? '@media ' + g.media + ' {\n' + body + '\n}' : body);
  });
  return out.join(pretty ? '\n\n' : '\n');
}

const twChanged = raf(() => { twRenderChanges(); const n = twCount(); setBadge('tweak', n); });
function twCount() { let n = TW.texts.length; Object.keys(TW.rules).forEach(k => { n += Object.keys(TW.rules[k].d).length; }); return n; }
function twApply() { twSheet.textContent = twCSS(false); store.set(TW_KEY, { rules: TW.rules, texts: TW.texts, sent: TW.sent }); twChanged(); }

function twPush(e) {
  const l = TW.undo[TW.undo.length - 1];
  if (l && !l.type && !e.type && l.k === e.k && l.prop === e.prop && Date.now() - l.t < 700) { l.nw = e.nw; l.t = Date.now(); }
  else { e.t = Date.now(); TW.undo.push(e); if (TW.undo.length > 300) TW.undo.shift(); }
  TW.redo = [];
}
/* t = {sel, media, state}; val null/'' removes the declaration */
function setDecl(t, prop, val, silent) {
  const k = rkey(t.sel, t.media, t.state);
  let r = TW.rules[k];
  const old = r ? r.d[prop] : undefined;
  if (val == null || val === '') {
    if (!r || !(prop in r.d)) return;
    delete r.d[prop];
    if (!Object.keys(r.d).length) delete TW.rules[k];
    val = undefined;
  } else {
    val = String(val);
    if (old === val) return;
    if (!r) r = TW.rules[k] = { sel: t.sel, media: t.media, state: t.state, d: {} };
    r.d[prop] = val;
  }
  if (!silent) twPush({ k, sel: t.sel, media: t.media, state: t.state, prop, old, nw: val });
  twApply();
}
function setText(sel, val) { try { const el = document.querySelector(sel); if (el) el.textContent = val; } catch (e) { /* bad selector */ } }
function twRev(e, back) {
  if (e.type === 'text') {
    const val = back ? e.from : e.to;
    setText(e.sel, val);
    let x = TW.texts.filter(t => t.sel === e.sel)[0];
    if (!x) { x = { sel: e.sel, from: e.from, to: val }; TW.texts.push(x); }
    x.to = val;
    TW.texts = TW.texts.filter(t => t.to !== t.from);
    twApply();
  } else setDecl({ sel: e.sel, media: e.media, state: e.state }, e.prop, back ? e.old : e.nw, true);
  twSyncAll(true);
}
function twUndo() { const e = TW.undo.pop(); if (e) { TW.redo.push(e); twRev(e, true); } }
function twRedo() { const e = TW.redo.pop(); if (e) { TW.undo.push(e); twRev(e, false); } }
function twResetSel(sel) {
  Object.keys(TW.rules).forEach(k => { if (TW.rules[k].sel === sel) { Object.keys(TW.rules[k].d).forEach(p => setDecl(TW.rules[k] || { sel, media: '', state: 'normal' }, p, null)); } });
  twSyncAll();
}
function twResetAll() {
  TW.texts.forEach(t => setText(t.sel, t.from));
  TW.rules = {}; TW.texts = []; TW.undo = []; TW.redo = []; TW.sent = null;
  twApply(); twSyncAll();
}

/* in-place text editing: recorded so Claude can change the real copy */
function twEditText(el) {
  const sel = uniq(el), from = el.textContent;
  el.setAttribute('contenteditable', 'plaintext-only'); el.focus();
  const done = () => {
    el.removeAttribute('contenteditable');
    el.removeEventListener('blur', done);
    const to = el.textContent;
    if (to === from) return;
    const x = TW.texts.filter(t => t.sel === sel)[0];
    if (x) x.to = to; else TW.texts.push({ sel, from, to });
    twPush({ type: 'text', sel, from, to });
    twApply(); twSyncAll();
  };
  el.addEventListener('blur', done);
}

/* ---------- export ---------- */
function twExport() {
  let s = twCSS(true);
  if (TW.texts.length) s += (s ? '\n\n' : '') + TW.texts.map(t => '/* text on ' + t.sel + ': "' + t.from + '" -> "' + t.to + '" */').join('\n');
  return s;
}
function twSend(msg) {
  if (!twCount()) return Promise.reject(new Error('nothing'));
  const el = TW.el;
  return api('POST', '', {
    page: PAGE, kind: 'tweak', comment: (msg || '').trim() || ('Apply these tweaks to the real source (' + twCount() + ' change' + (twCount() === 1 ? '' : 's') + ').'),
    css: twExport(), edits: TW.texts, selector: el ? uniq(el) : '', tag: el ? el.tagName.toLowerCase() : '', url: location.pathname + location.search,
    vw: document.documentElement.clientWidth, vh: innerHeight, scrollY: Math.round(scrollY)
  }).then(n => { notes.push(n); lastJson = JSON.stringify(notes); TW.sent = { id: n.id }; seen[n.id] = 1; store.set('fb-seen', seen); twApply(); renderNotes(); return n; });
}

/* ---------- restore from the last session ---------- */
function twLoad() {
  const s = store.get(TW_KEY, null);
  if (!s) return;
  TW.rules = s.rules || {}; TW.texts = s.texts || []; TW.sent = s.sent || null;
  TW.texts.forEach(t => setText(t.sel, t.to));
  twSheet.textContent = twCSS(false);
}
/* once Claude marks the tweak note done, the source holds the change: drop the local override so you see the real thing */
function twAfterLoad(list) {
  if (!TW.sent) { twChanged(); return; }
  const n = list.filter(x => x.id === TW.sent.id)[0];
  if (!n || n.status === 'done') {
    TW.texts.forEach(t => setText(t.sel, t.from));
    TW.rules = {}; TW.texts = []; TW.sent = null; twApply();
  }
  twChanged();
}

/* ---------- font loading (Google Fonts on demand) ---------- */
const loadedFonts = {};
function ensureFont(name, spec) {
  if (loadedFonts[name]) return;
  loadedFonts[name] = 1;
  const base = 'https://fonts.googleapis.com/css2?family=' + encodeURIComponent(name).replace(/%20/g, '+');
  const link = h('link', { rel: 'stylesheet', href: base + (spec ? ':wght@' + spec : '') + '&display=swap', 'data-fb': '1' });
  link.onerror = () => { link.href = base + '&display=swap'; };
  document.head.appendChild(link);
}

/* ---------- unit conversion for sliders ---------- */
function unitBase(unit, prop, e) {
  const fs = n => parseFloat(getComputedStyle(n).fontSize) || 16;
  const par = e && e.parentElement;
  switch (unit) {
    case 'rem': return fs(document.documentElement);
    case 'em': return prop === 'font-size' && par ? fs(par) : fs(e);
    case 'lh': return fs(e);
    case 'vw': return document.documentElement.clientWidth / 100;
    case 'vh': return innerHeight / 100;
    case '%': if (prop === 'font-size') return (par ? fs(par) : 16) / 100; return Math.max(1, (par ? (/height/.test(prop) ? par.clientHeight : par.clientWidth) : innerWidth)) / 100;
    case 'ch': { cctx.font = getComputedStyle(e).font; return cctx.measureText('0').width || 8; }
    default: return 1;
  }
}
const fromPx = (px, unit, prop, e) => unit === 'px' || !e ? px : px / unitBase(unit, prop, e);
const toPx = (v, unit, prop, e) => unit === 'px' || !e ? v : v * unitBase(unit, prop, e);
