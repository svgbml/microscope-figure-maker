'use strict';
// The measuring and the layout, without a screen, so that test.js can check it.
// The figure is laid out in millimetres, as it will be printed. A panel is a window on its picture:
// zoom 1 shows as much as fits, cx and cy (0 to 1) are the middle of the window.
const PT = 25.4 / 72; // one point in mm
const Calc = {
  PT,
  clamp: (x, a, b) => Math.min(b, Math.max(a, x)),

  // Panels per row, all the same size. head is the height above a panel for its letter, when that stands outside.
  layout({ width, columns, gap, aspect, head = 0 }, count) {
    const cols = Math.max(1, Math.min(columns, count || 1)), rows = Math.max(1, Math.ceil(count / cols));
    const w = (width - gap * (cols - 1)) / cols, h = w / aspect;
    return { width, height: rows * (h + head) + gap * (rows - 1), w, h,
      panels: Array.from({ length: count }, (_, i) => ({ x: (i % cols) * (w + gap), y: Math.floor(i / cols) * (h + head + gap) + head, w, h })) };
  },
  // The part of the picture that shows in a panel, in picture pixels.
  view(p, aspect) {
    const full = Math.min(p.w, p.h * aspect), w = full / p.zoom, h = w / aspect;
    return { x: Calc.clamp(p.cx * p.w - w / 2, 0, p.w - w), y: Calc.clamp(p.cy * p.h - h / 2, 0, p.h - h), w, h };
  },
  // How many micrometres one millimetre of the figure stands for.
  umPerMm: (p, box) => p.um * Calc.view(p, box.w / box.h).w / box.w,

  // 1, 2 or 5 times a power of ten: the longest that stays within a quarter of the panel.
  niceBar(widthUm) {
    const max = widthUm / 4, ten = 10 ** Math.floor(Math.log10(max) + 1e-9);
    return Number(((max / ten >= 5 - 1e-9 ? 5 : max / ten >= 2 - 1e-9 ? 2 : 1) * ten).toPrecision(3));
  },
  barFor(p, box) { // { um, mm } or null without a scale; tooLong when it does not fit
    if (!p.um) return null;
    const per = Calc.umPerMm(p, box), um = p.bar || Calc.niceBar(per * box.w), mm = um / per;
    return { um, mm, tooLong: mm > box.w * 0.9 };
  },
  unit: (um) => (um < 1 ? [um * 1000, 'nm'] : um < 1000 ? [um, 'µm'] : [um / 1000, 'mm']),

  // Zoom factors that give every panel with a scale the same enlargement. Zoom 1 is the least, so the smallest field decides.
  matchZoom(panels, aspect) {
    const full = panels.map((p) => (p.um ? p.um * Math.min(p.w, p.h * aspect) : Infinity)), least = Math.min(...full);
    return full.map((f) => (f === Infinity ? null : f / least));
  },
  // Pixels of the picture per inch of paper.
  dpi: (p, box) => Calc.view(p, box.w / box.h).w / box.w * 25.4,

  // Marks lie on the picture, in picture pixels, so they move along with crop and zoom.
  distance: (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]),
  outlineArea(points) { // shoelace formula, for an outline that closes itself and does not cross itself
    let s = 0;
    points.forEach(([x, y], i) => { const [u, v] = points[(i + 1) % points.length]; s += x * v - u * y; });
    return Math.abs(s) / 2;
  },
  // { px, um }: pixels and µm for a length, square pixels and µm² for an area. um is null without a scale.
  measure(p, m) {
    const px = m.kind === 'area' ? Calc.outlineArea(m.points) : Calc.distance(m.a, m.b);
    return { px, um: p.um ? px * (m.kind === 'area' ? p.um ** 2 : p.um) : null };
  },
  areaUnit: (um2) => (um2 < 0.1 ? [um2 * 1e6, 'nm²'] : um2 < 1e5 ? [um2, 'µm²'] : [um2 / 1e6, 'mm²']),
  // An inset enlarges a part of the picture in a corner of its own panel. src is that part, in picture pixels;
  // x, y, w and h are the place in the panel. The factor drops when the inset would not fit.
  inset(p, m, view, w, h, pad) {
    const q = w / view.w, x = Math.max(0, Math.min(m.a[0], m.b[0])), y = Math.max(0, Math.min(m.a[1], m.b[1]));
    const src = { x, y, w: Math.max(1, Math.min(p.w, Math.max(m.a[0], m.b[0])) - x), h: Math.max(1, Math.min(p.h, Math.max(m.a[1], m.b[1])) - y) };
    const factor = Math.min(m.factor, (w - 2 * pad) / (src.w * q), (h - 2 * pad) / (src.h * q)), iw = src.w * q * factor, ih = src.h * q * factor;
    return { src, factor, w: iw, h: ih, x: m.corner.includes('left') ? pad : w - pad - iw, y: m.corner.includes('top') ? pad : h - pad - ih };
  },
  // The distance from a point to a line piece.
  toSegment([x, y], [ax, ay], [bx, by]) {
    const dx = bx - ax, dy = by - ay, f = Calc.clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1);
    return Math.hypot(x - ax - f * dx, y - ay - f * dy);
  },

  letter(i, style) {
    if (style === 'none') return '';
    let s = '';
    for (let n = i + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + (n - 1) % 26) + s;
    return style === 'lower' ? s.toLowerCase() : s;
  },

  // Lowest and highest value in a picture, and what each value looks like between black and white.
  range(data) {
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < data.length; i++) { const v = data[i]; if (v < lo) lo = v; if (v > hi) hi = v; }
    return lo <= hi ? [lo, hi] : [0, 1];
  },
  tints: { gray: [1, 1, 1], green: [0, 1, 0], magenta: [1, 0, 1], cyan: [0, 1, 1], yellow: [1, 1, 0], red: [1, 0, 0], blue: [0.25, 0.4, 1] },
  // Black and white that leave out the darkest and brightest 0.1 percent, so that one hot pixel does not decide.
  autoRange(data, [lo, hi]) {
    const bins = new Uint32Array(4096), k = 4095 / (hi - lo || 1), cut = data.length / 1000;
    for (let i = 0; i < data.length; i++) bins[Math.floor((data[i] - lo) * k)]++;
    let a = 0, b = 4095, sum = 0;
    while (a < b && (sum += bins[a]) <= cut) a++;
    for (sum = 0; b > a && (sum += bins[b]) <= cut;) b--;
    return b > a ? [lo + a / k, lo + b / k] : [lo, hi];
  },
  // Turns raw values into RGBA; channels is 1, 3 or 4, and a fourth is skipped. The conversion is a straight line, so ratios between black and white stay true.
  render({ data, channels, w, h }, black, white, tint = 'gray', out = new Uint8ClampedArray(w * h * 4)) {
    const k = 255 / (white - black || 1), c = Calc.tints[tint];
    // Whole numbers go through a table, which is several times faster.
    const table = data instanceof Uint8Array || data instanceof Uint8ClampedArray || data instanceof Uint16Array
      ? Uint8ClampedArray.from({ length: data.BYTES_PER_ELEMENT === 1 ? 256 : 65536 }, (_, v) => (v - black) * k) : null;
    for (let i = 0, p = 0, n = w * h; i < n; i++, p += 4) {
      if (channels === 1) {
        const v = table ? table[data[i]] : Calc.clamp((data[i] - black) * k, 0, 255);
        out[p] = v * c[0]; out[p + 1] = v * c[1]; out[p + 2] = v * c[2];
      } else for (let j = 0; j < 3; j++) { const v = data[i * channels + j]; out[p + j] = table ? table[v] : (v - black) * k; }
      out[p + 3] = 255;
    }
    return out;
  },
  // Ink that stands out on a background, 0 (black) to 1 (white). Halfway in contrast between black and white lies at 0.179.
  luminance(r, g, b) { const f = (x) => ((x /= 255) <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4); return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); },
  ink: (luminance) => (luminance > 0.179 ? '#000' : '#fff'),

  // PNG: puts the print resolution in the file, so that Word uses the right size.
  pngWithDpi(buffer, dpi) {
    const old = new Uint8Array(buffer), chunk = new Uint8Array(21), v = new DataView(chunk.buffer), ppm = Math.round(dpi / 0.0254);
    v.setUint32(0, 9); chunk.set([0x70, 0x48, 0x59, 0x73], 4); v.setUint32(8, ppm); v.setUint32(12, ppm); chunk[16] = 1;
    v.setUint32(17, Calc.crc(chunk.subarray(4, 17)));
    const out = new Uint8Array(old.length + 21);
    out.set(old.subarray(0, 33)); out.set(chunk, 33); out.set(old.subarray(33), 54); // right after the header
    return out;
  },
  crc(bytes) {
    let c = 0xffffffff;
    for (const b of bytes) { c ^= b; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xedb88320 : c >>> 1; }
    return (c ^ 0xffffffff) >>> 0;
  },
};
globalThis.Calc = Calc;
