/* ================= "Review with Claude": ask for a review from the sidebar, no need to type it in the chat =================
   The button writes a request on the notes server. A `fb.py watch` process started by Claude (in the background) is waiting for it
   and wakes Claude with the open notes. The footer shows whether a watcher is alive, so you know if the press will be picked up. */
const RV = { listening: false, pending: false, busy: false, err: '', fin: store.get('fb-fin', null), snd: store.get('fb-snd', true) };
const REVIEW_CSS = `
.rvw{position:sticky;bottom:0;margin-top:auto;padding:10px 12px 12px;background:var(--bg);border-top:1px solid var(--line);display:grid;gap:6px;z-index:3}
.rvw .btn{width:100%;min-height:36px;font-size:13px}
.rvw .btn[disabled]{opacity:.55;cursor:default}
.rvw small{display:flex;align-items:center;gap:6px;font-size:11.5px;color:var(--mute);line-height:1.35}
.rvw i{flex:none;width:8px;height:8px;border-radius:50%;background:var(--mute)}
.rvw.on i{background:var(--ok);box-shadow:0 0 0 3px color-mix(in srgb,var(--ok) 25%,transparent)}
.rvw.wait i{background:var(--warn);animation:fbp 1.1s infinite}
.rvw .snd{display:flex;align-items:center;gap:6px;font-size:11.5px;color:var(--mute);cursor:pointer}
.rvt{position:fixed;left:18px;bottom:18px;z-index:2147483000;width:min(380px,calc(100vw - 36px));pointer-events:auto;background:var(--bg);color:var(--fg);border:1px solid var(--line);border-left:4px solid var(--ok);border-radius:10px;box-shadow:0 14px 44px rgba(0,0,0,.3);padding:14px 16px 12px;font:13px/1.45 system-ui,sans-serif;animation:rvin .35s cubic-bezier(.22,.8,.2,1)}
.rvt b{display:flex;align-items:center;gap:8px;font-size:14px;margin-bottom:6px}
.rvt b i{width:9px;height:9px;border-radius:50%;background:var(--ok)}
.rvt ul{margin:0 0 10px;padding:0 0 0 18px;display:grid;gap:3px;max-height:34vh;overflow:auto}
.rvt p{margin:0 0 10px;color:var(--mute)}
.rvt .foot{display:flex;align-items:center;justify-content:space-between;gap:10px;color:var(--mute);font-size:11.5px}
.rvt button{all:unset;cursor:pointer;color:var(--a);font-weight:600;text-decoration:underline;text-underline-offset:2px}
.rvt button:focus-visible{outline:2px solid var(--a);outline-offset:2px}
.rvt kbd{font:11px ui-monospace,Consolas,monospace;background:var(--bg2);border:1px solid var(--line);border-radius:4px;padding:0 4px}
@keyframes rvin{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.rvt{animation:none}}
`;
root.insertBefore(h('style', { text: REVIEW_CSS }), root.firstChild.nextSibling);
const rvw = h('div', { class: 'rvw' });
np.append(rvw);

function rvRender() {
  const open = mine().filter(n => n.status !== 'done').length;
  rvw.className = 'rvw' + (RV.pending ? ' wait' : RV.listening ? ' on' : '');
  const label = RV.pending ? 'Review requested' : open ? 'Review ' + open + ' open note' + (open === 1 ? '' : 's') + ' with Claude' : 'Nothing open to review';
  const msg = RV.err || (RV.pending ? (RV.listening ? 'Claude is picking it up…' : 'Saved. Claude is not listening right now and will see it when its watcher starts.')
    : RV.listening ? 'Claude is listening and will start straight away.' : 'Claude is not listening yet. You can still press it; the request is kept.');
  rvw.innerHTML = '<button class="btn pri" data-r="go"' + (RV.pending || RV.busy || !open ? ' disabled' : '') + '>' + ic('send') + '<span>' + label + '</span></button><small><i></i><span>' + escHtml(msg) + '</span></small><label class="snd"><input type="checkbox" data-r="snd"' + (RV.snd ? ' checked' : '') + '> Play a sound when a review finishes</label>';
}
function rvPoll() {
  return fetch(API + '/review').then(r => r.ok ? r.json() : Promise.reject()).then(s => { RV.listening = !!s.listening; RV.pending = !!s.pending; RV.err = ''; rvRender(); rvFinished(s); }).catch(() => { RV.listening = false; rvRender(); });
}
rvw.addEventListener('click', e => {
  const b = e.target.closest && e.target.closest('[data-r=go]');
  if (!b || b.disabled) return;
  RV.busy = true; rvRender();
  api('POST', '/review', {}).then(s => { RV.pending = !!s.pending; RV.listening = !!s.listening; RV.busy = false; RV.err = ''; rvRender(); })
    .catch(() => { RV.busy = false; RV.err = 'Could not send: the feedback server is not running.'; rvRender(); });
});
/* ---- finished: chime + a short summary on screen. Esc or Close dismisses it. ---- */
let rvToast = null, rvCtx = null;
function rvChime() {
  if (!RV.snd) return;
  try {
    rvCtx = rvCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (rvCtx.state === 'suspended') rvCtx.resume();
    [[880, 0], [1318.5, .13]].forEach(([f, t]) => {
      const o = rvCtx.createOscillator(), g = rvCtx.createGain(), t0 = rvCtx.currentTime + t;
      o.type = 'sine'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.16, t0 + .02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + .55);
      o.connect(g); g.connect(rvCtx.destination); o.start(t0); o.stop(t0 + .6);
    });
  } catch (e) { /* the browser blocked sound until the page has been clicked: stay silent */ }
}
function rvClose() { if (rvToast) { rvToast.remove(); rvToast = null; } }
function rvShow(summary) {
  rvClose();
  const lines = String(summary || '').split(/\n+/).map(x => x.trim()).filter(Boolean);
  rvToast = h('div', { class: 'rvt', role: 'status', 'aria-live': 'polite' });
  rvToast.innerHTML = '<b><i></i>Review finished</b>' +
    (lines.length ? '<ul>' + lines.map(l => '<li>' + escHtml(l) + '</li>').join('') + '</ul>' : '<p>Claude has gone through your notes. Open the Notes tab to see the replies.</p>') +
    '<div class="foot"><span><kbd>Esc</kbd> to close</span><button type="button" data-r="x">Close</button></div>';
  root.append(rvToast);
  rvChime();
}
function rvFinished(s) {
  if (!s.finished) return;
  if (s.finished === RV.fin) return;
  RV.fin = s.finished; store.set('fb-fin', RV.fin);
  if (Date.now() - new Date(s.finished).getTime() < 30 * 60e3) { rvShow(s.summary); loadNotes(); }
}
root.addEventListener('click', e => { if (e.target.closest && e.target.closest('[data-r=x]')) rvClose(); });
rvw.addEventListener('change', e => { if (e.target.matches && e.target.matches('[data-r=snd]')) { RV.snd = e.target.checked; store.set('fb-snd', RV.snd); if (RV.snd) rvChime(); } });
document.addEventListener('keydown', e => { if (e.key === 'Escape' && rvToast) { rvClose(); e.stopImmediatePropagation(); } }, true);
setInterval(rvPoll, 3000);
rvPoll();
