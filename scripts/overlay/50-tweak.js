/* ================= tweak pane: what can be edited, element targeting, scopes, states, breakpoints ================= */
const SYSTEM_FONTS = [['System UI', 'system-ui,-apple-system,"Segoe UI",Roboto,sans-serif'], ['Georgia', 'Georgia,"Times New Roman",serif'], ['Times', '"Times New Roman",Times,serif'], ['Arial', 'Arial,Helvetica,sans-serif'],
  ['Verdana', 'Verdana,Geneva,sans-serif'], ['Trebuchet', '"Trebuchet MS",sans-serif'], ['Mono', 'ui-monospace,Menlo,Consolas,monospace'], ['Impact', 'Impact,Haettenschweiler,sans-serif']];
/* [name, weights, category: s sans, r serif, m mono, d display, h handwriting] */
const GFONTS = [['Inter', '100..900', 's'], ['DM Sans', '100..1000', 's'], ['Manrope', '200..800', 's'], ['Space Grotesk', '300..700', 's'], ['Sora', '100..800', 's'], ['Outfit', '100..900', 's'], ['Plus Jakarta Sans', '200..800', 's'],
  ['Figtree', '300..900', 's'], ['Onest', '100..900', 's'], ['Bricolage Grotesque', '200..800', 's'], ['Epilogue', '100..900', 's'], ['Work Sans', '100..900', 's'], ['Poppins', '300;400;500;600;700', 's'], ['Montserrat', '100..900', 's'],
  ['Raleway', '100..900', 's'], ['Nunito', '200..1000', 's'], ['Rubik', '300..900', 's'], ['Karla', '200..800', 's'], ['Lexend', '100..900', 's'], ['Urbanist', '100..900', 's'], ['Archivo', '100..900', 's'], ['Barlow', '300;400;500;600;700', 's'],
  ['IBM Plex Sans', '100..700', 's'], ['Albert Sans', '100..900', 's'], ['Hanken Grotesk', '100..900', 's'], ['Syne', '400..800', 's'], ['Unbounded', '200..900', 'd'], ['Red Hat Display', '300..900', 's'], ['Public Sans', '100..900', 's'],
  ['Playfair Display', '400..900', 'r'], ['Fraunces', '100..900', 'r'], ['Cormorant Garamond', '300..700', 'r'], ['DM Serif Display', '400', 'r'], ['Lora', '400..700', 'r'], ['Libre Baskerville', '400;700', 'r'], ['Instrument Serif', '400', 'r'],
  ['Newsreader', '200..800', 'r'], ['Young Serif', '400', 'r'], ['Gloock', '400', 'r'], ['Source Serif 4', '200..900', 'r'], ['Merriweather', '300..900', 'r'], ['Crimson Pro', '200..900', 'r'], ['EB Garamond', '400..800', 'r'], ['Bodoni Moda', '400..900', 'r'],
  ['Bebas Neue', '400', 'd'], ['Oswald', '200..700', 'd'], ['Anton', '400', 'd'], ['Archivo Black', '400', 'd'], ['Barlow Condensed', '300;400;500;600;700', 'd'], ['Big Shoulders Display', '100..900', 'd'], ['Abril Fatface', '400', 'd'], ['Righteous', '400', 'd'],
  ['Space Mono', '400;700', 'm'], ['JetBrains Mono', '100..800', 'm'], ['IBM Plex Mono', '300;400;500;600;700', 'm'], ['DM Mono', '300;400;500', 'm'], ['Fira Code', '300..700', 'm'],
  ['Caveat', '400..700', 'h'], ['Permanent Marker', '400', 'h'], ['Pacifico', '400', 'h'], ['Dancing Script', '400..700', 'h']];
