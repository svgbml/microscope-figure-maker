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
