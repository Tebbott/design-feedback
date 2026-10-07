/* Review overlay (dev tool): hover to highlight, click to drop a pin, write a note.
   Part of the design-feedback skill. Notes are saved by `fb.py serve` to <project>/_feedback/notes.json.
   Only runs on local hosts (localhost, 127.0.0.1, *.local, *.test, *.localhost), never inside iframes.
   Remove it before anything goes to a client:  python fb.py remove <project>

   Optional attributes on the <script> tag:
     data-api="http://localhost:8092/__feedback"   feedback server (default: same origin, /__feedback)
     data-accent="#ec098d"                         pin / button colour                                  */
(function () {
  'use strict';
  if (window.top !== window.self) return;
  var hn = location.hostname;
  if (!/^(localhost|127\.0\.0\.1|\[::1\]|.+\.(local|test|localhost))$/.test(hn)) return;

  var me = document.currentScript;
  var API = (me && me.getAttribute('data-api')) || '/__feedback';
  var ACCENT = (me && me.getAttribute('data-accent')) || '#ec098d';
  var PAGE = location.pathname.replace(/^\//, '') || 'index';
  var notes = [], on = false, hover = null, draft = null, openId = null, online = false, lastJson = '', pollT, tickT;

  var host = document.createElement('div');
  host.id = 'fb-host';
  host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483000;pointer-events:none';
  var root = host.attachShadow({ mode: 'open' });
  root.innerHTML =
    '<style>' +
    ':host{all:initial;--a:' + ACCENT + '}*{box-sizing:border-box;font-family:system-ui,-apple-system,"Segoe UI",Arial,sans-serif}' +
    '.fab{position:fixed;left:16px;bottom:16px;pointer-events:auto;display:flex;gap:8px;align-items:center;min-height:44px;padding:0 16px;border-radius:999px;border:2px solid #fff;background:var(--a);color:#fff;font-size:15px;font-weight:700;cursor:pointer;box-shadow:0 8px 24px rgba(0,0,0,.35);transition:background .2s}' +
    '.fab:hover{background:color-mix(in srgb,var(--a) 80%,#000)}.fab[aria-pressed="true"]{background:#202020}.fab[aria-pressed="true"]:hover{background:#000}' +
    '.fab .n{display:inline-grid;place-items:center;min-width:22px;height:22px;padding:0 6px;border-radius:11px;background:#fff;color:var(--a);font-size:13px}' +
    '.fab .n:empty{display:none}.fab.off .n{background:#999;color:#fff}' +
    '.banner{position:fixed;left:50%;top:12px;transform:translateX(-50%);pointer-events:none;background:#202020;color:#fff;font-size:14px;padding:8px 16px;border-radius:999px;box-shadow:0 8px 24px rgba(0,0,0,.3);white-space:nowrap}' +
    '.banner b{color:var(--a)}' +
    '.hl{position:fixed;border:2px solid var(--a);background:color-mix(in srgb,var(--a) 10%,transparent);pointer-events:none;border-radius:3px}' +
    '.hl span{position:absolute;left:-2px;top:-27px;background:var(--a);color:#fff;font-size:12px;line-height:1;padding:5px 8px;border-radius:4px;white-space:nowrap;max-width:70vw;overflow:hidden;text-overflow:ellipsis}' +
    '.hl.low span{top:auto;bottom:-27px}' +
    '.pin{position:fixed;pointer-events:auto;width:30px;height:30px;margin:-15px 0 0 -15px;border-radius:50%;background:var(--a);color:#fff;border:3px solid #fff;font-size:13px;font-weight:800;display:grid;place-items:center;cursor:pointer;box-shadow:0 4px 14px rgba(0,0,0,.4);transition:transform .15s}' +
    '.pin:hover{transform:scale(1.15)}.pin.done{background:#1a8a4a}.pin.draft{background:#202020}.pin.sel{outline:3px solid #202020}' +
    '.pop{position:fixed;pointer-events:auto;width:320px;max-width:calc(100vw - 24px);background:#fff;color:#202020;border-radius:10px;padding:14px;box-shadow:0 20px 60px rgba(0,0,0,.45);font-size:14px;line-height:1.45}' +
    '.pop h4{margin:0 0 8px;font-size:13px;font-weight:700;color:var(--a)}.pop h4 small{color:#777;font-weight:500}' +
    '.pop textarea{width:100%;min-height:92px;resize:vertical;border:2px solid #ccc;border-radius:6px;padding:8px 10px;font-size:15px;line-height:1.4;color:#202020}' +
    '.pop textarea:focus{outline:none;border-color:var(--a)}' +
    '.pop .meta{margin:8px 0 0;font-size:12px;color:#777;word-break:break-all}.pop .cm{white-space:pre-wrap;font-size:15px}' +
    '.pop .rep{margin-top:10px;padding:8px 10px;background:#eaf7ef;border-left:3px solid #1a8a4a;border-radius:4px;font-size:14px}' +
    '.pop .row{display:flex;gap:8px;margin-top:12px;justify-content:flex-end;flex-wrap:wrap}' +
    '.pop button{font:inherit;font-size:14px;font-weight:700;min-height:38px;padding:0 14px;border-radius:6px;border:2px solid var(--a);background:#fff;color:var(--a);cursor:pointer;transition:background .2s,color .2s}' +
    '.pop button:hover{background:var(--a);color:#fff}.pop button.pri{background:var(--a);color:#fff}.pop button.pri:hover{background:color-mix(in srgb,var(--a) 80%,#000);border-color:color-mix(in srgb,var(--a) 80%,#000)}' +
    '.pop button.dng{border-color:#c33;color:#c33}.pop button.dng:hover{background:#c33;color:#fff}' +
    '.pop .err{color:#c33;font-size:13px;margin-top:8px}' +
    '@media(max-width:900px){.fab{bottom:84px}}' +
    '</style>' +
    '<div class="hl" hidden><span></span></div><div class="pins"></div><div class="pop" hidden></div>' +
    '<div class="banner" hidden>Click anything to leave a note &nbsp;·&nbsp; <b>Esc</b> to exit</div>' +
    '<button class="fab" type="button" aria-pressed="false"><span class="t">Feedback</span><span class="n"></span></button>';

  var $ = function (s) { return root.querySelector(s); };
  var hl = $('.hl'), hlSpan = $('.hl span'), pinsEl = $('.pins'), pop = $('.pop'), fab = $('.fab'), banner = $('.banner');

  var pageStyle = document.createElement('style');
  pageStyle.textContent = 'html.fb-on, html.fb-on * { cursor: crosshair !important; }';

  /* ---------- helpers ---------- */
  function esc(v) { return (window.CSS && CSS.escape) ? CSS.escape(v) : String(v).replace(/[^\w-]/g, '\\$&'); }
  function selectorOf(el) {
    if (el.id && document.querySelectorAll('#' + esc(el.id)).length === 1) return '#' + esc(el.id);
    var parts = [], n = 0;
    while (el && el.nodeType === 1 && el !== document.body && n < 6) {
      var p = el.tagName.toLowerCase();
      if (el.id) { parts.unshift(p + '#' + esc(el.id)); break; }
      var cls = [].slice.call(el.classList).filter(function (c) { return !/^(is-|in$|js$|fb-)/.test(c); }).slice(0, 2);
      if (cls.length) p += '.' + cls.map(esc).join('.');
      var par = el.parentElement;
      if (par) {
        var same = [].filter.call(par.children, function (c) { return c.tagName === el.tagName; });
        if (same.length > 1) p += ':nth-of-type(' + (same.indexOf(el) + 1) + ')';
      }
      parts.unshift(p); el = par; n++;
    }
    return parts.join(' > ');
  }
  function shortLabel(el) {
    var t = el.tagName.toLowerCase();
    if (el.id) t += '#' + el.id;
    var c = [].slice.call(el.classList).filter(function (x) { return !/^(is-|in$|js$)/.test(x); })[0];
    if (c) t += '.' + c;
    var s = el.closest && el.closest('section,header,footer,nav');
    if (s && s !== el) { t = (s.id ? '#' + s.id : s.tagName.toLowerCase() + (s.classList[0] ? '.' + s.classList[0] : '')) + ' › ' + t; }
    return t;
  }
  function snippet(el) {
    var t = (el.innerText || el.getAttribute('alt') || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim();
    return t.slice(0, 90);
  }
  function styleInfo(el) {
    var c = getComputedStyle(el), r = el.getBoundingClientRect();
    return { fontSize: c.fontSize, fontFamily: c.fontFamily.split(',')[0].replace(/"/g, ''), color: c.color, background: c.backgroundColor, width: Math.round(r.width), height: Math.round(r.height), padding: c.padding, margin: c.margin };
  }
  function find(note) { try { return document.querySelector(note.selector); } catch (e) { return null; } }
  function inUI(e) { var p = e.composedPath ? e.composedPath() : []; return p.indexOf(host) > -1; }
  function api(method, path, body) {
    return fetch(API + (path || ''), { method: method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
      .then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  }

  /* ---------- rendering ---------- */
  function mine() { return notes.filter(function (n) { return n.page === PAGE; }); }
  function refreshFab() {
    var open = mine().filter(function (n) { return n.status !== 'done'; }).length;
    $('.fab .n').textContent = open ? String(open) : '';
    $('.fab .t').textContent = on ? 'Exit feedback' : (online ? 'Feedback' : 'Feedback (server off)');
    fab.classList.toggle('off', !online);
    fab.setAttribute('aria-pressed', on);
  }
  function placePins() {
    var html = '';
    mine().forEach(function (n) {
      var el = find(n), r = el && el.getBoundingClientRect();
      if (!r || !r.width || !r.height || !el.offsetParent && getComputedStyle(el).position !== 'fixed') return;
      var x = r.left + (n.fx == null ? .5 : n.fx) * r.width, y = r.top + (n.fy == null ? .5 : n.fy) * r.height;
      html += '<div class="pin ' + (n.status === 'done' ? 'done' : '') + (openId === n.id ? ' sel' : '') + '" data-id="' + n.id + '" style="left:' + x + 'px;top:' + y + 'px" title="Note ' + n.id + '">' + (n.status === 'done' ? '&#10003;' : n.id) + '</div>';
    });
    if (draft) html += '<div class="pin draft" style="left:' + draft.x + 'px;top:' + draft.y + 'px">+</div>';
    pinsEl.innerHTML = on ? html : '';
    if (on && hover) boxFor(hover);
  }
  function boxFor(el) {
    var r = el.getBoundingClientRect();
    hl.hidden = false;
    hl.style.cssText = 'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px';
    hl.classList.toggle('low', r.top < 34);
    hlSpan.textContent = shortLabel(el);
  }
  function tick() { if (on) { placePins(); if (draft || openId) positionPop(); } }

  /* ---------- popover ---------- */
  function positionPop() {
    if (pop.hidden) return;
    var ax = draft ? draft.x : 0, ay = draft ? draft.y : 0;
    if (openId) { var p = pinsEl.querySelector('.pin[data-id="' + openId + '"]'); if (p) { ax = parseFloat(p.style.left); ay = parseFloat(p.style.top); } }
    var w = pop.offsetWidth || 320, h = pop.offsetHeight || 200;
    var x = Math.min(Math.max(12, ax + 22), window.innerWidth - w - 12);
    var y = Math.min(Math.max(12, ay - 20), window.innerHeight - h - 12);
    pop.style.left = x + 'px'; pop.style.top = y + 'px';
  }
  function closePop() { pop.hidden = true; pop.innerHTML = ''; draft = null; openId = null; placePins(); }
  function openDraft(el, cx, cy) {
    var r = el.getBoundingClientRect();
    draft = { el: el, x: cx, y: cy, fx: r.width ? Math.min(1, Math.max(0, (cx - r.left) / r.width)) : .5, fy: r.height ? Math.min(1, Math.max(0, (cy - r.top) / r.height)) : .5 };
    openId = null;
    pop.innerHTML = '<h4>New note <small>on ' + escHtml(shortLabel(el)) + '</small></h4><textarea placeholder="What should change here?" aria-label="Note"></textarea><div class="err" hidden></div><div class="row"><button type="button" data-a="cancel">Cancel</button><button type="button" class="pri" data-a="save">Save note</button></div>';
    pop.hidden = false; placePins(); positionPop();
    pop.querySelector('textarea').focus();
  }
  function openNote(id) {
    var n = notes.filter(function (x) { return x.id === id; })[0]; if (!n) return;
    draft = null; openId = id;
    pop.innerHTML = '<h4>Note ' + n.id + ' <small>' + (n.status === 'done' ? 'done' : 'open') + ' · seen at ' + (n.vw || '?') + 'px wide</small></h4><div class="cm">' + escHtml(n.comment) + '</div>' +
      (n.reply ? '<div class="rep"><b>Reply:</b> ' + escHtml(n.reply) + '</div>' : '') +
      '<p class="meta">' + escHtml(n.selector || '') + '</p><div class="row"><button type="button" class="dng" data-a="del">Delete</button><button type="button" data-a="toggle">' + (n.status === 'done' ? 'Reopen' : 'Mark done') + '</button><button type="button" class="pri" data-a="close">Close</button></div>';
    pop.hidden = false; placePins(); positionPop();
  }
  function escHtml(s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }

  function saveDraft() {
    var ta = pop.querySelector('textarea'), err = pop.querySelector('.err'), txt = ta.value.trim();
    if (!txt) { ta.focus(); return; }
    var el = draft.el, s = el.closest('section,header,footer,nav');
    var body = { page: PAGE, comment: txt, selector: selectorOf(el), tag: el.tagName.toLowerCase(), text: snippet(el),
      section: s ? (s.tagName.toLowerCase() + (s.id ? '#' + s.id : '') + (s.classList[0] ? '.' + s.classList[0] : '')) : '',
      url: location.pathname + location.search, vw: window.innerWidth, vh: window.innerHeight, scrollY: Math.round(window.scrollY), fx: +draft.fx.toFixed(3), fy: +draft.fy.toFixed(3), styles: styleInfo(el) };
    api('POST', '', body).then(function (n) { notes.push(n); lastJson = JSON.stringify(notes); closePop(); refreshFab(); })
      .catch(function () { err.hidden = false; err.textContent = "Couldn't save: the feedback server isn't running. Your note is still here."; });
  }

  /* ---------- events ---------- */
  pop.addEventListener('click', function (e) {
    var a = e.target && e.target.getAttribute && e.target.getAttribute('data-a'); if (!a) return;
    if (a === 'cancel' || a === 'close') return closePop();
    if (a === 'save') return saveDraft();
    var id = openId;
    if (a === 'del') api('DELETE', '/' + id).then(function () { notes = notes.filter(function (n) { return n.id !== id; }); closePop(); refreshFab(); });
    if (a === 'toggle') { var n = notes.filter(function (x) { return x.id === id; })[0]; api('PATCH', '/' + id, { status: n.status === 'done' ? 'open' : 'done' }).then(function (u) { Object.assign(n, u); closePop(); refreshFab(); }); }
  });
  pop.addEventListener('keydown', function (e) {
    if ((e.ctrlKey || e.metaKey) && e.key === 'Enter' && draft) { e.preventDefault(); saveDraft(); }
    e.stopPropagation();
  });
  pinsEl.addEventListener('click', function (e) {
    var p = e.target.closest ? e.target.closest('.pin[data-id]') : null;
    if (p) { e.stopPropagation(); if (draft && pop.querySelector('textarea') && pop.querySelector('textarea').value.trim()) return; openNote(+p.getAttribute('data-id')); }
  });
  fab.addEventListener('click', function () { setMode(!on); });

  document.addEventListener('mousemove', function (e) {
    if (!on) return;
    if (inUI(e)) { hl.hidden = true; hover = null; return; }
    hover = e.target; boxFor(hover);
  }, true);
  document.addEventListener('click', function (e) {
    if (!on || inUI(e)) return;
    e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation();
    var ta = pop.querySelector('textarea');
    if (draft && ta && ta.value.trim()) { pop.animate([{ transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'none' }], { duration: 180 }); return; }
    openDraft(e.target, e.clientX, e.clientY);
  }, true);
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape' || !on) return;
    if (!pop.hidden) closePop(); else setMode(false);
  }, true);
  window.addEventListener('scroll', function () { if (on) placePins(); }, { passive: true });
  window.addEventListener('resize', function () { if (on) tick(); });

  function setMode(v) {
    on = v;
    document.documentElement.classList.toggle('fb-on', on);
    banner.hidden = !on; hl.hidden = true; hover = null;
    if (!on) { closePop(); clearInterval(tickT); clearInterval(pollT); }
    else { load(); tickT = setInterval(tick, 300); pollT = setInterval(load, 4000); }
    placePins(); refreshFab();
  }
  function load() {
    return fetch(API).then(function (r) { if (!r.ok) throw new Error(); return r.json(); }).then(function (list) {
      online = true;
      var j = JSON.stringify(list);
      if (j !== lastJson && !(draft && pop.querySelector('textarea') && pop.querySelector('textarea').value)) { lastJson = j; notes = list; if (openId && !pop.hidden) openNote(openId); }
      refreshFab(); placePins();
    }).catch(function () { online = false; refreshFab(); });
  }

  document.head.appendChild(pageStyle);
  document.documentElement.appendChild(host);
  load();
})();
