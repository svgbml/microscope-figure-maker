// node --test    (only invented data)
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const TOOL = require('./tool.js');
for (const f of ['kit-text', 'kit', 'tiff', 'calc', 'example', 'text']) require(`./${f}.js`);
const read = (f) => fs.readFileSync(`${__dirname}/${f}`, 'utf8');

// ---------- the tool ----------
const want = require('./test-data/expected.json');
const tif = (name) => { const b = fs.readFileSync(`${__dirname}/test-data/${name}`); return Tiff.open(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
const sum = (a) => a.reduce((s, v, i) => s + v * (i % 997 + 1), 0);
const near = (a, b, tolerance = 1e-9) => assert.ok(Math.abs(a - b) <= tolerance * Math.abs(b), `${a} is not ${b}`);
const box = { w: 80, h: 60 }, pic = (more) => ({ w: 1600, h: 1200, um: 0.5, zoom: 1, cx: 0.5, cy: 0.5, bar: null, ...more });

for (const [name, e] of Object.entries(want)) if (name !== 'stack') test(`reads ${name}, made with other software`, async () => {
  const r = await Tiff.read(tif(name), 0);
  assert.deepEqual([r.w, r.h, r.channels], [e.w, e.h, e.channels]);
  near(sum(Array.from(r.data)), e.sum);
});
test('pixel size: ImageJ, OME, and no guess from a printing resolution', async () => {
  for (const [name, um, from] of [['imagej-stack.tif', 0.325, 'imagej'], ['ome.ome.tif', 0.1625, 'ome'], ['camera-cm.tif', 0.25, 'resolution']]) {
    const f = tif(name);
    near(f.scale.um, um, 1e-5);
    assert.equal(f.scale.from, from);
  }
  assert.equal(tif('dpi300.tif').scale, null);
  assert.equal(tif('gray8.tif').scale, null);
});
test('all layers of a stack', async () => {
  for (const name of ['imagej-stack.tif', 'ome.ome.tif']) {
    const f = tif(name);
    assert.equal(f.layers.length, 3);
    for (let i = 0; i < 3; i++) near(sum(Array.from((await Tiff.read(f, i)).data)), want.stack[i]);
  }
});
test('a damaged file gives a clear error', async () => {
  const b = fs.readFileSync(`${__dirname}/test-data/gray16-be-lzw-predictor.tif`);
  for (const n of [4, 9, 60, 300, b.length >> 1]) await assert.rejects(async () => { const c = Uint8Array.from(b).slice(0, n); await Tiff.read(Tiff.open(c.buffer), 0); }, TiffError, `cut at ${n}`);
});
test('units of the pixel size', () => {
  assert.deepEqual(['µm', '\u03bcm', '\\u00B5m', '&#181;m', 'micron', 'nm', 'mm', 'pixel', ''].map(Tiff.micrometres), [1, 1, 1, 1, 1, 0.001, 1000, null, null]);
});
test('scale bar: the length on paper follows from the scale', () => {
  // 1600 pixels of 0.5 µm is 800 µm on 80 mm, so 10 µm per mm.
  near(Calc.umPerMm(pic(), box), 10);
  assert.deepEqual(Calc.barFor(pic(), box), { um: 200, mm: 20, tooLong: false });
  assert.deepEqual(Calc.barFor(pic({ zoom: 4 }), box), { um: 50, mm: 20, tooLong: false });
  assert.deepEqual(Calc.barFor(pic({ bar: 150 }), box), { um: 150, mm: 15, tooLong: false });
  assert.equal(Calc.barFor(pic({ bar: 1000 }), box).tooLong, true);
  assert.equal(Calc.barFor(pic({ um: null }), box), null);
  // A wide picture in a square panel loses its sides, not its scale.
  near(Calc.umPerMm(pic(), { w: 60, h: 60 }), 1200 * 0.5 / 60);
  assert.deepEqual([4, 8, 19, 20, 21, 0.4, 4000].map(Calc.niceBar), [1, 2, 2, 5, 5, 0.1, 1000]);
});
test('window on the picture stays inside it, and panels get the same magnification', () => {
  assert.deepEqual(Calc.view(pic({ zoom: 2, cx: 0, cy: 1 }), 4 / 3), { x: 0, y: 600, w: 800, h: 600 });
  const ps = [pic({ um: 0.65 }), pic({ um: 0.1625 }), pic({ um: null })], z = Calc.matchZoom(ps, 4 / 3);
  assert.deepEqual(z, [4, 1, null]);
  near(Calc.umPerMm({ ...ps[0], zoom: z[0] }, box), Calc.umPerMm({ ...ps[1], zoom: z[1] }, box));
  near(Calc.dpi(pic(), box), 1600 / 80 * 25.4);
});
test('measurements: length and area, with and without a scale', () => {
  const p = pic({ um: 0.5 }), square = [[0, 0], [100, 0], [100, 50], [0, 50]], r = 200;
  assert.deepEqual(Calc.measure(p, { kind: 'length', a: [10, 10], b: [40, 50] }), { px: 50, um: 25 });
  assert.deepEqual(Calc.measure(p, { kind: 'area', points: square }), { px: 5000, um: 1250 });
  assert.equal(Calc.outlineArea([...square].reverse()), 5000);
  assert.equal(Calc.measure({ ...p, um: null }, { kind: 'area', points: square }).um, null);
  near(Calc.outlineArea(Array.from({ length: 720 }, (_, i) => [500 + r * Math.cos(i / 360 * Math.PI), 500 + r * Math.sin(i / 360 * Math.PI)])), Math.PI * r * r, 1e-4);
  assert.deepEqual([0.05, 12, 2e5].map((a) => Calc.areaUnit(a)[1]), ['nm²', 'µm²', 'mm²']);
  near(Calc.areaUnit(2e5)[0], 0.2);
});
test('inset: the right part, the right size, and never outside its panel', () => {
  const p = pic(), v = Calc.view(p, 4 / 3), m = { a: [300, 200], b: [100, 100], factor: 3, corner: 'top_right' };
  // The panel is 800 wide for 1600 pixels, so 200 pixels are 100 wide and three times enlarged 300.
  assert.deepEqual(Calc.inset(p, m, v, 800, 600, 10), { src: { x: 100, y: 100, w: 200, h: 100 }, factor: 3, w: 300, h: 150, x: 490, y: 10 });
  assert.deepEqual((({ x, y }) => [x, y])(Calc.inset(p, { ...m, corner: 'bottom_left' }, v, 800, 600, 10)), [10, 440]);
  const big = Calc.inset(p, { ...m, factor: 20 }, v, 800, 600, 10);
  near(big.w, 780); near(big.factor, 7.8);
});
test('layout in millimetres and letters', () => {
  const l = Calc.layout({ width: 170, columns: 2, gap: 2, aspect: 4 / 3, head: 5 }, 3);
  assert.deepEqual([l.w, l.h, l.height], [84, 63, 138]);
  assert.deepEqual(l.panels[2], { x: 0, y: 75, w: 84, h: 63 });
  assert.equal(Calc.layout({ width: 170, columns: 4, gap: 2, aspect: 1 }, 1).w, 170);
  assert.deepEqual([0, 25, 26].map((i) => Calc.letter(i, 'upper')), ['A', 'Z', 'AA']);
});
test('black, white and colour are a straight line', () => {
  const raw = { w: 4, h: 1, channels: 1, data: Uint16Array.from([100, 1100, 2100, 5000]) };
  assert.deepEqual([...Calc.render(raw, 100, 2100)].filter((_, i) => i % 4 === 0), [0, 128, 255, 255]);
  assert.deepEqual([...Calc.render(raw, 100, 2100, 'green')].slice(8, 12), [0, 255, 0, 255]);
  const many = Uint16Array.from({ length: 10000 }, (_, i) => (i === 5 ? 65535 : 1000 + i % 1000)), [a, b] = Calc.autoRange(many, Calc.range(many));
  assert.ok(a < 1050 && b > 1950 && b < 2100, `${a} ${b}`);
});
test('saved files carry their resolution', async () => {
  const out = Tiff.write(Uint8Array.from([1, 2, 3, 255, 4, 5, 6, 255]), 2, 1, 300), f = Tiff.open(out), r = await Tiff.read(f, 0);
  assert.deepEqual([...r.data], [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(Tiff.tag(f.file, f.layers[0].d, 282), [300]);
  assert.equal(Calc.crc(Buffer.from('IEND')), 0xae426082);
});

// ---------- the same in every tool: keep these ----------

test('tables: separators, quotes and numbers', () => {
  assert.deepEqual(Kit.parseCsv('\uFEFFa;b\r\n"x;1";"say ""hi"""\r\n\r\n'), [['a', 'b'], ['x;1', 'say "hi"']]);
  assert.deepEqual(Kit.parseCsv('a,b\n1,\n'), [['a', 'b'], ['1', '']]);
  assert.deepEqual(['12,4', '1.234,5', '1,234.5', '1.234.567', '-0.5', '1e-3', 'A1', '', '1,2,3'].map(Kit.number), [12.4, 1234.5, 1234.5, 1234567, -0.5, 0.001, null, null, null]);
  assert.equal(Kit.toCsv([['a;b', 1.5, '=1+1', '-3', null]], 'nl'), `\uFEFF"a;b";1,5;'=1+1;-3;\r\n`);
  assert.ok(Kit.isNewer('1.10.0', '1.9.3') && !Kit.isNewer('1.0.0', '1.0.0') && !Kit.isNewer('0.9.9', '1.0.0'));
});

test('Dutch and English have the same texts, and every text that is used exists', () => {
  const gaps = (s) => [...JSON.stringify(s).matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
  for (const T of [TEXT, KIT_TEXT]) {
    assert.deepEqual(Object.keys(T.nl).sort(), Object.keys(T.en).sort());
    for (const k of Object.keys(T.nl)) {
      assert.deepEqual(gaps(T.nl[k]), gaps(T.en[k]), k);
      assert.equal(Array.isArray(T.nl[k]) && T.nl[k].length, Array.isArray(T.en[k]) && T.en[k].length, k);
    }
  }
  const source = read('index.html') + read('app.js') + read('kit.js');
  for (const [, k] of source.matchAll(/(?:data-t="|\bt\(')(\w+)["']/g)) if (!k.endsWith('_')) assert.ok(k in TEXT.nl || k in KIT_TEXT.nl, k);
});

test('every element that the code asks for is on the page', () => {
  const html = read('index.html');
  for (const [, id] of (read('app.js') + read('kit.js')).matchAll(/\$\('([\w-]+)'\)/g)) assert.ok(html.includes(`id="${id}"`), id);
});

test('the build is one file that loads nothing from elsewhere', () => {
  execFileSync(process.execPath, [`${__dirname}/build.js`]);
  const html = read(`dist/${TOOL.file}`);
  assert.match(html, /Content-Security-Policy" content="default-src 'none'/);
  assert.doesNotMatch(html, /<script[^>]+src=|<link[^>]+href="(?!data:)|@import/);
});
