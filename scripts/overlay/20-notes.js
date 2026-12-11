/* ================= notes: list, reply threads, pins ================= */
let notes = [], lastJson = '', draft = null, selId = null, replyOpen = null, delAsk = null, online = false, firstLoad = true, pendingRender = false;
const replyText = {}, seen = store.get('fb-seen', {});
let filter = UI.nf || 'open', allPages = false;

const np = $('[data-p=notes]');
np.innerHTML = '<div class="bar"><button class="btn pri" data-a="add">' + ic('plus') + '<span>Add note</span></button>' +
  '<div class="seg" data-r="filter"><button data-f="open">Open</button><button data-f="done">Done</button><button data-f="all">All</button></div></div>' +
  '<div class="sub"><label class="chk"><input type="checkbox" data-a="allpages"> All pages</label><span class="srv"></span></div>' +
  '<div class="slot"></div><div class="nlist"></div>';
const nlist = $('.nlist', np), slot = $('.slot', np);

const typing = () => { const a = root.activeElement; return !!a && /^(TEXTAREA|INPUT)$/.test(a.tagName) && a.closest && !!a.closest('.nlist,.slot'); };
function thread(n) {
  const r = [{ by: 'me', text: n.comment, at: n.created }];
  if (n.thread && n.thread.length) return r.concat(n.thread);
  if (n.reply) r.push({ by: 'claude', text: n.reply, at: n.created });
  return r;
}
const lastMsg = n => { const t = thread(n); return t[t.length - 1]; };
const unseen = n => { const t = thread(n); return t.length > 1 && lastMsg(n).by === 'claude' && t.length > (seen[n.id] || 0); };
const mine = () => notes.filter(n => n.page === PAGE);
function railCount() { return mine().filter(n => n.status !== 'done').length || ''; }
function find(n) { try { return n.selector ? document.querySelector(n.selector) : null; } catch (e) { return null; } }
function stateOf(n) {
  const t = thread(n), l = lastMsg(n);
  if (n.status === 'done') return ['done', 'Done'];
  if (t.length > 1 && l.by === 'claude') return ['rep', 'Claude replied'];
  if (t.length > 1) return ['wait', 'Waiting for Claude'];
  return ['open', 'Open'];
}
/* "Open" also keeps finished notes whose Claude reply you have not looked at yet */
const inFilter = (n, f) => f === 'all' || (f === 'done' ? n.status === 'done' : (n.status !== 'done' || unseen(n)));
function visible() {
  return notes.filter(n => (allPages || n.page === PAGE) && inFilter(n, filter)).sort((a, b) => b.id - a.id);
}

function refreshBadges() {
  const open = mine().filter(n => n.status !== 'done').length, nu = notes.filter(unseen).length;
  setBadge('notes', nu || open);
  $('.rail .bd').textContent = nu || open || '';
  $$('.seg[data-r=filter] button', np).forEach(b => {
    const f = b.getAttribute('data-f'), c = notes.filter(n => (allPages || n.page === PAGE) && inFilter(n, f)).length;
    b.textContent = { open: 'Open', done: 'Done', all: 'All' }[f] + ' ' + c;
    b.setAttribute('aria-pressed', f === filter);
  });
  $('.srv', np).textContent = online ? '' : 'server off: notes will not save';
  rvRender();
}
function notesBar() {
  const b = $('[data-a=add]', np);
  b.className = 'btn ' + (pick === 'note' ? 'on' : 'pri');
  b.innerHTML = pick === 'note' ? ic('x') + '<span>Stop adding</span>' : ic('plus') + '<span>Add note</span>';
}

