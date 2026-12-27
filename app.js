'use strict';
// The screen. kit.js supplies $, el, t, num, download, onFiles, seal, recall, remember and start.
const panels = [];
const fig = { width: 170, columns: 2, gap: 2, aspect: 4 / 3, letters: 'upper', letterPlace: 'in', corner: 'right', ink: 'auto', thick: 3, textSize: 9, label: true, backing: false, dpi: 300, ...recall('figure', {}) };
let chosen = 0, message = null, k = 1; // k: screen pixels per mm of the figure
const small = el('canvas', { width: 8, height: 8 }).getContext('2d', { willReadFrequently: true });
const sig = (n, d = 4) => n.toLocaleString(lang === 'nl' ? 'nl-NL' : 'en-GB', { maximumSignificantDigits: d, useGrouping: false });
const length = (um) => { const [n, u] = Calc.unit(um); return `${sig(n)}\u00a0${u}`; };
const head = () => (fig.letters !== 'none' && fig.letterPlace === 'out' ? fig.textSize * 1.3 * Calc.PT * 1.3 : 0);
const layout = () => Calc.layout({ ...fig, head: head() }, panels.length);
const letterOf = (i) => Calc.letter(i, fig.letters === 'none' ? 'upper' : fig.letters);
const say = (...m) => { message = m; $('status').textContent = m[0] ? t(...m) : ''; };

