/**
 * Draws the home-page slide: colonic crypts in H&E, as an illustration.
 * Everything comes from a fixed seed, so the picture is reproducible.
 *
 *   node art/draw-glands.cjs        writes src/assets/glands-{720,1240}.webp
 *   (needs Playwright + Chromium)
 */
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

function draw(S) {
  const c = document.createElement('canvas');
  c.width = c.height = S;
  const g = c.getContext('2d');
  const k = S / 1240;
  g.scale(k, k);
  const W = 1240, TAU = Math.PI * 2;
  let seed = 4213;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const between = (a, b) => a + rnd() * (b - a);
  const pick = (a) => a[Math.floor(rnd() * a.length)];
  const flow = (x, y) => Math.sin(x / 260 + 0.6) * 0.7 + Math.cos(y / 210) * 0.6 + 0.35;

  // Lamina propria: loose pink collagen
  g.fillStyle = '#f6c4d8';
  g.fillRect(0, 0, W, W);
  for (let i = 0; i < 2600; i++) {
    let x = rnd() * W, y = rnd() * W;
    g.beginPath();
    g.moveTo(x, y);
    const n = between(5, 16);
    for (let j = 0; j < n; j++) {
      const a = flow(x, y) + Math.sin(i + j * 0.6) * 0.25;
      x += Math.cos(a) * 11; y += Math.sin(a) * 11;
      g.lineTo(x, y);
    }
    g.strokeStyle = pick(['#ee9dbf', '#f3b1cc', '#e98bb2', '#fbdbe7', '#fde8f0', '#f0a5c5']);
    g.globalAlpha = between(0.25, 0.7);
    g.lineWidth = between(1, 5.5);
    g.lineCap = 'round';
    g.stroke();
  }
  g.globalAlpha = 1;

  // Crypts: centre, radii, tilt, epithelium height
  const crypts = [
    [395, 400, 262, 196, 0.5, 88], [838, 318, 190, 158, -0.4, 80], [806, 762, 252, 206, 0.95, 90],
    [322, 868, 208, 172, -0.7, 84], [1150, 560, 158, 138, 0.3, 74], [70, 640, 150, 126, 0.9, 72],
    [600, 1130, 172, 148, 0.2, 76], [596, 72, 150, 116, 0.1, 70], [1085, 1052, 168, 142, -0.5, 76],
    [100, 150, 140, 122, 0.4, 70], [1130, 120, 140, 118, 0.8, 70], [70, 1100, 130, 122, 0, 66],
  ].map(([x, y, rx, ry, tilt, tall]) => {
    const p = rnd() * 9;
    const at = (t) => {
      const w = 1 + 0.035 * Math.sin(3 * t + p) + 0.012 * Math.sin(5 * t - p);
      const px = Math.cos(t) * rx * w, py = Math.sin(t) * ry * w;
      return [x + px * Math.cos(tilt) - py * Math.sin(tilt), y + px * Math.sin(tilt) + py * Math.cos(tilt)];
    };
    // Resample by arc length so cells are evenly wide
    const raw = Array.from({ length: 721 }, (_, i) => at((i / 720) * TAU));
    const len = [0];
    for (let i = 1; i < raw.length; i++) len.push(len[i - 1] + Math.hypot(raw[i][0] - raw[i - 1][0], raw[i][1] - raw[i - 1][1]));
    const total = len.at(-1);
    const on = (s) => {
      s = ((s % total) + total) % total;
      let i = 1; while (len[i] < s) i++;
      const f = (s - len[i - 1]) / (len[i] - len[i - 1]);
      return [raw[i - 1][0] + (raw[i][0] - raw[i - 1][0]) * f, raw[i - 1][1] + (raw[i][1] - raw[i - 1][1]) * f];
    };
    const inward = (s) => {
      const [ax, ay] = on(s - 5), [bx, by] = on(s + 5), d = Math.hypot(bx - ax, by - ay);
      return [-(by - ay) / d, (bx - ax) / d];
    };
    return { x, y, r: Math.max(rx, ry), raw, total, on, inward, tall };
  });
  const inside = (x, y, pad) => crypts.some((c) => {
    if (Math.hypot(c.x - x, c.y - y) > c.r * 1.12 + pad) return false;
    let near = 1e9, hit = false;
    for (let i = 0, j = c.raw.length - 1; i < c.raw.length; j = i++) {
      const [xi, yi] = c.raw[i], [xj, yj] = c.raw[j];
      near = Math.min(near, Math.hypot(xi - x, yi - y));
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
    }
    return hit || near < pad;
  });

  const nucleus = (x, y, a, long, wide, dark) => {
    g.save();
    g.translate(x, y); g.rotate(a);
    const body = g.createRadialGradient(-long * 0.25, -wide * 0.3, 1, 0, 0, long);
    body.addColorStop(0, dark ? '#6a45ad' : '#8a66c8');
    body.addColorStop(0.65, dark ? '#43207f' : '#5a329f');
    body.addColorStop(1, '#351768');
    g.beginPath(); g.ellipse(0, 0, long, wide, 0, 0, TAU);
    g.fillStyle = body; g.fill();
    g.clip();
    for (let i = 0; i < 6; i++) { // chromatin
      g.beginPath();
      g.arc(between(-long, long) * 0.75, between(-wide, wide) * 0.7, between(0.8, 2.3), 0, TAU);
      g.fillStyle = i % 3 ? 'rgba(38,12,86,.5)' : 'rgba(196,170,235,.45)';
      g.fill();
    }
    g.restore();
  };

  // Stroma: vessels, fibroblasts, lymphocytes and plasma cells
  for (const [x, y, rx, ry, a] of [[608, 392, 46, 30, 1.2], [560, 868, 42, 28, -0.4], [980, 512, 34, 25, 0.5], [190, 505, 34, 22, 0.2], [905, 1010, 36, 25, 0.9]]) {
    if (inside(x, y, 12)) continue;
    g.save(); g.translate(x, y); g.rotate(a);
    g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, TAU);
    g.fillStyle = '#fff1f5'; g.fill(); g.strokeStyle = '#d877a4'; g.lineWidth = 4; g.stroke(); g.clip();
    for (let i = 0; i < 16; i++) {
      const px = between(-rx, rx) * 0.85, py = between(-ry, ry) * 0.85;
      g.beginPath(); g.arc(px, py, 8.5, 0, TAU); g.fillStyle = '#dd3f63'; g.fill();
      g.beginPath(); g.arc(px, py, 3.4, 0, TAU); g.fillStyle = '#ee7f97'; g.fill();
    }
    g.restore();
    for (let i = 0; i < 4; i++) {
      const t = i * 1.6 + 0.5;
      nucleus(x + Math.cos(t + a) * (rx + 5), y + Math.sin(t + a) * (ry + 5), t + a + Math.PI / 2, 13, 4, true);
    }
  }
  const placed = [];
  for (let i = 0; i < 3000 && placed.length < 330; i++) {
    const x = rnd() * W, y = rnd() * W;
    if (inside(x, y, 15) || placed.some(([a, b]) => Math.hypot(a - x, b - y) < 21)) continue;
    placed.push([x, y]);
    const kind = rnd();
    if (kind < 0.5) nucleus(x, y, flow(x, y) + between(-0.3, 0.3), between(12, 19), between(3.6, 5.4), true);
    else if (kind < 0.85) nucleus(x, y, rnd() * 3, between(8, 9.6), between(7.6, 9), true);
    else {
      g.beginPath(); g.ellipse(x + 5, y + 2, 15, 11, 0.4, 0, TAU);
      g.fillStyle = 'rgba(200,120,190,.75)'; g.fill();
      nucleus(x, y, 0.4, 8.4, 7.8, true);
    }
  }

  // Epithelium
  for (const c of crypts) {
    const trace = (depth) => {
      g.beginPath();
      for (let i = 0; i <= 240; i++) {
        const s = (i / 240) * c.total, [x, y] = c.on(s), [nx, ny] = c.inward(s);
        g.lineTo(x + nx * depth, y + ny * depth);
      }
      g.closePath();
    };
    trace(-7); g.fillStyle = 'rgba(253,232,241,.85)'; g.fill();
    trace(0); g.fillStyle = '#e6a3cc'; g.fill();
    g.strokeStyle = '#c9689c'; g.lineWidth = 3; g.stroke();

    const n = Math.round(c.total / 25), step = c.total / n;
    const lip = Array.from({ length: n }, () => c.tall * between(0.93, 1.08));
    const pt = (s, d) => { const [x, y] = c.on(s), [nx, ny] = c.inward(s); return [x + nx * d, y + ny * d]; };
    let sinceGoblet = 0;
    for (let i = 0; i < n; i++) {
      const s = i * step, tall = lip[i], next = lip[(i + 1) % n], m = s + step / 2;
      const [ax, ay] = pt(s, 1), [bx, by] = pt(s + step, 1), [dx, dy] = pt(s, tall), [ex, ey] = pt(s + step, next);
      const [bmx, bmy] = pt(m, 0), [tmx, tmy] = pt(m, tall);
      const cyt = g.createLinearGradient(bmx, bmy, tmx, tmy);
      const warm = rnd();
      cyt.addColorStop(0, warm > 0.5 ? '#d58cc2' : '#dc93bf');
      cyt.addColorStop(0.5, warm > 0.5 ? '#eab0d3' : '#edb3cf');
      cyt.addColorStop(1, '#f3c3da');
      g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.lineTo(ex, ey);
      const [qx, qy] = pt(m, tall + 6);
      g.quadraticCurveTo(qx, qy, dx, dy); g.closePath();
      g.fillStyle = cyt; g.fill();
      g.strokeStyle = 'rgba(255,238,246,.75)'; g.lineWidth = 1.5; g.stroke();

      const [nx, ny] = c.inward(m), a = Math.atan2(ny, nx);
      sinceGoblet++;
      const goblet = rnd() < 0.42 && sinceGoblet > 1;
      if (goblet) { // mucin pushes the nucleus flat against the base
        sinceGoblet = 0;
        const [vx, vy] = pt(m, tall * 0.62);
        g.save(); g.translate(vx, vy); g.rotate(a);
        const v = g.createRadialGradient(-4, -3, 2, 0, 0, tall * 0.36);
        v.addColorStop(0, '#fdf8ff'); v.addColorStop(0.7, '#ece0f8'); v.addColorStop(1, '#d3bde9');
        g.beginPath();
        g.moveTo(-tall * 0.3, 0);
        g.bezierCurveTo(-tall * 0.24, -15.5, tall * 0.2, -15.5, tall * 0.4, -5);
        g.lineTo(tall * 0.4, 5);
        g.bezierCurveTo(tall * 0.2, 15.5, -tall * 0.24, 15.5, -tall * 0.3, 0);
        g.fillStyle = v; g.fill(); g.strokeStyle = 'rgba(176,140,212,.7)'; g.lineWidth = 1.2; g.stroke();
        g.restore();
        const [px, py] = pt(m, 13);
        nucleus(px, py, a + Math.PI / 2 + between(-0.12, 0.12), 10.5, 6, true);
      } else {
        const [px, py] = pt(m + between(-1.5, 1.5), between(20, 31));
        nucleus(px, py, a + between(-0.13, 0.13), between(15, 19.5), between(7.2, 9), rnd() > 0.6);
      }
    }

    // Lumen with a brush border and strands of mucin
    const wall = () => {
      g.beginPath();
      for (let i = 0; i < n; i++) {
        const [x, y] = pt(i * step, lip[i]), [qx, qy] = pt(i * step + step / 2, lip[i] + 6), [ex, ey] = pt((i + 1) * step, lip[(i + 1) % n]);
        if (!i) g.moveTo(x, y);
        g.quadraticCurveTo(qx, qy, ex, ey);
      }
      g.closePath();
    };
    wall(); g.fillStyle = '#fffafc'; g.fill();
    g.save(); g.clip();
    for (let i = 0; i < 9; i++) {
      g.beginPath();
      g.ellipse(c.x + between(-0.3, 0.3) * c.r, c.y + between(-0.3, 0.3) * c.r, between(8, 36), between(4, 13), rnd() * 3, 0, TAU);
      g.fillStyle = i % 2 ? 'rgba(226,205,243,.32)' : 'rgba(249,208,225,.36)';
      g.fill();
    }
    g.restore();
    wall(); g.strokeStyle = '#cf6fa6'; g.lineWidth = 3.4; g.stroke();
  }

  // Light falls off towards the edge of the eyepiece
  const v = g.createRadialGradient(W * 0.46, W * 0.44, W * 0.3, W / 2, W / 2, W / 2);
  v.addColorStop(0, 'rgba(60,15,95,0)'); v.addColorStop(0.72, 'rgba(60,15,95,.05)'); v.addColorStop(1, 'rgba(60,15,95,.34)');
  g.fillStyle = v; g.fillRect(0, 0, W, W);
  return c.toDataURL('image/webp', 0.84);
}

(async () => {
  const out = path.join(__dirname, '../src/assets');
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage();
  for (const size of [720, 1240]) {
    const url = await page.evaluate(draw, size);
    const file = path.join(out, `glands-${size}.webp`);
    fs.writeFileSync(file, Buffer.from(url.split(',')[1], 'base64'));
    console.log(file, Math.round(fs.statSync(file).size / 1024) + ' KB');
  }
  await browser.close();
})();