function cardHtml(n) {
  const t = thread(n), sel = n.id === selId, st = stateOf(n), nw = unseen(n), loc = n.selector ? n.selector.split(' > ').pop() : (n.page || '');
  let h2 = '<article class="nc ' + (n.kind === 'voice' ? 'voice ' : '') + n.status + (sel ? ' sel' : '') + '" data-id="' + n.id + '"><div class="nh" data-a="sel"><span class="pn ' + n.status + '">' + (n.status === 'done' ? '&#10003;' : (n.kind === 'voice' ? ic('mic', 12) : n.id)) + '</span>' +
    '<div class="nt"><b>' + escHtml(n.kind === 'voice' ? 'Voice note · ' + fmt(n.duration) + ' · ' + (n.pins || []).length + ' pin' + ((n.pins || []).length === 1 ? '' : 's') : n.kind === 'tweak' ? 'Tweaks' + (n.selector ? ' · ' + loc : '') : loc) + '</b><small>' + (n.vw ? n.vw + 'px · ' : '') + (allPages ? escHtml(n.page || '') + ' · ' : '') + ago(n.created) + '</small></div>' +
    (nw ? '<i class="new">new</i>' : '') + '<span class="cp ' + st[0] + '">' + st[1] + '</span></div><div class="th">' +
    t.map(m => '<div class="b ' + m.by + '"><span class="who">' + (m.by === 'claude' ? 'Claude' : 'You') + (m.at ? '<time>' + ago(m.at) + '</time>' : '') + '</span><span class="tx">' + escHtml(m.text) + '</span></div>').join('') + '</div>';
  if (sel) {
    h2 += '<div class="nx">' + (n.kind === 'voice' ? voiceBody(n) : '') + (n.selector ? '<p class="meta">' + escHtml(n.selector) + '</p>' : '') +
      (n.css ? '<details><summary>' + (n.css.split('\n').length) + ' lines of CSS sent</summary><pre>' + escHtml(n.css) + '</pre></details>' : '');
    if (replyOpen === n.id) {
      h2 += '<textarea data-reply placeholder="' + (n.status === 'done' ? 'What is still not right?' : 'Reply to Claude…') + '" aria-label="Reply">' + escHtml(replyText[n.id] || '') + '</textarea>' +
        '<div class="na" style="justify-content:flex-end"><button class="btn" data-a="cancel">Cancel</button><button class="btn pri" data-a="send">' + (n.status === 'done' ? 'Send and reopen' : 'Send reply') + '</button></div><div class="err" hidden></div>';
    } else {
      h2 += '<div class="na">' + (n.status === 'done'
        ? '<button class="btn pri" data-a="reply">' + ic('reply') + 'Not quite…</button><button class="btn" data-a="reopen">Reopen</button>'
        : '<button class="btn" data-a="reply">' + ic('reply') + 'Reply</button><button class="btn" data-a="done">' + ic('check') + 'Done</button>') +
        (n.selector ? '<button class="btn" data-a="locate">' + ic('crosshair') + 'Locate</button>' : '') +
        (delAsk === n.id ? '<button class="btn dng" data-a="delok">Really delete?</button>' : '<button class="btn dng" data-a="del" aria-label="Delete note">' + ic('trash') + '</button>') + '</div>';
    }
    h2 += '</div>';
  }
  return h2 + '</article>';
}
function renderNotes() {
  if (typing()) { pendingRender = true; return; }
  pendingRender = false;
  const list = visible();
  nlist.innerHTML = list.length ? list.map(cardHtml).join('') :
    '<div class="empty"><b>' + (filter === 'done' ? 'Nothing done yet' : 'No notes ' + (filter === 'open' ? 'open ' : '') + (allPages ? 'anywhere' : 'on this page')) + '</b>Press <kbd>N</kbd> or <b style="display:inline">Add note</b>, then click anything on the page.</div>';
  refreshBadges(); placePins();
  if (replyOpen != null) { const ta = $('textarea[data-reply]', nlist); if (ta && !ta.dataset.f) { ta.dataset.f = 1; ta.focus(); } }
}
function renderSlot() {
  if (!draft) { slot.innerHTML = ''; return; }
  slot.innerHTML = '<div class="compose"><h5>New note <small>on ' + escHtml(shortLabel(draft.el)) + '</small></h5><textarea placeholder="What should change here?" aria-label="Note"></textarea><div class="err" hidden></div>' +
    '<div class="row"><button class="btn" data-a="dcancel">Cancel</button><button class="btn pri" data-a="dsave">Save note</button></div></div>';
  $('textarea', slot).focus();
}