// ---------- drawing: the same for the screen and for the saved file ----------
function ink(p, view, box, area) { // black or white, whichever stands out on the part of the panel under area
  if (fig.ink !== 'auto') return fig.ink === 'white' ? '#fff' : '#000';
  const q = view.w / box.w;
  small.drawImage(p.pic, view.x + area.x * q, view.y + area.y * q, area.w * q, area.h * q, 0, 0, 8, 8);
  const d = small.getImageData(0, 0, 8, 8).data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) sum += Calc.luminance(d[i], d[i + 1], d[i + 2]);
  return Calc.ink(sum / 64);
}
function drawFigure(g, scale) {
  const lay = layout(), mm = (x) => x * scale;
  g.fillStyle = '#fff';
  g.fillRect(0, 0, g.canvas.width, g.canvas.height);
  g.imageSmoothingEnabled = true;
  g.imageSmoothingQuality = 'high';
  g.textBaseline = 'alphabetic';
  const pt = Calc.PT * scale, font = (size, weight = '') => `${weight} ${size}px Arial, Helvetica, "Liberation Sans", sans-serif`;
  panels.forEach((p, i) => {
    const b = lay.panels[i], x = Math.round(mm(b.x)), y = Math.round(mm(b.y)), w = Math.round(mm(b.x + b.w)) - x, h = Math.round(mm(b.y + b.h)) - y;
    const view = Calc.view(p, b.w / b.h), pad = mm(2), box = { w, h };
    g.drawImage(p.pic, view.x, view.y, view.w, view.h, x, y, w, h);
    const back = (color, a) => { if (!fig.backing) return; g.fillStyle = color === '#fff' ? '#000' : '#fff'; g.fillRect(x + a.x, y + a.y, a.w, a.h); };

    const mark = Calc.letter(i, fig.letters);
    if (mark) {
      const size = fig.textSize * 1.3 * pt;
      g.font = font(size, 'bold');
      if (fig.letterPlace === 'out') { g.fillStyle = '#000'; g.fillText(mark, x, y - size * 0.35); } else {
        const a = { x: pad - size * 0.2, y: pad - size * 0.2, w: g.measureText(mark).width + size * 0.4, h: size * 0.72 + size * 0.4 };
        const color = ink(p, view, box, a);
        back(color, a);
        g.fillStyle = color;
        g.fillText(mark, x + pad, y + pad + size * 0.72);
      }
    }
    const bar = Calc.barFor(p, { w, h }); // in pixels here, so that rounding of the panel cannot shift the scale
    if (!bar || bar.tooLong) return;
    const size = fig.textSize * pt, thick = Math.max(1, Math.round(fig.thick * pt)), text = length(bar.um);
    g.font = font(size);
    const tw = fig.label ? g.measureText(text).width : 0, th = fig.label ? size * 0.72 + size * 0.45 : 0;
    const wide = Math.max(tw, bar.mm), left = Math.round(fig.corner === 'right' ? w - pad - wide : pad), top = Math.round(h - pad - thick);
    const s = size * 0.35, a = { x: left - s, y: top - th - s, w: wide + 2 * s, h: th + thick + 2 * s };
    const color = ink(p, view, box, a);
    back(color, a);
    g.fillStyle = color;
    // The label is centred over the bar; the bar starts on a whole pixel and keeps its exact length.
    g.fillRect(x + Math.round(left + (wide - bar.mm) / 2), y + top, bar.mm, thick);
    if (fig.label) g.fillText(text, x + left + (wide - tw) / 2, y + top - size * 0.45);
  });
}
function drawRulers(lay) {
  const color = getComputedStyle($('stage')).color, dpr = devicePixelRatio || 1;
  for (const [id, mm, across] of [['rulerX', lay.width, true], ['rulerY', lay.height, false]]) {
    const c = $(id), long = Math.ceil(mm * k) + 1, w = across ? long : 26, h = across ? 26 : long;
    c.width = w * dpr; c.height = h * dpr; c.style.width = `${w}px`; c.style.height = `${h}px`;
    const g = c.getContext('2d');
    g.scale(dpr, dpr);
    g.fillStyle = color;
    g.font = '11px "Segoe UI", system-ui, sans-serif';
    const step = k * 1 >= 3 ? 1 : 5, each = k * 10 >= 26 ? 10 : 50;
    for (let i = 0; i <= mm + 1e-6; i += step) {
      const l = i % 10 === 0 ? 10 : i % 5 === 0 ? 7 : 4, at = Math.min(i * k, long - 1);
      g.fillRect(across ? at : 26 - l, across ? 26 - l : at, across ? 1 : l, across ? l : 1);
      if (i % each === 0 && i && at < long - 10) {
        if (across) { g.textAlign = 'center'; g.fillText(i, at, 12); } else { g.save(); g.translate(12, at); g.rotate(-Math.PI / 2); g.textAlign = 'center'; g.fillText(i, 0, 0); g.restore(); }
      }
    }
  }
}
function draw() {
  const n = panels.length || 3, lay = Calc.layout(panels.length ? { ...fig, head: head() } : { width: 170, columns: 3, gap: 2, aspect: 4 / 3 }, n);
  const room = $('stage').clientWidth - 26 - 2, tall = innerWidth >= 900 ? Math.max(240, $('stage').clientHeight - 26 - 34) : Infinity;
  k = Math.max(0.5, Math.min(room / lay.width, tall / lay.height, 7));
  const dpr = devicePixelRatio || 1, art = $('art'), w = Math.floor(lay.width * k), h = Math.floor(lay.height * k);
  art.width = Math.round(w * dpr); art.height = Math.round(h * dpr);
  art.style.width = `${w}px`; art.style.height = `${h}px`;
  if (panels.length) drawFigure(art.getContext('2d'), k * dpr);
  drawRulers(lay);
  $('sizeNote').textContent = panels.length ? t('size', { w: num(lay.width, 1), h: num(lay.height, 1) }) : '';
  [...$('slots').children].forEach((s, i) => { const b = lay.panels[i]; Object.assign(s.style, { left: `${b.x * k}px`, top: `${b.y * k}px`, width: `${b.w * k}px`, height: `${b.h * k}px` }); });
}
let waiting = false;
function redraw() { if (waiting) return; waiting = true; requestAnimationFrame(() => { waiting = false; draw(); }); }

