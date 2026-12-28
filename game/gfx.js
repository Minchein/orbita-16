'use strict';
// Экран, ввод, текст и кнопки.
const C = {
  ink:'#0b1020', bg:'#141b33', panel:'#1d2747', panel2:'#28355e', edge:'#4a5c94', dim:'#8fa0cc',
  text:'#e8edf8', hi:'#ffffff', gold:'#ffc83d', teal:'#2fc4c8', green:'#5fd068', red:'#ff5a4f', orange:'#ff9a3c'
};

const Screen = {W:480, H:270, scale:1, el:null, ctx:null, portrait:false};

function initScreen() {
  Screen.el = document.getElementById('screen');
  Screen.ctx = Screen.el.getContext('2d');
  const fit = () => {
    const dpr = window.devicePixelRatio || 1;
    const box = getComputedStyle(document.body), side = (parseFloat(box.paddingLeft) || 0) + (parseFloat(box.paddingRight) || 0); // вырез камеры
    const pw = (innerWidth - side) * dpr, ph = innerHeight * dpr;
    let s = Math.min(pw / 480, ph / 270);
    if (s >= 3) s = Math.floor(s);            // целый масштаб — ровные пиксели
    Screen.W = Math.min(640, Math.max(480, Math.floor(pw / s)));
    Screen.scale = s / dpr;
    Screen.portrait = ph > pw && matchMedia('(pointer:coarse)').matches;
    Screen.el.width = Screen.W;
    Screen.el.height = Screen.H;
    Screen.el.style.width = Screen.W * Screen.scale + 'px';
    Screen.el.style.height = Screen.H * Screen.scale + 'px';
    Screen.ctx.imageSmoothingEnabled = false;
  };
  addEventListener('resize', fit);
  fit();

  const pos = e => {
    const r = Screen.el.getBoundingClientRect();
    return {x: (e.clientX - r.left) / Screen.scale, y: (e.clientY - r.top) / Screen.scale};
  };
  Screen.el.addEventListener('pointerdown', e => {
    if (!e.isPrimary) return;
    Screen.el.setPointerCapture(e.pointerId);
    Input.down = Input.pos = pos(e);
    Input.moved = false;
  });
  Screen.el.addEventListener('pointermove', e => {
    if (!e.isPrimary) return;
    Input.pos = pos(e);
    if (Input.down && Math.hypot(Input.pos.x - Input.down.x, Input.pos.y - Input.down.y) > 5) Input.moved = true;
  });
  Screen.el.addEventListener('wheel', e => { e.preventDefault(); Input.pos = pos(e); Input.wheel += e.deltaY / 3; }, {passive: false});
  Screen.el.addEventListener('pointerup', e => {
    if (!e.isPrimary || !Input.down) return;
    Input.tap = {from: Input.down, to: pos(e), moved: Input.moved};
    Input.down = null;
  });
  Screen.el.addEventListener('pointercancel', () => { Input.down = null; });
}

// Нажатие засчитывается, если палец опустили и подняли в одной области.
const Input = {
  down: null, tap: null, pos: null, moved: false, wheel: 0, enabled: true,
  region: null, // видимая часть прокручиваемого списка: вне её и при прокрутке нажатий нет
  inside: (p, x, y, w, h) => p && p.x >= x && p.x < x + w && p.y >= y && p.y < y + h,
  held(x, y, w, h) {
    const r = this.region;
    if (r && (this.moved || !this.inside(this.down, r.x, r.y, r.w, r.h))) return false;
    return this.enabled && this.inside(this.down, x, y, w, h);
  },
  tapped(x, y, w, h) {
    if (!this.enabled || !this.tap) return false;
    const r = this.region;
    if (r && (this.tap.moved || !this.inside(this.tap.from, r.x, r.y, r.w, r.h))) return false;
    if (!this.inside(this.tap.from, x, y, w, h) || !this.inside(this.tap.to, x, y, w, h)) return false;
    this.tap = null;
    Sound.tapped = 'ui_tap';
    return true;
  }
};

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function rect(x, y, w, h, color, ctx = Screen.ctx) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

/* ---------- Текст ---------- */
const textCache = new Map();

function textWidth(s) {
  let w = 0;
  for (const ch of String(s).toUpperCase()) w += (FONT[ch] || FONT['?']).w + 1;
  return Math.max(0, w - 1);
}

function textSprite(s, color) {
  const key = color + s;
  let c = textCache.get(key);
  if (c) return c;
  if (textCache.size > 600) textCache.clear();
  c = makeCanvas(Math.max(1, textWidth(s)), 10);
  const ctx = c.getContext('2d');
  ctx.fillStyle = color;
  let x = 0;
  for (const ch of s) {
    const g = FONT[ch] || FONT['?'];
    const row = (bits, y) => {
      for (let i = 0; i < g.w; i++) if (bits >> (g.w - 1 - i) & 1) ctx.fillRect(x + i, y, 1, 1);
    };
    if (g.top) row(g.top, 0);
    g.rows.forEach((b, i) => row(b, i + 2));
    x += g.w + 1;
  }
  textCache.set(key, c);
  return c;
}

