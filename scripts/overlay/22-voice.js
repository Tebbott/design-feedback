/* ================= voice notes: record a long review by voice, drop numbered pins while talking =================
   The audio is saved next to the notes (_feedback/audio). Claude cannot listen, so the words are transcribed live in the browser
   (Web Speech API: Chrome / Edge; the browser's speech service does the recognising) and stored with timings, and every pin
   carries the time it was dropped, so the transcript around each pin is what Claude reads. The transcript can be edited. */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let REC = null; // the recording in progress (or just finished, waiting to save)
const fmt = t => { t = Math.max(0, Math.round(t || 0)); return Math.floor(t / 60) + ':' + ('0' + (t % 60)).slice(-2); };
const VOICE_CSS = `
.vbtn{flex:none}
.rec{margin:0 12px 10px;border:1px solid var(--bad);border-radius:10px;padding:10px;background:color-mix(in srgb,var(--bad) 7%,var(--bg))}
.rec .rh{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.rec .dot{width:10px;height:10px;border-radius:50%;background:var(--bad);animation:fbp 1.1s infinite}
.rec.stopped .dot{animation:none;background:var(--mute)}
@keyframes fbp{50%{opacity:.25}}
.rec .tm{font:700 15px ui-monospace,Consolas,monospace;font-variant-numeric:tabular-nums}
.rec .st{font-size:12px;color:var(--mute);flex:1;min-width:60px}
.rec .live{margin:8px 0 0;font-size:12.5px;line-height:1.5;max-height:5.6em;overflow:auto;color:var(--fg)}
.rec .live:empty{display:none}
.rec .live i{color:var(--mute)}
.rec .hint{margin:6px 0 0;font-size:11.5px;color:var(--mute)}
.rec .chips{display:flex;gap:5px;flex-wrap:wrap;margin-top:8px}
.rec .chips span{display:inline-flex;align-items:center;gap:5px;font-size:11px;background:var(--bg2);border-radius:99px;padding:2px 8px 2px 3px}
.vn{display:inline-grid;place-items:center;min-width:18px;height:18px;border-radius:50%;background:var(--blue);color:#fff;font:800 10.5px/1 system-ui,sans-serif;padding:0 3px}
.btn.rc{background:var(--bad);border-color:var(--bad);color:#fff}
.btn.rc:hover{background:color-mix(in srgb,var(--bad) 82%,#000);color:#fff}
.nc.voice .pn{background:var(--blue)}
.vt{margin-top:8px}
.vt audio{width:100%;height:34px;margin-bottom:6px}
.vt .seg2{display:flex;gap:8px;margin:0 0 5px;font-size:12.5px;line-height:1.5}
.vt .seg2>button{flex:none;border:0;background:var(--bg2);border-radius:5px;font:600 11px ui-monospace,Consolas,monospace;padding:1px 6px;height:20px;color:var(--mute)}
.vt .seg2>button:hover{color:var(--fg)}
.vt .pr{display:flex;align-items:center;gap:7px;cursor:pointer;margin:2px 0 6px;font-size:11px;border-radius:99px;padding:3px 10px 3px 3px;background:color-mix(in srgb,var(--blue) 12%,var(--bg));max-width:100%}
.vt .pr code{font:11px ui-monospace,Consolas,monospace;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--mute)}
.vt details{margin-top:8px}
.vt summary{cursor:pointer;font-size:12px;color:var(--mute)}
.vt textarea{width:100%;min-height:90px;margin-top:6px;resize:vertical}
.pin.vp{background:var(--blue);border-radius:50% 50% 50% 4px}
.pin.vp.draft{background:var(--bad)}
`;
root.insertBefore(h('style', { text: VOICE_CSS }), root.firstChild.nextSibling);

const recSlot = h('div', { class: 'recslot' });
np.insertBefore(recSlot, slot);
(function addButton() {
  const bar = $('.bar', np);
  bar.insertBefore(h('button', { class: 'btn vbtn', 'data-v': 'rec', title: 'Record a voice note and drop pins while you talk', html: ic('mic') + '<span>Voice</span>' }), bar.querySelector('.seg'));
})();