// ---------- texts and fields ----------
function scaleText(p) {
  if (!p.um) return t('from_none');
  return t(`from_${p.from}`, { px: num(p.note?.px ?? null, 1), real: p.note?.real, name: p.note?.name });
}
function checks() {
  const lay = layout(), box = lay.panels[0], out = [];
  panels.forEach((p, i) => {
    const x = letterOf(i), add = (key, vars = {}) => out.push(t(key, { x, ...vars }));
    if (!p.um) add('check_none');
    else {
      if (p.from === 'resolution') add('check_resolution');
      if (p.from === 'preset' && p.note.width !== p.w) add('check_preset', { a: p.note.width, b: p.w });
      if (Calc.barFor(p, box).tooLong) add('check_long');
    }
    const dpi = Calc.dpi(p, box);
    if (dpi < Math.min(fig.dpi, 300) * 0.99) add('check_dpi', { n: Math.round(dpi) });
  });
  const per = panels.filter((p) => p.um).map((p) => Calc.umPerMm(p, box));
  const good = !out.length;
  if (per.length > 1 && Math.max(...per) / Math.min(...per) > 1.005) out.push(t('check_match'));
  if (good) out.unshift(t('check_ok'));
  $('checks').className = good ? 'good' : 'warn';
  $('checks').replaceChildren(...out.map((s) => el('li', {}, s)));
}
function caption() {
  const box = layout().panels[0], groups = new Map();
  panels.forEach((p, i) => { const b = Calc.barFor(p, box); if (b && !b.tooLong) groups.set(b.um, [...(groups.get(b.um) || []), letterOf(i)]); });
  const join = (a) => (a.length > 1 ? a.slice(0, -1).join(', ') + t('and') + a.at(-1) : a[0]);
  const list = [...groups].map(([um, xs]) => (xs.length === panels.length ? t('cap_all', { len: length(um) }) : t('cap_item', { x: join(xs), len: length(um) }))).join('; ');
  $('caption').value = [...(list ? [t('cap_bars', { list }), ''] : []), ...panels.map((p, i) => t('cap_detail', {
    x: letterOf(i), name: p.name, layer: p.layers > 1 ? t('cap_layer', { n: p.layer + 1 }) : '',
    scale: p.um ? t('cap_scale', { n: sig(p.um), from: t(`capFrom_${p.from}`) }) : t('cap_noscale'),
    a: sig(p.black), b: sig(p.white), tint: p.tint === 'gray' ? '' : t('cap_tint', { c: t(`tint_${p.tint}`).toLowerCase() }),
  }))].join('\n');
}
const zoomOf = (v) => 40 ** (v / 100), slideOf = (z) => Math.log(z) / Math.log(40) * 100;
const set = (id, v) => { if (document.activeElement !== $(id)) $(id).value = v; };
function renderPanel() {
  const p = panels[chosen], i = chosen;
  $('panelTitle').textContent = t('panel', { x: letterOf(i) });
  $('panelName').textContent = t('nameSize', { name: p.name, w: p.w, h: p.h }) + (p.layers > 1 ? `, ${t('layers', { n: p.layers })}` : '');
  $('before').disabled = i === 0;
  $('after').disabled = i === panels.length - 1;
  $('layerRow').hidden = p.layers < 2;
  $('layer').max = p.layers;
  set('layer', p.layer + 1);
  $('scaleState').textContent = scaleText(p);
  $('scaleState').className = p.um && p.from !== 'resolution' ? 'dim' : 'warn';
  set('scale', p.um ? sig($('scaleUnit').value === 'um' ? p.um : 1 / p.um, 6) : '');
  $('bar').placeholder = t('barAuto');
  set('bar', p.bar ? sig(p.bar) : '');
  $('zoom').value = slideOf(p.zoom);
  $('zoomOut').textContent = `${num(p.zoom, 1)}×`;
  for (const id of ['black', 'white']) {
    const [lo, hi] = p.extent;
    Object.assign($(id), { min: lo, max: hi, step: p.whole ? 1 : (hi - lo) / 1000 });
    $(id).value = p[id];
    $(`${id}Out`).textContent = sig(p[id]);
  }
  $('tintRow').hidden = !p.gray;
  $('tint').value = p.tint;
  $('presetSave').disabled = !p.um;
  const kept = recall('scales', []);
  $('presets').replaceChildren(el('option', { value: '' }, t('presetPick')), ...kept.map((s, n) => el('option', { value: n }, `${s.name} (${sig(s.um)} µm)`)));
  const now = p.from === 'preset' ? kept.findIndex((s) => s.name === p.note.name) : -1;
  $('presets').value = now < 0 ? '' : now;
  $('presets').disabled = !kept.length;
  $('presetDelete').hidden = now < 0;
}
function fields() { // everything except the drawing
  if (!panels.length) return;
  renderPanel();
  checks();
  caption();
  [...$('slots').children].forEach((s, i) => { s.setAttribute('aria-pressed', i === chosen); s.setAttribute('aria-label', t('slotLabel', { x: t('panel', { x: letterOf(i) }) })); });
}
const change = () => { fields(); redraw(); };
const options = (id, keys, name = (x) => t(`${id}_${x}`)) => { $(id).replaceChildren(...keys.map((x) => el('option', { value: x }, name(x)))); $(id).value = fig[id]; };

