'use strict';
/* ---------- Откуда скачивать игру ----------
   Сайт сам узнаёт свой адрес на GitHub Pages и берёт APK из последнего выпуска (Releases).
   Если сайт стоит на своём домене, впишите сюда 'имя/репозиторий'. */
const REPO = '';
const APK = 'Orbita-16.apk';
{
  const user = /^([\w-]+)\.github\.io$/i.exec(location.hostname);
  const repo = REPO || (user ? user[1] + '/' + (location.pathname.split('/').slice(1, -1)[0] || location.hostname) : '');
  const link = href => document.querySelectorAll('[data-apk]').forEach(a => { a.href = href; });
  if (repo) {
    link(`https://github.com/${repo}/releases/latest/download/${APK}`);
    // Если APK всё-таки лежит рядом с сайтом, берём его
    fetch(APK, {method: 'HEAD'}).then(r => { if (r.ok) link(APK); }).catch(() => {});
  }
}

/* ---------- Полёт: прокрутка страницы поднимает ракету ----------
   Землю, небо и ракету рисует код самой игры (папка game). */
const Sky = {
  still: matchMedia('(prefers-reduced-motion:reduce)').matches,
  el: document.getElementById('sky'), out: document.getElementById('alt'),
  h: 0, parts: [], drops: [], stage: 0, last: 0, drift: 0, wx: {kind: 'clear', wind: 3, jet: 0, temp: 20},

  start() {
    const none = () => ({tank: 'none', engine: 'iskra', n: 1}), one = {tank: 't150', engine: 'titan', n: 2}, two = {tank: 't25', engine: 'vega', n: 1};
    const full = {pad: 'p2', booster: 'b15', boosters: 2, avionics: 'a2', payload: 'sat', nose: 'f1', stages: [one, two, none()]};
    const img = Rocket.render(full), pic = d => shrink(Rocket.render({...full, ...d}, img.k));
    this.looks = [shrink(img), pic({booster: 'none'}), pic({booster: 'none', nose: 'none', stages: [none(), two, none()]})];
    this.spent = pic({booster: 'none', nose: 'none', payload: 'none', stages: [one, none(), none()]});
    const b = makeCanvas(14, 40);
    solid(b.getContext('2d'), 7, 0, 40, t => 9 * Math.min(1, Math.sqrt(t * 3)), RAMP.white);
    this.spentBooster = shrink(b);
    Screen.el = this.el; Screen.ctx = this.el.getContext('2d');
    this.fit(); this.measure();
    addEventListener('resize', () => { this.fit(); this.measure(); this.dirty = true; });
    addEventListener('load', () => this.measure());
    addEventListener('scroll', () => { this.dirty = true; }, {passive: true});
    new ResizeObserver(() => this.measure()).observe(document.querySelector('main'));
    this.h = this.target(); this.stage = this.stageAt(this.h); this.dirty = true;
    const loop = ms => { requestAnimationFrame(loop); if (ms - this.last > 30) this.frame(ms); };
    requestAnimationFrame(loop);
  },

  fit() {
    const w = innerWidth, h = this.el.clientHeight || innerHeight, s = Math.max(2, Math.round(Math.min(h / 270, w / (w <= 760 ? 190 : 360))));
    const W = Math.ceil(w / s), H = Math.ceil(h / s);
    if (W === this.W && H === this.H) return;
    this.W = this.el.width = W; this.H = this.el.height = H;
    this.el.style.width = W * s + 'px'; this.el.style.height = H * s + 'px';
    Screen.W = W; Screen.H = H; Screen.ctx.imageSmoothingEnabled = false;
    this.side = w <= 760 ? 0 : Math.round(W * .34);
    this.eye = Math.round(H * (w <= 760 ? .74 : .64));
    World.skies.clear();
  },

  // Высота каждой части страницы записана в data-alt, километры.
  measure() {
    const end = document.documentElement.scrollHeight - innerHeight;
    this.marks = [...document.querySelectorAll('[data-alt]')].map((s, i, all) => ({
      y: i === 0 ? innerHeight * .06 : i === all.length - 1 ? end : Math.min(end - 1, s.offsetTop + s.offsetHeight / 2 - innerHeight / 2), h: s.dataset.alt * 1000}));
  },
  target() {
    const m = this.marks, y = scrollY, i = m.findIndex(q => q.y > y);
    if (i === 0) return 0;
    if (i < 0) return m[m.length - 1].h;
    const a = m[i - 1], b = m[i], k = (y - a.y) / Math.max(1, b.y - a.y);
    return (a.h ** .4 + (b.h ** .4 - a.h ** .4) * k) ** 2.5;
  },
  stageAt: h => h > 85e3 ? 2 : h > 34e3 ? 1 : 0,

  frame(ms) {
    const dt = Math.min(.06, (ms - this.last) / 1000), to = this.target();
    this.last = ms;
    if (this.still) { if (!this.dirty) return; this.h = to; }
    else { const a = this.h ** .4; this.h = Math.abs(this.h - to) < Math.max(1, to * .005) ? to : (a + (to ** .4 - a) * (1 - Math.exp(-dt * 7))) ** 2.5; }
    this.dirty = false;
    this.draw(dt, this.still ? 0 : ms / 1000);
    const km = this.h / 1000, label = (km < 10 && km > 0 ? km.toFixed(1).replace('.', ',') : Math.round(km)) + ' км';
    if (label !== this.label) this.out.textContent = this.label = label;
  },

  draw(dt, time) {
    const {W, H, h} = this, ctx = Screen.ctx, cam = World.camera(h, this.eye), a = 72 * Math.min(1, Math.max(0, (h - 1500) / 12e4)) ** .6 * Math.PI / 180;
    if (h > 6e4) this.drift += dt * 4000; // над Землёй летим вбок
    const view = {w: W, H, yEye: cam.yEye, camH: cam.camH, alt: h, range: h * .4 + this.drift - this.side / VIEW_S, wx: this.wx, season: 'summer', time, len: this.looks[0].len};
    if (h < 1e4) this.drift = 0;
    World.draw(view);

    const stage = this.stageAt(h), img = this.looks[stage], x = W / 2 + this.side, len = img.len, y = cam.base - len / 2;
    if (stage > this.stage && !this.still) this.split(this.stage, stage, x, y, a);
    this.stage = stage;
    const burn = h > .5 && h < 33e4, high = h > 2e4, bx = x - Math.sin(a) * len / 2, by = y + Math.cos(a) * len / 2, gy = Math.round(cam.gy);
    if (!this.still) {
      if (burn && h < 14e3) for (let i = 0; i < 4; i++) { const v = 60 + Math.random() * 50; this.parts.push({x: bx + (Math.random() - .5) * 16, y: by, vx: -Math.sin(a) * v + (Math.random() - .5) * 9, vy: Math.cos(a) * v, life: .7 + Math.random(), age: 0, size: 1.5 + Math.random() * 2.5}); }
      if (!burn && h < 1 && Math.random() < .3) this.parts.push({x: x - 9, y: gy - 14 - Math.random() * 20, vx: -7 - Math.random() * 6, vy: -3, life: .8 + Math.random() * .6, age: .2, size: 1.5, cold: true});
      this.smoke(dt, gy);
      this.fall(dt);
    }
    ctx.save();
    ctx.translate(Math.round(x), Math.round(y));
    ctx.rotate(a);
    if (burn) {
      const w = stage < 2 ? 9 : 5, L = (high ? 20 : 15) + (this.still ? 3 : Math.random() * 6);
      for (const [k, col] of [[1, high ? '#3a5fc8' : '#ff7a2c'], [.7, high ? '#8fb6ff' : '#ffc83d'], [.4, C.hi]])
        for (let j = 0; j < L * k; j++) { const q = w * k * (1 - j / (L * k)) + 1; ctx.fillStyle = col; ctx.fillRect(Math.round(-q / 2), Math.round(len / 2 + j - 1), Math.round(q), 1); }
    }
    ctx.drawImage(img, -Math.round(img.width / 2), Math.round(len / 2) - img.height);
    ctx.restore();
    World.drawFront(view);
  },

  smoke(dt, gy) {
    const ctx = Screen.ctx;
    const fade = this.h > 2e4 ? 6 : 1; // в разреженном воздухе дыма нет
    this.parts = this.parts.filter(p => (p.life -= dt * fade) > 0).slice(-240);
    for (const p of this.parts) {
      p.x += p.vx * dt; p.y += p.vy * dt; p.age += dt;
      if (!p.cold && !p.low && p.y > gy && gy < this.H + 30) { p.low = true; p.y = gy; p.vx = (Math.random() > .5 ? 1 : -1) * (12 + Math.random() * 46); p.vy = -3 - Math.random() * 7; p.life += .9; p.size *= 1.4; }
      const s = p.size * (1 + p.age * 1.2);
      ctx.globalAlpha = Math.min(p.cold ? .6 : 1, p.life * 2);
      rect(p.x - s / 2, p.y - s / 2, s, s, p.age < .12 ? '#ffc83d' : p.life > .5 ? '#e8edf8' : '#a9b5cf');
    }
    ctx.globalAlpha = 1;
  },

  // Отработавшие части отстают от ракеты.
  split(from, to, x, y, a) {
    const add = (img, side) => this.drops.push({img, x: x + Math.cos(a) * side - Math.sin(a) * 14, y: y + Math.sin(a) * side + Math.cos(a) * 14, vx: -Math.sin(a) * 24 + Math.cos(a) * side, vy: Math.cos(a) * 24 + Math.sin(a) * side, a, va: side ? side / 8 : .5, life: 5});
    if (from < 1) { add(this.spentBooster, -7); add(this.spentBooster, 7); }
    if (to > 1) add(this.spent, 0);
  },
  fall(dt) {
    const ctx = Screen.ctx;
    this.drops = this.drops.filter(d => (d.life -= dt) > 0);
    for (const d of this.drops) {
      d.x += d.vx * dt; d.y += d.vy * dt; d.a += d.va * dt;
      const len = d.img.len;
      ctx.save(); ctx.globalAlpha = Math.min(1, d.life); ctx.translate(Math.round(d.x), Math.round(d.y)); ctx.rotate(d.a);
      ctx.drawImage(d.img, -d.img.width / 2, len / 2 - d.img.height);
      ctx.restore();
    }
  }
};
// Сначала показываем текст, потом рисуем карту Земли: на телефоне это около секунды.
setTimeout(() => Sky.start(), 60);
