'use strict';
// Four invented pictures, drawn by the program itself. No real sample was used.
// The last one is a stage micrometer with a line every 10 µm: the scale bar on it has to match its lines.
globalThis.Example = {
  random(seed) { return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; },
  make() {
    const W = 1600, H = 1200, canvas = (draw) => {
      const c = document.createElement('canvas'); c.width = W; c.height = H;
      const g = c.getContext('2d', { willReadFrequently: true }); draw(g); return c;
    };
    // An irregular closed shape with a soft outline.
    const blob = (g, r, x, y, a, b, turn, rough) => {
      const n = 9, pts = Array.from({ length: n }, (_, i) => { const q = i / n * 2 * Math.PI, k = 1 + (r() - 0.5) * rough, u = Math.cos(q) * a * k, v = Math.sin(q) * b * k; return [x + u * Math.cos(turn) - v * Math.sin(turn), y + u * Math.sin(turn) + v * Math.cos(turn)]; });
      const mid = (p, q) => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      g.beginPath(); g.moveTo(...mid(pts[n - 1], pts[0]));
      pts.forEach((p, i) => g.quadraticCurveTo(...p, ...mid(p, pts[(i + 1) % n])));
      g.closePath();
    };
    const grain = (g, r, k) => { const d = g.getImageData(0, 0, W, H); for (let i = 0; i < d.data.length; i += 4) { const n = (r() - 0.5) * k; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; } g.putImageData(d, 0, 0); };
    // Cheek cells: about 60 µm across with a nucleus of about 8 µm. um = µm per pixel.
    const cheek = (seed, um, count) => canvas((g) => {
      const r = this.random(seed), light = g.createRadialGradient(W / 2, H / 2, 200, W / 2, H / 2, 1100);
      light.addColorStop(0, '#f4f5f1'); light.addColorStop(1, '#dfe3e2'); g.fillStyle = light; g.fillRect(0, 0, W, H);
      const spots = [];
      for (let i = 0; i < 4000 && spots.length < count; i++) {
        const s = [r() * W, r() * H];
        if (spots.every((o) => Math.hypot(o[0] - s[0], o[1] - s[1]) > 50 / um)) spots.push(s);
      }
      for (const [x, y] of spots) {
        const a = (27 + r() * 7) / um, b = a * (0.75 + r() * 0.2), turn = r() * 3;
        blob(g, r, x, y, a, b, turn, 0.45);
        g.fillStyle = `rgba(${120 + r() * 25},${160 + r() * 15},${205 + r() * 10},.42)`; g.fill();
        g.lineWidth = 0.9 / um; g.strokeStyle = 'rgba(70,105,160,.55)'; g.stroke();
        g.save(); g.clip();
        for (let k = 0; k < 45; k++) { g.fillStyle = `rgba(60,90,150,${0.1 + r() * 0.2})`; g.beginPath(); g.arc(x + (r() - 0.5) * 2 * a, y + (r() - 0.5) * 2 * b, (0.3 + r() * 0.7) / um, 0, 7); g.fill(); }
        g.restore();
        const nx = x + (r() - 0.5) * a * 0.4, ny = y + (r() - 0.5) * b * 0.4;
        blob(g, r, nx, ny, 4.6 / um, 3.8 / um, turn, 0.2); g.fillStyle = 'rgba(48,44,120,.85)'; g.fill();
      }
      grain(g, r, 9);
    });
    // Fluorescent nuclei as raw 16-bit values, as a camera on a fluorescence microscope gives them.
    const nuclei = (seed, um) => {
      const r = this.random(seed), g = canvas((g) => {
        g.fillStyle = '#000'; g.fillRect(0, 0, W, H); g.filter = 'blur(3px)';
        for (let i = 0; i < 46; i++) {
          const x = r() * W, y = r() * H, l = 90 + r() * 140;
          blob(g, r, x, y, (6 + r() * 2) / um, (4.5 + r() * 1.5) / um, r() * 3, 0.18);
          g.fillStyle = `rgb(${l},${l},${l})`; g.fill();
          for (let k = 0; k < 5; k++) { g.fillStyle = `rgba(255,255,255,${0.15 + r() * 0.25})`; g.beginPath(); g.arc(x + (r() - 0.5) * 6 / um, y + (r() - 0.5) * 5 / um, 0.8 / um, 0, 7); g.fill(); }
        }
      }).getContext('2d').getImageData(0, 0, W, H).data;
      const data = new Uint16Array(W * H);
      for (let i = 0; i < data.length; i++) data[i] = 420 + g[i * 4] * 14 + r() * 160;
      return { w: W, h: H, channels: 1, data, bits: 16, float: false };
    };
    const micrometer = (um) => canvas((g) => {
      const r = this.random(5);
      g.fillStyle = '#e9ece6'; g.fillRect(0, 0, W, H);
      g.fillStyle = '#20242a';
      const step = 10 / um, x0 = 60, n = Math.floor((W - 120) / step);
      for (let i = 0; i <= n; i++) { const long = i % 10 === 0 ? 420 : i % 5 === 0 ? 300 : 200; g.fillRect(x0 + i * step - 1.5, 620 - long, 3, long); }
      g.fillRect(x0 - 1.5, 617, n * step + 3, 3);
      grain(g, r, 8);
    });
    return [
      { name: 'wangcellen-10x.png', um: 0.65, canvas: cheek(3, 0.65, 190) },
      { name: 'wangcellen-40x.png', um: 0.1625, canvas: cheek(12, 0.1625, 14), marks: [{ kind: 'length', a: [262, 236], b: [262, 616] }, { kind: 'arrow', a: [1330, 610], b: [1158, 722], text: true }] },
      { name: 'kernen-20x.tif', um: 0.325, raw: nuclei(8, 0.325), tint: 'cyan', marks: [{ kind: 'inset', a: [540, 990], b: [720, 1140], factor: 3, corner: 'top_right' }] },
      { name: 'objectmicrometer-20x.png', um: 0.325, canvas: micrometer(0.325) },
    ];
  },
};
