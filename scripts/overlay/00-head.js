'use strict';
/* Feedback sidebar: notes with reply threads, a tweak bar (live CSS editing), page tools and a design overlay.
   Only runs on local hosts, never inside iframes. Remove before anything goes to a client:  python fb.py remove <project>
   Optional attributes on the <script> tag:  data-api="http://localhost:8092/__feedback"   data-accent="#ec098d"        */
if (window.top !== window.self) return;
if (!/^(localhost|127\.0\.0\.1|\[::1\]|.+\.(local|test|localhost))$/.test(location.hostname)) return;

const me = document.currentScript;
const API = (me && me.getAttribute('data-api')) || '/__feedback';
const ACCENT = (me && me.getAttribute('data-accent')) || '#ec098d';
const BASE = API.replace(/\/__feedback\/?$/, '');
const PAGE = location.pathname.replace(/^\//, '') || 'index';

/* ---------- storage + prefs ---------- */
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* storage blocked */ } }
};
const UI = Object.assign({ open: false, w: 380, tab: 'notes', push: true, pins: true, dark: null, tw: 'element', nf: 'open', sec: {} }, store.get('fb-ui', {}));
if (UI.pv !== 2) { UI.push = true; UI.pv = 2; } // v2: the page shrinks beside the sidebar by default
const saveUI = () => store.set('fb-ui', UI);

/* ---------- small helpers ---------- */
function h(tag, a, ...kids) {
  const e = document.createElement(tag);
  for (const k in (a || {})) {
    const v = a[k];
    if (v == null || v === false) continue;
    if (k === 'class') e.className = v;
    else if (k === 'html') e.innerHTML = v;
    else if (k === 'text') e.textContent = v;
    else if (k.slice(0, 2) === 'on') e.addEventListener(k.slice(2), v);
    else if (k === 'style' && typeof v === 'object') Object.assign(e.style, v);
    else e.setAttribute(k, v === true ? '' : v);
  }
  for (const c of kids.flat(2)) { if (c != null && c !== false) e.append(c.nodeType ? c : document.createTextNode(c)); }
  return e;
}
const esc = v => (window.CSS && CSS.escape) ? CSS.escape(v) : String(v).replace(/[^\w-]/g, '\\$&');
const escHtml = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const round = (v, d) => { const m = Math.pow(10, d == null ? 2 : d); return Math.round(v * m) / m; };
const raf = fn => { let q = 0; return () => { if (!q) q = requestAnimationFrame(() => { q = 0; fn(); }); }; };

function ago(iso) {
  if (!iso) return '';
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return Math.floor(s / 60) + 'm ago';
  if (s < 86400) return Math.floor(s / 3600) + 'h ago';
  return Math.floor(s / 86400) + 'd ago';
}

function api(method, path, body) {
  return fetch(API + (path || ''), { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
    .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); });
}

/* ---------- icons (lucide-style, 24px grid) ---------- */
const ICONS = {
  msg: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  sliders: '<path d="M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4"/>',
  tools: '<path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94z"/>',
  image: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.09-3.09a2 2 0 0 0-2.82 0L6 21"/>',
  left: '<path d="m11 17-5-5 5-5M18 17l-5-5 5-5"/>',
  right: '<path d="m6 17 5-5-5-5M13 17l5-5-5-5"/>',
  dots: '<circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/>',
  target: '<circle cx="12" cy="12" r="10"/><path d="M22 12h-4M6 12H2M12 6V2M12 22v-4"/>',
  undo: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/>',
  redo: '<path d="M21 7v6h-6"/><path d="M3 17a9 9 0 0 1 9-9 9 9 0 0 1 6 2.3l3 2.7"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  send: '<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>',
  trash: '<path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  reply: '<path d="M9 14 4 9l5-5"/><path d="M20 20v-7a4 4 0 0 0-4-4H4"/>',
  up: '<path d="m18 15-6-6-6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  prev: '<path d="m15 18-6-6 6-6"/>',
  next: '<path d="m9 18 6-6-6-6"/>',
  reset: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  plus: '<path d="M5 12h14M12 5v14"/>',
  eye: '<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/>',
  pipette: '<path d="m2 22 1-1h3l9-9"/><path d="M3 21v-3l9-9"/><path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3z"/>',
  link: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  play: '<path d="m6 3 14 9-14 9z"/>',
  crosshair: '<circle cx="12" cy="12" r="3"/><path d="M12 2v5M12 17v5M2 12h5M17 12h5"/>',
  mic: '<rect x="9" y="2" width="6" height="12" rx="3"/><path d="M5 10v1a7 7 0 0 0 14 0v-1M12 18v4"/>',
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>'
};
const ic = (n, s) => '<svg width="' + (s || 16) + '" height="' + (s || 16) + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[n] || '') + '</svg>';

