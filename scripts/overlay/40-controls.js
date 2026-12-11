/* ================= control factory: every tweak widget is declared as data and built from here ================= */
const CT = {};
const KW = ['auto', 'none', 'fit-content', 'min-content', 'max-content', 'normal'];
const twSyncSoon = raf(() => twSyncAll());
function twSyncAll(force) {
  TW.ctl = TW.ctl.filter(c => c.el.isConnected);
  TW.ctl.forEach(c => { if (!force && c.el.contains(root.activeElement)) return; try { c.sync(); } catch (err) { console.error('[feedback] control sync failed', err); } });
}
const own = (ctx, p, t) => { const r = getRule(t || ctx.t()); return r ? r.d[p] : undefined; };
const put = (ctx, p, v, t) => { setDecl(t || ctx.t(), p, v); twSyncSoon(); };
const propsOf = d => (d.props || [d.prop]).concat(d.also || []).filter(Boolean);

/* register a control: handles reset button, "modified" dot, conditional visibility and syncing */
function reg(d, ctx, rootEl, rowEl, sync) {
  TW.ctl.push({
    el: rootEl,
    sync() {
      const e = ctx.el(), r = getRule(ctx.t());
      rowEl.classList.toggle('mod', !!r && propsOf(d).some(p => p in r.d));
      if (d.show) { const c = e && getComputedStyle(e); rootEl.hidden = !(e && d.show(c, e)); }
      if (e) sync(e, e && getComputedStyle(e));
    }
  });
  return rootEl;
}
function resetBtn(d, ctx) {
  return h('button', { class: 'rs', type: 'button', title: 'Reset to the page value', 'aria-label': 'Reset ' + d.label, html: ic('reset', 12), onclick: () => { propsOf(d).forEach(p => setDecl(ctx.t(), p, null)); twSyncAll(true); } });
}
function row(d, ctx, content, cls) {
  const r = h('div', { class: 'ctl ' + (cls || '') }, h('label', { text: d.label, title: d.prop || d.label }), content, resetBtn(d, ctx));
  return r;
}
function wideRow(d, ctx, body) {
  return h('div', { class: 'ctl wide' }, h('div', { class: 'top' }, h('label', { text: d.label }), resetBtn(d, ctx)), body);
}
function nudge(inp) {
  inp.addEventListener('keydown', e => {
    if (!e.shiftKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    inp.value = round((parseFloat(inp.value) || 0) + (e.key === 'ArrowUp' ? 1 : -1) * 10 * (parseFloat(inp.step) || 1), 3);
    inp.dispatchEvent(new Event('input', { bubbles: true }));
  });
}
function splitTop(s) { // split on commas outside brackets
  const out = []; let d = 0, cur = '';
  for (const ch of s) { if (ch === '(') d++; if (ch === ')') d--; if (ch === ',' && !d) { out.push(cur.trim()); cur = ''; } else cur += ch; }
  if (cur.trim()) out.push(cur.trim());
  return out;
}

/* ---------- range: slider + number (+ unit) ---------- */
CT.range = (d, ctx) => {
  const baseUnit = d.unit != null ? d.unit : (d.num ? '' : 'px');
  let unit = baseUnit, lastNum = d.def || 0;
  const rng = h('input', { type: 'range', min: d.min, max: d.max, step: d.step || 1, 'aria-label': d.label });
  const num = h('input', { type: 'number', class: 'num', step: d.step || 1, 'aria-label': d.label + ' value' });
  const us = d.units ? h('select', { class: 'un', 'aria-label': d.label + ' unit' }, d.units.map(u => h('option', { value: u, text: u }))) : null;
  const tail = us || (baseUnit && !d.noUnit ? h('span', { class: 'hint', text: baseUnit === 'lh' ? '×' : baseUnit }) : null);
  const bounds = (u, e) => {
    if (d.num || u === baseUnit || !e) return [d.min, d.max, d.step || 1];
    const f = x => fromPx(toPx(x, baseUnit, d.prop, e), u, d.prop, e);
    return [round(f(d.min), 2), round(f(d.max), 1), u === 'rem' || u === 'em' ? .05 : u === 'px' ? 1 : .5];
  };
  const write = v => {
    if (d.multi) d.multi(v, unit).forEach(pr => setDecl(ctx.t(), pr[0], pr[1]));
    else setDecl(ctx.t(), d.prop, KW.indexOf(unit) > -1 ? unit : d.out ? d.out(v, unit) : (d.num || unit === 'lh' || unit === '') ? String(v) : v + unit);
    if (d.viz) showViz();
    twSyncSoon();
  };
  const setBounds = (u, e) => { const b = bounds(u, e); rng.min = b[0]; rng.max = b[1]; rng.step = b[2]; num.step = b[2]; };
  rng.addEventListener('input', () => { num.value = rng.value; lastNum = +rng.value; write(+rng.value); });
  num.addEventListener('input', () => { const v = parseFloat(num.value); if (!isNaN(v)) { rng.value = v; lastNum = v; write(v); } });
  rng.addEventListener('dblclick', () => { propsOf(d).forEach(p => setDecl(ctx.t(), p, null)); twSyncAll(true); });
  nudge(num);
  if (us) us.addEventListener('change', () => {
    const nu = us.value, e = ctx.el();
    if (KW.indexOf(nu) > -1) { unit = nu; write(0); }
    else {
      const old = KW.indexOf(unit) > -1 ? baseUnit || 'px' : unit;
      const px = toPx(+num.value || 0, old, d.prop, e); unit = nu;
      const v = round(fromPx(px, nu, d.prop, e), nu === 'px' ? 0 : 2);
      setBounds(nu, e); num.value = v; rng.value = v; lastNum = v; write(v);
    }
    rng.disabled = num.disabled = KW.indexOf(unit) > -1;
  });
  const rootEl = row(d, ctx, h('div', { class: 'r1' }, rng, num, tail), 'rng');
  const lab = $('label', rootEl);
  lab.addEventListener('pointerdown', e => {
    if (rng.disabled) return;
    const x0 = e.clientX, v0 = parseFloat(num.value) || 0, st = parseFloat(rng.step) || 1;
    lab.setPointerCapture(e.pointerId);
    const mv = ev => { const v = round(v0 + Math.round((ev.clientX - x0) / 4) * st * (ev.shiftKey ? 10 : ev.altKey ? .1 : 1), 3); num.value = v; rng.value = v; lastNum = v; write(v); };
    const up = () => { lab.removeEventListener('pointermove', mv); lab.removeEventListener('pointerup', up); };
    lab.addEventListener('pointermove', mv); lab.addEventListener('pointerup', up);
  });
  return reg(d, ctx, rootEl, rootEl, (e, c) => {
    const o = own(ctx, d.prop), os = o == null ? null : String(o).trim();
    let v, u = unit;
    const m = os && /^(-?[\d.]+)([a-z%]*)$/.exec(os);
    if (os && KW.indexOf(os) > -1) { u = os; v = lastNum; }
    else if (m) { v = +m[1]; u = m[2] || (d.num ? '' : unit === 'lh' ? 'lh' : unit); if (!m[2] && !d.num && unit !== 'lh') u = baseUnit; }
    else {
      const raw = c.getPropertyValue(d.prop).trim();
      if (d.units && KW.indexOf(raw) > -1 && d.units.indexOf(raw) > -1) { u = raw; v = lastNum; }
      else {
      if (KW.indexOf(u) > -1) u = baseUnit || 'px';
      if (d.get) v = d.get(c, e, u);
      if (v == null || isNaN(v)) { const px = parseFloat(c.getPropertyValue(d.prop)); const b = isNaN(px) ? (d.def || 0) : px; v = d.num ? b : round(fromPx(b, u, d.prop, e), 3); }
      }
    }
    unit = u;
    if (us) { if (![].some.call(us.options, op => op.value === u)) us.append(h('option', { value: u, text: u })); us.value = u; }
    setBounds(u, e);
    rng.value = v; num.value = round(v, 3);
    rng.disabled = num.disabled = KW.indexOf(u) > -1;
    if (KW.indexOf(u) === -1) lastNum = v;
  });
};

/* ---------- colour ---------- */
CT.color = (d, ctx) => {
  const sw = h('input', { type: 'color', class: 'sw', 'aria-label': d.label + ' colour picker' });
  const hx = h('input', { class: 'hex', spellcheck: 'false', 'aria-label': d.label + ' colour value' });
  const al = h('input', { type: 'range', min: 0, max: 100, class: 'al', title: 'Opacity', 'aria-label': d.label + ' opacity' });
  let cur = [0, 0, 0, 1];
  const emit = () => put(ctx, d.prop, cur[3] >= 1 ? toHex(cur) : 'rgba(' + cur.slice(0, 3).map(Math.round).join(',') + ',' + round(cur[3], 2) + ')');
  const setC = c => { cur = c; sw.value = toHex(c); hx.value = c[3] >= 1 ? toHex(c) : 'rgba(' + c.slice(0, 3).join(',') + ',' + round(c[3], 2) + ')'; al.value = Math.round(c[3] * 100); };
  sw.addEventListener('input', () => { const c = rgba(sw.value); setC([c[0], c[1], c[2], cur[3]]); emit(); });
  al.addEventListener('input', () => { cur = [cur[0], cur[1], cur[2], al.value / 100]; setC(cur); emit(); });
  hx.addEventListener('change', () => {
    let v = hx.value.trim(); if (/^[0-9a-f]{3,8}$/i.test(v)) v = '#' + v;
    const c = v && rgba(v); if (!c) { twSyncAll(true); return; }
    setC(c); put(ctx, d.prop, v);
  });
  const eye = window.EyeDropper ? h('button', { class: 'rs', type: 'button', style: { visibility: 'visible' }, title: 'Pick a colour from anywhere on screen', 'aria-label': 'Eyedropper', html: ic('pipette', 14), onclick: () => { new EyeDropper().open().then(r => { const c = rgba(r.sRGBHex); setC(c); put(ctx, d.prop, r.sRGBHex); }).catch(() => { /* cancelled */ }); } }) : null;
  const rowEl = row(d, ctx, h('div', { class: 'r1' }, sw, hx, al, eye), 'col');
  const rootEl = h('div', {}, rowEl);
  const toks = TOKENS.filter(t => t.type === 'color').slice(0, 14);
  if (toks.length && !d.noTokens) rootEl.append(h('div', { class: 'tkrow' }, toks.map(t => h('button', { class: 'tk', type: 'button', title: t.name + '  ' + t.value, 'aria-label': 'Use ' + t.name, style: { background: t.value }, onclick: () => { const c = rgba(t.value); if (c) setC(c); put(ctx, d.prop, 'var(' + t.name + ')'); } }))));
  return reg(d, ctx, rootEl, rowEl, (e, c) => {
    const o = own(ctx, d.prop);
    const col = rgba(o != null ? o : c.getPropertyValue(d.prop)) || [0, 0, 0, 0];
    setC(col);
    if (o != null && !/^(#|rgb)/i.test(o)) hx.value = o;
  });
};

/* ---------- select / segmented / chips / quick ---------- */
CT.select = (d, ctx) => {
  const s = h('select', { class: 'fw', 'aria-label': d.label }, d.opts.map(o => { const a = Array.isArray(o) ? o : [o, o]; return h('option', { value: a[0], text: a[1] }); }));
  s.addEventListener('change', () => put(ctx, d.prop, s.value));
  const rootEl = row(d, ctx, s);
  return reg(d, ctx, rootEl, rootEl, (e, c) => {
    const o = own(ctx, d.prop); let v = String(o != null ? o : (d.get ? d.get(c, e) : c.getPropertyValue(d.prop))).trim();
    if (![].some.call(s.options, op => op.value === v)) s.append(h('option', { value: v, text: v }));
    s.value = v;
  });
};
CT.seg = (d, ctx) => {
  const bs = d.opts.map(o => { const a = Array.isArray(o) ? o : [o, o]; return h('button', { type: 'button', 'data-v': a[0], 'aria-pressed': 'false', title: a[0], text: a[1], onclick: () => put(ctx, d.prop, a[0]) }); });
  const rootEl = row(d, ctx, h('div', { class: 'seg' }, bs));
  return reg(d, ctx, rootEl, rootEl, (e, c) => { const o = own(ctx, d.prop); const v = String(o != null ? o : c.getPropertyValue(d.prop)).trim(); bs.forEach(b => b.setAttribute('aria-pressed', b.getAttribute('data-v') === v)); });
};
CT.chips = (d, ctx) => {
  const tgt = it => { const t = ctx.t(); return it.media != null ? { sel: t.sel, media: it.media, state: t.state } : t; };
  const bs = d.items.map(it => h('button', { class: 'chp', type: 'button', 'aria-pressed': 'false', text: it.l, title: it.tip || '', onclick: () => {
    const t = tgt(it), on = isOn(it);
    if (it.set) it.set.forEach((pr, i) => setDecl(t, pr[0], on ? (it.unset ? it.unset[i][1] : null) : pr[1]));
    else setDecl(t, it.p, on ? (it.off == null ? null : it.off) : it.on);
    twSyncAll(true);
  } }));
  const isOn = it => {
    const e = ctx.el(); if (!e) return false;
    const t = tgt(it), r = getRule(t), p = it.p || it.set[0][0];
    const v = r && p in r.d ? r.d[p] : (it.media != null ? null : getComputedStyle(e).getPropertyValue(p));
    const want = it.on != null ? it.on : it.set[0][1];
    return v != null && (it.re ? it.re.test(v) : String(v).trim() === String(want));
  };
  const rootEl = h('div', { class: 'ctl wide' }, d.label ? h('div', { class: 'top' }, h('label', { text: d.label })) : '', h('div', { class: 'chips' }, bs));
  return reg(d, ctx, rootEl, rootEl, () => { d.items.forEach((it, i) => bs[i].setAttribute('aria-pressed', isOn(it))); });
};
/* quick: one-click presets that write several declarations (item = [label, [[prop, value, state?], ...]]) */
CT.quick = (d, ctx) => {
  const bs = d.items.map(it => h('button', { class: 'chp', type: 'button', text: it[0], onclick: () => {
    const t = ctx.t();
    if (it[1] === 'clear-states') { Object.keys(TW.rules).forEach(k => { const r = TW.rules[k]; if (r.sel === t.sel && r.media === t.media && r.state !== 'normal') Object.keys(r.d).forEach(p => setDecl(r, p, null)); }); }
    else it[1].forEach(pr => setDecl({ sel: t.sel, media: t.media, state: pr[2] || t.state }, pr[0], pr[1]));
    twSyncAll(true);
  } }));
  const rootEl = h('div', { class: 'ctl wide' }, d.label ? h('div', { class: 'top' }, h('label', { text: d.label })) : '', h('div', { class: 'chips' }, bs));
  return reg(d, ctx, rootEl, rootEl, () => { });
};
CT.text = (d, ctx) => {
  const i = h('input', { class: 'fw', placeholder: d.ph || '', spellcheck: 'false', 'aria-label': d.label, style: { width: '100%' } });
  i.addEventListener('change', () => put(ctx, d.prop, i.value.trim() || null));
  const rootEl = row(d, ctx, i);
  return reg(d, ctx, rootEl, rootEl, (e, c) => { const o = own(ctx, d.prop); i.value = o != null ? o : c.getPropertyValue(d.prop).trim(); });
};

/* ---------- four values around a box (margin, padding, radius, border width, offsets) ---------- */
CT.box4 = (d, ctx) => {
  const key = 'lk:' + d.id; let linked = UI.sec[key] != null ? UI.sec[key] : !!d.linked;
  const pos = d.corners ? [[1, 1], [1, 3], [3, 3], [3, 1]] : [[1, 2], [2, 3], [3, 2], [2, 1]];
  const names = d.corners ? ['TL', 'TR', 'BR', 'BL'] : ['Top', 'Right', 'Bottom', 'Left'];
  const ins = d.props.map((p, i) => {
    const inp = h('input', { type: 'number', class: 'num', min: d.min, max: d.max, step: 1, 'aria-label': d.label + ' ' + names[i], title: names[i], style: { gridRow: pos[i][0], gridColumn: pos[i][1] } });
    inp.addEventListener('input', () => {
      const v = parseFloat(inp.value); if (isNaN(v)) return;
      (linked ? d.props : [p]).forEach((pp, j) => { setDecl(ctx.t(), pp, v + 'px'); });
      if (linked) ins.forEach(x => { x.value = v; });
      if (d.after) d.after(ctx);
      if (d.viz) showViz();
      twSyncSoon();
    });
    nudge(inp);
    return inp;
  });
  const lk = h('button', { class: 'lk', type: 'button', title: 'Link all four', 'aria-label': 'Link all four values', 'aria-pressed': String(linked), html: ic('link', 14), style: { gridRow: 2, gridColumn: 2 }, onclick: () => { linked = !linked; UI.sec[key] = linked; saveUI(); lk.setAttribute('aria-pressed', String(linked)); } });
  const grid = h('div', { class: 'b4' }, ins, d.corners ? '' : lk);
  if (d.corners) grid.append(lk);
  const rootEl = wideRow(d, ctx, grid);
  return reg(d, ctx, rootEl, rootEl, (e, c) => { ins.forEach((inp, i) => { const o = own(ctx, d.props[i]); const v = o != null ? parseFloat(o) : parseFloat(c.getPropertyValue(d.props[i])); inp.value = isNaN(v) ? 0 : round(v, 1); }); });
};

/* ---------- font family ---------- */
CT.font = (d, ctx) => {
  const sel = h('select', { class: 'fw', 'aria-label': d.label });
  const cust = h('input', { class: 'fw fontp', placeholder: 'or type a stack: "Inter", sans-serif', spellcheck: 'false', 'aria-label': 'Custom font stack', style: { width: '100%', marginTop: '4px' } });
  const fam = s => String(s || '').split(',')[0].replace(/["']/g, '').trim();
  const fill = () => {
    sel.innerHTML = '';
    const g1 = h('optgroup', { label: 'On this page' }), g2 = h('optgroup', { label: 'System' }), g3 = h('optgroup', { label: 'Google Fonts (loads when picked)' });
    pageFonts().forEach(f => g1.append(h('option', { value: 'p:' + f, text: f })));
    SYSTEM_FONTS.forEach(f => g2.append(h('option', { value: 's:' + f[1], text: f[0] })));
    GFONTS.forEach(f => g3.append(h('option', { value: 'g:' + f[0], text: f[0] })));
    sel.append(h('option', { value: '', text: '(current)' }), g1, g2, g3);
  };
  fill();
  sel.addEventListener('change', () => {
    const v = sel.value; if (!v) return;
    const k = v.slice(0, 2), name = v.slice(2);
    if (k === 'g:') { const f = GFONTS.filter(x => x[0] === name)[0]; ensureFont(name, f[1]); document.fonts.load('16px "' + name + '"').then(twSyncSoon); put(ctx, d.prop, '"' + name + '",' + ({ s: 'sans-serif', r: 'serif', m: 'monospace', d: 'sans-serif', h: 'cursive' }[f[2]] || 'sans-serif')); }
    else if (k === 's:') put(ctx, d.prop, name);
    else put(ctx, d.prop, '"' + name + '",' + 'sans-serif');
  });
  cust.addEventListener('change', () => { const v = cust.value.trim(); if (v) { const f = fam(v); const g = GFONTS.filter(x => x[0].toLowerCase() === f.toLowerCase())[0]; if (g) { ensureFont(g[0], g[1]); } put(ctx, d.prop, v); } });
  const rootEl = h('div', {}, row(d, ctx, sel));
  rootEl.append(h('div', { style: { padding: '0 12px 4px 98px' } }, cust));
  return reg(d, ctx, rootEl, rootEl.firstChild, (e, c) => {
    const o = own(ctx, d.prop), cur = o != null ? o : c.getPropertyValue(d.prop), f = fam(cur);
    const opt = [].filter.call(sel.options, op => op.value === 'g:' + f || op.value === 'p:' + f)[0];
    if (opt) sel.value = opt.value; else { sel.value = ''; sel.options[0].textContent = f ? f + ' (current)' : '(current)'; }
    cust.value = o != null ? o : '';
    if (document.activeElement !== cust) { /* keep text */ }
  });
};

/* ---------- shadow builder (box-shadow / text-shadow) ---------- */
const BOX_SHADOWS = [['None', 'none'], ['Subtle', '0 1px 2px rgba(0,0,0,.08)'], ['Soft', '0 4px 12px rgba(0,0,0,.12)'], ['Card', '0 1px 3px rgba(0,0,0,.12), 0 8px 24px rgba(0,0,0,.10)'],
  ['Layered', '0 1px 1px rgba(0,0,0,.08), 0 2px 2px rgba(0,0,0,.08), 0 4px 4px rgba(0,0,0,.08), 0 8px 8px rgba(0,0,0,.08), 0 16px 16px rgba(0,0,0,.08)'], ['Lifted', '0 24px 40px -12px rgba(0,0,0,.38)'],
  ['Hard', '6px 6px 0 0 rgba(0,0,0,1)'], ['Glow', '0 0 24px 2px rgba(236,9,141,.55)'], ['Inner', 'inset 0 2px 8px rgba(0,0,0,.28)'], ['Neumorphic', '8px 8px 18px rgba(0,0,0,.16), -8px -8px 18px rgba(255,255,255,.9)']];
const TEXT_SHADOWS = [['None', 'none'], ['Soft', '0 1px 3px rgba(0,0,0,.35)'], ['Lift', '0 2px 12px rgba(0,0,0,.45)'], ['Hard', '2px 2px 0 rgba(0,0,0,.85)'], ['Glow', '0 0 14px rgba(255,255,255,.95)'],
  ['Neon', '0 0 4px rgba(255,255,255,1), 0 0 14px rgba(255,0,200,.9), 0 0 30px rgba(255,0,200,.7)'], ['Emboss', '0 1px 0 rgba(255,255,255,.65)'], ['Long', '1px 1px 0 rgba(0,0,0,.3), 2px 2px 0 rgba(0,0,0,.3), 3px 3px 0 rgba(0,0,0,.3), 4px 4px 0 rgba(0,0,0,.3), 5px 5px 0 rgba(0,0,0,.3)']];
function parseShadow(s) {
  if (!s || s === 'none') return [];
  return splitTop(s).map(part => {
    const inset = /\binset\b/.test(part), cm = /(rgba?\([^)]*\)|color\([^)]*\)|oklch\([^)]*\)|#[0-9a-f]{3,8})/i.exec(part);
    const col = (cm && rgba(cm[0])) || [0, 0, 0, .25];
    const n = part.replace(cm ? cm[0] : '', '').replace('inset', '').match(/-?\d*\.?\d+/g) || [];
    return { x: +n[0] || 0, y: +n[1] || 0, b: +n[2] || 0, s: +n[3] || 0, c: col.slice(0, 3), a: col[3], i: inset };
  });
}
CT.shadow = (d, ctx) => {
  const text = !!d.text; let L = [], ai = 0;
  const str = () => !L.length ? 'none' : L.map(l => (l.i ? 'inset ' : '') + l.x + 'px ' + l.y + 'px ' + l.b + 'px ' + (text ? '' : l.s + 'px ') + 'rgba(' + l.c.map(Math.round).join(',') + ',' + round(l.a, 2) + ')').join(', ');
  const emit = () => { put(ctx, d.prop, str()); };
  const NEW = () => ({ x: 0, y: text ? 1 : 4, b: text ? 2 : 12, s: 0, c: [0, 0, 0], a: .25, i: false });
  const presets = h('div', { class: 'chips' }, (text ? TEXT_SHADOWS : BOX_SHADOWS).map(p => h('button', { class: 'chp', type: 'button', text: p[0], onclick: () => { L = parseShadow(p[1]); ai = 0; emit(); build(); } })));
  const layers = h('div', { class: 'lay' });
  const grid = h('div', { class: 'mini' });
  const mk = (k, l, mn, mx, st) => {
    const r = h('input', { type: 'range', min: mn, max: mx, step: st || 1, 'aria-label': l }), n = h('input', { type: 'number', class: 'num', step: st || 1, 'aria-label': l + ' value' });
    const f = v => { if (!L[ai]) return; L[ai][k] = v; emit(); };
    r.addEventListener('input', () => { n.value = r.value; f(+r.value); });
    n.addEventListener('input', () => { const v = parseFloat(n.value); if (!isNaN(v)) { r.value = v; f(v); } });
    grid.append(h('span', { text: l }), r, n);
    return { r, n, k };
  };
  const rs = [mk('x', 'Offset X', -80, 80), mk('y', 'Offset Y', -80, 80), mk('b', 'Blur', 0, 120)].concat(text ? [] : [mk('s', 'Spread', -60, 80)]);
  const sw = h('input', { type: 'color', class: 'sw', 'aria-label': 'Shadow colour' });
  const al = h('input', { type: 'range', min: 0, max: 100, class: 'al', 'aria-label': 'Shadow opacity', title: 'Opacity' });
  const ins = h('button', { class: 'chp', type: 'button', text: 'Inset', 'aria-pressed': 'false', onclick: () => { if (!L[ai]) return; L[ai].i = !L[ai].i; emit(); build(); } });
  sw.addEventListener('input', () => { const c = rgba(sw.value); if (L[ai]) { L[ai].c = c.slice(0, 3); emit(); } });
  al.addEventListener('input', () => { if (L[ai]) { L[ai].a = al.value / 100; emit(); } });
  const colRow = h('div', { class: 'r1', style: { marginTop: '6px' } }, h('span', { class: 'hint', text: 'Colour' }), sw, al, text ? '' : ins);
  const body = h('div', {}, presets, layers, grid, colRow);
  function build() {
    layers.innerHTML = '';
    L.forEach((l, i) => layers.append(h('button', { class: 'chp', type: 'button', text: String(i + 1), 'aria-pressed': String(i === ai), onclick: () => { ai = i; build(); } })));
    layers.append(h('button', { class: 'chp', type: 'button', text: '+ layer', onclick: () => { if (L.length < 5) { L.push(NEW()); ai = L.length - 1; emit(); build(); } } }));
    if (L.length) layers.append(h('button', { class: 'chp', type: 'button', text: '− remove', onclick: () => { L.splice(ai, 1); ai = Math.max(0, ai - 1); emit(); build(); } }));
    grid.hidden = colRow.hidden = !L.length;
    const l = L[ai]; if (!l) return;
    rs.forEach(x => { x.r.value = l[x.k]; x.n.value = l[x.k]; });
    sw.value = toHex(l.c.concat(1)); al.value = Math.round(l.a * 100); ins.setAttribute('aria-pressed', String(!!l.i));
  }
  const rootEl = wideRow(d, ctx, body);
  return reg(d, ctx, rootEl, rootEl, (e, c) => {
    const o = own(ctx, d.prop);
    L = parseShadow(o != null ? o : c.getPropertyValue(d.prop)).slice(0, 5); ai = clamp(ai, 0, Math.max(0, L.length - 1)); build();
  });
};

/* ---------- compose: several sliders -> one function-list property (filter, backdrop-filter, transform, translate) ---------- */
CT.compose = (d, ctx) => {
  let V = {}; const def = () => { const o = {}; d.parts.forEach(p => { o[p.k] = p.def; }); return o; };
  const generic = v => d.parts.filter(p => p.fn && v[p.k] !== p.def).map(p => p.fn + '(' + v[p.k] + (p.u || '') + ')').join(' ');
  const build = v => (d.build ? d.build(v) : generic(v)) || null;
  const emit = () => put(ctx, d.prop, build(V) || (d.none || 'none'));
  const parse = s => {
    const v = def(); if (!s || s === 'none') return v;
    d.parts.forEach(p => { if (!p.fn) return; const m = new RegExp(p.fn.replace('-', '\-') + '\(\s*(-?[\d.]+)').exec(s); if (m) v[p.k] = +m[1]; });
    return d.parse ? Object.assign(v, d.parse(s)) : v;
  };
  const grid = h('div', { class: 'mini' });
  const ws = d.parts.map(p => {
    const r = h('input', { type: 'range', min: p.min, max: p.max, step: p.step || 1, 'aria-label': p.l }), n = h('input', { type: 'number', class: 'num', step: p.step || 1, 'aria-label': p.l + ' value' });
    const f = v => { V[p.k] = v; emit(); };
    r.addEventListener('input', () => { n.value = r.value; f(+r.value); });
    n.addEventListener('input', () => { const v = parseFloat(n.value); if (!isNaN(v)) { r.value = v; f(v); } });
    r.addEventListener('dblclick', () => { r.value = n.value = p.def; f(p.def); });
    grid.append(h('span', { text: p.l }), r, n);
    return { p, r, n };
  });
  const quick = d.quick ? h('div', { class: 'chips', style: { marginBottom: '4px' } }, d.quick.map(q => h('button', { class: 'chp', type: 'button', text: q[0], onclick: () => { V = Object.assign(def(), q[1]); emit(); ws.forEach(w => { w.r.value = w.n.value = V[w.p.k]; }); } }))) : '';
  const rootEl = wideRow(d, ctx, h('div', {}, quick, grid));
  return reg(d, ctx, rootEl, rootEl, (e, c) => {
    const o = own(ctx, d.prop);
    V = parse(o != null ? o : (d.noComputed ? '' : c.getPropertyValue(d.prop)));
    ws.forEach(w => { w.r.value = V[w.p.k]; w.n.value = V[w.p.k]; });
  });
};

/* ---------- gradient builder ---------- */
const GRADS = [['Sunset', ['#ff512f', '#dd2476']], ['Ocean', ['#2193b0', '#6dd5ed']], ['Aurora', ['#00c9ff', '#92fe9d']], ['Dusk', ['#2c3e50', '#fd746c']], ['Candy', ['#ec098d', '#7b2ff7']], ['Mint', ['#d4fc79', '#96e6a1']], ['Night', ['#0f2027', '#2c5364']], ['Gold', ['#f7971e', '#ffd200']]];
CT.gradient = (d, ctx) => {
  let G = { type: 'none', angle: 135, stops: ['#ec098d', '#7b2ff7'], clip: false };
  const css = () => G.type === 'none' ? null : G.type === 'linear' ? 'linear-gradient(' + G.angle + 'deg,' + G.stops.join(',') + ')' : G.type === 'radial' ? 'radial-gradient(circle at center,' + G.stops.join(',') + ')' : 'conic-gradient(from ' + G.angle + 'deg,' + G.stops.concat(G.stops[0]).join(',') + ')';
  const emit = () => {
    put(ctx, 'background-image', css());
    const t = ctx.t();
    ['background-clip', '-webkit-background-clip'].forEach(p => setDecl(t, p, G.clip && G.type !== 'none' ? 'text' : null));
    ['color', '-webkit-text-fill-color'].forEach(p => setDecl(t, p, G.clip && G.type !== 'none' ? 'transparent' : null));
    twSyncSoon();
  };
  const type = h('select', { class: 'fw', 'aria-label': 'Gradient type' }, [['none', 'None'], ['linear', 'Linear'], ['radial', 'Radial'], ['conic', 'Conic']].map(o => h('option', { value: o[0], text: o[1] })));
  const ang = h('input', { type: 'range', min: 0, max: 360, 'aria-label': 'Gradient angle' }), angN = h('input', { type: 'number', class: 'num', 'aria-label': 'Gradient angle value' });
  const c1 = h('input', { type: 'color', class: 'sw', 'aria-label': 'Colour 1' }), c2 = h('input', { type: 'color', class: 'sw', 'aria-label': 'Colour 2' }), c3 = h('input', { type: 'color', class: 'sw', 'aria-label': 'Colour 3' });
  const has3 = h('input', { type: 'checkbox', 'aria-label': 'Third colour' });
  const clip = h('button', { class: 'chp', type: 'button', text: 'Fill the text', 'aria-pressed': 'false', title: 'Use the gradient as the text colour', onclick: () => { G.clip = !G.clip; clip.setAttribute('aria-pressed', String(G.clip)); emit(); } });
  const st = () => { G.stops = [c1.value, c2.value].concat(has3.checked ? [c3.value] : []); emit(); };
  [c1, c2, c3].forEach(c => c.addEventListener('input', st)); has3.addEventListener('change', st);
  type.addEventListener('change', () => { G.type = type.value; emit(); sync2(); });
  ang.addEventListener('input', () => { angN.value = ang.value; G.angle = +ang.value; emit(); });
  angN.addEventListener('input', () => { G.angle = +angN.value || 0; ang.value = G.angle; emit(); });
  const presets = h('div', { class: 'chips', style: { marginTop: '6px' } }, GRADS.map(g => h('button', { class: 'chp', type: 'button', text: g[0], onclick: () => { G.stops = g[1].slice(); if (G.type === 'none') G.type = 'linear'; emit(); sync2(); } })));
  const angRow = h('div', { class: 'r1', style: { marginTop: '6px' } }, h('span', { class: 'hint', text: 'Angle' }), ang, angN);
  const colRow = h('div', { class: 'r1', style: { marginTop: '6px' } }, h('span', { class: 'hint', text: 'Colours' }), c1, c2, h('label', { class: 'chk' }, has3, c3), clip);
  const body = h('div', {}, type, colRow, angRow, presets);
  function sync2() { const on = G.type !== 'none'; colRow.hidden = angRow.hidden = !on; presets.hidden = false; angRow.hidden = !(G.type === 'linear' || G.type === 'conic'); c1.value = G.stops[0]; c2.value = G.stops[1]; has3.checked = G.stops.length > 2; c3.value = G.stops[2] || '#ffffff'; c3.hidden = !has3.checked; type.value = G.type; ang.value = angN.value = G.angle; clip.setAttribute('aria-pressed', String(G.clip)); }
  const rootEl = wideRow(Object.assign({}, d, { props: ['background-image', 'background-clip', '-webkit-background-clip'] }), ctx, body);
  return reg(Object.assign({}, d, { props: ['background-image'] }), ctx, rootEl, rootEl, (e, c) => {
    const o = own(ctx, 'background-image'), s = String(o != null ? o : c.getPropertyValue('background-image'));
    const m = /^(linear|radial|conic)-gradient\(/.exec(s);
    if (m) {
      G.type = m[1]; const a = /(-?[\d.]+)deg/.exec(s); if (a && m[1] !== 'radial') G.angle = Math.round(+a[1]);
      const cols = (s.match(/rgba?\([^)]*\)|#[0-9a-f]{3,8}/gi) || []).map(x => { const r = rgba(x); return r ? toHex(r) : null; }).filter(Boolean);
      if (cols.length >= 2) G.stops = (m[1] === 'conic' && cols.length > 2 && cols[0] === cols[cols.length - 1] ? cols.slice(0, -1) : cols).slice(0, 3);
    } else G.type = 'none';
    const r = getRule(ctx.t()); G.clip = !!(r && r.d['background-clip'] === 'text') || c.webkitBackgroundClip === 'text' || c.backgroundClip === 'text';
    sync2();
  });
};

/* ---------- easing picker with a live curve ---------- */
const EASES = [['ease', 'ease'], ['linear', 'linear'], ['ease-in', 'ease-in'], ['ease-out', 'ease-out'], ['ease-in-out', 'ease-in-out'],
  ['cubic-bezier(0.12,0,0.39,0)', 'Sine in'], ['cubic-bezier(0.61,1,0.88,1)', 'Sine out'], ['cubic-bezier(0.37,0,0.63,1)', 'Sine in-out'],
  ['cubic-bezier(0.11,0,0.5,0)', 'Quad in'], ['cubic-bezier(0.5,1,0.89,1)', 'Quad out'], ['cubic-bezier(0.45,0,0.55,1)', 'Quad in-out'],
  ['cubic-bezier(0.32,0,0.67,0)', 'Cubic in'], ['cubic-bezier(0.33,1,0.68,1)', 'Cubic out'], ['cubic-bezier(0.65,0,0.35,1)', 'Cubic in-out'],
  ['cubic-bezier(0.5,0,0.75,0)', 'Quart in'], ['cubic-bezier(0.25,1,0.5,1)', 'Quart out'], ['cubic-bezier(0.76,0,0.24,1)', 'Quart in-out'],
  ['cubic-bezier(0.7,0,0.84,0)', 'Expo in'], ['cubic-bezier(0.16,1,0.3,1)', 'Expo out'], ['cubic-bezier(0.87,0,0.13,1)', 'Expo in-out'],
  ['cubic-bezier(0.36,0,0.66,-0.56)', 'Back in'], ['cubic-bezier(0.34,1.56,0.64,1)', 'Back out'], ['cubic-bezier(0.68,-0.6,0.32,1.6)', 'Back in-out'],
  ['cubic-bezier(0.2,0.8,0.2,1)', 'Smooth'], ['cubic-bezier(0.3,0,0,1)', 'Snappy'],
  ['linear(0,0.009,0.035 2.1%,0.141,0.281 6.7%,0.723 12.9%,0.938 16.7%,1.017,1.077,1.121,1.149 24.3%,1.159,1.163,1.161,1.154 29.9%,1.129 32.8%,1.051 39.6%,1.017 43.1%,0.991,0.977 51%,0.974 53.8%,0.975 57.1%,0.997 69.8%,1.003 76.9%,1.004 83.8%,1)', 'Spring'],
  ['linear(0,0.004,0.016,0.035,0.063,0.098,0.141,0.191,0.25,0.316,0.391,0.472,0.562,0.66,0.766,0.879,1 ,0.941 ,0.891 ,0.852,0.823 ,0.805,0.797,0.8,0.813,0.837,0.871,0.915,0.969,1)', 'Bounce']];
function curveSvg(v) {
  const m = /cubic-bezier\(([^)]*)\)/.exec(v), k = { ease: [.25, .1, .25, 1], linear: [0, 0, 1, 1], 'ease-in': [.42, 0, 1, 1], 'ease-out': [0, 0, .58, 1], 'ease-in-out': [.42, 0, .58, 1] }[v];
  const p = m ? m[1].split(',').map(Number) : k; if (!p || p.length < 4 || p.some(isNaN)) return '';
  const W = 64, H = 40, y = t => 8 + (1 - t) * 24, x = t => 6 + t * (W - 12);
  return '<svg class="curve" width="' + W + '" height="' + H + '" viewBox="0 0 ' + W + ' ' + H + '"><path d="M' + x(0) + ' ' + y(0) + ' L' + x(1) + ' ' + y(1) + '" stroke="currentColor" opacity=".2" fill="none"/><path d="M' + x(0) + ' ' + y(0) + ' C' + x(p[0]) + ' ' + y(p[1]) + ' ' + x(p[2]) + ' ' + y(p[3]) + ' ' + x(1) + ' ' + y(1) + '" stroke="var(--a)" stroke-width="2" fill="none"/></svg>';
}
CT.ease = (d, ctx) => {
  const s = h('select', { class: 'fw', 'aria-label': d.label }, EASES.map(o => h('option', { value: o[0], text: o[1] })));
  const cust = h('input', { class: 'fw fontp', placeholder: 'custom: cubic-bezier(.2,.8,.2,1)', spellcheck: 'false', 'aria-label': 'Custom easing', style: { width: '100%', marginTop: '4px' } });
  const pv = h('div', { style: { padding: '0 12px', textAlign: 'right', color: 'var(--mute)' } });
  s.addEventListener('change', () => put(ctx, d.prop, s.value));
  cust.addEventListener('change', () => { const v = cust.value.trim(); if (v && CSS.supports('transition-timing-function', v)) put(ctx, d.prop, v); });
  const rootEl = h('div', {}, row(d, ctx, h('div', {}, s, cust)), pv);
  return reg(d, ctx, rootEl, rootEl.firstChild, (e, c) => {
    const o = own(ctx, d.prop); let v = String(o != null ? o : c.getPropertyValue(d.prop)).split(/,(?![^(]*\))/)[0].replace(/\s+/g, '');
    if (![].some.call(s.options, op => op.value.replace(/\s+/g, '') === v)) s.append(h('option', { value: v, text: v.length > 28 ? v.slice(0, 26) + '…' : v }));
    s.value = [].filter.call(s.options, op => op.value.replace(/\s+/g, '') === v)[0].value;
    pv.innerHTML = curveSvg(v);
  });
};

/* ---------- animation builder ---------- */
const KEYFRAMES = {
  'fade-in': 'from{opacity:0}to{opacity:1}', 'slide-up': 'from{opacity:0;transform:translateY(32px)}to{opacity:1;transform:none}', 'slide-down': 'from{opacity:0;transform:translateY(-32px)}to{opacity:1;transform:none}',
  'slide-left': 'from{opacity:0;transform:translateX(40px)}to{opacity:1;transform:none}', 'slide-right': 'from{opacity:0;transform:translateX(-40px)}to{opacity:1;transform:none}',
  'zoom-in': 'from{opacity:0;transform:scale(.8)}to{opacity:1;transform:none}', 'blur-in': 'from{opacity:0;filter:blur(14px)}to{opacity:1;filter:none}',
  'flip-in': 'from{opacity:0;transform:perspective(600px) rotateX(-70deg)}to{opacity:1;transform:none}', 'bounce': '0%,100%{transform:translateY(0)}50%{transform:translateY(-18px)}',
  'pulse': '0%,100%{transform:scale(1)}50%{transform:scale(1.06)}', 'wiggle': '0%,100%{transform:rotate(-3deg)}50%{transform:rotate(3deg)}',
  'shake': '0%,100%{transform:translateX(0)}20%,60%{transform:translateX(-8px)}40%,80%{transform:translateX(8px)}', 'float': '0%,100%{transform:translateY(0)}50%{transform:translateY(-10px)}',
  'spin': 'to{transform:rotate(360deg)}', 'glow': '0%,100%{box-shadow:0 0 0 0 rgba(236,9,141,0)}50%{box-shadow:0 0 28px 6px rgba(236,9,141,.5)}'
};
kfSheet.textContent = Object.keys(KEYFRAMES).map(k => '@keyframes fb-' + k + '{' + KEYFRAMES[k] + '}').join('');
CT.anim = (d, ctx) => {
  const P = ['animation-name', 'animation-duration', 'animation-delay', 'animation-timing-function', 'animation-iteration-count', 'animation-direction', 'animation-fill-mode', 'animation-timeline', 'animation-range'];
  const A = { name: '', dur: 700, delay: 0, ease: 'cubic-bezier(0.2,0.8,0.2,1)', iter: '1', dir: 'normal', scroll: false };
  const emit = () => {
    const t = ctx.t();
    if (!A.name) { P.forEach(p => setDecl(t, p, null)); twSyncSoon(); return; }
    setDecl(t, 'animation-name', 'fb-' + A.name); setDecl(t, 'animation-fill-mode', 'both');
    setDecl(t, 'animation-timing-function', A.ease); setDecl(t, 'animation-iteration-count', A.iter); setDecl(t, 'animation-direction', A.dir);
    setDecl(t, 'animation-delay', A.scroll ? null : A.delay + 'ms');
    setDecl(t, 'animation-duration', A.scroll ? 'auto' : A.dur + 'ms');
    setDecl(t, 'animation-timeline', A.scroll ? 'view()' : null); setDecl(t, 'animation-range', A.scroll ? 'entry 0% cover 35%' : null);
    twSyncSoon();
  };
  const name = h('select', { class: 'fw', 'aria-label': 'Animation' }, [h('option', { value: '', text: 'None' })].concat(Object.keys(KEYFRAMES).map(k => h('option', { value: k, text: k.replace('-', ' ').replace(/^./, c => c.toUpperCase()) }))));
  name.addEventListener('change', () => { A.name = name.value; if (['bounce', 'pulse', 'wiggle', 'shake', 'float', 'glow'].indexOf(A.name) > -1 && A.iter === '1') A.iter = 'infinite'; if (A.name === 'spin') { A.iter = 'infinite'; A.ease = 'linear'; } emit(); sync2(); });
  const mini = (l, k, mn, mx, st, u) => { const r = h('input', { type: 'range', min: mn, max: mx, step: st, 'aria-label': l }), n = h('input', { type: 'number', class: 'num', step: st, 'aria-label': l + ' value' }); const f = v => { A[k] = v; emit(); };
    r.addEventListener('input', () => { n.value = r.value; f(+r.value); }); n.addEventListener('input', () => { const v = parseFloat(n.value); if (!isNaN(v)) { r.value = v; f(v); } });
    return { r, n, k, rows: [h('span', { text: l }), r, n] }; };
  const dur = mini('Duration ms', 'dur', 50, 5000, 50), del = mini('Delay ms', 'delay', 0, 3000, 50);
  const grid = h('div', { class: 'mini' }, dur.rows, del.rows);
  const ease = h('select', { class: 'fw', 'aria-label': 'Easing' }, EASES.map(o => h('option', { value: o[0], text: o[1] })));
  ease.addEventListener('change', () => { A.ease = ease.value; emit(); });
  const iter = h('select', { class: 'fw', 'aria-label': 'Repeat' }, [['1', 'Play once'], ['2', 'Twice'], ['3', '3 times'], ['infinite', 'Loop forever']].map(o => h('option', { value: o[0], text: o[1] })));
  iter.addEventListener('change', () => { A.iter = iter.value; emit(); });
  const dir = h('select', { class: 'fw', 'aria-label': 'Direction' }, [['normal', 'Forwards'], ['reverse', 'Backwards'], ['alternate', 'Ping-pong'], ['alternate-reverse', 'Ping-pong reverse']].map(o => h('option', { value: o[0], text: o[1] })));
  dir.addEventListener('change', () => { A.dir = dir.value; emit(); });
  const scr = h('button', { class: 'chp', type: 'button', text: 'Play on scroll into view', 'aria-pressed': 'false', title: 'Scroll-driven: the animation follows the element as it enters the viewport', onclick: () => { A.scroll = !A.scroll; emit(); sync2(); } });
  const rep = h('button', { class: 'btn sm', type: 'button', html: ic('play', 12) + 'Replay', onclick: () => { const e = ctx.el(); if (e) e.getAnimations().forEach(a => { a.currentTime = 0; a.play(); }); } });
  const sel2 = (l, el) => h('div', { class: 'r1', style: { marginTop: '5px' } }, h('span', { class: 'hint', style: { width: '62px' }, text: l }), el);
  const body = h('div', {}, name, h('div', { class: 'opts' }, grid, sel2('Easing', ease), sel2('Repeat', iter), sel2('Direction', dir), h('div', { class: 'chips', style: { marginTop: '8px' } }, scr, rep)));
  const opts = $('.opts', body);
  function sync2() { opts.hidden = !A.name; name.value = A.name; dur.r.value = dur.n.value = A.dur; del.r.value = del.n.value = A.delay; grid.hidden = A.scroll; if (![].some.call(ease.options, o => o.value === A.ease)) ease.append(h('option', { value: A.ease, text: A.ease.slice(0, 26) })); ease.value = A.ease; iter.value = A.iter; dir.value = A.dir; scr.setAttribute('aria-pressed', String(A.scroll)); }
  const rootEl = wideRow(Object.assign({}, d, { props: P }), ctx, body);
  return reg(Object.assign({}, d, { props: P }), ctx, rootEl, rootEl, (e, c) => {
    const o = n => own(ctx, n), nm = o('animation-name') || c.animationName;
    A.name = /^fb-/.test(nm || '') ? nm.slice(3) : '';
    if (A.name) { const du = o('animation-duration'); A.scroll = o('animation-timeline') === 'view()'; if (du && du !== 'auto') A.dur = parseFloat(du); A.delay = parseFloat(o('animation-delay') || 0); A.ease = o('animation-timing-function') || A.ease; A.iter = o('animation-iteration-count') || A.iter; A.dir = o('animation-direction') || A.dir; }
    sync2();
  });
};

/* ---------- read-only: contrast ---------- */
function effBg(el) {
  const stack = []; let n = el;
  while (n && n.nodeType === 1) { const c = rgba(getComputedStyle(n).backgroundColor); if (c && c[3] > 0) { stack.push(c); if (c[3] >= 1) break; } n = n.parentElement; }
  let bg = [255, 255, 255, 1]; for (let i = stack.length - 1; i >= 0; i--) bg = over(stack[i], bg);
  return bg;
}
function contrastOf(el) {
  const c = getComputedStyle(el), bg = effBg(el), fg0 = rgba(c.color) || [0, 0, 0, 1], fg = over([fg0[0], fg0[1], fg0[2], fg0[3] * (parseFloat(c.opacity) || 1)], bg);
  const r = ratio(fg, bg), fs = parseFloat(c.fontSize), big = fs >= 24 || (fs >= 18.66 && +c.fontWeight >= 700);
  return { r, fg, bg, aa: r >= (big ? 3 : 4.5), aaa: r >= (big ? 4.5 : 7), big };
}
CT.contrast = (d, ctx) => {
  const box = h('div', { class: 'cmp' });
  const rootEl = h('div', { class: 'ctl wide' }, h('div', { class: 'top' }, h('label', { text: 'Contrast' })), box);
  return reg(Object.assign({}, d, { props: [] }), ctx, rootEl, rootEl, e => {
    const k = contrastOf(e);
    box.innerHTML = '<span class="pv" style="color:' + toHex(k.fg) + ';background:' + toHex(k.bg) + '">Aa</span><b>' + round(k.r, 2) + ' : 1</b><span class="' + (k.aa ? 'ok' : 'no') + '">AA ' + (k.aa ? 'pass' : 'fail') + '</span><span class="' + (k.aaa ? 'ok' : 'no') + '">AAA ' + (k.aaa ? 'pass' : 'fail') + '</span><span class="hint">' + (k.big ? 'large text' : 'normal text') + '</span>';
  });
};

/* ---------- action buttons (edit text, reset element, ...) ---------- */
CT.actions = (d, ctx) => {
  const bs = d.items.map(it => h('button', { class: 'btn sm', type: 'button', html: (it.i ? ic(it.i, 13) : '') + escHtml(it.l), onclick: () => it.go(ctx) }));
  const rootEl = h('div', { class: 'ctl wide' }, h('div', { class: 'chips' }, bs));
  return reg(d, ctx, rootEl, rootEl, () => { });
};