/* ---------- pins on the page ---------- */
let lastPins = '';
function placePins() {
  let html = '';
  if (UI.open && UI.pins && UI.tab === 'notes') {
    mine().filter(n => inFilter(n, filter)).forEach(n => {
      const el = find(n), r = el && el.getBoundingClientRect();
      if (!r || !r.width || !r.height || (!el.offsetParent && getComputedStyle(el).position !== 'fixed')) return;
      const x = r.left + (n.fx == null ? .5 : n.fx) * r.width, y = r.top + (n.fy == null ? .5 : n.fy) * r.height;
      html += '<div class="pin ' + (n.status === 'done' ? 'done' : '') + (selId === n.id ? ' sel' : '') + (unseen(n) ? ' new' : '') + '" data-id="' + n.id + '" style="left:' + x + 'px;top:' + y + 'px" title="Note ' + n.id + '">' + (n.status === 'done' ? '&#10003;' : n.id) + '</div>';
    });
    html += voicePinsHtml();
    if (draft) html += '<div class="pin draft" style="left:' + draft.x + 'px;top:' + draft.y + 'px">+</div>';
  }
  if (html !== lastPins) { pinsEl.innerHTML = html; lastPins = html; }
}
pinsEl.addEventListener('click', e => { const p = e.target.closest && e.target.closest('.pin[data-id]'); if (p) { e.stopPropagation(); selectNote(+p.getAttribute('data-id'), true); } });

/* ---------- actions ---------- */
function flash(el) {
  const f = $('.flash');
  el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  setTimeout(() => {
    const r = el.getBoundingClientRect();
    f.hidden = false; f.style.cssText = 'left:' + r.left + 'px;top:' + r.top + 'px;width:' + r.width + 'px;height:' + r.height + 'px';
    f.animate([{ opacity: 1 }, { opacity: 1, offset: .6 }, { opacity: 0 }], { duration: 1400 }).onfinish = () => { f.hidden = true; };
  }, 420);
}
function selectNote(id, scroll) {
  selId = selId === id && !scroll ? null : id; replyOpen = null; delAsk = null;
  const n = notes.filter(x => x.id === id)[0];
  if (n && selId === id) { seen[id] = thread(n).length; store.set('fb-seen', seen); }
  if (!UI.open || UI.tab !== 'notes') openTab('notes');
  renderNotes(); placePins();
  if (scroll) { const c = $('.nc[data-id="' + id + '"]', nlist); if (c) c.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
}
function patchNote(id, body) {
  return api('PATCH', '/' + id, body).then(u => { const n = notes.filter(x => x.id === id)[0]; if (n) Object.assign(n, u); lastJson = JSON.stringify(notes); replyOpen = null; delAsk = null; renderNotes(); });
}
np.addEventListener('click', e => {
  const t = e.target.closest ? e.target.closest('[data-a],[data-f]') : null; if (!t) return;
  if (t.hasAttribute('data-f')) { filter = t.getAttribute('data-f'); UI.nf = filter; saveUI(); return renderNotes(); }
  const a = t.getAttribute('data-a'), c = t.closest('.nc'), id = c ? +c.getAttribute('data-id') : null, n = notes.filter(x => x.id === id)[0];
  if (a === 'add') return setPick('note');
  if (a === 'allpages') { allPages = t.checked; return renderNotes(); }
  if (a === 'dcancel') return closeDraft();
  if (a === 'dsave') return saveDraft();
  if (a === 'sel') return selectNote(id);
  if (a === 'reply') { replyOpen = id; return renderNotes(); }
  if (a === 'cancel') { replyOpen = null; return renderNotes(); }
  if (a === 'send') {
    const ta = $('textarea[data-reply]', c), txt = ta.value.trim();
    if (!txt) return ta.focus();
    delete replyText[id];
    return patchNote(id, { add: { by: 'me', text: txt } }).catch(() => { const er = $('.err', c); er.hidden = false; er.textContent = 'Could not send: the feedback server is not running.'; });
  }
  if (a === 'done') return patchNote(id, { status: 'done' });
  if (a === 'reopen') return patchNote(id, { status: 'open' });
  if (a === 'locate') { const el = find(n); if (el) flash(el); return; }
  if (a === 'del') { delAsk = id; return renderNotes(); }
  if (a === 'delok') return api('DELETE', '/' + id).then(() => { notes = notes.filter(x => x.id !== id); selId = null; delAsk = null; lastJson = JSON.stringify(notes); renderNotes(); });
});
np.addEventListener('input', e => { const ta = e.target; if (ta.matches && ta.matches('textarea[data-reply]')) { const c = ta.closest('.nc'); replyText[+c.getAttribute('data-id')] = ta.value; } });
np.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
    e.preventDefault();
    const b = e.target.closest && (e.target.closest('.compose') ? $('[data-a=dsave]', slot) : $('[data-a=send]', nlist)); if (b) b.click();
  }
  e.stopPropagation();
});
np.addEventListener('focusout', () => { setTimeout(() => { if (pendingRender && !typing()) renderNotes(); }, 50); });

