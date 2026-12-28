'use strict';
// Рисунок ракеты по проекту. Кэшируется, пока проект не изменился.
const RAMP = {
  white: ['#4b5672', '#7b88a8', '#a9b5cf', '#d3dcec', '#f4f7fd', '#ffffff'],
  comp:  ['#3a3f4a', '#5d6470', '#868d98', '#adb3bb', '#cfd3d8', '#eef0f2'], // лёгкие детали
  dark:  ['#141826', '#232a3f', '#38425e', '#56628a', '#7c89b4'],
  metal: ['#26232b', '#47424d', '#726b75', '#a59da3', '#d8d1d0'],
  teal:  ['#0a4a58', '#0f7484', '#1f9fae', '#45cbd0', '#9ff0ea'],
  gold:  ['#6a3d10', '#a3661a', '#d79a2b', '#ffc83d', '#ffe9a0'],
  red:   ['#5c1420', '#91212b', '#c93a38', '#f06a55', '#ffb199']
};

const Rocket = {
  W: 120, H: 214, key: '', sprite: null,

  get(design) {
    const key = JSON.stringify(design);
    if (key !== this.key) { this.key = key; this.sprite = this.render(design); }
    return this.sprite;
  },

  // kFixed сохраняет масштаб баков, когда ступени уже отброшены.
  render(design, kFixed) {
    const c = makeCanvas(this.W, this.H), ctx = c.getContext('2d'), cx = this.W / 2;
    const st = design.stages.map((s, idx) => ({idx, tank: part('tank', s.tank), engine: part('engine', s.engine), n: s.n})).filter(s => s.tank.fuel);
    const payload = part('payload', design.payload), nose = part('nose', design.nose);

    // Если ракета выше ангара, баки сжимаются по высоте.
    const topH = payload.h || 0;
    const noseH = nose.tower ? 22 : [0, 28, 42, 54][nose.size];
    const head = nose.size ? noseH : topH + noseH;
    const fixed = head + st.reduce((a, s) => a + s.engine.h + 3, 0) + 6;
    const tanks = st.reduce((a, s) => a + s.tank.h, 0);
    const k = kFixed || Math.min(1, (this.H - fixed) / Math.max(1, tanks));
    c.k = k;
    c.len = Math.min(this.H, fixed - 6 + (nose.size ? 4 : 0) + st.reduce((a, s) => a + Math.round(s.tank.h * k), 0));

    let y = this.H, w = 16;
    st.forEach((s, i) => {
      const {tank, engine} = s, tw = tank.w, th = Math.round(tank.h * k);
      // Двигатели: у верхних ступеней их закрывает переходник.
      y -= engine.h;
      const row = Math.min(s.n, Math.floor(tw / engine.w));
      for (let e = 0; e < row; e++) {
        const ex = cx + (e - (row - 1) / 2) * engine.w;
        solid(ctx, ex, y, engine.h, t => engine.w * (.45 + .5 * t), RAMP.metal);
      }
      if (i > 0) {
        const below = st[i - 1].tank.w;
        solid(ctx, cx, y, engine.h, t => tw + (below - tw) * t, RAMP.dark);
      }
      // Бак
      y -= th;
      solid(ctx, cx, y, th, () => tw, tank.light ? RAMP.comp : RAMP.white);
      solid(ctx, cx, y, 2, () => tw, RAMP.dark);
      if (th > 14) solid(ctx, cx, y + 5, 3, () => tw, s.idx ? RAMP.gold : RAMP.teal);
      if (s.idx === 0 && th > 24) {
        solid(ctx, cx, y + 10, 1, () => tw, RAMP.gold);
        for (let q = 0; q < 2; q++) solid(ctx, cx - tw / 4 + q * tw / 2, y + th - 8 + q * 4, 4, () => tw / 2, RAMP.dark);
      } else if (th > 14) solid(ctx, cx, y + th - 3, 1, () => tw, RAMP.dark);
      if (i === 0) this.boosters(ctx, design, cx, tw, k);
      w = tw;
      y -= 3;
      solid(ctx, cx, y, 3, t => w - 2 + 2 * t, RAMP.dark);
    });

    // Груз и носовая часть
    if (nose.size) {
      const fw = [0, 18, 26, 36][nose.size];
      solid(ctx, cx, y - 4, 4, t => fw + (w - fw) * t, RAMP.dark);
      solid(ctx, cx, y - 4 - noseH, noseH, t => fw * Math.min(1, Math.sqrt(t * 2.1)), nose.light ? RAMP.comp : RAMP.white);
      solid(ctx, cx, y - 9, 2, () => fw, RAMP.teal);
      rect(cx, y - noseH + 4, 1, noseH - 14, '#7b88a8', ctx); // стык створок
      return c;
    }
    if (payload.id === 'shuttle') this.shuttle(ctx, cx, y - 44);
    else if (payload.tower) {
      const pw = payload.w, cone = Math.round(pw * .78), base = topH - cone; // служебный отсек и конус
      solid(ctx, cx, y - base, base, t => pw - 1 + (w - pw + 1) * t * t, RAMP.metal);
      solid(ctx, cx, y - topH, cone, t => 7 + (pw - 7) * t, RAMP.white);
      for (let q = 0; q < (pw > 20 ? 2 : 1); q++) {
        rect(cx - 3 + q * 5 - (pw > 20 ? 2 : 0), y - base - cone / 2, 3, 3, C.ink, ctx);
        rect(cx - 3 + q * 5 - (pw > 20 ? 2 : 0), y - base - cone / 2, 2, 1, C.teal, ctx);
      }
    } else if (payload.id !== 'none') {
      const pw = 6 + payload.size * 6, ph = payload.h, wing = 6 + payload.size * 3;
      solid(ctx, cx, y - ph, ph, () => pw, payload.size > 1 ? RAMP.white : RAMP.gold);
      rect(cx - pw / 2 - wing - 1, y - ph * .75, wing, ph / 2, '#2b54b0', ctx);
      rect(cx + pw / 2 + 1, y - ph * .75, wing, ph / 2, '#1d3a80', ctx);
    }
    if (nose.tower) {
      const t0 = y - topH;
      for (let j = 0; j < 8; j++) { rect(cx - 2, t0 - j, 1, 1, '#a9b5cf', ctx); rect(cx + 1, t0 - j, 1, 1, '#56628a', ctx); if (j % 3 === 0) rect(cx - 2, t0 - j, 4, 1, '#7b88a8', ctx); }
      solid(ctx, cx, t0 - 18, 10, () => 4, RAMP.red);
      solid(ctx, cx, t0 - 22, 4, t => 1 + 3 * t, RAMP.white);
    }
    return c;
  },

  boosters(ctx, design, cx, coreW, k) {
    const p = part('booster', design.booster);
    if (!p.fuel) return;
    const b = {w: p.w, h: Math.max(20, Math.round(p.h * k)), ramp: /К$|^Поток/.test(p.name) ? RAMP.comp : RAMP.white};
    const one = x => {
      const y = this.H - 5 - b.h;
      solid(ctx, x, this.H - 5, 5, t => b.w * (.5 + .4 * t), RAMP.metal);
      solid(ctx, x, y + 9, b.h - 9, () => b.w, b.ramp);
      solid(ctx, x, y, 9, t => 1 + (b.w - 1) * Math.sqrt(t), RAMP.red);
      solid(ctx, x, this.H - 14, 2, () => b.w, RAMP.dark);
    };
    const off = coreW / 2 + b.w / 2 + 1;
    one(cx - off); one(cx + off);
    if (design.boosters === 4) { one(cx - b.w / 2 - 1); one(cx + b.w / 2 + 1); }
  },

  shuttle(ctx, cx, y) {
    for (let j = 0; j < 22; j++) { // крыло
      const half = Math.round(7 + j * .85);
      rect(cx - half, y + 18 + j, half * 2, 1, j > 18 ? '#232a3f' : '#a9b5cf', ctx);
      rect(cx - half, y + 18 + j, 2, 1, '#232a3f', ctx);
      rect(cx + half - 2, y + 18 + j, 2, 1, '#141826', ctx);
    }
    solid(ctx, cx, y, 40, t => 14 * Math.min(1, Math.sqrt(t * 3.2)), RAMP.white);
    rect(cx - 4, y + 9, 8, 3, C.ink, ctx);
    rect(cx - 4, y + 9, 3, 1, C.teal, ctx);
    rect(cx - 3, y + 16, 6, 16, '#7b88a8', ctx);
    rect(cx - 2, y + 17, 4, 14, '#d3dcec', ctx);
    rect(cx - 1, y + 30, 2, 12, '#38425e', ctx); // киль
    solid(ctx, cx - 4, y + 40, 4, () => 5, RAMP.metal);
    solid(ctx, cx + 4, y + 40, 4, () => 5, RAMP.metal);
  }
};