function render() { // called at the start, after a change of language and when panels come, go or move
  const any = panels.length > 0;
  document.body.classList.toggle('working', any);
  $('start').hidden = any;
  $('side').hidden = !any;
  $('clear').disabled = !any;
  chosen = Calc.clamp(chosen, 0, Math.max(0, panels.length - 1));
  if (message) $('status').textContent = message[0] ? t(...message) : '';
  for (const [id, sign] of [['before', '←'], ['after', '→']]) { $(id).textContent = sign; $(id).title = t(id); $(id).setAttribute('aria-label', t(id)); }
  for (const id of ['gripA', 'gripB']) $(id).setAttribute('aria-label', t(id));
  $('scale').setAttribute('aria-label', t('scaleTitle'));
  $('scaleUnit').setAttribute('aria-label', t('scaleTitle'));
  $('presets').setAttribute('aria-label', t('presetPick'));
  $('presetName').placeholder = t('presetName');
  $('presetName').setAttribute('aria-label', t('presetName'));
  $('caption').setAttribute('aria-label', t('captionTitle'));
  options('letters', ['upper', 'lower', 'none']);
  options('letterPlace', ['in', 'out']);
  options('corner', ['right', 'left']);
  options('ink', ['auto', 'white', 'black']);
  $('aspect').replaceChildren(...[[1, t('square')], [4 / 3, '4:3'], [3 / 2, '3:2'], [16 / 9, '16:9'], [3 / 4, '3:4']].map(([v, s]) => el('option', { value: v }, s)));
  $('aspect').value = fig.aspect;
  $('tint').replaceChildren(...Object.keys(Calc.tints).map((x) => el('option', { value: x }, t(`tint_${x}`))));
  for (const id of ['width', 'columns', 'gap', 'thick', 'textSize', 'dpi']) $(id).value = fig[id];
  for (const id of ['label', 'backing']) $(id).checked = fig[id];
  $('art').setAttribute('aria-label', any ? t('figureTitle') : t('drop'));
  $('slots').replaceChildren(...(any ? panels.map((_, i) => slot(i)) : [0, 1, 2].map((i) => {
    const s = el('button', { type: 'button', className: 'empty', onclick: () => $('files').click() }, el('b', {}, letterOf(i)));
    if (i === 1) s.append(el('span', {}, t('drop'))); else { s.tabIndex = -1; s.setAttribute('aria-hidden', 'true'); }
    return s;
  })));
  fields();
  draw();
}