// y — верх заглавной буквы. align: left | center | right
function text(s, x, y, color = C.text, {scale = 1, align = 'left', shadow = null} = {}) {
  s = String(s).toUpperCase();
  const w = textWidth(s) * scale;
  if (align === 'center') x -= w / 2;
  if (align === 'right') x -= w;
  x = Math.round(x); y = Math.round(y) - 2 * scale;
  const draw = (col, dx, dy) => {
    const c = textSprite(s, col);
    Screen.ctx.drawImage(c, x + dx, y + dy, c.width * scale, c.height * scale);
  };
  if (shadow) draw(shadow, scale, scale);
  draw(color, 0, 0);
}

function wrap(s, maxW) {
  const out = [];
  let line = '';
  for (const word of s.split(' ')) {
    const next = line ? line + ' ' + word : word;
    if (textWidth(next) > maxW && line) { out.push(line); line = word; }
    else line = next;
  }
  if (line) out.push(line);
  return out;
}

/* ---------- Панели и кнопки ---------- */
function panel(x, y, w, h, fill = C.panel, light = C.edge) {
  rect(x, y, w, h, C.ink);
  rect(x + 1, y + 1, w - 2, h - 2, light);
  rect(x + 2, y + 2, w - 3, h - 3, '#0f1730');
  rect(x + 2, y + 2, w - 4, h - 4, fill);
}

function button(label, x, y, w, h, {color = C.panel2, textColor = C.hi, disabled = false} = {}) {
  const held = !disabled && Input.held(x, y, w, h);
  panel(x, y, w, h, disabled ? C.panel : color, disabled ? C.panel2 : held ? C.ink : '#b9c6ec');
  text(label, x + w / 2, y + (h - 7) / 2 + (held ? 1 : 0), disabled ? C.edge : textColor, {align: 'center'});
  const hit = !disabled && Input.tapped(x, y, w, h);
  if (hit) Sound.tapped = String(label)[0] === '<' && label.length > 1 ? 'ui_back' : color === '#0f7484' || color === '#1f7a3c' ? 'ui_main' : 'ui_tap';
  return hit;
}

// Список с прокруткой пальцем или колесом. st — {y, v}, строки рисует row(i, x, y, w).
function scrollList(st, x, y, w, h, count, rowH, row) {
  const max = Math.max(0, count * rowH - h);
  if (Input.enabled && Input.inside(Input.down, x, y, w, h)) {
    if (st.grab !== Input.down) { st.grab = Input.down; st.base = st.y; st.v = 0; }
    if (Input.moved) {
      const next = st.base - (Input.pos.y - Input.down.y);
      st.v = st.v * .5 + (next - st.y) * .5;
      st.y = next;
    }
  } else {
    st.y += st.v;
    st.v = Math.abs(st.v) < .2 ? 0 : st.v * .93;
    if (Input.wheel && Input.inside(Input.pos, x, y, w, h)) { st.y += Input.wheel; st.v = 0; }
  }
  st.y = Math.max(0, Math.min(max, st.y));
  const ctx = Screen.ctx, off = Math.round(st.y);
  ctx.save();
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
  Input.region = {x, y, w, h};
  for (let i = Math.floor(off / rowH); i < count && i * rowH - off < h; i++) row(i, x, y + i * rowH - off, w - (max ? 5 : 0));
  Input.region = null;
  ctx.restore();
  if (max) {
    const bh = Math.max(12, Math.round(h * h / (count * rowH)));
    rect(x + w - 3, y, 3, h, C.ink);
    rect(x + w - 3, y + (h - bh) * st.y / max, 3, bh, C.dim);
  }
}

function bar(x, y, w, h, k, color) {
  rect(x, y, w, h, C.ink);
  const fw = Math.round((w - 2) * Math.max(0, Math.min(1, k)));
  rect(x + 1, y + 1, fw, h - 2, color);
  if (fw > 0) rect(x + 1, y + 1, fw, 1, 'rgba(255,255,255,.45)');
}

/* ---------- 16-битные приёмы: дизеринг и объём ---------- */
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

// Вертикальный переход между цветами из списка с узором вместо плавного градиента.
function ditherSky(ctx, x, y, w, h, colors) {
  for (let j = 0; j < h; j++) {
    const v = j / h * (colors.length - 1), base = Math.floor(v), f = v - base;
    rect(x, y + j, w, 1, colors[base], ctx);
    ctx.fillStyle = colors[base + 1];
    for (let i = 0; i < 4; i++) {
      if (f * 16 > BAYER[(j & 3) * 4 + i]) for (let k = i; k < w; k += 4) ctx.fillRect(x + k, y + j, 1, 1);
    }
  }
}

// Тело вращения: ширина каждой строки берётся из widthAt(0..1), свет падает слева.
function solid(ctx, cx, y, h, widthAt, ramp) {
  for (let j = 0; j < h; j++) {
    const w = Math.max(1, Math.round(widthAt(h > 1 ? j / (h - 1) : 0)));
    const x0 = Math.round(cx - w / 2);
    for (let i = 0; i < w; i++) {
      const t = (i + .5) / w;
      const v = Math.max(0, 1 - Math.abs(t - .32) * 1.45) * (ramp.length - 1);
      const base = Math.floor(v);
      const up = (v - base) * 16 > BAYER[(j & 3) * 4 + (i & 3)] ? 1 : 0;
      ctx.fillStyle = ramp[Math.min(ramp.length - 1, base + up)];
      ctx.fillRect(x0 + i, y + j, 1, 1);
    }
  }
}
