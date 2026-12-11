/* ================= design overlay: lay an exported Figma frame over the live page ================= */
const dp = $('[data-p=design]');
dp.innerHTML = '<div class="dz"><p class="di"></p>' +
  '<div class="tool" style="padding:0;border:0"><b>Show design over the page</b><input type="checkbox" class="swi" data-d="on" aria-label="Show design"></div>' +
  '<div class="mini" style="grid-template-columns:62px minmax(0,1fr) 44px"><span>Opacity</span><input type="range" min="0" max="100" data-d="op" aria-label="Design opacity"><output></output></div>' +
  '<div class="seg" data-d="mode"><button type="button" data-m="normal">Overlay</button><button type="button" data-m="difference">Difference</button></div>' +
  '<p class="hint">Overlay: the design over the site. Difference: identical pixels go black, every mismatch lights up.</p>' +
  '<div class="r1"><span class="hint">Offset</span><button class="btn sm" data-o="-10" aria-label="Up 10 pixels">&#8648;</button><button class="btn sm" data-o="-1" aria-label="Up 1 pixel">&uarr;</button><input type="number" step="1" data-d="off" class="num" aria-label="Vertical offset in pixels"><button class="btn sm" data-o="1" aria-label="Down 1 pixel">&darr;</button><button class="btn sm" data-o="10" aria-label="Down 10 pixels">&#8650;</button><button class="btn sm" data-o="reset" aria-label="Reset offset">0</button></div></div>';
const dTab = $('.tab[data-tab=design]'); dTab.hidden = true;
const dOn = $('[data-d=on]', dp), dOp = $('[data-d=op]', dp), dOut = $('output', dp), dInfo = $('.di', dp), dOffIn = $('[data-d=off]', dp);
let dState = Object.assign({ on: false, op: 50, mode: 'normal', offs: {} }, store.get('fb-design', {})), dEntry = null, dCfg = null, dImg = null;
const dOff = () => +(dState.offs && dState.offs[location.pathname]) || 0;
const dSave = () => store.set('fb-design', dState);
const normPath = p => '/' + String(p).replace(/^\/+|\/+$/g, '').toLowerCase();
function dFile() { const bp = (dCfg && dCfg.breakpoint) || 768, mobile = innerWidth < bp; return mobile ? (dEntry.mobile || dEntry.desktop) : (dEntry.desktop || dEntry.mobile); }
function dMeasure() {
  if (!dImg || !dImg.naturalWidth) return;
  const sc = dEntry.scale || 1, w = dImg.naturalWidth / sc, hh = dImg.naturalHeight / sc, cw = document.documentElement.clientWidth;
  dImg.style.width = w + 'px'; dImg.style.left = Math.max(0, (cw - w) / 2) + 'px'; dImg.style.top = dOff() + 'px';
  const was = dImg.style.display; dImg.style.display = 'none';
  const ph = Math.round(document.documentElement.scrollHeight / pz); dImg.style.display = was;
  const diff = ph - Math.round(hh), ok = Math.abs(diff) <= 2;
  dInfo.innerHTML = escHtml((dEntry.label || 'Design') + ' · ' + Math.round(w) + ' × ' + Math.round(hh)) + ' · page ' + ph + ' px tall: <b class="' + (ok ? 'ok' : '') + '">' + (ok ? 'same height' : (diff > 0 ? '+' : '') + diff + ' px') + '</b>' +
    (Math.abs(cw - w) > 1 ? '<br>Viewport is ' + cw + ' px wide, design is ' + Math.round(w) + ' px: resize the window to match.' : '');
}
function dApply() {
  if (!dEntry) return;
  dOn.checked = dState.on; dOp.value = dState.op; dOut.textContent = dState.op + '%'; dOffIn.value = dOff();
  $$('[data-d=mode] button', dp).forEach(b => b.setAttribute('aria-pressed', b.getAttribute('data-m') === dState.mode));
  if (!dState.on) { if (dImg) dImg.style.display = 'none'; return; }
  if (!dImg) {
    dImg = h('img', { alt: '', id: 'fb-design' });
    dImg.style.cssText = 'position:absolute;top:0;left:0;max-width:none;height:auto;z-index:2147482000;pointer-events:none;user-select:none';
    dImg.addEventListener('load', dMeasure);
    document.documentElement.appendChild(dImg);
  }
  const src = BASE + '/_feedback/designs/' + dFile();
  if (dImg.getAttribute('data-src') !== src) { dImg.setAttribute('data-src', src); dImg.src = src; }
  dImg.style.display = 'block'; dImg.style.opacity = dState.op / 100; dImg.style.mixBlendMode = dState.mode === 'difference' ? 'difference' : 'normal';
  dMeasure();
}
dOn.addEventListener('change', () => { dState.on = dOn.checked; dSave(); dApply(); });
dOp.addEventListener('input', () => { dState.op = +dOp.value; dSave(); dApply(); });
function setOff(v) { dState.offs = dState.offs || {}; dState.offs[location.pathname] = Math.round(v) || 0; dSave(); dApply(); }
dp.addEventListener('click', e => {
  const t = e.target.closest ? e.target.closest('button') : null; if (!t) return;
  if (t.hasAttribute('data-m')) { dState.mode = t.getAttribute('data-m'); dSave(); dApply(); }
  if (t.hasAttribute('data-o')) { const o = t.getAttribute('data-o'); setOff(o === 'reset' ? 0 : dOff() + (+o)); }
});
dOffIn.addEventListener('input', () => setOff(+dOffIn.value));
dp.addEventListener('keydown', e => e.stopPropagation());
addEventListener('load', () => { if (dState.on && dEntry) dMeasure(); });
function loadDesigns() {
  fetch(BASE + '/_feedback/designs/designs.json').then(r => { if (!r.ok) throw new Error(); return r.json(); }).then(cfg => {
    const e = cfg && cfg.pages && cfg.pages[normPath(location.pathname)];
    if (!e) return;
    dCfg = cfg; dEntry = e; dTab.hidden = false; dApply();
  }).catch(() => { /* no designs for this project */ });
}
