'use strict';
// Земля вокруг космодрома: небо, облака, горы и поверхность в перспективе (приём «Mode 7» из 16-битных приставок).
// Камера смотрит вбок на ракету. Всё задано в метрах, поэтому вид честно меняется от старта до космоса.
const VIEW_F = 300;   // пикселей на радиан
const VIEW_S = 2.2;   // пикселей на метр на расстоянии ракеты
const CAM0 = 23, PAD_TOP = 4, ROCKET_ZOOM = .38;

const PALETTE = {
  spring: {grass: ['#4c7f38', '#6b9c45', '#8fb353'], field: ['#7fae48', '#5c8f3e', '#8a6b43', '#a3bd5c'], forest: ['#2c5c33', '#3d7a3f'], water: '#2f74b0', spot: ['#d8433c', '#f0c640', '#d8433c'], tree: ['#24502c', '#3b7a3c', '#66a34c']},
  summer: {grass: ['#5e7a37', '#829244', '#a89f52'], field: ['#d0b455', '#93ab48', '#5f8a3c', '#b8914c'], forest: ['#284f2f', '#3a6b38'], water: '#2b6ca6', spot: ['#c9bd68', '#e8e0a0', '#6d8a3e'], tree: ['#214a2a', '#356b36', '#5c9145']},
  autumn: {grass: ['#84743a', '#a58c48', '#c4a65a'], field: ['#8a6238', '#b88f4a', '#a0a04c', '#6d5335'], forest: ['#8f4f26', '#b9742f'], water: '#2f658f', spot: ['#c9752f', '#d9b25a', '#7a6434'], tree: ['#6b3a20', '#b5652a', '#e0a03c']},
  winter: {grass: ['#bccbdf', '#d5e1ee', '#f0f6fc'], field: ['#e4edf6', '#cbd8e8', '#d9e3ef', '#b7c6db'], forest: ['#3d5a5e', '#5a7a7c'], water: '#8db3d1', spot: ['#a9b9cf', '#ffffff', '#9a8f6a'], tree: ['#2f4a4c', '#4d6d6c', '#dfeaf4']}
};
const SKY_COLORS = {
  clear: ['#2567bd', '#5aa2e4', '#bfe3f4'], cloudy: ['#3b72b4', '#7aabd8', '#cfe2ee'], overcast: ['#66788f', '#8d9db0', '#bcc7d1'], fog: ['#93a2b0', '#b3bfc9', '#cdd5da'],
  rain: ['#4c5b70', '#718197', '#9dabb9'], snow: ['#8492a6', '#a9b5c5', '#d3dce6'], storm: ['#232a3b', '#3d475c', '#6c7889'], blizzard: ['#77859a', '#9fabbb', '#c7d1dc']
};
const VISIBILITY = {clear: 60e3, cloudy: 45e3, overcast: 25e3, fog: 420, rain: 9e3, snow: 5e3, storm: 8e3, blizzard: 1200};

const rgb = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
const mixRgb = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const packRgb = a => (255 << 24 | a[2] << 16 | a[1] << 8 | a[0]) >>> 0;
const cssRgb = a => `rgb(${a.map(Math.round)})`;
const clamp01 = v => Math.max(0, Math.min(1, v));

// Шум, который повторяется без шва: x и y от 0 до 1.
function tileNoise(x, y, freq, seed, oct = 3) {
  let sum = 0, amp = 1, all = 0;
  for (let o = 0; o < oct; o++) {
    const fx = x * freq, fy = y * freq, ix = Math.floor(fx), iy = Math.floor(fy), a = fx - ix, b = fy - iy;
    const u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b), x1 = (ix + 1) % freq, y1 = (iy + 1) % freq, s = seed + o * 17;
    sum += amp * ((hash2(ix % freq, iy % freq, s) * (1 - u) + hash2(x1, iy % freq, s) * u) * (1 - v) + (hash2(ix % freq, y1, s) * (1 - u) + hash2(x1, y1, s) * u) * v);
    all += amp; amp *= .5; freq *= 2;
  }
  return sum / all;
}