// ---------- panels ----------
function show(p) { // the picture with its black, white and colour
  const plain = p.base && p.black === 0 && p.white === 255 && p.tint === 'gray';
  if (plain) { p.pic = p.base; return; }
  if (!p.raw) p.raw = { w: p.w, h: p.h, channels: 4, data: p.base.getContext('2d').getImageData(0, 0, p.w, p.h).data };
  p.made ??= el('canvas', { width: p.w, height: p.h });
  p.image ??= new ImageData(p.w, p.h);
  Calc.render(p.raw, p.black, p.white, p.tint, p.image.data);
  p.made.getContext('2d').putImageData(p.image, 0, 0);
  p.pic = p.made;
}
function panel(name, { base = null, raw = null, um = null, from = null, tint = 'gray', layers = 1, file = null }) {
  const w = base ? base.width : raw.w, h = base ? base.height : raw.h;
  const p = { name, base, raw, w, h, um, from, note: null, bar: null, zoom: 1, cx: 0.5, cy: 0.5, tint, layers, layer: 0, file };
  setRaw(p);
  return p;
}
function setRaw(p) {
  const wide = p.raw && p.raw.bits !== 8;
  p.whole = !p.raw?.float;
  p.gray = !!p.raw && p.raw.channels === 1;
  p.extent = wide ? Calc.range(p.raw.data) : [0, 255];
  if (p.extent[0] === p.extent[1]) p.extent[1]++;
  [p.black, p.white] = p.extent;
  show(p);
}
async function load(name, blob) {
  const bytes = new Uint8Array(await blob.slice(0, 16).arrayBuffer());
  if (Tiff.isBigTiff(bytes)) throw new TiffError('bigtiff');
  if (Tiff.isTiff(bytes)) {
    const file = Tiff.open(await blob.arrayBuffer()), raw = await Tiff.read(file, 0);
    return panel(name, { raw, um: file.scale?.um, from: file.scale?.from, layers: file.layers.length, file });
  }
  let bitmap;
  try { bitmap = await createImageBitmap(blob); } catch { throw new TiffError('image'); }
  const { width: w, height: h } = bitmap;
  if (w > 16384 || h > 16384 || w * h > 2e8) throw new TiffError('large');
  const base = el('canvas', { width: w, height: h }), g = base.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); g.drawImage(bitmap, 0, 0);
  bitmap.close();
  // A gray picture can get a colour, so find out whether it is one.
  const d = g.getImageData(0, 0, w, h).data;
  let gray = true;
  for (let i = 0; i < d.length && gray; i += 4) gray = d[i] === d[i + 1] && d[i] === d[i + 2];
  let raw = null;
  if (gray) { raw = { w, h, channels: 1, bits: 8, data: new Uint8Array(w * h) }; for (let i = 0; i < raw.data.length; i++) raw.data[i] = d[i * 4]; }
  return panel(name, { base, raw });
}
async function add(files) {
  say('busy');
  const bad = [], before = panels.length;
  for (const f of files) {
    try { panels.push(await load(f.name, f)); } catch (e) { bad.push([`bad_${e.code in badCodes ? e.code : 'broken'}`, { name: f.name }]); }
  }
  const n = panels.length - before;
  if (n) chosen = before;
  render();
  if (bad.length) { message = null; $('status').textContent = bad.map((b) => t(...b)).join(' '); } else say(...(n === 1 ? ['addedOne', { name: files[0].name }] : ['added', { n }]));
}
const badCodes = { image: 1, broken: 1, bigtiff: 1, compression: 1, kind: 1, bits: 1, large: 1 };

function slot(i) { // the panel on the sheet: click to choose, drag to move the picture under its frame
  const s = el('button', { type: 'button', className: 'slot' }), p = panels[i];
  const move = (dx, dy) => { const v = Calc.view(p, fig.aspect); p.cx = Calc.clamp((v.x + v.w / 2 + dx) / p.w, v.w / 2 / p.w, 1 - v.w / 2 / p.w); p.cy = Calc.clamp((v.y + v.h / 2 + dy) / p.h, v.h / 2 / p.h, 1 - v.h / 2 / p.h); redraw(); };
  s.onclick = () => { if (chosen !== i) { chosen = i; fields(); } };
  s.onpointerdown = (e) => {
    if (e.button || (e.pointerType === 'touch' && chosen !== i)) return;
    if (chosen !== i) { chosen = i; fields(); }
    s.setPointerCapture(e.pointerId);
    let [x, y] = [e.clientX, e.clientY];
    s.onpointermove = (m) => { const q = Calc.view(p, fig.aspect).w / s.clientWidth; move((x - m.clientX) * q, (y - m.clientY) * q); [x, y] = [m.clientX, m.clientY]; };
    s.onpointerup = s.onpointercancel = () => { s.onpointermove = null; };
  };
  s.addEventListener('wheel', (e) => { if (chosen !== i) return; e.preventDefault(); zoomTo(p, p.zoom * 1.0015 ** -e.deltaY); }, { passive: false });
  s.onkeydown = (e) => {
    const step = Calc.view(p, fig.aspect).w * (e.shiftKey ? 0.1 : 0.02), by = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (by) { e.preventDefault(); move(...by); } else if ('+=-'.includes(e.key)) zoomTo(p, p.zoom * (e.key === '-' ? 1 / 1.1 : 1.1));
  };
  return s;
}
function zoomTo(p, z) { p.zoom = Calc.clamp(z, 1, 40); change(); }
const swap = (a, b) => { [panels[a], panels[b]] = [panels[b], panels[a]]; chosen = b; render(); };
const setScale = (p, um, from, note = null) => { Object.assign(p, um > 0 ? { um, from, note } : { um: null, from: null, note: null }); change(); };