/* ---------- new note ---------- */
function noteClick(e) {
  if (REC && REC.on) return recPin(e);
  const ta = $('textarea', slot);
  if (draft && ta && ta.value.trim()) { slot.animate([{ transform: 'translateX(-5px)' }, { transform: 'translateX(5px)' }, { transform: 'none' }], { duration: 180 }); return; }
  const el = e.target, r = el.getBoundingClientRect();
  draft = { el, x: e.clientX, y: e.clientY, fx: r.width ? clamp((e.clientX - r.left) / r.width, 0, 1) : .5, fy: r.height ? clamp((e.clientY - r.top) / r.height, 0, 1) : .5 };
  renderSlot(); placePins();
}
function closeDraft() { draft = null; renderSlot(); placePins(); }
function saveDraft() {
  const ta = $('textarea', slot), err = $('.err', slot), txt = ta.value.trim();
  if (!txt) return ta.focus();
  const el = draft.el, s = el.closest('section,header,footer,nav');
  const body = {
    page: PAGE, kind: 'note', comment: txt, selector: uniq(el), tag: el.tagName.toLowerCase(), text: snippet(el),
    section: s ? (s.tagName.toLowerCase() + (s.id ? '#' + s.id : '') + (s.classList[0] ? '.' + s.classList[0] : '')) : '',
    url: location.pathname + location.search, vw: document.documentElement.clientWidth, vh: innerHeight, scrollY: Math.round(scrollY),
    fx: +draft.fx.toFixed(3), fy: +draft.fy.toFixed(3), styles: styleInfo(el)
  };
  api('POST', '', body).then(n => { notes.push(n); lastJson = JSON.stringify(notes); selId = n.id; seen[n.id] = 1; store.set('fb-seen', seen); closeDraft(); renderNotes(); })
    .catch(() => { err.hidden = false; err.textContent = 'Could not save: the feedback server is not running. Your note is still here.'; });
}

/* ---------- sync with the server ---------- */
function loadNotes() {
  return fetch(API).then(r => { if (!r.ok) throw new Error(); return r.json(); }).then(list => {
    online = true;
    const j = JSON.stringify(list);
    if (firstLoad) { list.forEach(n => { if (seen[n.id] == null) seen[n.id] = thread(n).length; }); store.set('fb-seen', seen); firstLoad = false; twAfterLoad(list); }
    if (j !== lastJson) { lastJson = j; notes = list; renderNotes(); } else refreshBadges();
  }).catch(() => { online = false; refreshBadges(); });
}
