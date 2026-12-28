// node look-measure.js    (needs Playwright, which is not part of the tool)
// Uses the finished program as a person would and measures the scale bar in the saved files.
const { chromium } = require('playwright');
const assert = require('node:assert');
const fs = require('node:fs');
const { execFileSync } = require('node:child_process');
const TOOL = require('./tool.js');
require('./tiff.js');
(async () => {
  execFileSync(process.execPath, [`${__dirname}/build.js`]);
  const browser = await chromium.launch(), errors = [];
  const context = await browser.newContext({ locale: 'nl-NL', viewport: { width: 1280, height: 800 }, acceptDownloads: true });
  await context.route(/^https?:/, (r) => r.abort());
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`file://${__dirname}/dist/${TOOL.file}`);
  const save = async (id, to) => { const [d] = await Promise.all([page.waitForEvent('download'), page.click(id)]); await d.saveAs(`${__dirname}/shots/${to}`); return `${__dirname}/shots/${to}`; };
  const pixels = async (file) => { const b = fs.readFileSync(file); return Tiff.read(Tiff.open(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), 0); };
  // Dark runs in one row of pixels, with the soft edges counted for the part that they are dark.
  const runs = (p, y, x0, x1) => { const out = []; let run = null; for (let x = x0; x < x1; x++) { const v = p.data[(y * p.w + x) * 3], dark = 1 - Math.min(1, v / 225); if (dark > 0.04) { run ??= { x, n: 0, m: 0 }; run.n += dark; run.m += dark * x; } else if (run) { out.push({ n: run.n, at: run.m / run.n }); run = null; } } return out; };

  await page.click('#example');
  const checkD = async (dpi, um) => { // panel D: a line every 10 µm
    await page.selectOption('#dpi', String(dpi));
    const p = await pixels(await save('#tiff', `figure-${dpi}.tif`)), k = dpi / 25.4, x0 = Math.round(86 * k) + 2, x1 = p.w - 2;
    const yBar = Math.round(p.h - 2 * k - 1.5 * 25.4 / 72 * k), bar = runs(p, yBar, x0, x1).sort((a, b) => b.n - a.n)[0].n;
    const lines = runs(p, Math.round(65 * k + 520 / 1600 * 84 * k), x0, x1).filter((r) => r.n > 0.3);
    const per10 = (lines.at(-1).at - lines[0].at) / (lines.length - 1);
    console.log(`${dpi} dpi, bar ${um} µm: ${bar.toFixed(2)} px; lines say ${(per10 * um / 10).toFixed(2)} px`);
    assert.ok(Math.abs(bar - per10 * um / 10) < 1);
    return p;
  };
  const p300 = await checkD(300, 100);
  assert.deepEqual([p300.w, p300.h], [Math.round(170 / 25.4 * 300), Math.round(128 / 25.4 * 300)]);
  await checkD(600, 100);

  // Measure on panel D by dragging: 400 µm between two long lines, and a rectangle around 40 steps of 10 µm.
  const slot = page.locator('.slot').nth(3), sb = await slot.boundingBox(), put = (x, y) => [sb.x + x / 1600 * sb.width, sb.y + y / 1200 * sb.height];
  const path = async (points) => { await page.mouse.move(...put(...points[0])); await page.mouse.down(); for (const q of points.slice(1)) await page.mouse.move(...put(...q), { steps: 6 }); await page.mouse.up(); };
  const step = 10 / 0.325, x1 = 60, x2 = 60 + 40 * step;
  await page.click('#mark_length');
  await page.mouse.move(...put(x1, 700)); await page.mouse.down(); await page.mouse.move(...put(x2, 700), { steps: 6 });
  await page.waitForTimeout(100);
  assert.ok(await page.isVisible('#lens')); // the magnifier stays while dragging
  await page.mouse.up();
  assert.ok(!await page.isVisible('#lens'));
  const value = () => page.evaluate(() => Calc.measure(panels[3], picked));
  let got = await value();
  console.log(`length by dragging: ${got.um.toFixed(2)} µm; real 400`);
  assert.ok(Math.abs(got.um - 400) < 1.5);
  await page.locator('#grips button').nth(1).focus();
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowRight');
  assert.ok(Math.abs((await value()).px - got.px - 3) < 0.01);
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowLeft');
  await page.click('#mark_area');
  await path([[x1, 700], [x2, 700], [x2, 900], [x1, 900], [x1, 710]]);
  got = await value();
  console.log(`area by dragging: ${got.um.toFixed(0)} µm²; real ${400 * 200 * 0.325}`);
  assert.ok(Math.abs(got.um / (400 * 200 * 0.325) - 1) < 0.01);
  await page.fill('#markText', 'vak');
  const csv = fs.readFileSync(await save('#csv', 'metingen.csv'), 'utf8');
  assert.match(csv, /D;objectmicrometer-20x\.png;1;Oppervlak;vak;2[56]\d{3}(,\d+)?;µm²;/);
  assert.equal(csv.trim().split('\r\n').length, 4); // the heading, one length in B, a length and an area in D

  // An inset of a known part: in the saved file the lines are that many times as far apart.
  await page.click('#mark_inset');
  await path([[x1 + 2.5 * step, 440], [x1 + 14.5 * step, 600]]);
  await page.fill('#markFactor', '2.5'); await page.locator('#markFactor').blur();
  await page.selectOption('#markCorner', 'bottom_left');
  await page.waitForTimeout(150);
  await page.screenshot({ path: `${__dirname}/shots/marks.png` });
  const p600 = await pixels(await save('#tiff', 'figure-marks.tif')), k6 = 600 / 25.4;
  const ins = await page.evaluate(() => { const l = Calc.layout(fig, 4).panels[3], i = Calc.inset(panels[3], picked, Calc.view(panels[3], 4 / 3), l.w, l.h, 2); return { x: l.x + i.x, y: l.y + i.y, w: i.w, h: i.h }; });
  const large = runs(p600, Math.round((ins.y + ins.h * 0.4) * k6), Math.round((ins.x + 0.6) * k6), Math.round((ins.x + ins.w - 0.6) * k6)).filter((r) => r.n > 3);
  const apart = (r) => (r.at(-1).at - r[0].at) / (r.length - 1), ratio = apart(large) / (84 * k6 / 1600 * step);
  console.log(`inset: lines ${ratio.toFixed(3)} times as far apart; asked 2.5`);
  assert.equal(large.length, 12);
  assert.ok(Math.abs(ratio - 2.5) < 0.01);
  assert.match(await page.inputValue('#caption'), /Uitvergroting in D: 2,5×/);
  await page.keyboard.press('Escape');
  await page.evaluate(() => { panels[3].marks = []; change(); });

  // Forget the scale of the micrometer and measure it again with the two points.
  await page.click('.slot >> nth=3');
  await page.fill('#scale', ''); await page.press('#scale', 'Enter'); await page.locator('#scale').blur();
  assert.match(await page.textContent('#checks'), /D: geen schaal/);
  await page.click('#measure');
  const q = await page.evaluate(() => $('photoArt').clientWidth / 1600);
  const drag = async (id, x, y) => { const b = await page.locator(id).boundingBox(), c = await page.locator('#photoArt').boundingBox(); await page.mouse.move(b.x + 22, b.y + 22); await page.mouse.down(); await page.mouse.move(c.x + (x + 0.5) * q, c.y + (y + 0.5) * q, { steps: 4 }); await page.mouse.up(); };
  await drag('#gripA', 60, 400);
  await drag('#gripB', 60 + 45 * 10 / 0.325, 400);
  await page.focus('#gripB'); await page.keyboard.press('ArrowRight'); await page.keyboard.press('ArrowLeft');
  await page.fill('#real', '0,45'); await page.selectOption('#realUnit', 'mm');
  await page.screenshot({ path: `${__dirname}/shots/measure.png` });
  await page.click('#measureUse');
  const um = await page.evaluate(() => panels[3].um);
  console.log(`measured by hand: ${um} µm per pixel; real 0.325`);
  assert.ok(Math.abs(um / 0.325 - 1) < 0.003);
  await page.click('#presetSave'); await page.fill('#presetName', '20x'); await page.press('#presetName', 'Enter');
  assert.match(await page.textContent('#scaleState'), /20x/);

  // Same magnification, and a bar of a chosen length.
  await page.click('#match');
  assert.doesNotMatch(await page.textContent('#checks'), /verschillende/);
  await page.fill('#bar', '20'); await page.locator('#bar').blur();
  await page.waitForTimeout(100);
  assert.match(await page.inputValue('#caption'), /D, 20\sµm/);
  await page.selectOption('#letterPlace', 'out'); await page.check('#backing');
  const png = fs.readFileSync(await save('#png', 'figure.png'));
  assert.equal(png.readUInt32BE(png.indexOf('pHYs') + 4), Math.round(600 / 0.0254));

  // Files from other programs: scale, layers, a refused file, and no internet afterwards.
  await page.reload();
  await page.setInputFiles('#files', ['imagej-stack.tif', 'rgb-packbits.tif', 'make.py'].map((f) => `${__dirname}/test-data/${f}`));
  await page.waitForFunction(() => panels.length === 2);
  await page.waitForTimeout(200);
  assert.match(await page.textContent('#status'), /make\.py kan niet worden geopend/);
  assert.deepEqual(await page.evaluate(() => [panels[0].um.toFixed(4), panels[0].layers, panels[1].um]), ['0.3250', 3, null]);
  await page.fill('#layer', '3'); await page.locator('#layer').blur();
  await page.waitForFunction(() => panels[0].layer === 2);
  const refused = await page.evaluate(() => new Promise((done) => { // the browser itself has to refuse, not the network
    addEventListener('securitypolicyviolation', (e) => done(e.effectiveDirective));
    fetch('https://raw.githubusercontent.com/svgbml/microscope-figure-maker/program/latest.json').catch(() => setTimeout(done, 500, 'not refused'));
  }));
  assert.equal(refused, 'connect-src');
  await page.reload();
  assert.equal(await page.evaluate(() => recall('scales')[0].name), '20x');
  assert.deepEqual(errors, []);
  await browser.close();
  console.log('All steps worked.');
})().catch((e) => { console.error(e); process.exit(1); });