/* ---------- recording ---------- */
function recStart() {
  if (REC) return;
  if (!online) { recMsg('The feedback server is not running, so a voice note cannot be saved.'); return; }
  if (!navigator.mediaDevices || !window.MediaRecorder) { recMsg('This browser cannot record audio here.'); return; }
  navigator.mediaDevices.getUserMedia({ audio: true }).then(stream => {
    const mt = ['audio/webm;codecs=opus', 'audio/webm', 'audio/ogg;codecs=opus'].filter(t => MediaRecorder.isTypeSupported(t))[0];
    const mr = mt ? new MediaRecorder(stream, { mimeType: mt }) : new MediaRecorder(stream), chunks = [];
    REC = { on: true, t0: Date.now(), stream, mr, chunks, segs: [], segEnd: 0, segStart: null, interim: '', pins: [], els: [], sr: null, srDead: !SR, srErr: '', blob: null, dur: 0, saving: false, err: '' };
    mr.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    mr.onstop = () => { REC.blob = new Blob(chunks, { type: mr.mimeType || 'audio/webm' }); };
    mr.start(1000);
    srStart();
    setPick('note'); // pins can be dropped straight away
    recRender(); placePins();
  }).catch(e => recMsg(e && e.name === 'NotAllowedError' ? 'Microphone permission was blocked. Allow it for this site and try again.' : 'Could not start the microphone.'));
}
function recMsg(t) { recSlot.innerHTML = '<div class="rec stopped"><div class="rh"><span class="st">' + escHtml(t) + '</span><button class="btn" data-v="rclose">Close</button></div></div>'; }
function srStart() {
  if (!SR || !REC || !REC.on || REC.srDead) return;
  const r = new SR(); r.continuous = true; r.interimResults = true; r.lang = UI.lang || navigator.language || 'en-AU';
  r.onresult = ev => {
    if (!REC) return;
    let interim = '';
    for (let i = ev.resultIndex; i < ev.results.length; i++) {
      const res = ev.results[i], tx = res[0].transcript.trim(), now = (Date.now() - REC.t0) / 1000;
      if (REC.segStart == null) REC.segStart = Math.max(REC.segEnd, now - 1);
      if (res.isFinal) { if (tx) REC.segs.push({ t0: round(REC.segStart, 1), t1: round(now, 1), text: tx }); REC.segEnd = now; REC.segStart = null; } else interim += tx + ' ';
    }
    REC.interim = interim.trim();
  };
  r.onerror = e => { if (REC) { REC.srErr = e.error; if (/not-allowed|service-not-allowed|language-not-supported/.test(e.error)) REC.srDead = true; } };
  r.onend = () => { if (REC && REC.on && !REC.srDead) setTimeout(srStart, 200); };
  try { r.start(); REC.sr = r; } catch (e) { /* already started */ }
}
function recStop() {
  if (!REC || !REC.on) return;
  REC.on = false; REC.dur = (Date.now() - REC.t0) / 1000;
  setPick(null);
  try { REC.sr && REC.sr.stop(); } catch (e) { /* ignore */ }
  try { REC.mr.stop(); } catch (e) { /* ignore */ }
  REC.stream.getTracks().forEach(t => t.stop());
  REC.saving = true; recRender(); placePins();
  setTimeout(recSave, 900); // let the last words arrive
}
function recCancel() {
  if (!REC) return;
  REC.on = false;
  try { REC.sr && REC.sr.abort(); } catch (e) { /* ignore */ }
  try { REC.mr.state !== 'inactive' && REC.mr.stop(); } catch (e) { /* ignore */ }
  REC.stream.getTracks().forEach(t => t.stop());
  REC = null; setPick(null); recSlot.innerHTML = ''; placePins();
}
function recPin(e) {
  const el = e.target, r = el.getBoundingClientRect(), s = el.closest('section,header,footer,nav');
  REC.pins.push({
    n: REC.pins.length + 1, t: round((Date.now() - REC.t0) / 1000, 1), selector: uniq(el), tag: el.tagName.toLowerCase(), text: snippet(el),
    section: s ? (s.tagName.toLowerCase() + (s.id ? '#' + s.id : '') + (s.classList[0] ? '.' + s.classList[0] : '')) : '',
    fx: +(r.width ? clamp((e.clientX - r.left) / r.width, 0, 1) : .5).toFixed(3), fy: +(r.height ? clamp((e.clientY - r.top) / r.height, 0, 1) : .5).toFixed(3),
    scrollY: Math.round(scrollY), vw: document.documentElement.clientWidth, styles: styleInfo(el)
  });
  REC.els.push(el);
  recRender(); placePins();
}
function recRender() {
  if (!REC) { recSlot.innerHTML = ''; return; }
  const live = REC.on;
  recSlot.innerHTML = '<div class="rec' + (live ? '' : ' stopped') + '"><div class="rh"><i class="dot"></i><b class="tm">' + fmt(live ? (Date.now() - REC.t0) / 1000 : REC.dur) + '</b>' +
    '<span class="st">' + (live ? 'Recording' : REC.err ? escHtml(REC.err) : 'Saving…') + '</span>' +
    (live ? '<button class="btn' + (pick === 'note' ? ' on' : '') + '" data-v="rpin">' + ic('crosshair') + 'Pin</button><button class="btn rc" data-v="rstop">Stop</button><button class="btn" data-v="rcancel" aria-label="Cancel recording">' + ic('x') + '</button>'
      : REC.err ? '<button class="btn pri" data-v="rretry">Try again</button><button class="btn" data-v="rcancel">Discard</button>' : '') + '</div>' +
    (live ? '<p class="hint">' + (SR && !REC.srDead ? 'Talk freely. Click anything on the page to drop a numbered pin while you speak; scroll as you go.' : 'Recording audio only: this browser cannot transcribe, so add the words afterwards on the note.') + '</p>' : '') +
    '<p class="live"></p>' +
    (REC.pins.length ? '<div class="chips">' + REC.pins.map(p => '<span><i class="vn">' + p.n + '</i>' + fmt(p.t) + ' ' + escHtml(p.selector.split(' > ').pop()) + '</span>').join('') + '</div>' : '') + '</div>';
  recLive();
}
function recLive() {
  const tm = $('.tm', recSlot), lv = $('.live', recSlot);
  if (!REC || !tm) return;
  if (REC.on) tm.textContent = fmt((Date.now() - REC.t0) / 1000);
  if (lv) { lv.innerHTML = escHtml(REC.segs.map(s => s.text).join(' ')) + (REC.interim ? ' <i>' + escHtml(REC.interim) + '</i>' : ''); lv.scrollTop = lv.scrollHeight; }
}
setInterval(recLive, 400);