$('before').onclick = () => swap(chosen, chosen - 1);
$('after').onclick = () => swap(chosen, chosen + 1);
$('remove').onclick = () => { panels.splice(chosen, 1); say(''); render(); };
$('layer').onchange = async () => {
  const p = panels[chosen], n = Calc.clamp(Math.round($('layer').value) || 1, 1, p.layers) - 1;
  try {
    const raw = await Tiff.read(p.file, n);
    if (raw.w !== p.w || raw.h !== p.h) p.made = p.image = null;
    Object.assign(p, { raw, w: raw.w, h: raw.h, layer: n });
    if (raw.channels !== 1) p.tint = 'gray';
    setRaw(p);
  } catch (e) { say(`bad_${e.code in badCodes ? e.code : 'broken'}`, { name: p.name }); }
  $('layer').value = p.layer + 1;
  change();
};
$('scale').onchange = () => { const v = Kit.number($('scale').value), p = panels[chosen]; $('scale').blur(); setScale(p, v > 0 ? ($('scaleUnit').value === 'um' ? v : 1 / v) : null, 'typed'); };
$('scaleUnit').onchange = () => fields();
$('bar').onchange = () => { const v = Kit.number($('bar').value); panels[chosen].bar = v > 0 ? v : null; $('bar').blur(); change(); };
$('presets').onchange = () => { const s = recall('scales', [])[$('presets').value]; if (s) setScale(panels[chosen], s.um, 'preset', { name: s.name, width: s.width }); };
$('presetSave').onclick = () => { $('presetForm').hidden = !$('presetForm').hidden; if (!$('presetForm').hidden) $('presetName').focus(); };
$('presetForm').onsubmit = (e) => {
  e.preventDefault();
  const p = panels[chosen], name = $('presetName').value.trim();
  if (!name || !p.um) return;
  remember('scales', [...recall('scales', []).filter((s) => s.name !== name), { name, um: p.um, width: p.w }].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })));
  $('presetForm').hidden = true;
  $('presetName').value = '';
  setScale(p, p.um, 'preset', { name, width: p.w });
};
$('presetDelete').onclick = () => { const p = panels[chosen], { name } = p.note; remember('scales', recall('scales', []).filter((s) => s.name !== name)); fields(); };