const World = {
  TEX: 512, STEP: [.5, 8, 128, 2048], // метров в точке у четырёх карт: трава, поля, край, материк
  lands: {}, strips: {}, skies: new Map(), pads: new Map(), clouds: null, cover: null, buf: null,

  /* ---------- Карты поверхности ---------- */
  land(season) {
    if (this.lands[season]) return this.lands[season];
    const N = this.TEX, p = PALETTE[season], G = p.grass.map(rgb), Fd = p.field.map(rgb), W = rgb(p.water), T = p.forest.map(rgb), S = p.spot.map(rgb);
    const snow = season === 'winter', dark = (c, k) => c.map(v => v * k), dith = (x, y) => (BAYER[(y & 3) * 4 + (x & 3)] / 16 - .5);
    const grass = (n, x, y) => G[Math.max(0, Math.min(2, Math.floor((n - .5) * 5 + 1.5 + dith(x, y) * .9)))];
    const paint = fn => {
      const base = new Uint32Array(N * N);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) base[y * N + x] = packRgb(fn(x, y, x / N, y / N));
      const mips = [base];
      for (let n = N / 2, m = 1; m < 5; m++, n /= 2) {
        const a = mips[m - 1], w = n * 2, out = new Uint32Array(n * n);
        for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
          const q = [a[y * 2 * w + x * 2], a[y * 2 * w + x * 2 + 1], a[(y * 2 + 1) * w + x * 2], a[(y * 2 + 1) * w + x * 2 + 1]];
          out[y * n + x] = packRgb([0, 8, 16].map(s => q.reduce((t, c) => t + (c >> s & 255), 0) >> 2));
        }
        mips.push(out);
      }
      return mips;
    };
    // Пашня: прямоугольники разного цвета с бороздами и межами
    const farm = (x, y, cw, ch, seed) => {
      const row = Math.floor(y / ch), sx = x + Math.floor(hash2(row, 1, seed) * cw), col = Math.floor(sx / cw) % Math.floor(N / cw);
      const c = Fd[Math.floor(hash2(col, row, seed + 2) * Fd.length)], ix = sx % cw, iy = y % ch;
      if (!ix || !iy) return dark(c, .72);
      return dark(c, (hash2(col, row, seed + 5) > .5 ? ix : iy) % 3 ? 1 : .92);
    };
    const near = paint((x, y, u, v) => {
      const n = tileNoise(u, v, 8, 1, 4), r = hash2(x, y, 9);
      if (r > .994) return S[Math.floor(hash2(x, y, 10) * S.length)];
      if (r < .05) return dark(grass(n, x, y), .8);
      return grass(n, x, y);
    });
    const mid = paint((x, y, u, v) => {
      const n = tileNoise(u, v, 6, 21), river = Math.abs(tileNoise(u, v, 3, 31, 3) - .5);
      if (river < .011) return W;
      if (river < .017) return snow ? G[0] : rgb('#c8b783');
      const wood = tileNoise(u, v, 10, 41);
      if (wood > .63 || (river < .035 && hash2(x, y, 42) > .4)) return T[hash2(x, y, 43) > .5 ? 1 : 0];
      if (x % 256 === 40 || y % 256 === 90) return rgb(snow ? '#a7b0bd' : '#8f8a78'); // дороги
      if (tileNoise(u, v, 4, 51, 2) > .5) return farm(x, y, 64, 32, 60);
      return grass(n, x, y);
    });
    const region = paint((x, y, u, v) => {
      const e = tileNoise(u, v, 4, 71, 4), river = Math.abs(tileNoise(u, v, 4, 81, 4) - .5);
      if (e < .3) return dark(W, .85 + e * .4);
      if (river < .008) return W;
      const town = tileNoise(u, v, 24, 91, 1);
      if (town > .93) return rgb(hash2(x, y, 92) > .5 ? '#a8a49c' : '#7d7a78');
      if (tileNoise(u, v, 9, 95) > .6) return T[hash2(x, y, 96) > .55 ? 1 : 0];
      if (tileNoise(u, v, 5, 97, 2) > .47) return farm(x, y, 16, 8, 98);
      return grass(tileNoise(u, v, 12, 99), x, y);
    });
    const height = (u, v) => tileNoise(u, v, 4, 111, 5);
    // Космодром стоит на суше: сдвигаем карту материка к подходящей точке.
    if (!this.home) {
      this.home = [0, 0];
      let best = 9;
      for (let y = 0; y < N; y += 16) for (let x = 0; x < N; x += 16) { const d = Math.abs(height(x / N, y / N) - .52) + Math.abs(height((x + 40) % N / N, y / N) - .54); if (d < best) { best = d; this.home = [x, y]; } }
    }
    const far = paint((x, y, u, v) => {
      const e = height(u, v) + dith(x, y) * .012, wet = tileNoise(u, v, 6, 121, 3) + dith(x, y) * .04;
      if (e < .45) return mixRgb(rgb('#0f3f7e'), rgb('#2f7fb8'), clamp01((e - .3) / .15) ** 2);
      if (e < .458) return rgb('#d9c88f');
      if (e > .67) return rgb('#eef4fa');
      if (e > .61) return rgb(snow ? '#c5d0de' : '#8a7560');
      if (wet > .56) return T[0];
      if (wet > .48) return G[0];
      if (wet > .4) return G[1];
      return snow ? G[2] : rgb('#c2a566');
    });
    return this.lands[season] = [near, mid, region, far];
  },

  /* ---------- Небо ---------- */
  skyAt(alt, w) {
    const k = clamp01(alt / 62e3), over = clamp01((alt - 900) / 2600), space = ['#02030a', '#050a20', '#12265c'].map(rgb);
    return SKY_COLORS[w.kind].map((c, i) => mixRgb(mixRgb(rgb(c), rgb(SKY_COLORS.clear[i]), over), space[i], k ** .8));
  },
  sky(alt, wx, W, H) {
    const lv = alt < 3600 ? Math.floor(alt / 300) : 12 + Math.min(26, Math.floor((alt - 3600) / 2300)), key = [lv, lv < 12 ? wx.kind : '', W, H].join();
    let c = this.skies.get(key);
    if (c) return c;
    if (this.skies.size > 60) this.skies.clear();
    c = makeCanvas(W, H);
    const cols = this.skyAt(lv < 12 ? lv * 300 : 3600 + (lv - 12) * 2300, wx), ctx = c.getContext('2d'), img = ctx.createImageData(W, H), px = new Uint32Array(img.data.buffer);
    const steps = Array.from({length: 13}, (_, i) => { const v = i / 12 * 2, b = Math.min(1, Math.floor(v)); return packRgb(mixRgb(cols[b], cols[b + 1], v - b)); });
    for (let y = 0; y < H; y++) {
      const v = Math.min(11.99, y / (H * .72) * 12), b = Math.floor(v), f = (v - b) * 16;
      for (let x = 0; x < W; x++) px[y * W + x] = steps[f > BAYER[(y & 3) * 4 + (x & 3)] ? b + 1 : b];
    }
    ctx.putImageData(img, 0, 0);
    this.skies.set(key, c);
    return c;
  },

  /* ---------- Облака ---------- */
  cloudSprites() {
    if (this.clouds) return this.clouds;
    this.clouds = [['#ffffff', '#dfeaf5', '#b4c8de'], ['#c3ccd7', '#a3aebd', '#7d899b']].map((tone, t) => Array.from({length: 6}, (_, i) => {
      const w = 96, h = 40, c = makeCanvas(w, h), ctx = c.getContext('2d'), puffs = [];
      for (let q = 0; q < 9; q++) { const u = (q + .5) / 9, r = 6 + 11 * Math.sin(u * Math.PI) * (.6 + .5 * hash2(q, i, 5 + t)); puffs.push([8 + u * 80, 34 - r * (.55 + .5 * hash2(q, i, 7)), r]); }
      for (let y = 0; y < 36; y++) for (let x = 0; x < w; x++) {
        let lit = -9;
        for (const [px, py, r] of puffs) { const dx = (x - px) / r, dy = (y - py) / r, d = dx * dx + dy * dy; if (d < 1) lit = Math.max(lit, -dy * .8 - dx * .35 + (1 - d) * .3); }
        if (lit < -8 || (y > 32 && (x + y) % 2)) continue;
        lit += (BAYER[(y & 3) * 4 + (x & 3)] / 16 - .5) * .35;
        rect(x, y, 1, 1, lit > .35 ? tone[0] : lit > -.15 ? tone[1] : tone[2], ctx);
      }
      return c;
    }));
    return this.clouds;
  },
  coverMap() {
    if (this.cover) return this.cover;
    const N = this.TEX;
    this.cover = new Uint8Array(N * N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) this.cover[y * N + x] = 255 * tileNoise(x / N, y / N, 10, 201, 5);
    return this.cover;
  },
  drawClouds(v, from, to) {
    const {w, H, yEye, camH, range, wx, time} = v, cover = SKY_KIND[wx.kind].cover, n = Math.round(14 + cover * 70), fade = 1 - clamp01((camH - 7e3) / 8e3), ctx = Screen.ctx;
    if (!fade || wx.kind === 'fog') return;
    const set = this.cloudSprites()[cover > .7 && camH < 2600 ? 1 : 0], fog = VISIBILITY[wx.kind] * 1.6;
    for (let i = n - 1; i >= 0; i--) {
      const Z = 900 * 45 ** ((i + .5) / n);
      if (Z < from || Z >= to) continue;
      const k = VIEW_F / Z, size = 500 + 1500 * hash2(i, 1, 301), pw = size * k, alt = 1500 + 1400 * hash2(i, 2, 301), span = w + pw * 2 + 40;
      const x = (((hash2(i, 3, 301) * span * 7 + (time * (4 + wx.wind) - range) * k) % span) + span) % span - pw - 20, y = yEye + (camH - alt) * k;
      const ph = Math.max(2, pw * .42);
      if (y < -ph || y > H + ph) continue;
      ctx.globalAlpha = fade * Math.max(.25, Math.exp(-Z / fog / 2.5)) * (Z < 2000 ? .8 : 1);
      ctx.drawImage(set[i % 6], Math.round(x), Math.round(y - ph / 2), Math.round(pw), Math.round(ph));
    }
    ctx.globalAlpha = 1;
  },

  /* ---------- Поверхность ---------- */
  drawGround(v) {
    const {w, H, yEye, camH, range, wx, season} = v, F = VIEW_F, R = 6371e3, N = this.TEX, land = this.land(season), cov = this.coverMap();
    const dip = F * Math.sqrt(2 * camH / R), y0 = Math.max(0, Math.floor(yEye + dip) - 18), rows = H - y0;
    if (rows <= 0) return;
    if (!this.buf || this.buf.c.width !== w || this.buf.c.height < H) { const c = makeCanvas(w, H); this.buf = {c, img: c.getContext('2d').createImageData(w, H)}; this.buf.px = new Uint32Array(this.buf.img.data.buffer); }
    const {px, img, c} = this.buf, lim = new Float32Array(w), cx = w / 2;
    for (let x = 0; x < w; x++) lim[x] = dip * Math.sqrt(1 + ((x - cx) / F) ** 2);
    const space = clamp01((camH - 15e3) / 45e3), sky = this.skyAt(camH, wx)[2], hz = mixRgb(sky, rgb('#7db4ea'), space), [hr, hg, hb] = hz;
    const vis = VISIBILITY[wx.kind] * (1 - clamp01(camH / 3e3)) + 60e3 * clamp01(camH / 3e3) * (1 + camH / 4e3);
    const over = clamp01((camH - 4e3) / 9e3), thr = 255 * (.74 - SKY_KIND[wx.kind].cover * .27), light = {storm: .6, rain: .78, overcast: .86, blizzard: .9, snow: .94}[wx.kind] || 1, lit = light + (1 - light) * clamp01(camH / 3500);
    const GLOW = [[3, 0xe6fff2df], [6, 0xb0ffd08f], [11, 0x70e8923f], [18, 0x30c0601f]];
    for (let j = 0; j < rows; j++) {
      const y = y0 + j, yy = y - yEye + .5, D = yy > 0 ? camH * F / yy : 1e9, lat = D / F, p = lat * Math.sqrt(D / camH);
      const u = Math.max(0, Math.log2(p / .5) / 4), a = Math.min(3, Math.floor(u)), b = Math.min(3, a + 1), blend = clamp01((u - a - .3) / .4) * 16;
      const lev = i => { const s = this.STEP[i], m = Math.max(0, Math.min(4, Math.round(Math.log2(p / s)))); return {t: land[i][m], m, s, n: N >> m, ox: i === 3 ? this.home[0] : 0, z: ((D / s + (i === 3 ? this.home[1] : 0)) & (N - 1)) >> m}; };
      const A = lev(a), B = lev(b), fog = 1 - Math.exp(-D / vis), keep = (1 - fog) * lit, fr = hr * fog, fg = hg * fog, fb = hb * fog;
      const cz = ((D / 700) & (N - 1)) * N;
      for (let x = 0; x < w; x++) {
        const o = j * w + x;
        if (yy < lim[x]) {
          px[o] = 0;
          if (space > 0) { const g = lim[x] - yy; for (const [d, col] of GLOW) if (g < d) { px[o] = (((col >>> 24) * space) << 24 | col & 0xffffff) >>> 0; break; } }
          continue;
        }
        const q = BAYER[(y & 3) * 4 + (x & 3)], L = blend > q ? B : A, wxm = (x - cx) * lat + range;
        let col = L.t[L.z * L.n + (((Math.floor(wxm / L.s) + L.ox) & (N - 1)) >> L.m)];
        if (over) {
          const n = cov[cz + (Math.floor(wxm / 700) & (N - 1))] - thr;
          if (n * over > q * .9) col = n > 26 ? 0xffffffff : 0xfff2e6d8;
        }
        px[o] = 0xff000000 | (((col >> 16 & 255) * keep + fb) << 16) | (((col >> 8 & 255) * keep + fg) << 8) | ((col & 255) * keep + fr);
      }
    }
    c.getContext('2d').putImageData(img, 0, 0, 0, 0, w, rows);
    Screen.ctx.drawImage(c, 0, 0, w, rows, 0, y0, w, rows);
  },

  /* ---------- Горизонт: горы, холмы, рощи ---------- */
  strip(season, kind) {
    const key = season + kind;
    if (this.strips[key]) return this.strips[key];
    const W = 1024, H = 44, c = makeCanvas(W, H), ctx = c.getContext('2d'), p = PALETTE[season], winter = season === 'winter';
    if (kind === 'peaks' || kind === 'hills') {
      const peaks = kind === 'peaks', top = x => { const u = ((x + W) % W) / W, n = tileNoise(u, .3, peaks ? 14 : 9, peaks ? 401 : 411, peaks ? 4 : 2); return peaks ? 8 + 32 * Math.pow(1 - Math.abs(n - .5) * 2, 2.2) : 3 + 13 * n; };
      const cols = peaks ? (winter ? ['#8094b5', '#a5b6d0'] : ['#56688f', '#7f90b2']) : [p.forest[0], p.grass[1]];
      for (let x = 0; x < W; x++) {
        const h = top(x), slope = top(x + 2) - top(x - 2);
        for (let y = 0; y < h; y++) {
          const d = (BAYER[(y & 3) * 4 + (x & 3)] / 16 - .5), side = slope > 0 ? 1 : -1, fold = tileNoise(((x + side * y * 1.1 + W) % W) / W, y / 400, peaks ? 90 : 60, 441, 2);
          const lit = (fold - .5) * 2.2 + Math.max(-.35, Math.min(.35, slope * .16)) + d * .5 > 0;
          const cap = peaks && h - y < h * .55 - 9 + d * 5 + (winter ? 12 : season === 'summer' ? -2 : 2) + Math.sin(x * .9) * 2;
          rect(x, H - 1 - y, 1, 1, cap ? (lit ? '#ffffff' : '#b7c9e4') : lit ? cols[1] : cols[0], ctx);
        }
      }
    } else { // рощи и кусты
      const big = kind === 'trees', n = big ? 150 : 46;
      for (let i = 0; i < n; i++) {
        const cl = Math.floor(hash2(i, 1, big ? 421 : 431) * 9), x = (cl * 114 + hash2(i, 2, 421) * (big ? 80 : 110)) % (W - 14), h = big ? 4 + hash2(i, 3, 421) * 5 : 5 + hash2(i, 3, 431) * 9, wd = h * (big ? .9 : 1.1);
        if (!big) rect(x + wd / 2 - 1, H - 3, 1, 3, '#4a3524', ctx);
        for (let y = 0; y < h; y++) {
          const half = big && i % 3 ? wd / 2 * (y / h) : wd / 2 * Math.sqrt(Math.max(0, 1 - ((y - h * .5) / (h * .5)) ** 2));
          for (let q = -half; q < half; q++) rect(x + wd / 2 + q, H - h + y - (big ? 0 : 2), 1, 1, p.tree[q < -half * .2 && y < h * .6 ? 2 : q > half * .35 ? 0 : 1], ctx);
        }
      }
    }
    return this.strips[key] = c;
  },
  drawStrip(v, kind, Z, scale = 1) {
    const {w, H, yEye, camH, range, wx, season} = v, k = VIEW_F / Z, y = Math.round(yEye + camH * k), c = this.strip(season, kind), ctx = Screen.ctx;
    const a = Math.exp(-Z / VISIBILITY[wx.kind] * .55) * (1 - clamp01((camH - 5e3) / 8e3));
    if (a < .03 || y - c.height * scale > H) return;
    const W = Math.round(c.width * scale), off = ((Math.round(range * k + 380) % W) + W) % W;
    ctx.globalAlpha = a;
    for (let x = -off; x < w; x += W) ctx.drawImage(c, x, y - Math.round(c.height * scale) + 1, W, Math.round(c.height * scale));
    ctx.globalAlpha = 1;
  },

  /* ---------- Космодром ---------- */
  // Дальние здания: монтажный корпус, башни, антенна.
  base() {
    if (this.town) return this.town;
    const c = this.town = makeCanvas(330, 60), ctx = c.getContext('2d'), G = 58, r = (x, y, w, h, col) => rect(x, y, w, h, col, ctx);
    r(0, G - 1, 330, 2, '#8d8f8c');
    r(20, G - 40, 46, 40, '#cfd8e4'); r(20, G - 40, 46, 3, '#f1f5fa'); r(58, G - 40, 8, 40, '#97a5ba'); // монтажный корпус
    r(27, G - 32, 11, 32, '#4c5c7c'); r(42, G - 32, 11, 32, '#4c5c7c');
    for (let y = G - 30; y < G; y += 4) { r(27, y, 11, 1, '#6d7ea0'); r(42, y, 11, 1, '#6d7ea0'); }
    r(20, G - 37, 38, 3, '#c93a38');
    r(66, G - 17, 40, 17, '#b9c4d3'); r(66, G - 17, 40, 2, '#e4eaf2'); r(98, G - 17, 8, 17, '#8a98ad');
    for (let x = 69; x < 96; x += 4) { r(x, G - 12, 2, 3, '#35507c'); r(x, G - 6, 2, 3, '#35507c'); }
    r(112, G - 9, 18, 9, '#a8785a'); r(112, G - 10, 18, 2, '#6d3f34'); r(134, G - 7, 12, 7, '#b9c4d3'); r(134, G - 8, 12, 2, '#587aa8');
    for (let y = 0; y < 26; y++) r(10 + (y % 6) * .4, G - y, 1, 1, '#a34a44'); // труба
    r(6, G - 28, 9, 5, '#c93a38'); r(6, G - 28, 9, 2, '#f06a55');
    for (let i = 0; i < 9; i++) { const q = Math.round(Math.sqrt(81 - (i - 4) ** 2 * 5) * .9); r(262 - q, G - 22 + i, q * 2, 1, i < 4 ? '#f1f5fa' : '#b9c4d3'); } // антенна
    r(261, G - 27, 2, 6, '#7b88a8'); r(259, G - 13, 6, 13, '#7b88a8'); r(252, G - 4, 20, 4, '#97a5ba');
    r(284, G - 10, 30, 10, '#cfd8e4'); r(284, G - 11, 30, 2, '#587aa8'); for (let x = 287; x < 312; x += 5) r(x, G - 7, 3, 3, '#35507c');
    return c;
  },
  // Стартовый стол с башней под высоту ракеты.
  pad(len) {
    const key = Math.round(len);
    if (this.pads.has(key)) return this.pads.get(key);
    const tall = key + 18, mast = Math.max(74, key + 34), W = 330, G = mast + 12, c = makeCanvas(W, G + 60), ctx = c.getContext('2d'), m = W / 2, r = (x, y, w, h, col) => rect(m + x, G + y, w, h, col, ctx);
    for (let y = -4; y < 34; y++) { // бетонная площадка
      const half = 82 + y * 1.5;
      r(-half, y, half * 2, 1, (y + 4) % 9 ? '#9a9c9c' : '#83868a');
      for (let x = -half; x < half; x += 26) r(x + (y * .6), y, 1, 1, '#83868a');
    }
    r(-26, 6, 52, 28, '#4b4b50'); r(-20, 8, 40, 26, '#2b2b32'); for (let y = 10; y < 34; y += 5) r(-20, y, 40, 1, '#3a3a42'); // газоход
    for (const s of [-1, 1]) {
      for (let y = 0; y < mast; y++) { const q = 2.5 * (1 - y / mast); r(s * 104 - q, 4 - y, 1, 1, '#d3dcec'); r(s * 104 + q, 4 - y, 1, 1, '#7b88a8'); if (y % 5 === 0) r(s * 104 - q, 4 - y, q * 2, 1, y % 20 < 10 ? '#c93a38' : '#d3dcec'); } // молниеотводы
      r(s * 58, -26, 1, 30, '#7b88a8'); r(s * 58 - 3, -29, 7, 4, '#56628a'); r(s * 58 - 2, -28, 2, 2, '#fff2b8'); r(s * 58 + 1, -28, 2, 2, '#fff2b8'); // прожекторы
    }
    for (let x = -104; x <= 104; x++) r(x, 5 - mast + 7 * (1 - (x / 104) ** 2), 1, 1, 'rgba(60,70,95,.55)');
    for (const [x, q] of [[72, 8], [90, 7]]) { // шары с топливом
      for (let y = -q; y <= q; y++) { const h = Math.sqrt(q * q - y * y); r(x - h, y - q - 1, h * 2, 1, y < -q * .3 ? '#ffffff' : y < q * .35 ? '#d3dcec' : '#93a3c0'); }
      r(x - q + 1, -2, 1, 6, '#56628a'); r(x + q - 2, -2, 1, 6, '#56628a'); r(x - q, -q - 1, q * 2, 1, '#2f74b0');
    }
    r(34, 2, 60, 1, '#c9cfd8'); r(34, 3, 60, 1, '#7b88a8');
    for (let y = 0; y < tall + 6; y++) { // башня обслуживания
      const z = y % 9;
      r(27, 2 - y, 2, 1, '#d25a4a'); r(39, 2 - y, 2, 1, '#8f3334'); r(29 + z * 1.1, 2 - y, 1, 1, '#b04a42'); r(38 - z * 1.1, 2 - y, 1, 1, '#7a2f34');
      if (!z) r(27, 2 - y, 14, 1, '#e07a5c');
    }
    r(31, -tall + 6, 6, tall - 6, 'rgba(35,42,63,.45)');
    r(10, -tall - 6, 34, 2, '#d25a4a'); r(12, -tall - 4, 1, 5, '#8f3334'); r(27, -tall - 4, 14, 3, '#f06a55'); // кран
    for (const f of [.35, .72]) { r(12, -9 - key * f, 16, 2, '#c9cfd8'); r(12, -7 - key * f, 16, 1, '#7b88a8'); }
    r(-22, -9, 44, 4, '#c9cfd8'); r(-22, -9, 44, 1, '#f4f7fd'); r(-22, -5, 44, 2, '#7b88a8'); // стол
    for (const x of [-20, -10, 7, 17]) r(x, -3, 3, 9, '#56628a');
    r(-4, -3, 8, 6, '#1b2136');
    c.ground = G;
    this.pads.set(key, c);
    return c;
  },
  drawPad(v) {
    const {w, H, yEye, camH, range, wx, time} = v, ctx = Screen.ctx, cx = w / 2;
    const Z = 520, k = VIEW_F / Z, by = Math.round(yEye + camH * k), bx = Math.round(cx - range * k), a = Math.exp(-Z / VISIBILITY[wx.kind] * .7);
    if (by - 60 < H) { ctx.globalAlpha = a; ctx.drawImage(this.base(), bx - 215, by - 58); ctx.globalAlpha = 1; }
    this.drawStrip(v, 'bushes', 330);
    if (v.noPad) return; // у посадочной полосы стола нет
    const gy = Math.round(yEye + camH * VIEW_S), x = Math.round(cx - range * VIEW_S), c = this.pad(v.len);
    if (x < -260 || x > w + 260 || gy - c.ground > H) return;
    if (v.season === 'winter') rect(x - 150, gy + 30, 300, 6, 'rgba(240,246,252,.6)');
    ctx.drawImage(c, x - 165, gy - c.ground);
    if (Math.floor(time * 1.4) % 2) for (const s of [-104, 104]) rect(x + s - 1, gy + 3 - (c.ground - 12), 2, 2, C.red);
    rect(x + 33, gy - v.len - 26, 2, 2, Math.floor(time * 1.4) % 2 ? '#ff8a70' : '#8f3334');
    // Ветроуказатель
    rect(x - 82, gy - 20, 1, 24, '#d3dcec');
    const pull = Math.min(1, wx.wind / 12);
    for (let i = 0; i < 12; i++) rect(x - 81 + i * (.25 + .75 * pull), gy - 20 + i * (1 - pull) + Math.sin(time * 9 - i * .6) * pull, 1, 4 - i / 5, i >> 1 & 1 ? '#ffffff' : '#ff7a2c');
  },

  /* ---------- Осадки ---------- */
  drawFall(v) {
    const {w, H, wx, time, alt} = v, ctx = Screen.ctx, a = 1 - clamp01((alt - 1200) / 1200), snow = wx.kind === 'snow' || wx.kind === 'blizzard', wet = wx.kind === 'rain' || wx.kind === 'storm';
    if (a > 0 && (snow || wet)) {
      const heavy = wx.kind === 'storm' || wx.kind === 'blizzard', n = heavy ? 190 : 110, sp = snow ? 38 : 330, drift = wx.wind * (snow ? 9 : 7);
      ctx.globalAlpha = a * (snow ? .9 : .5);
      for (let i = 0; i < n; i++) {
        const q = .6 + hash2(i, 1, 7) * .8, y = (hash2(i, 2, 7) * H + time * sp * q) % H, x = ((hash2(i, 3, 7) * w + time * drift * q + (snow ? Math.sin(time * 2 + i) * 4 : 0)) % w + w) % w;
        if (snow) rect(x, y, q > 1 ? 2 : 1, q > 1 ? 2 : 1, '#ffffff');
        else for (let j = 0; j < 3; j++) rect(x - j * wx.wind * .06, y - j * 3, 1, 3, '#cfe0f0');
      }
    }
    const deck = SKY_KIND[wx.kind].cover;
    if (deck > .7 && alt > 1200 && alt < 3400) { ctx.globalAlpha = .75 * Math.sin((alt - 1200) / 2200 * Math.PI); rect(0, 0, w, H, wx.kind === 'storm' ? '#59657a' : '#c8d1db'); }
    if (wx.kind === 'fog' && alt < 700) { ctx.globalAlpha = .3 * (1 - alt / 700); rect(0, 0, w, H, '#cdd5da'); }
    if (wx.kind === 'storm' && alt < 6000) { // далёкие молнии
      const slot = Math.floor(time / 1.7), t = time - slot * 1.7;
      if (hash2(slot, 1, 77) > .45 && t < .22) { ctx.globalAlpha = .22; rect(0, 0, w, H, '#dfe8ff'); ctx.globalAlpha = 1; this.bolt(w * hash2(slot, 2, 77), 0, v.yEye, slot); }
    }
    ctx.globalAlpha = 1;
  },
  bolt(x, y0, y1, seed) {
    for (let y = y0, i = 0; y < y1; y += 5, i++) { const nx = x + (hash2(i, 3, seed) - .5) * 16; for (let j = 0; j < 5; j++) rect(x + (nx - x) * j / 5, y + j, 2, 1, j % 2 ? '#ffffff' : '#cfd8ff'); x = nx; }
  },

  // v: w, H — размер окна; yEye — высота горизонта; camH, alt, range — метры; len — ракета на столе, пикселей.
  draw(v) {
    const {w, H, alt, wx, time} = v, ctx = Screen.ctx, cover = SKY_KIND[wx.kind].cover;
    ctx.drawImage(this.sky(alt, wx, w, H), 0, 0);
    if (alt > 26e3) { ctx.globalAlpha = clamp01((alt - 26e3) / 25e3); for (let i = 0; i < 90; i++) rect(i * 73 % w, i * 131 % H, 1, 1, i % 5 ? '#7f8fd0' : Math.floor(time * 3 + i) % 7 ? C.hi : '#7f8fd0'); ctx.globalAlpha = 1; }
    if (cover < .6 || alt > 2500) { // солнце
      const sx = Math.round(w * .82), sy = 46;
      for (const [r, a] of [[30, .1], [21, .16], [14, .3]]) { ctx.globalAlpha = a; ctx.fillStyle = '#fff2b8'; ctx.beginPath(); ctx.arc(sx, sy, r, 0, 7); ctx.fill(); }
      ctx.globalAlpha = 1;
      for (let y = -8; y <= 8; y++) { const q = Math.round(Math.sqrt(70 - y * y)); rect(sx - q, sy + y, q * 2, 1, y < 3 ? '#fffbe6' : '#ffeeb0'); }
    }
    this.drawGround(v);
    this.drawStrip(v, 'peaks', 38e3);
    this.drawClouds(v, 9e3, 1e9);
    this.drawStrip(v, 'hills', 8e3);
    this.drawStrip(v, 'trees', 1300);
    this.drawPad(v);
    this.drawClouds(v, 2600, 9e3);
  },
  // То, что ближе ракеты: облака и осадки.
  drawFront(v) { this.drawClouds(v, 0, 2600); this.drawFall(v); },

  // Камера: сначала ракета поднимается в кадре, потом камера идёт за ней.
  camera(h, yEye = 172) {
    const L = 22, up = h < 2 * L ? h * h / (4 * L) : h - L, camH = CAM0 + Math.max(0, up);
    return {camH, base: yEye + (camH - h - PAD_TOP) * VIEW_S, gy: yEye + camH * VIEW_S, yEye: yEye - 34 * clamp01((h - 30e3) / 150e3)};
  }
};

// Уменьшенный рисунок ракеты для дальней камеры: края остаются чёткими.
function shrink(img, k = ROCKET_ZOOM) {
  const c = makeCanvas(Math.round(img.width * k), Math.round(img.height * k)), ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, c.width, c.height);
  const d = ctx.getImageData(0, 0, c.width, c.height);
  for (let i = 3; i < d.data.length; i += 4) d.data[i] = d.data[i] > 90 ? 255 : 0;
  ctx.putImageData(d, 0, 0);
  c.len = Math.round((img.len || img.height) * k);
  return c;
}
