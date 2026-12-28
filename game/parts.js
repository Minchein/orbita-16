'use strict';
// Каталог деталей. Масса — тонны, тяга — кН, isp — секунды, цена — млн $.
// lvl — уровень бюро, на котором деталь откроется. w и h — рисунок в пикселях.
// rel — надёжность одной штуки.
const PARTS = {
  tank: [
    {id:'none', name:'Нет ступени'},
    {id:'t5',    lvl:1,  name:'Бак Б-5',    fuel:5,   dry:0.5,  price:1,  w:12, h:9},
    {id:'t10',   lvl:1,  name:'Бак Б-10',   fuel:10,  dry:0.9,  price:2,  w:14, h:12},
    {id:'t25',   lvl:1,  name:'Бак Б-25',   fuel:25,  dry:1.9,  price:4,  w:16, h:20},
    {id:'t25k',  lvl:4,  name:'Бак Б-25К',  fuel:25,  dry:1.2,  price:8,  w:16, h:20, light:true},
    {id:'t40',   lvl:2,  name:'Бак Б-40',   fuel:40,  dry:2.9,  price:5,  w:17, h:26},
    {id:'t60',   lvl:1,  name:'Бак Б-60',   fuel:60,  dry:4.2,  price:7,  w:18, h:32},
    {id:'t60k',  lvl:6,  name:'Бак Б-60К',  fuel:60,  dry:2.7,  price:13, w:18, h:32, light:true},
    {id:'t100',  lvl:3,  name:'Бак Б-100',  fuel:100, dry:6.6,  price:10, w:21, h:40},
    {id:'t150',  lvl:4,  name:'Бак Б-150',  fuel:150, dry:9.5,  price:14, w:24, h:46},
    {id:'t150k', lvl:8,  name:'Бак Б-150К', fuel:150, dry:6.3,  price:24, w:24, h:46, light:true},
    {id:'t220',  lvl:6,  name:'Бак Б-220',  fuel:220, dry:13.6, price:19, w:27, h:53},
    {id:'t300',  lvl:7,  name:'Бак Б-300',  fuel:300, dry:18,   price:25, w:30, h:60},
    {id:'t450',  lvl:9,  name:'Бак Б-450',  fuel:450, dry:26,   price:36, w:34, h:70},
    {id:'t700',  lvl:11, name:'Бак Б-700',  fuel:700, dry:39,   price:54, w:38, h:82}
  ],
  engine: [
    {id:'svet',   lvl:1,  name:'Светляк', note:'Вакуум', sl:0,    vac:45,   ispSl:0,   ispVac:330, mass:0.08, price:1, rel:.994, w:4,  h:5},
    {id:'iskra',  lvl:1,  name:'Искра',   note:'Вакуум', sl:0,    vac:120,  ispSl:0,   ispVac:345, mass:0.2, price:3,  rel:.992, w:5,  h:7},
    {id:'vega',   lvl:3,  name:'Вега',    note:'Вакуум', sl:0,    vac:180,  ispSl:0,   ispVac:440, mass:0.4, price:10, rel:.985, w:7,  h:9},
    {id:'kometa', lvl:4,  name:'Комета',  note:'Вакуум', sl:0,    vac:420,  ispSl:0,   ispVac:352, mass:0.6, price:8,  rel:.991, w:8,  h:9},
    {id:'orion',  lvl:6,  name:'Орион',   note:'Вакуум', sl:0,    vac:600,  ispSl:0,   ispVac:452, mass:1.2, price:20, rel:.988, w:10, h:11},
    {id:'zarya',  lvl:11, name:'Заря',    note:'Вакуум', sl:0,    vac:1100, ispSl:0,   ispVac:465, mass:1.7, price:36, rel:.993, w:11, h:12},
    {id:'grom',   lvl:1,  name:'Гром',    note:'Старт',  sl:800,  vac:900,  ispSl:282, ispVac:312, mass:0.6, price:5,  rel:.990, w:6,  h:6},
    {id:'shkval', lvl:2,  name:'Шквал',   note:'Старт',  sl:1200, vac:1330, ispSl:292, ispVac:322, mass:1.1, price:8,  rel:.988, w:7,  h:7},
    {id:'titan',  lvl:3,  name:'Титан',   note:'Старт',  sl:1900, vac:2100, ispSl:300, ispVac:333, mass:2.1, price:11, rel:.988, w:9,  h:8},
    {id:'atlant', lvl:6,  name:'Атлант',  note:'Старт',  sl:3900, vac:4250, ispSl:308, ispVac:338, mass:5.2, price:21, rel:.984, w:13, h:10},
    {id:'vulkan', lvl:8,  name:'Вулкан',  note:'Старт',  sl:1800, vac:2250, ispSl:362, ispVac:450, mass:3.2, price:30, rel:.985, w:10, h:11},
    {id:'koloss', lvl:8,  name:'Колосс',  note:'Старт',  sl:6800, vac:7600, ispSl:268, ispVac:306, mass:8.4, price:28, rel:.982, w:16, h:12},
    {id:'gelios', lvl:9,  name:'Гелиос',  note:'Старт',  sl:2300, vac:2500, ispSl:330, ispVac:360, mass:1.8, price:22, rel:.994, w:9,  h:9}
  ],
  booster: [
    {id:'none', name:'Без ускорителей', note:'Только центральный блок'},
    {id:'b5',   lvl:1,  name:'Факел-5',   note:'Твёрдое топливо', fuel:5,   dry:0.8, sl:200,  vac:222,  ispSl:235, ispVac:260, price:1,  rel:.992, w:6,  h:22},
    {id:'b10',  lvl:2,  name:'Факел-10',  note:'Твёрдое топливо', fuel:10,  dry:1.6, sl:380,  vac:420,  ispSl:238, ispVac:264, price:2,  rel:.991, w:7,  h:28},
    {id:'b15',  lvl:3,  name:'Факел-15',  note:'Твёрдое топливо', fuel:15,  dry:2.3, sl:560,  vac:620,  ispSl:240, ispVac:266, price:3,  rel:.990, w:8,  h:34},
    {id:'b25',  lvl:4,  name:'Факел-25',  note:'Твёрдое топливо', fuel:25,  dry:3.7, sl:880,  vac:975,  ispSl:242, ispVac:268, price:5,  rel:.988, w:9,  h:42},
    {id:'b45',  lvl:5,  name:'Факел-45',  note:'Твёрдое топливо', fuel:45,  dry:6.5, sl:1500, vac:1660, ispSl:244, ispVac:270, price:8,  rel:.986, w:11, h:52},
    {id:'b45k', lvl:7,  name:'Факел-45К', note:'Лёгкий корпус',   fuel:45,  dry:3.8, sl:1550, vac:1710, ispSl:250, ispVac:278, price:13, rel:.988, w:11, h:52},
    {id:'l60',  lvl:7,  name:'Поток-60',  note:'Жидкое топливо',  fuel:60,  dry:4.6, sl:1000, vac:1110, ispSl:292, ispVac:322, price:15, rel:.984, w:12, h:58},
    {id:'b70',  lvl:6,  name:'Факел-70',  note:'Твёрдое топливо', fuel:70,  dry:9.8, sl:2300, vac:2540, ispSl:245, ispVac:271, price:12, rel:.985, w:12, h:60},
    {id:'l120', lvl:9,  name:'Поток-120', note:'Жидкое топливо',  fuel:120, dry:8.5, sl:2100, vac:2320, ispSl:300, ispVac:333, price:27, rel:.984, w:14, h:68},
    {id:'b120', lvl:8,  name:'Факел-120', note:'Твёрдое топливо', fuel:120, dry:16,  sl:3700, vac:4090, ispSl:246, ispVac:272, price:19, rel:.984, w:14, h:70},
    {id:'b220', lvl:10, name:'Факел-220', note:'Твёрдое топливо', fuel:220, dry:28,  sl:6500, vac:7190, ispSl:248, ispVac:274, price:32, rel:.982, w:16, h:84}
  ],
  avionics: [
    {id:'a1',  lvl:1,  name:'Реле-1',    note:'Простая автоматика',   mass:0.4,  price:1,  rel:.94},
    {id:'r2',  lvl:1,  name:'Реле-2',    note:'Надёжнее Реле-1',      mass:0.4,  price:2,  rel:.955},
    {id:'a2',  lvl:2,  name:'Курс-2',    note:'Цифровой блок',        mass:0.3,  price:4,  rel:.975},
    {id:'k2l', lvl:3,  name:'Курс-2Л',   note:'Лёгкий блок',          mass:0.12, price:6,  rel:.970},
    {id:'k3',  lvl:4,  name:'Курс-3',    note:'Двойной резерв',       mass:0.35, price:7,  rel:.983},
    {id:'a3',  lvl:5,  name:'Курс-3М',   note:'Тройной резерв',       mass:0.4,  price:10, rel:.988},
    {id:'v4',  lvl:7,  name:'Вектор-4',  note:'Сам исправляет сбои',  mass:0.35, price:14, rel:.992},
    {id:'v4l', lvl:8,  name:'Вектор-4Л', note:'Лёгкий блок',          mass:0.1,  price:17, rel:.990},
    {id:'v5',  lvl:9,  name:'Вектор-5',  note:'Для дальних полётов',  mass:0.3,  price:20, rel:.995},
    {id:'z6',  lvl:11, name:'Звезда-6',  note:'Лучшее, что есть',     mass:0.25, price:28, rel:.998}
  ],
  // Грузы заказчика бесплатные, корабли для экипажа бюро покупает само.
  payload: [
    {id:'none',     name:'Нет груза', note:'Лететь незачем', mass:0, price:0, size:0, h:0},
    {id:'beacon',   lvl:1,  name:'Радиомаяк',         note:'Размер 1',            mass:0.2, price:0,  size:1, h:8},
    {id:'probe',    lvl:1,  name:'Зонд',              note:'Размер 1',            mass:0.6, price:0,  size:1, h:10},
    {id:'meteo',    lvl:2,  name:'Метеоспутник',      note:'Размер 1',            mass:1.5, price:0,  size:1, h:12},
    {id:'luna',     lvl:6,  name:'Лунный зонд',       note:'Размер 1',            mass:1.8, price:0,  size:1, h:12},
    {id:'sat',      lvl:3,  name:'Спутник связи',     note:'Размер 1',            mass:2.5, price:0,  size:1, h:14},
    {id:'relay',    lvl:5,  name:'Ретранслятор',      note:'Размер 1',            mass:3.8, price:0,  size:1, h:15},
    {id:'scope',    lvl:4,  name:'Телескоп',          note:'Размер 2',            mass:4.5, price:0,  size:2, h:20},
    {id:'rover',    lvl:9,  name:'Луноход',           note:'Размер 2',            mass:6,   price:0,  size:2, h:16},
    {id:'cargo',    lvl:5,  name:'Грузовой корабль',  note:'Размер 2',            mass:7,   price:0,  size:2, h:20},
    {id:'module',   lvl:6,  name:'Модуль станции',    note:'Размер 2',            mass:9,   price:0,  size:2, h:22},
    {id:'bigmod',   lvl:9,  name:'Большой модуль',    note:'Размер 3',            mass:18,  price:0,  size:3, h:28},
    {id:'lunbase',  lvl:12, name:'Лунная база',       note:'Размер 3',            mass:28,  price:0,  size:3, h:30},
    {id:'core',     lvl:10, name:'Ядро станции',      note:'Размер 3',            mass:35,  price:0,  size:3, h:32},
    {id:'plant',    lvl:11, name:'Орбитальный завод', note:'Размер 3',            mass:60,  price:0,  size:3, h:36},
    {id:'capsule',  lvl:4,  name:'Капсула «Сокол»',   note:'Экипаж 2, нужна САС', mass:5.5, price:18, size:0, crew:2, tower:true, w:18, h:18},
    {id:'capsulem', lvl:9,  name:'Капсула «Сокол-М»', note:'Экипаж 4, нужна САС', mass:8,   price:34, size:0, crew:4, tower:true, w:23, h:22},
    {id:'shuttle',  lvl:7,  name:'Шаттл «Беркут»',    note:'Экипаж 4, без носа',  mass:14,  price:45, size:0, crew:4, h:44},
    {id:'moonship', lvl:12, name:'Корабль «Алтай»',   note:'Экипаж 3, нужна САС', mass:38,  price:80, size:0, crew:3, tower:true, w:28, h:32}
  ],
  nose: [
    {id:'none', name:'Ничего', note:'Для шаттла', mass:0, price:0, size:0, rel:1},
    {id:'c1',   lvl:1,  name:'Кожух-1',       note:'Размер 1, дешёвый',     mass:1.1, price:1,  size:1, rel:.990},
    {id:'f1',   lvl:1,  name:'Обтекатель-1',  note:'Размер 1',              mass:0.7, price:2,  size:1, rel:.996},
    {id:'f1k',  lvl:4,  name:'Обтекатель-1К', note:'Размер 1, лёгкий',      mass:0.4, price:5,  size:1, rel:.996, light:true},
    {id:'c2',   lvl:4,  name:'Кожух-2',       note:'Размер 2, дешёвый',     mass:2.8, price:3,  size:2, rel:.988},
    {id:'f2',   lvl:5,  name:'Обтекатель-2',  note:'Размер 2',              mass:1.9, price:5,  size:2, rel:.994},
    {id:'f2k',  lvl:7,  name:'Обтекатель-2К', note:'Размер 2, лёгкий',      mass:1.1, price:10, size:2, rel:.995, light:true},
    {id:'c3',   lvl:9,  name:'Кожух-3',       note:'Размер 3, дешёвый',     mass:5.4, price:7,  size:3, rel:.986},
    {id:'f3',   lvl:9,  name:'Обтекатель-3',  note:'Размер 3',              mass:3.6, price:12, size:3, rel:.993},
    {id:'f3k',  lvl:11, name:'Обтекатель-3К', note:'Размер 3, лёгкий',      mass:2.2, price:20, size:3, rel:.995, light:true},
    {id:'sas',  lvl:4,  name:'Башня САС',     note:'Спасает экипаж',        mass:1.2, price:4,  size:0, rel:.998, tower:true},
    {id:'sasm', lvl:8,  name:'Башня САС-М',   note:'Спасает экипаж, лёгкая', mass:0.7, price:8, size:0, rel:.999, tower:true, light:true}
  ],
  pad: [
    {id:'p0',  lvl:1,  name:'Полевой стол',    max:60,   price:1},
    {id:'p1',  lvl:1,  name:'Лёгкий стол',     max:130,  price:3},
    {id:'p1b', lvl:3,  name:'Усиленный стол',  max:220,  price:5},
    {id:'p2',  lvl:4,  name:'Средний стол',    max:400,  price:8},
    {id:'p2b', lvl:6,  name:'Большой стол',    max:600,  price:11},
    {id:'p2c', lvl:7,  name:'Бетонный стол',   max:850,  price:14},
    {id:'p3',  lvl:8,  name:'Тяжёлый стол',    max:1100, price:18},
    {id:'p4',  lvl:10, name:'Сверхтяжёлый',    max:1400, price:24},
    {id:'p5',  lvl:11, name:'Стол «Гигант»',   max:1800, price:32},
    {id:'p6',  lvl:12, name:'Лунный комплекс', max:2500, price:42}
  ]
};

const part = (kind, id) => PARTS[kind].find(p => p.id === id) || PARTS[kind][0];

// Сколько двигателей помещается под баком.
const maxEngines = (tank, engine) => tank.w ? Math.max(1, Math.min(9, Math.floor((tank.w / engine.w) ** 2 * .8))) : 0;

const EMPTY_STAGE = () => ({tank: 'none', engine: 'iskra', n: 1});

// Первая ракета игрока: летит, но до орбиты не дотягивает.
const starterDesign = () => ({
  pad: 'p1', booster: 'none', boosters: 2, avionics: 'a1', payload: 'probe', nose: 'f1',
  stages: [{tank: 't60', engine: 'grom', n: 1}, EMPTY_STAGE(), EMPTY_STAGE()]
});