function pageFonts() {
  const s = {};
  try { document.fonts.forEach(f => { if (f.status === 'loaded') s[f.family.replace(/["']/g, '')] = 1; }); } catch (e) { /* no FontFaceSet */ }
  ['body', 'h1', 'h2', 'h3', 'p', 'button', 'a'].forEach(q => { const e = document.querySelector(q); if (e) s[getComputedStyle(e).fontFamily.split(',')[0].replace(/["']/g, '').trim()] = 1; });
  return Object.keys(s).filter(Boolean).sort();
}

/* ---------- design tokens: every custom property declared on :root / html / body ---------- */
let TOKENS = [];
function discoverTokens() {
  const names = {};
  const scan = rules => {
    for (const r of rules) {
      if (r.type === 1 && /^(:root|html|body|\*|:root,\s*html)$/.test((r.selectorText || '').trim())) { for (let i = 0; i < r.style.length; i++) { if (r.style[i].slice(0, 2) === '--') names[r.style[i]] = 1; } }
      if (r.cssRules && r.cssRules.length && r.type !== 1) scan(r.cssRules);
    }
  };
  [].forEach.call(document.styleSheets, s => { if (s.ownerNode && /^fb-/.test(s.ownerNode.id || '')) return; try { scan(s.cssRules); } catch (e) { /* cross-origin sheet */ } });
  const cs = getComputedStyle(document.documentElement);
  TOKENS = Object.keys(names).map(n => {
    const v = cs.getPropertyValue(n).trim();
    let type = 'text';
    if (/^-?[\d.]+(px|rem|em|%|vw|vh|ch|ms|s|deg)$/.test(v)) type = 'len';
    else if (/^-?[\d.]+$/.test(v)) type = 'num';
    else if (v && !/^(inherit|initial|unset|var\()/.test(v) && CSS.supports('color', v) && !/^[a-z-]+$/i.test(v) || /^(transparent|currentcolor|white|black|red|blue|green|gray|grey|orange|yellow|purple|pink)$/i.test(v)) type = 'color';
    return { name: n, value: v, type };
  }).filter(t => t.value);
}

/* ---------- control shorthands ---------- */
const R = (prop, label, min, max, o) => Object.assign({ t: 'range', prop, label, min, max }, o);
const S = (prop, label, opts, o) => Object.assign({ t: 'select', prop, label, opts }, o);
const G = (prop, label, opts, o) => Object.assign({ t: 'seg', prop, label, opts }, o);
const C = (prop, label, o) => Object.assign({ t: 'color', prop, label }, o);
const isFlex = c => /flex/.test(c.display), isGrid = c => /grid/.test(c.display), isLay = c => /flex|grid/.test(c.display);
const parentIs = re => (c, e) => !!e.parentElement && re.test(getComputedStyle(e.parentElement).display);
const isMedia = (c, e) => /^(IMG|VIDEO|PICTURE|CANVAS|IFRAME)$/.test(e.tagName);
const BLEND = ['normal', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity'];
const POS9 = [['0% 0%', 'Top left'], ['50% 0%', 'Top'], ['100% 0%', 'Top right'], ['0% 50%', 'Left'], ['50% 50%', 'Centre'], ['100% 50%', 'Right'], ['0% 100%', 'Bottom left'], ['50% 100%', 'Bottom'], ['100% 100%', 'Bottom right']];
const BR = ['border-top-left-radius', 'border-top-right-radius', 'border-bottom-right-radius', 'border-bottom-left-radius'];
const rad = v => BR.map(p => [p, v]);
const TR = [['transition-property', 'all', 'normal'], ['transition-duration', '250ms', 'normal'], ['transition-timing-function', 'cubic-bezier(0.2,0.8,0.2,1)', 'normal']];
const msGet = p => c => { const v = c.getPropertyValue(p).split(',')[0].trim(); return Math.round(parseFloat(v) * (/ms$/.test(v) ? 1 : 1000)) || 0; };
const FILTER_PARTS = [
  { k: 'blur', fn: 'blur', l: 'Blur', min: 0, max: 30, step: .5, def: 0, u: 'px' }, { k: 'brightness', fn: 'brightness', l: 'Brightness', min: 0, max: 3, step: .05, def: 1 },
  { k: 'contrast', fn: 'contrast', l: 'Contrast', min: 0, max: 3, step: .05, def: 1 }, { k: 'saturate', fn: 'saturate', l: 'Saturation', min: 0, max: 3, step: .05, def: 1 },
  { k: 'grayscale', fn: 'grayscale', l: 'Grayscale', min: 0, max: 1, step: .05, def: 0 }, { k: 'sepia', fn: 'sepia', l: 'Sepia', min: 0, max: 1, step: .05, def: 0 },
  { k: 'hue', fn: 'hue-rotate', l: 'Hue shift', min: 0, max: 360, step: 1, def: 0, u: 'deg' }, { k: 'invert', fn: 'invert', l: 'Invert', min: 0, max: 1, step: .05, def: 0 },
  { k: 'dsx', l: 'Drop X', min: -40, max: 40, def: 0 }, { k: 'dsy', l: 'Drop Y', min: -40, max: 40, def: 0 }, { k: 'dsb', l: 'Drop blur', min: 0, max: 60, def: 0 }, { k: 'dsa', l: 'Drop opacity', min: 0, max: 1, step: .05, def: .4 }];

const D_FONT = { t: 'font', prop: 'font-family', label: 'Font' };
const D_WEIGHT = R('font-weight', 'Weight', 100, 900, { step: 100, num: true, unit: '', def: 400 });
const D_LH = R('line-height', 'Line height', .8, 3, { unit: 'lh', step: .05, get: c => c.lineHeight === 'normal' ? 1.2 : round(parseFloat(c.lineHeight) / parseFloat(c.fontSize), 2) });
const D_TRACK = R('letter-spacing', 'Tracking', -.1, .5, { unit: 'em', units: ['em', 'px'], step: .005, get: (c, e, u) => { const px = c.letterSpacing === 'normal' ? 0 : parseFloat(c.letterSpacing); return round(u === 'em' ? px / parseFloat(c.fontSize) : px, 3); } });
const D_CASE = S('text-transform', 'Case', [['none', 'As typed'], ['uppercase', 'UPPERCASE'], ['lowercase', 'lowercase'], ['capitalize', 'Capitalise']]);
const D_BAL = { t: 'chips', items: [{ l: 'Balance lines', p: 'text-wrap', on: 'balance', off: 'wrap', re: /balance/ }] };
const D_DUR = R('transition-duration', 'Hover speed', 0, 2000, { unit: 'ms', step: 10, get: msGet('transition-duration'), out: v => v + 'ms' });
const D_FILTER = { t: 'compose', prop: 'filter', label: 'Filters (incl. drop shadow)', parts: FILTER_PARTS,
  build: v => { const g = FILTER_PARTS.filter(p => p.fn && v[p.k] !== p.def).map(p => p.fn + '(' + v[p.k] + (p.u || '') + ')'); if (v.dsx || v.dsy || v.dsb) g.push('drop-shadow(' + v.dsx + 'px ' + v.dsy + 'px ' + v.dsb + 'px rgba(0,0,0,' + v.dsa + '))'); return g.join(' '); },
  parse: s => { const m = /drop-shadow\((rgba?\([^)]*\))\s+(-?[\d.]+)px\s+(-?[\d.]+)px\s+(-?[\d.]+)px/.exec(s); if (!m) return {}; const c = rgba(m[1]); return { dsx: +m[2], dsy: +m[3], dsb: +m[4], dsa: c ? c[3] : .4 }; } };
const SEC_EL = [
  { id: 'type', title: 'Typography', open: 1, ctl: [
    D_FONT,
    R('font-size', 'Size', 8, 160, { units: ['px', 'rem', 'em', '%', 'vw'], def: 16 }),
    D_WEIGHT, D_LH, D_TRACK,
    R('word-spacing', 'Word gap', -.3, 1, { unit: 'em', step: .01, get: c => c.wordSpacing === 'normal' ? 0 : round(parseFloat(c.wordSpacing) / parseFloat(c.fontSize), 3) }),
    G('text-align', 'Align', [['left', 'Left'], ['center', 'Centre'], ['right', 'Right'], ['justify', 'Justify']]),
    S('text-transform', 'Case', [['none', 'As typed'], ['uppercase', 'UPPERCASE'], ['lowercase', 'lowercase'], ['capitalize', 'Capitalise']]),
    S('text-decoration-line', 'Line', [['none', 'None'], ['underline', 'Underline'], ['line-through', 'Strikethrough'], ['overline', 'Overline']]),
    R('text-decoration-thickness', 'Line weight', 1, 12, { show: c => c.textDecorationLine !== 'none', get: c => parseFloat(c.textDecorationThickness) || 1 }),
    R('text-underline-offset', 'Line offset', 0, 20, { show: c => c.textDecorationLine !== 'none', get: c => parseFloat(c.textUnderlineOffset) || 0 }),
    { t: 'chips', label: 'Style', items: [
      { l: 'Italic', p: 'font-style', on: 'italic', off: 'normal' }, { l: 'Small caps', p: 'font-variant-caps', on: 'small-caps', off: 'normal' }, { l: 'Tabular numbers', p: 'font-variant-numeric', on: 'tabular-nums', off: 'normal' },
      { l: 'No ligatures', p: 'font-variant-ligatures', on: 'none', off: 'normal' }, { l: 'Balance lines', p: 'text-wrap', on: 'balance', off: 'wrap', re: /balance/ }, { l: 'Pretty wrap', p: 'text-wrap', on: 'pretty', off: 'wrap', re: /pretty/ },
      { l: 'Hyphenate', p: 'hyphens', on: 'auto', off: 'manual' },
      { l: 'Truncate (1 line)', set: [['white-space', 'nowrap'], ['overflow', 'hidden'], ['text-overflow', 'ellipsis']], unset: [['white-space', 'normal'], ['overflow', 'visible'], ['text-overflow', 'clip']], re: /ellipsis/, p: 'text-overflow', on: 'ellipsis' }] },
    R('-webkit-line-clamp', 'Clamp lines', 0, 10, { num: true, unit: '', props: ['-webkit-line-clamp', 'display', '-webkit-box-orient', 'overflow'], get: c => { const v = parseInt(c.webkitLineClamp, 10); return isNaN(v) ? 0 : v; },
      multi: v => v ? [['-webkit-line-clamp', v], ['display', '-webkit-box'], ['-webkit-box-orient', 'vertical'], ['overflow', 'hidden']] : [['-webkit-line-clamp', null], ['display', null], ['-webkit-box-orient', null], ['overflow', null]] }),
    R('text-indent', 'Indent', -60, 160, { get: c => parseFloat(c.textIndent) || 0 }),
    R('column-count', 'Text columns', 1, 5, { num: true, unit: '', get: c => c.columnCount === 'auto' ? 1 : +c.columnCount }),
    R('column-gap', 'Column gap', 0, 120, { show: c => c.columnCount !== 'auto', get: c => c.columnGap === 'normal' ? 16 : parseFloat(c.columnGap) }),
    R('-webkit-text-stroke-width', 'Outline text', 0, 8, { step: .5, get: c => parseFloat(c.webkitTextStrokeWidth) || 0 }),
    C('-webkit-text-stroke-color', 'Outline colour', { show: c => parseFloat(c.webkitTextStrokeWidth) > 0 })] },
  { id: 'colour', title: 'Colour & background', ctl: [
    C('color', 'Text'), { t: 'contrast' }, C('background-color', 'Background'), { t: 'gradient', label: 'Gradient' },
    R('opacity', 'Opacity', 0, 1, { step: .01, num: true, unit: '', def: 1 }),
    S('background-size', 'BG size', [['auto', 'Auto'], ['cover', 'Cover'], ['contain', 'Contain'], ['100% 100%', 'Stretch']], { show: c => c.backgroundImage !== 'none' }),
    S('background-position', 'BG focus', POS9, { show: c => c.backgroundImage !== 'none' }),
    S('background-repeat', 'BG repeat', [['repeat', 'Repeat'], ['no-repeat', 'No repeat'], ['repeat-x', 'Repeat X'], ['repeat-y', 'Repeat Y']], { show: c => c.backgroundImage !== 'none' }),
    S('background-attachment', 'BG attach', [['scroll', 'Scrolls'], ['fixed', 'Fixed (parallax)'], ['local', 'Local']], { show: c => c.backgroundImage !== 'none' }),
    S('background-blend-mode', 'BG blend', BLEND, { show: c => c.backgroundImage !== 'none' })] },
  { id: 'space', title: 'Spacing', ctl: [
    { t: 'box4', id: 'margin', label: 'Margin', props: ['margin-top', 'margin-right', 'margin-bottom', 'margin-left'], min: -200, max: 800, viz: 1 },
    { t: 'box4', id: 'padding', label: 'Padding', props: ['padding-top', 'padding-right', 'padding-bottom', 'padding-left'], min: 0, max: 400, viz: 1 },
    { t: 'chips', items: [{ l: 'Centre block (auto side margins)', set: [['margin-left', 'auto'], ['margin-right', 'auto']], unset: [['margin-left', null], ['margin-right', null]], p: 'margin-left', on: 'auto' }] }] },
  { id: 'size', title: 'Size', ctl: [
    R('width', 'Width', 0, 1600, { units: ['px', '%', 'rem', 'vw', 'ch', 'auto', 'fit-content', 'max-content'], viz: 0 }),
    R('height', 'Height', 0, 1200, { units: ['px', '%', 'vh', 'rem', 'auto', 'fit-content'] }),
    R('min-height', 'Min height', 0, 1200, { units: ['px', 'vh', '%', 'rem', 'auto'] }),
    R('max-width', 'Max width', 0, 1920, { units: ['px', '%', 'rem', 'ch', 'vw', 'none'], def: 600 }),
    S('aspect-ratio', 'Aspect', [['auto', 'Auto'], ['1 / 1', '1:1 square'], ['4 / 3', '4:3'], ['3 / 2', '3:2'], ['16 / 9', '16:9'], ['21 / 9', '21:9'], ['3 / 4', '3:4 portrait'], ['2 / 3', '2:3 portrait'], ['9 / 16', '9:16 story']]),
    S('object-fit', 'Image fit', ['fill', 'cover', 'contain', 'none', 'scale-down'], { show: isMedia }),
    S('object-position', 'Image focus', POS9, { show: isMedia }),
    G('box-sizing', 'Box model', [['border-box', 'border-box'], ['content-box', 'content-box']]),
    G('overflow', 'Overflow', [['visible', 'Show'], ['hidden', 'Clip'], ['auto', 'Auto'], ['scroll', 'Scroll']])] },
  { id: 'layout', title: 'Layout', ctl: [
    S('display', 'Display', ['block', 'flex', 'grid', 'inline', 'inline-block', 'inline-flex', 'inline-grid', 'contents', 'none']),
    G('flex-direction', 'Direction', [['row', 'Row'], ['column', 'Column'], ['row-reverse', 'Row ↔'], ['column-reverse', 'Col ↕']], { show: isFlex }),
    G('flex-wrap', 'Wrap', [['nowrap', 'No wrap'], ['wrap', 'Wrap'], ['wrap-reverse', 'Reverse']], { show: isFlex }),
    S('justify-content', 'Justify', [['normal', 'Default'], ['flex-start', 'Start'], ['center', 'Centre'], ['flex-end', 'End'], ['space-between', 'Space between'], ['space-around', 'Space around'], ['space-evenly', 'Space evenly']], { show: isLay }),
    S('align-items', 'Align', [['normal', 'Default'], ['stretch', 'Stretch'], ['flex-start', 'Start'], ['center', 'Centre'], ['flex-end', 'End'], ['baseline', 'Baseline']], { show: isLay }),
    R('gap', 'Gap', 0, 160, { show: isLay, viz: 0, get: c => c.rowGap === 'normal' ? 0 : parseFloat(c.rowGap) }),
    R('grid-template-columns', 'Columns', 1, 12, { num: true, unit: '', show: isGrid, get: c => c.gridTemplateColumns === 'none' ? 1 : c.gridTemplateColumns.split(' ').length, out: v => 'repeat(' + v + ',minmax(0,1fr))' }),
    R('grid-template-columns', 'Auto-fit width', 100, 700, { show: isGrid, get: c => parseFloat(c.gridTemplateColumns) || 240, out: v => 'repeat(auto-fit,minmax(' + v + 'px,1fr))', also: [] }),
    R('flex-grow', 'Grow', 0, 5, { num: true, unit: '', show: parentIs(/flex/) }),
    R('order', 'Order', -5, 10, { num: true, unit: '', show: parentIs(/flex|grid/) }),
    S('align-self', 'Self align', [['auto', 'Auto'], ['flex-start', 'Start'], ['center', 'Centre'], ['flex-end', 'End'], ['stretch', 'Stretch']], { show: parentIs(/flex|grid/) }),
    R('grid-column', 'Span cols', 1, 12, { num: true, unit: '', show: parentIs(/grid/), out: v => 'span ' + v, get: c => { const m = /span (\d+)/.exec(c.gridColumnStart + ' ' + c.gridColumnEnd); return m ? +m[1] : 1; } }),
    G('position', 'Position', [['static', 'Static'], ['relative', 'Rel'], ['absolute', 'Abs'], ['fixed', 'Fixed'], ['sticky', 'Sticky']]),
    { t: 'box4', id: 'inset', label: 'Offsets', props: ['top', 'right', 'bottom', 'left'], min: -800, max: 1600, show: c => c.position !== 'static' },
    R('z-index', 'Layer (z)', -10, 200, { num: true, unit: '', get: c => c.zIndex === 'auto' ? 0 : +c.zIndex })] },
  { id: 'border', title: 'Border & shape', ctl: [
    { t: 'quick', label: 'Corners', items: [['Square', rad('0px')], ['4', rad('4px')], ['8', rad('8px')], ['12', rad('12px')], ['16', rad('16px')], ['24', rad('24px')], ['Pill', rad('999px')], ['Circle', rad('50%')]] },
    { t: 'box4', id: 'radius', label: 'Radius', corners: true, linked: true, props: BR, min: 0, max: 400 },
    { t: 'box4', id: 'bw', label: 'Border width', linked: true, props: ['border-top-width', 'border-right-width', 'border-bottom-width', 'border-left-width'], min: 0, max: 40,
      after: ctx => { const e = ctx.el(); if (e && getComputedStyle(e).borderTopStyle === 'none' && !own(ctx, 'border-style')) setDecl(ctx.t(), 'border-style', 'solid'); } },
    S('border-style', 'Style', ['none', 'solid', 'dashed', 'dotted', 'double', 'groove', 'ridge']),
    C('border-color', 'Colour'),
    R('outline-width', 'Outline', 0, 12, { props: ['outline-width', 'outline-style'], get: c => parseFloat(c.outlineWidth) * (c.outlineStyle === 'none' ? 0 : 1) || 0, multi: v => [['outline-width', v ? v + 'px' : null], ['outline-style', v ? 'solid' : null]] }),
    C('outline-color', 'Outline colour', { show: c => c.outlineStyle !== 'none' }),
    R('outline-offset', 'Outline gap', -10, 24, { show: c => c.outlineStyle !== 'none' })] },
  { id: 'shadow', title: 'Shadows', ctl: [
    { t: 'shadow', prop: 'box-shadow', label: 'Box shadow' }, { t: 'shadow', prop: 'text-shadow', text: true, label: 'Text shadow' }] },
  { id: 'fx', title: 'Effects & filters', ctl: [
    D_FILTER,
    { t: 'compose', prop: 'backdrop-filter', label: 'Backdrop blur (glass)', parts: FILTER_PARTS.slice(0, 4).filter(p => p.k !== 'contrast'), quick: [['Frosted', { blur: 14, saturate: 1.4 }], ['Heavy glass', { blur: 30, saturate: 1.8, brightness: 1.05 }]] },
    S('mix-blend-mode', 'Blend', BLEND),
    S('clip-path', 'Shape mask', [['none', 'None'], ['circle(50% at 50% 50%)', 'Circle'], ['ellipse(50% 40% at 50% 50%)', 'Ellipse'], ['polygon(50% 0,100% 100%,0 100%)', 'Triangle'], ['polygon(50% 0,100% 50%,50% 100%,0 50%)', 'Diamond'],
      ['polygon(25% 0,75% 0,100% 50%,75% 100%,25% 100%,0 50%)', 'Hexagon'], ['polygon(0 0,100% 0,100% 85%,0 100%)', 'Slant bottom'], ['polygon(0 15%,100% 0,100% 100%,0 100%)', 'Slant top'], ['inset(0 round 24px)', 'Rounded inset']]),
    S('cursor', 'Cursor', ['auto', 'default', 'pointer', 'text', 'move', 'grab', 'zoom-in', 'not-allowed', 'crosshair', 'help'])] },
  { id: 'xform', title: 'Transform', ctl: [
    { t: 'compose', prop: 'translate', label: 'Move', noComputed: false, parts: [{ k: 'x', l: 'Across', min: -400, max: 400, def: 0 }, { k: 'y', l: 'Down', min: -400, max: 400, def: 0 }],
      build: v => (v.x || v.y) ? v.x + 'px ' + v.y + 'px' : '', parse: s => { const m = /(-?[\d.]+)px(?:\s+(-?[\d.]+)px)?/.exec(s); return m ? { x: +m[1], y: +(m[2] || 0) } : {}; } },
    R('rotate', 'Rotate', -180, 180, { unit: 'deg', out: v => v + 'deg', get: c => c.rotate === 'none' ? 0 : parseFloat(c.rotate) || 0 }),
    R('scale', 'Scale', .1, 3, { num: true, unit: '', step: .01, def: 1, get: c => c.scale === 'none' ? 1 : parseFloat(c.scale) || 1 }),
    { t: 'compose', prop: 'transform', label: 'Skew & 3D tilt', noComputed: true, parts: [{ k: 'perspective', fn: 'perspective', l: 'Perspective', min: 0, max: 1600, def: 0, u: 'px' }, { k: 'rotateX', fn: 'rotateX', l: 'Tilt X', min: -90, max: 90, def: 0, u: 'deg' }, { k: 'rotateY', fn: 'rotateY', l: 'Tilt Y', min: -90, max: 90, def: 0, u: 'deg' }, { k: 'skewX', fn: 'skewX', l: 'Skew X', min: -45, max: 45, def: 0, u: 'deg' }, { k: 'skewY', fn: 'skewY', l: 'Skew Y', min: -45, max: 45, def: 0, u: 'deg' }],
      quick: [['Tilt right', { perspective: 800, rotateY: -12 }], ['Tilt left', { perspective: 800, rotateY: 12 }], ['Lean back', { perspective: 900, rotateX: 14 }], ['Italic skew', { skewX: -10 }]] },
    S('transform-origin', 'Pivot', POS9, { get: (c, e) => { const r = e.getBoundingClientRect(), o = c.transformOrigin.split(' ').map(parseFloat); return Math.round(o[0] / (r.width || 1) * 100) + '% ' + Math.round(o[1] / (r.height || 1) * 100) + '%'; } })] },
  { id: 'motion', title: 'Motion & interaction', ctl: [
    { t: 'quick', label: 'One-click hover effects', items: [
      ['Lift', TR.concat([['translate', '0 -4px', 'hover'], ['box-shadow', '0 14px 30px rgba(0,0,0,.2)', 'hover']])], ['Grow', TR.concat([['scale', '1.05', 'hover']])], ['Press in', TR.concat([['scale', '.96', 'active']])],
      ['Tilt', TR.concat([['rotate', '-2deg', 'hover'], ['scale', '1.03', 'hover']])], ['Glow', TR.concat([['box-shadow', '0 0 28px 4px rgba(236,9,141,.55)', 'hover']])], ['Brighten', TR.concat([['filter', 'brightness(1.15)', 'hover']])],
      ['Dim', TR.concat([['opacity', '.7', 'hover']])], ['Clear states', 'clear-states']] },
    S('transition-property', 'Animate', [['all', 'Everything'], ['transform', 'Transform'], ['opacity', 'Opacity'], ['background-color', 'Background'], ['color', 'Text colour'], ['box-shadow', 'Shadow'], ['border-color', 'Border'], ['filter', 'Filter']]),
    R('transition-duration', 'Duration', 0, 2000, { unit: 'ms', step: 10, get: msGet('transition-duration'), out: v => v + 'ms' }),
    R('transition-delay', 'Delay', 0, 2000, { unit: 'ms', step: 10, get: msGet('transition-delay'), out: v => v + 'ms' }),
    { t: 'ease', prop: 'transition-timing-function', label: 'Easing' },
    { t: 'anim', label: 'Animation' }] },
  { id: 'content', title: 'Content & visibility', ctl: [
    { t: 'chips', items: [{ l: 'Hide', p: 'display', on: 'none', off: null }, { l: 'Hide on mobile', p: 'display', on: 'none', media: '(max-width:768px)' }, { l: 'Hide on desktop', p: 'display', on: 'none', media: '(min-width:769px)' }, { l: 'Invisible (keep space)', p: 'visibility', on: 'hidden', off: 'visible' }] },
    { t: 'actions', items: [{ l: 'Edit text on the page', i: 'edit', go: ctx => { const e = ctx.el(); if (e) twEditText(e); } }, { l: 'Reset this element', i: 'reset', go: () => twResetSel(curSel()) }] }] }
];

const BTN = 'button,.btn,.button,a[class*="btn"],a[class*="button"],input[type="submit"],input[type="button"]';
const SEC_PAGE = [
  { id: 'p-tokens', title: 'Design tokens', sel: ':root', tokens: 1, open: 1 },
  { id: 'p-root', title: 'Base scale', sel: 'html', ctl: [R('font-size', 'Root size', 50, 150, { unit: '%', step: 1, get: c => round(parseFloat(c.fontSize) / 16 * 100, 1) })] },
  { id: 'p-body', title: 'Body text', sel: 'body', ctl: [D_FONT, R('font-size', 'Size', 10, 40, { units: ['px', 'rem'] }), D_WEIGHT, D_LH, C('color', 'Text'), C('background-color', 'Page background')] },
  { id: 'p-head', title: 'Headings (h1–h6)', sel: 'h1,h2,h3,h4,h5,h6', ctl: [D_FONT, D_WEIGHT, D_LH, D_TRACK, C('color', 'Colour'), D_CASE, D_BAL] },
  { id: 'p-para', title: 'Paragraphs', sel: 'p', ctl: [R('font-size', 'Size', 10, 40, { units: ['px', 'rem'] }), D_LH, R('max-width', 'Line length', 20, 120, { unit: 'ch', def: 65, get: (c, e) => { const w = parseFloat(c.maxWidth); return isNaN(w) ? 65 : round(w / unitBase('ch', 'max-width', e), 0); } }), R('margin-bottom', 'Spacing after', 0, 80, { viz: 1 }), C('color', 'Colour')] },
  { id: 'p-links', title: 'Links', sel: 'a', ctl: [C('color', 'Colour'), S('text-decoration-line', 'Line', [['none', 'None'], ['underline', 'Underline']]), R('text-underline-offset', 'Line offset', 0, 12, { get: c => parseFloat(c.textUnderlineOffset) || 0 }), D_WEIGHT] },
  { id: 'p-btn', title: 'Buttons', sel: BTN, ctl: [{ t: 'box4', id: 'bradius', label: 'Radius', corners: true, linked: true, props: BR, min: 0, max: 200 }, { t: 'box4', id: 'bpad', label: 'Padding', props: ['padding-top', 'padding-right', 'padding-bottom', 'padding-left'], min: 0, max: 80, viz: 1 }, D_WEIGHT, D_TRACK, D_CASE, { t: 'shadow', prop: 'box-shadow', label: 'Shadow' }, D_DUR] },
  { id: 'p-img', title: 'Images & video', sel: 'img,picture,video', ctl: [{ t: 'box4', id: 'iradius', label: 'Radius', corners: true, linked: true, props: BR, min: 0, max: 400 }, { t: 'shadow', prop: 'box-shadow', label: 'Shadow' }, S('object-fit', 'Fit', ['fill', 'cover', 'contain', 'none', 'scale-down']), R('opacity', 'Opacity', 0, 1, { step: .01, num: true, unit: '', def: 1 }), D_FILTER] },
  { id: 'p-sec', title: 'Sections', sel: 'section', ctl: [R('padding-top', 'Top space', 0, 300, { viz: 1 }), R('padding-bottom', 'Bottom space', 0, 300, { viz: 1 }), C('background-color', 'Background')] }
];

/* ---------- targeting: element, scope, state, breakpoint ---------- */
function curSel() {
  const e = TW.el; if (!e) return '';
  if (TW.scope === 'el') return uniq(e);
  if (TW.scope === 'tag') return e.tagName.toLowerCase();
  if (TW.scope === 'sib') { const p = e.parentElement; return (p ? uniq(p) + ' > ' : '') + e.tagName.toLowerCase(); }
  if (TW.scope === 'page') return 'body';
  if (TW.scope === 'custom') return TW.custom.trim() || uniq(e);
  if (TW.scope.charAt(0) === '.') return TW.scope;
  return uniq(e);
}
const ctxEl = { t: () => ({ sel: curSel(), media: TW.media, state: TW.state }), el: () => TW.el && document.contains(TW.el) ? TW.el : null };
const mkPageCtx = g => ({ t: () => ({ sel: g.sel, media: TW.media, state: 'normal' }), el: () => { try { return g.sel === ':root' || g.sel === 'html' ? document.documentElement : document.querySelector(g.sel); } catch (e) { return null; } } });

function twClearForce() { if (TW.el) STATES.forEach(s => TW.el.classList.remove('fb-st-' + s)); }
function twForce() { if (!TW.el) return; twClearForce(); if (TW.state !== 'normal') TW.el.classList.add('fb-st-' + TW.state); }
function selectEl(el) {
  if (!el || el === document.documentElement || host.contains(el)) return;
  twClearForce(); TW.el = el; TW.scope = 'el'; TW.state = 'normal'; TW.mode = 'element'; UI.tw = 'element'; saveUI();
  openTab('tweak'); twBuildHead(); twBuildBody(); twForce(); twSyncAll(true); tick();
}
function twNav(m) {
  const e = TW.el; if (!e) return;
  const n = m === 'parent' ? e.parentElement : m === 'child' ? e.firstElementChild : m === 'next' ? e.nextElementSibling : e.previousElementSibling;
  if (n && n !== document.documentElement) selectEl(n);
}

/* ---------- build the pane ---------- */
const tp = $('[data-p=tweak]');
tp.innerHTML = '<div class="twh"></div><div class="twb"></div><div class="twf"></div>';
const twh = $('.twh', tp), twb = $('.twb', tp), twf = $('.twf', tp);
twb.style.cssText = 'flex:1 0 auto';
const MEDIA = [['', 'All widths'], ['(max-width:1200px)', '≤ 1200 laptop'], ['(max-width:992px)', '≤ 992'], ['(max-width:768px)', '≤ 768 tablet'], ['(max-width:576px)', '≤ 576'], ['(max-width:430px)', '≤ 430 phone'], ['(max-width:390px)', '≤ 390'],
  ['(min-width:769px)', '≥ 769 desktop'], ['(min-width:1200px)', '≥ 1200'], ['(min-width:1600px)', '≥ 1600 wide']];
let pickBtn = null;
function twPickBtn() { if (!pickBtn) return; pickBtn.className = 'btn ' + (pick === 'tweak' ? 'on' : 'pri'); pickBtn.innerHTML = ic('target', 14) + '<span>' + (pick === 'tweak' ? 'Click one…' : 'Pick') + '</span>'; }
const cntSel = s => { try { return document.querySelectorAll(s).length; } catch (x) { return 0; } };

function twBuildHead() {
  twh.innerHTML = '';
  pickBtn = h('button', { class: 'btn pri', type: 'button', title: 'Pick an element on the page (T)', onclick: () => setPick('tweak') });
  const mode = h('div', { class: 'seg', style: { flex: 1 } }, [['element', 'Element'], ['page', 'Page-wide']].map(m => h('button', { type: 'button', 'aria-pressed': String(TW.mode === m[0]), text: m[1], onclick: () => { TW.mode = m[0]; UI.tw = m[0]; saveUI(); if (m[0] === 'page') twClearForce(); else twForce(); twBuildHead(); twBuildBody(); twSyncAll(true); } })));
  twh.append(h('div', { class: 'tgt' }, mode, TW.mode === 'element' ? pickBtn : ''));

  const media = h('select', { 'aria-label': 'Apply at screen width', title: 'Apply this change only at certain screen widths (breakpoints)' }, MEDIA.map(m => h('option', { value: m[0], text: m[1] })));
  media.value = TW.media;
  const mhint = h('p', { class: 'hint' });
  const upd = () => {
    if (!TW.media) { mhint.textContent = ''; mhint.hidden = true; return; }
    const on = matchMedia(TW.media).matches; mhint.hidden = false; mhint.className = 'hint' + (on ? '' : ' warn');
    mhint.innerHTML = on ? 'Active at your current width, so you can see it live.' : '<b>Not active at ' + document.documentElement.clientWidth + 'px.</b> Resize the window to ' + (/min/.test(TW.media) ? 'at least ' : 'at most ') + /\d+/.exec(TW.media)[0] + 'px to see it.';
  };
  media.addEventListener('change', () => { TW.media = media.value; upd(); twSyncAll(true); });
  if (TW.mode === 'page') { twh.append(h('div', { class: 'tgt' }, h('span', { class: 'hint', text: 'Apply at' }), media), mhint); upd(); return; }

  const e = TW.el;
  if (!e) { twPickBtn(); return; }
  const chain = []; for (let n = e; n && n !== document.documentElement && chain.length < 4; n = n.parentElement) chain.unshift(n);
  const crumbs = h('div', { class: 'crumbs' }, chain.map((n, i) => [i ? h('i', { text: '›' }) : '', h('button', { type: 'button', class: n === e ? 'cur' : '', title: shortLabel(n), text: n.tagName.toLowerCase() + (n.classList[0] && !/^fb-/.test(n.classList[0]) ? '.' + n.classList[0] : ''), onclick: () => n !== e && selectEl(n) })]));
  const nav = [['parent', 'up', 'Parent (Alt+↑)'], ['child', 'down', 'First child (Alt+↓)'], ['prev', 'prev', 'Previous sibling (Alt+←)'], ['next', 'next', 'Next sibling (Alt+→)']].map(b => h('button', { class: 'ib', type: 'button', title: b[2], 'aria-label': b[2], html: ic(b[1], 14), onclick: () => twNav(b[0]) }));
  twh.append(h('div', { class: 'tgt' }, crumbs, nav));

  const sc = h('select', { 'aria-label': 'What to change', title: 'Change only this element, or every element like it' });
  const add = (v, t) => sc.append(h('option', { value: v, text: t }));
  add('el', 'Only this element');
  [].slice.call(e.classList).filter(c => !/^(is-|in$|js$|fb-)/.test(c)).slice(0, 3).forEach(c => add('.' + esc(c), 'Every .' + c + ' (' + cntSel('.' + esc(c)) + ')'));
  add('tag', 'Every <' + e.tagName.toLowerCase() + '> (' + cntSel(e.tagName.toLowerCase()) + ')');
  if (e.parentElement && e.parentElement.children.length > 1) add('sib', 'Siblings <' + e.tagName.toLowerCase() + '> here (' + cntSel(curSelFor(e)) + ')');
  add('page', 'Whole page (body)'); add('custom', 'Custom selector…');
  sc.value = [].some.call(sc.options, o => o.value === TW.scope) ? TW.scope : 'el';
  const cust = h('input', { placeholder: '.card h3, footer a', value: TW.custom, 'aria-label': 'Custom CSS selector', spellcheck: 'false', style: { width: '100%' } });
  const chint = h('p', { class: 'hint' });
  const showCust = () => { cust.hidden = chint.hidden = TW.scope !== 'custom'; chint.textContent = TW.custom ? cntSel(TW.custom) + ' element(s) match' : ''; };
  sc.addEventListener('change', () => { TW.scope = sc.value; showCust(); twSyncAll(true); });
  cust.addEventListener('input', () => { TW.custom = cust.value; showCust(); twSyncSoon(); });
  twh.append(h('div', { class: 'tgt' }, sc, media), mhint, cust, chint);

  const sth = h('p', { class: 'hint' });
  const stText = () => { sth.hidden = TW.state === 'normal'; sth.textContent = 'Editing the :' + TW.state + ' look. The element is held in that state so you can see it.'; };
  const st = h('div', { class: 'seg' }, STATES.map(s => h('button', { type: 'button', 'aria-pressed': String(TW.state === s), text: s[0].toUpperCase() + s.slice(1), title: s === 'normal' ? 'The default look' : 'Edit how it looks on :' + s, onclick: () => { TW.state = s; twForce(); $$('button', st).forEach(b => b.setAttribute('aria-pressed', b.textContent.toLowerCase() === s)); stText(); twSyncAll(true); } })));
  twh.append(st, sth);
  showCust(); upd(); stText(); twPickBtn();
}
function curSelFor(e) { const p = e.parentElement; return (p ? uniq(p) + ' > ' : '') + e.tagName.toLowerCase(); }

let bodyKey = '';
function twBuildBody() {
  twb.innerHTML = ''; TW.ctl = [];
  if (TW.mode === 'element' && !TW.el) {
    twb.append(h('div', { class: 'empty' }, h('b', { text: 'Nothing selected' }), 'Pick any element on the page to edit its type, colour, spacing, layout, shadows and motion live. Press ', h('b', { style: { display: 'inline' }, text: 'T' }), ' as a shortcut.'));
    return;
  }
  const secs = TW.mode === 'page' ? SEC_PAGE : SEC_EL;
  secs.forEach(sec => {
    const ctx = TW.mode === 'page' ? mkPageCtx(sec) : ctxEl;
    const det = h('details', { class: 'sec', 'data-id': sec.id });
    const bd = h('i', { class: 'bd' });
    det.append(h('summary', {}, h('span', { text: sec.title }), bd), h('div', { class: 'body' }));
    const body = det.lastChild; let built = false;
    const build = () => {
      if (built) return; built = true;
      if (sec.tokens) return buildTokens(body, ctx);
      sec.ctl.forEach(d => { const c = CT[d.t]; if (c) body.append(c(d, ctx)); });
      twSyncAll(true);
    };
    det.open = UI.sec[sec.id] != null ? !!UI.sec[sec.id] : !!sec.open;
    det.addEventListener('toggle', () => { UI.sec[sec.id] = det.open; saveUI(); if (det.open) build(); });
    twb.append(det);
    if (det.open) build();
  });
}
function buildTokens(body, ctx) {
  body.innerHTML = '';
  if (!TOKENS.length) { body.append(h('p', { class: 'hint', style: { padding: '8px 12px' }, text: 'No CSS custom properties (--something) found on :root, html or body. Sites built on tokens show them here as colour pickers and sliders.' })); return; }
  const q = h('input', { placeholder: 'Filter ' + TOKENS.length + ' tokens…', 'aria-label': 'Filter tokens', style: { margin: '4px 12px 6px', width: 'calc(100% - 24px)' } });
  body.append(q);
  const rows = [];
  [['color', 'Colours'], ['len', 'Sizes, spacing, durations'], ['num', 'Numbers'], ['text', 'Other']].forEach(g => {
    const list = TOKENS.filter(t => t.type === g[0]); if (!list.length) return;
    const hd = h('div', { class: 'tknh', text: g[1] }); body.append(hd);
    list.forEach(t => {
      let d;
      if (t.type === 'color') d = C(t.name, t.name.replace(/^--/, ''), { noTokens: true });
      else if (t.type === 'len') { const m = /^(-?[\d.]+)([a-z%]+)$/.exec(t.value), n = +m[1], u = m[2]; d = R(t.name, t.name.replace(/^--/, ''), Math.min(0, n * 2), Math.max(u === 'rem' || u === 'em' ? 6 : 100, Math.ceil(n * 3)), { unit: u, step: u === 'rem' || u === 'em' ? .05 : u === 'ms' || u === 'px' ? 1 : .5, get: c => parseFloat(c.getPropertyValue(t.name)) || 0 }); }
      else if (t.type === 'num') d = R(t.name, t.name.replace(/^--/, ''), Math.min(0, +t.value * 2), Math.max(10, +t.value * 3), { num: true, unit: '', step: Math.abs(+t.value) < 5 ? .05 : 1, get: c => parseFloat(c.getPropertyValue(t.name)) || 0 });
      else d = { t: 'text', prop: t.name, label: t.name.replace(/^--/, '') };
      const el = CT[d.t](d, ctx); el.dataset.q = t.name.toLowerCase(); rows.push(el); body.append(el);
    });
  });
  q.addEventListener('input', () => { const v = q.value.toLowerCase(); rows.forEach(r => { r.hidden = !!v && r.dataset.q.indexOf(v) < 0; }); });
  twSyncAll(true);
}

/* ---------- footer: undo, redo, peek, copy, send, changes ---------- */
function twBuildFoot() {
  twf.innerHTML = '';
  const undo = h('button', { class: 'btn', type: 'button', title: 'Undo (Ctrl+Z)', html: ic('undo', 14) + 'Undo', onclick: twUndo });
  const redo = h('button', { class: 'btn', type: 'button', title: 'Redo (Ctrl+Shift+Z)', html: ic('redo', 14), 'aria-label': 'Redo', onclick: twRedo });
  const peek = h('button', { class: 'btn', type: 'button', title: 'Hold to see the page without your tweaks', html: ic('eye', 14) + 'Original' });
  const off = () => { twSheet.disabled = false; }, on = () => { twSheet.disabled = true; };
  peek.addEventListener('pointerdown', on); ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => peek.addEventListener(ev, off));
  const copy = h('button', { class: 'btn', type: 'button', html: ic('copy', 14) + '<span>Copy CSS</span>', onclick: () => { const t = twExport(); (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).catch(() => { }).then(() => { copy.lastChild.textContent = 'Copied'; setTimeout(() => { copy.lastChild.textContent = 'Copy CSS'; }, 1200); }); } });
  const sendBox = h('div', { hidden: true }, h('textarea', { placeholder: 'Anything Claude should know? (optional) e.g. "use the existing --radius token"', 'aria-label': 'Message for Claude', style: { minHeight: '54px' } }), h('div', { class: 'err', hidden: true }));
  const go = h('button', { class: 'btn pri', type: 'button', html: ic('send', 14) + '<span>Send to Claude</span>', onclick: () => {
    if (sendBox.hidden) { sendBox.hidden = false; $('textarea', sendBox).focus(); go.lastChild.textContent = 'Send now'; return; }
    const msg = $('textarea', sendBox).value, er = $('.err', sendBox);
    twSend(msg).then(n => { sendBox.hidden = true; $('textarea', sendBox).value = ''; go.lastChild.textContent = 'Send to Claude'; selectNote(n.id, true); }).catch(() => { er.hidden = false; er.textContent = twCount() ? 'Could not send: the feedback server is not running.' : 'Nothing to send yet: make a tweak first.'; });
  } });
  const chg = h('details', { class: 'chgs' }, h('summary', { class: 'hint', style: { cursor: 'pointer' }, text: 'Changes' }), h('div', { id: 'tw-chg' }));
  twf.append(chg, sendBox, h('div', { class: 'row' }, undo, redo, peek), h('div', { class: 'row' }, copy, go));
  twf.dataset.built = 1;
}
function twRenderChanges() {
  const box = root.getElementById ? root.getElementById('tw-chg') : $('#tw-chg');
  const sm = $('.chgs > summary', twf);
  if (!box || !sm) return;
  const n = twCount(); sm.textContent = n ? 'Changes (' + n + ')' : 'Changes: none yet';
  box.innerHTML = '';
  let c = 0;
  Object.keys(TW.rules).forEach(k => {
    const r = TW.rules[k];
    Object.keys(r.d).forEach(p => {
      if (c++ > 80) return;
      box.append(h('div', { class: 'chg' }, h('code', { title: r.sel + ' { ' + p + ': ' + r.d[p] + ' }', text: r.sel.split(' > ').pop() + (r.state !== 'normal' ? ':' + r.state : '') + '  ' + p + ': ' + r.d[p] }), r.media ? h('small', { text: r.media.replace(/[()]/g, '').replace('-width:', ' ') }) : '', h('button', { type: 'button', title: 'Remove this change', 'aria-label': 'Remove change', html: ic('x', 12), onclick: () => { setDecl(r, p, null); twSyncAll(true); } })));
    });
  });
  TW.texts.forEach(t => box.append(h('div', { class: 'chg' }, h('code', { text: 'text  "' + t.from.slice(0, 18) + '" → "' + t.to.slice(0, 18) + '"' }))));
  if (n) box.append(h('div', { style: { padding: '4px 12px' } }, h('button', { class: 'btn sm dng', type: 'button', text: 'Discard everything', onclick: () => { if (confirm('Throw away all ' + n + ' tweaks?')) twResetAll(); } })));
}

let twBuilt = false;
function twShow() {
  if (!twBuilt) { twBuilt = true; discoverTokens(); twBuildFoot(); twBuildHead(); twBuildBody(); }
  else { twBuildHead(); twSyncAll(true); }
  twRenderChanges();
}
