'use strict';
// Погода и календарь. Погода дня зависит только от номера игры и даты, поэтому её нельзя «переиграть».
const WX = {
  prep: 4,          // дней на сборку следующей ракеты
  hold: .015,       // день ожидания стоит эту долю цены ракеты
  lateStep: .1,     // каждый день опоздания уменьшает оплату…
  lateMin: .7,      // …но не ниже этой доли
  term: {'Спокойный': 20, 'Обычный': 15, 'Трудный': 11},
  windSafe: 12,     // м/с у земли: дальше ракету может прижать к башне
  coldSafe: -12     // °C: дальше страдают уплотнения двигателей
};
const SKY_KIND = {
  clear: {name: 'Ясно', cover: .12}, cloudy: {name: 'Облачно', cover: .45}, overcast: {name: 'Пасмурно', cover: .85}, fog: {name: 'Туман', cover: .3},
  rain: {name: 'Дождь', cover: .9}, snow: {name: 'Снег', cover: .9}, storm: {name: 'Гроза', cover: 1}, blizzard: {name: 'Метель', cover: 1}
};
const CALM = {kind: 'clear', wind: 0, jet: 0, temp: 15};

function hash2(x, y, s) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 974711);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

/* ---------- Календарь ---------- */
const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const dateOf = day => new Date(Date.UTC(1970, 3, 12) + day * 864e5);
const dateText = day => { const d = dateOf(day); return d.getUTCDate() + ' ' + MONTHS[d.getUTCMonth()]; };
const seasonOf = day => ['winter', 'winter', 'spring', 'spring', 'spring', 'summer', 'summer', 'summer', 'autumn', 'autumn', 'autumn', 'winter'][dateOf(day).getUTCMonth()];

/* ---------- Погода ---------- */
function weatherOn(seed, day, err = 0, errKey = 0) {
  const wave = (len, s) => { // плавные колебания: циклоны держатся несколько дней
    const i = Math.floor(day / len), f = day / len - i, k = f * f * (3 - 2 * f);
    return hash2(i, s, seed) * (1 - k) + hash2(i + 1, s, seed) * k;
  };
  const e = s => (hash2(day, 50 + s, seed + errKey) - .5) * err;
  const front = Math.max(0, Math.min(1, (wave(3, 1) * .65 + hash2(day, 2, seed) * .35 - .5) * 1.7 + .47 + e(1) * .22));
  const doy = (dateOf(day) - Date.UTC(dateOf(day).getUTCFullYear(), 0, 1)) / 864e5;
  const temp = Math.round(8 - 20 * Math.cos((doy - 15) / 365 * 2 * Math.PI) + (wave(4, 3) - .5) * 16 - front * 4 + e(2) * 3);
  const wind = Math.max(0, Math.round((2 + 17 * front * front) * (.6 + .7 * hash2(day, 4, seed)) + e(3) * 2));
  const jet = Math.round(-15 + 75 * wave(3, 5) + (hash2(day, 6, seed) - .5) * 16 + e(4) * 8);
  let kind = front < .42 ? 'clear' : front < .62 ? 'cloudy' : front < .74 ? 'overcast' : front < .9 ? 'rain' : 'storm';
  if (front > .3 && front < .62 && wind < 7 && hash2(day, 7, seed) < .18) kind = 'fog';
  if (temp < 1) kind = {rain: 'snow', storm: 'blizzard'}[kind] || kind;
  else if (temp < 9 && kind === 'storm') kind = 'rain';
  return {kind, temp, wind, jet, front};
}
const weatherToday = s => weatherOn(s.wseed, s.date);
// Прогноз: чем дальше день, тем сильнее ошибка. Каждое утро он уточняется.
const forecastFor = (s, ahead) => weatherOn(s.wseed, s.date + ahead, ahead, ahead ? s.date * 7 + 13 : 0);

// Случайные опасности погоды. Ветер на высоте сюда не входит: он честно считается в траектории.
function weatherRisks(w, design) {
  const out = [], add = (kind, p, text) => { if (p >= .01) out.push({kind, p: Math.min(.5, p), text}); };
  add('lightning', {storm: .35, blizzard: .06, rain: .03}[w.kind] || 0, 'Молния');
  add('tower', (w.wind - WX.windSafe) * .045, 'Удар о башню');
  add('cold', (WX.coldSafe - w.temp) * (part('booster', design.booster).fuel ? .018 : .009), 'Отказ от мороза');
  return out;
}
const riskTotal = (w, design) => 1 - weatherRisks(w, design).reduce((a, r) => a * (1 - r.p), 1);
const weatherFaults = (w, design, rnd = Math.random) => weatherRisks(w, design).filter(r => rnd() < r.p).map(r => ({kind: r.kind, h: r.kind === 'tower' ? 12 : 2500 + rnd() * 5000}));

/* ---------- Ожидание и срок ---------- */
// Если бюджет на исходе, простой оплачивает государство: тупика быть не должно.
const holdCost = (s, cost) => { const v = Math.max(1, Math.round(cost * WX.hold)); return s.budget - v < minRef(s.level) * ECON.safe ? 0 : v; };
function waitDay(s, cost) { s.budget -= holdCost(s, cost); s.date++; }
const lateDays = (s, c) => Math.max(0, s.date - c.due);
const lateK = (s, c) => Math.max(WX.lateMin, 1 - lateDays(s, c) * WX.lateStep);
const daysWord = n => { const a = n % 10, b = n % 100; return n + ' ' + (a === 1 && b !== 11 ? 'день' : a > 1 && a < 5 && (b < 12 || b > 14) ? 'дня' : 'дней'); };