/* ---------- colour helpers ---------- */
const cvs = document.createElement('canvas'); cvs.width = cvs.height = 1;
const cctx = cvs.getContext('2d', { willReadFrequently: true });
function rgba(str) { // any CSS colour -> [r,g,b,a(0..1)] or null
  if (!str || !CSS.supports('color', str)) return null;
  cctx.globalCompositeOperation = 'copy';
  cctx.fillStyle = str;
  cctx.fillRect(0, 0, 1, 1);
  const d = cctx.getImageData(0, 0, 1, 1).data;
  return [d[0], d[1], d[2], round(d[3] / 255, 3)];
}
const hex2 = n => ('0' + clamp(Math.round(n), 0, 255).toString(16)).slice(-2);
const toHex = c => '#' + hex2(c[0]) + hex2(c[1]) + hex2(c[2]);
const lum = c => { const f = v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }; return .2126 * f(c[0]) + .7152 * f(c[1]) + .0722 * f(c[2]); };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05); };
function over(fg, bg) { const a = fg[3]; return [fg[0] * a + bg[0] * (1 - a), fg[1] * a + bg[1] * (1 - a), fg[2] * a + bg[2] * (1 - a), 1]; }

/* ---------- selectors ---------- */
function selectorOf(el) {
  if (el.id && document.querySelectorAll('#' + esc(el.id)).length === 1) return '#' + esc(el.id);
  const parts = []; let n = 0;
  while (el && el.nodeType === 1 && el !== document.body && n < 6) {
    let p = el.tagName.toLowerCase();
    if (el.id) { parts.unshift(p + '#' + esc(el.id)); break; }
    const cls = [].slice.call(el.classList).filter(c => !/^(is-|in$|js$|fb-)/.test(c)).slice(0, 2);
    if (cls.length) p += '.' + cls.map(esc).join('.');
    const par = el.parentElement;
    if (par) {
      const same = [].filter.call(par.children, c => c.tagName === el.tagName);
      if (same.length > 1) p += ':nth-of-type(' + (same.indexOf(el) + 1) + ')';
    }
    parts.unshift(p); el = par; n++;
  }
  return parts.join(' > ');
}
function uniq(el) { // a selector that matches exactly this element
  const s = selectorOf(el);
  try { if (document.querySelectorAll(s).length === 1) return s; } catch (e) { /* fall through */ }
  const parts = []; let n = el;
  while (n && n !== document.documentElement) {
    if (n.id && document.querySelectorAll('#' + esc(n.id)).length === 1) { parts.unshift('#' + esc(n.id)); break; }
    const p = n.parentElement;
    parts.unshift(n.tagName.toLowerCase() + (p ? ':nth-child(' + ([].indexOf.call(p.children, n) + 1) + ')' : ''));
    n = p;
  }
  return parts.join(' > ');
}
function shortLabel(el) {
  let t = el.tagName.toLowerCase();
  if (el.id) t += '#' + el.id;
  const c = [].slice.call(el.classList).filter(x => !/^(is-|in$|js$|fb-)/.test(x))[0];
  if (c) t += '.' + c;
  const s = el.closest && el.closest('section,header,footer,nav');
  if (s && s !== el) t = (s.id ? '#' + s.id : s.tagName.toLowerCase() + (s.classList[0] ? '.' + s.classList[0] : '')) + ' › ' + t;
  return t;
}
function snippet(el) { return (el.innerText || el.getAttribute('alt') || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim().slice(0, 90); }
let pz = 1; // page scale while the sidebar is open: rect sizes are screen px, computed styles are page px
function styleInfo(el) {
  const c = getComputedStyle(el), r = el.getBoundingClientRect();
  return { fontSize: c.fontSize, fontFamily: c.fontFamily.split(',')[0].replace(/"/g, ''), color: c.color, background: c.backgroundColor, width: Math.round(r.width / pz), height: Math.round(r.height / pz), padding: c.padding, margin: c.margin };
}
function hasText(el) { return [].some.call(el.childNodes, n => n.nodeType === 3 && n.textContent.trim()); }