$('zoom').oninput = () => zoomTo(panels[chosen], zoomOf($('zoom').value));
let toning = false;
const tone = () => { if (toning) return; toning = true; requestAnimationFrame(() => { toning = false; show(panels[chosen]); change(); }); };
$('black').oninput = () => { const p = panels[chosen], gap = p.whole ? 1 : (p.extent[1] - p.extent[0]) / 1000; p.black = Math.min(Number($('black').value), p.extent[1] - gap); p.white = Math.max(p.white, p.black + gap); tone(); };
$('white').oninput = () => { const p = panels[chosen], gap = p.whole ? 1 : (p.extent[1] - p.extent[0]) / 1000; p.white = Math.max(Number($('white').value), p.extent[0] + gap); p.black = Math.min(p.black, p.white - gap); tone(); };
$('tint').onchange = () => { panels[chosen].tint = $('tint').value; tone(); };
$('auto').onclick = () => {
  const p = panels[chosen];
  let data = p.raw?.data;
  if (!data || p.raw.channels === 4) { const d = p.base.getContext('2d').getImageData(0, 0, p.w, p.h).data; data = d.filter((_, i) => i % 4 !== 3); }
  [p.black, p.white] = Calc.autoRange(data, p.extent).map((v) => (p.whole ? Math.round(v) : v));
  if (p.white <= p.black) [p.black, p.white] = p.extent;
  tone();
};
$('reset').onclick = () => { const p = panels[chosen]; Object.assign(p, { black: p.extent[0], white: p.extent[1], tint: 'gray', zoom: 1, cx: 0.5, cy: 0.5 }); tone(); };
$('same').onclick = () => {
  const from = panels[chosen], wide = from.extent[0] !== 0 || from.extent[1] !== 255;
  for (const p of panels) {
    const same = p.whole === from.whole && (p.raw?.bits ?? 8) === (from.raw?.bits ?? 8);
    if (p === from || !same) continue;
    if (wide) p.extent = [Math.min(p.extent[0], from.black), Math.max(p.extent[1], from.white)];
    [p.black, p.white] = [from.black, from.white];
    show(p);
  }
  change();
};

for (const id of ['width', 'columns', 'gap', 'thick', 'textSize']) $(id).onchange = () => { const e = $(id), v = Number(e.value); fig[id] = Calc.clamp(e.value === '' || Number.isNaN(v) ? fig[id] : id === 'columns' ? Math.round(v) : v, Number(e.min), Number(e.max)); e.value = fig[id]; settle(); };
for (const id of ['aspect', 'dpi']) $(id).onchange = () => { fig[id] = Number($(id).value); settle(); };
for (const id of ['letters', 'letterPlace', 'corner', 'ink']) $(id).onchange = () => { fig[id] = $(id).value; settle(); };
for (const id of ['label', 'backing']) $(id).onchange = () => { fig[id] = $(id).checked; settle(); };
function settle() { remember('figure', fig); change(); }
$('match').onclick = () => { Calc.matchZoom(panels, fig.aspect).forEach((z, i) => { if (z) panels[i].zoom = Calc.clamp(z, 1, 40); }); change(); };