function recSave() {
  if (!REC || REC.on) return;
  if (!REC.blob) return setTimeout(recSave, 300);
  REC.err = ''; REC.saving = true; recRender();
  const pins = REC.pins.map(p => Object.assign({}, p, { near: nearText(REC.segs, p.t) }));
  const text = REC.segs.map(s => s.text).join(' ');
  fetch(API + '/audio', { method: 'POST', headers: { 'Content-Type': REC.blob.type || 'audio/webm' }, body: REC.blob })
    .then(r => { if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(a => api('POST', '', {
      page: PAGE, kind: 'voice', url: location.pathname + location.search, vw: document.documentElement.clientWidth, vh: innerHeight, scrollY: Math.round(scrollY),
      comment: text || '(voice note: no transcript yet, ' + fmt(REC.dur) + ', ' + pins.length + ' pin' + (pins.length === 1 ? '' : 's') + ')',
      transcript: text, segments: REC.segs, duration: round(REC.dur, 1), audio: a.file, pins
    }))
    .then(n => { notes.push(n); lastJson = JSON.stringify(notes); seen[n.id] = 1; store.set('fb-seen', seen); REC = null; recSlot.innerHTML = ''; selId = n.id; renderNotes(); placePins(); })
    .catch(() => { REC.saving = false; REC.err = 'Could not save. The recording is kept here.'; recRender(); });
}
/* the words spoken in the 8 seconds either side of a pin */
function nearText(segs, t) { return segs.filter(s => s.t1 >= t - 8 && s.t0 <= t + 8).map(s => s.text).join(' ').slice(0, 600); }

/* ---------- saved voice notes ---------- */
const audioUrl = n => BASE + '/' + n.audio;
function voiceBody(n) {
  const segs = n.segments || [], pins = n.pins || [];
  const items = segs.map(s => ({ t: s.t0, seg: s })).concat(pins.map((p, i) => ({ t: p.t, pin: p, i }))).sort((a, b) => a.t - b.t || (a.pin ? 1 : -1));
  let h2 = '<div class="vt">' + (n.audio ? '<audio controls preload="metadata" src="' + escHtml(audioUrl(n)) + '"></audio>' : '');
  h2 += items.map(x => x.seg
    ? '<div class="seg2"><button data-v="seek" data-t="' + x.seg.t0 + '">' + fmt(x.seg.t0) + '</button><span>' + escHtml(x.seg.text) + '</span></div>'
    : '<div class="pr" data-v="pin" data-i="' + x.i + '" title="Show on the page"><i class="vn">' + x.pin.n + '</i><span>' + fmt(x.pin.t) + '</span><code>' + escHtml(x.pin.selector.split(' > ').pop()) + '</code></div>').join('');
  if (!segs.length && n.transcript) h2 += '<p style="margin:0 0 6px;font-size:12.5px;line-height:1.5">' + escHtml(n.transcript) + '</p>';
  h2 += '<details' + (n.transcript ? '' : ' open') + '><summary>' + (n.transcript ? 'Edit transcript' : 'No transcript. Type or paste what was said') + '</summary><textarea data-tx aria-label="Transcript">' + escHtml(n.transcript || '') + '</textarea>' +
    '<div class="na"><button class="btn pri" data-v="savetx">Save transcript</button></div></details></div>';
  return h2;
}
function voicePinsHtml() {
  let html = '';
  const one = (n, p, el, draft) => {
    const r = el && el.getBoundingClientRect();
    if (!r || !r.width || !r.height || (!el.offsetParent && getComputedStyle(el).position !== 'fixed')) return '';
    return '<div class="pin vp' + (draft ? ' draft' : '') + '" data-vid="' + (n ? n.id : '') + '" data-vi="' + (p.n - 1) + '" style="left:' + (r.left + p.fx * r.width) + 'px;top:' + (r.top + p.fy * r.height) + 'px" title="' + (draft ? 'Pin ' + p.n + ' at ' + fmt(p.t) : 'Voice note ' + n.id + ', pin ' + p.n + ' at ' + fmt(p.t)) + '">' + p.n + '</div>';
  };
  if (REC) REC.pins.forEach((p, i) => { html += one(null, p, REC.els[i], true); });
  mine().filter(n => n.kind === 'voice' && inFilter(n, filter)).forEach(n => (n.pins || []).forEach(p => { html += one(n, p, find(p), false); }));
  return html;
}
pinsEl.addEventListener('click', e => { const p = e.target.closest && e.target.closest('.pin[data-vid]'); if (p && p.getAttribute('data-vid')) { e.stopPropagation(); selectNote(+p.getAttribute('data-vid'), true); } });

np.addEventListener('click', e => {
  const t = e.target.closest ? e.target.closest('[data-v]') : null; if (!t) return;
  const v = t.getAttribute('data-v'), c = t.closest('.nc'), id = c ? +c.getAttribute('data-id') : null, n = notes.filter(x => x.id === id)[0];
  if (v === 'rec') return recStart();
  if (v === 'rpin') return setPick('note');
  if (v === 'rstop') return recStop();
  if (v === 'rcancel') return recCancel();
  if (v === 'rretry') return recSave();
  if (v === 'rclose') { recSlot.innerHTML = ''; return; }
  if (v === 'seek') { const a = $('audio', c); if (a) { a.currentTime = +t.getAttribute('data-t'); a.play(); } return; }
  if (v === 'pin' && n) { const p = (n.pins || [])[+t.getAttribute('data-i')], el = p && find(p); if (el) flash(el); return; }
  if (v === 'savetx' && n) {
    const txt = $('textarea[data-tx]', c).value.trim();
    return patchNote(id, { transcript: txt, comment: txt || n.comment });
  }
});