// ---------- measuring a known distance ----------
const line = { a: [0, 0], b: [0, 0], active: 'a' };
function drawLine() {
  const p = panels[chosen], c = $('photoArt'), q = c.clientWidth / p.w;
  for (const [id, key] of [['gripA', 'a'], ['gripB', 'b']]) Object.assign($(id).style, { left: `${(line[key][0] + 0.5) * q}px`, top: `${(line[key][1] + 0.5) * q}px` });
  for (const id of ['lineBack', 'lineFront']) for (const [n, v] of [['x1', line.a[0]], ['y1', line.a[1]], ['x2', line.b[0]], ['y2', line.b[1]]]) $(id).setAttribute(n, (v + 0.5) * q);
  const g = $('loupe').getContext('2d'), [x, y] = line[line.active], n = 22;
  g.imageSmoothingEnabled = false;
  g.fillStyle = '#808080'; g.fillRect(0, 0, 180, 180);
  g.drawImage(p.pic, x + 0.5 - n / 2, y + 0.5 - n / 2, n, n, 0, 0, 180, 180);
  for (const [color, w] of [['#fff', 3], ['#b3195a', 1]]) { g.strokeStyle = color; g.lineWidth = w; g.beginPath(); g.moveTo(90, 0); g.lineTo(90, 180); g.moveTo(0, 90); g.lineTo(180, 90); g.stroke(); }
  const px = Math.hypot(line.a[0] - line.b[0], line.a[1] - line.b[1]), real = Kit.number($('real').value), um = real > 0 && px ? real * ($('realUnit').value === 'mm' ? 1000 : 1) / px : null;
  $('measured').textContent = um ? t('measuredScale', { px: num(px, 1), um: sig(um), err: num(100 / px, 2) }) : t('measured', { px: num(px, 1) });
  $('measureUse').disabled = !um;
  return { px, um };
}
$('measure').onclick = () => {
  const p = panels[chosen], c = $('photoArt');
  $('ruler').showModal();
  const q = Math.min(1, ($('photo').parentElement.clientWidth - 48) / p.w, Math.max(200, innerHeight - 420) / p.h), dpr = devicePixelRatio || 1;
  c.style.width = `${p.w * q}px`; c.style.height = `${p.h * q}px`;
  c.width = p.w * q * dpr; c.height = p.h * q * dpr;
  const g = c.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(p.pic, 0, 0, c.width, c.height);
  Object.assign(line, { a: [Math.round(p.w * 0.25), Math.round(p.h / 2)], b: [Math.round(p.w * 0.75), Math.round(p.h / 2)], active: 'a' });
  $('real').value = '';
  drawLine();
};
for (const [id, key] of [['gripA', 'a'], ['gripB', 'b']]) {
  const go = (x, y) => { const p = panels[chosen]; line[key] = [Calc.clamp(x, 0, p.w - 1), Calc.clamp(y, 0, p.h - 1)]; line.active = key; drawLine(); };
  $(id).onfocus = () => { line.active = key; drawLine(); };
  $(id).onpointerdown = (e) => {
    $(id).setPointerCapture(e.pointerId);
    const from = [e.clientX, e.clientY], at = [...line[key]];
    $(id).onpointermove = (m) => { const q = panels[chosen].w / $('photoArt').clientWidth; go(Math.round(at[0] + (m.clientX - from[0]) * q), Math.round(at[1] + (m.clientY - from[1]) * q)); };
    $(id).onpointerup = $(id).onpointercancel = () => { $(id).onpointermove = null; };
  };
  $(id).onkeydown = (e) => {
    const s = e.shiftKey ? 10 : 1, by = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] }[e.key];
    if (by) { e.preventDefault(); go(line[key][0] + by[0], line[key][1] + by[1]); }
  };
}
$('real').oninput = $('realUnit').onchange = drawLine;
$('measureStop').onclick = () => $('ruler').close();
$('measureForm').onsubmit = (e) => {
  e.preventDefault();
  const { px, um } = drawLine();
  if (!um) return;
  $('ruler').close();
  setScale(panels[chosen], um, 'measured', { px, real: `${$('real').value.trim()} ${$('realUnit').value}` });
};

// ---------- saving ----------
async function save(kind) {
  const lay = layout(), scale = fig.dpi / 25.4, c = el('canvas', { width: Math.round(lay.width * scale), height: Math.round(lay.height * scale) }), name = `${t('fileName')}.${kind === 'png' ? 'png' : 'tif'}`;
  try {
    if (c.width > 16384 || c.height > 16384 || c.width * c.height > 2e8) throw new Error('too large');
    const g = c.getContext('2d');
    drawFigure(g, scale);
    if (kind === 'png') {
      const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
      download(name, Calc.pngWithDpi(await blob.arrayBuffer(), fig.dpi), 'image/png');
    } else download(name, Tiff.write(g.getImageData(0, 0, c.width, c.height).data, c.width, c.height, fig.dpi), 'image/tiff');
    say('saved', { name });
  } catch { say('saveFail'); }
}
$('png').onclick = () => save('png');
$('tiff').onclick = () => save('tiff');
$('copy').onclick = async () => { try { await navigator.clipboard.writeText($('caption').value); say('copied'); } catch { $('caption').select(); say('copyFail'); } };

$('example').onclick = () => {
  for (const e of Example.make()) panels.push(panel(e.name, { base: e.canvas, raw: e.raw, um: e.um, from: 'example', tint: e.tint }));
  chosen = 1;
  render();
};
onFiles(add);
addEventListener('paste', (e) => { const files = [...e.clipboardData.files]; if (files.length) { seal(); add(files); } });
new ResizeObserver(redraw).observe($('stage'));
start();
