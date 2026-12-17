'use strict';

/* ================= Случайность ================= */
// Равномерное целое в [0, n) без перекоса по модулю, на crypto.getRandomValues.
const buf = new Uint32Array(2);
function randBelow(n) {
  if (!Number.isSafeInteger(n) || n <= 0) throw new Error('bad range');
  if (n === 1) return 0;
  if (n <= 2 ** 32) {
    const limit = Math.floor(2 ** 32 / n) * n;
    for (;;) {
      crypto.getRandomValues(buf);
      if (buf[0] < limit) return buf[0] % n;
    }
  }
  // Диапазоны больше 2^32: собираем 53-битное число.
  const limit = Math.floor(2 ** 53 / n) * n;
  for (;;) {
    crypto.getRandomValues(buf);
    const r = (buf[0] & 0x1fffff) * 2 ** 32 + buf[1];
    if (r < limit) return r % n;
  }
}
const randInt = (min, max) => min + randBelow(max - min + 1);
function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = randBelow(i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/* ================= Утилиты ================= */
const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const timeStr = () => new Date().toLocaleTimeString('ru-RU');
const fmt = (n) => n.toLocaleString('ru-RU');
function pushHistory(listEl, text, max = 30) {
  const li = document.createElement('li');
  const t = document.createElement('span');
  t.className = 'time';
  t.textContent = timeStr();
  li.append(t, document.createTextNode(text));
  listEl.prepend(li);
  while (listEl.children.length > max) listEl.lastChild.remove();
}
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* приватный режим */ } },
};

/* ================= Вкладки ================= */
const TABS = ['dice', 'number', 'coin', 'cards', 'casino'];
function showTab(name) {
  if (!TABS.includes(name)) name = 'dice';
  document.querySelectorAll('.tab').forEach((b) => b.classList.toggle('active', b.dataset.tab === name));
  TABS.forEach((t) => { $('panel-' + t).hidden = t !== name; });
}
document.querySelectorAll('.tab').forEach((b) =>
  b.addEventListener('click', () => { history.replaceState(null, '', '#' + b.dataset.tab); showTab(b.dataset.tab); }));
window.addEventListener('hashchange', () => showTab(location.hash.slice(1)));
showTab(location.hash.slice(1));

/* ================= Кубики ================= */
const PIPS = { 1: [4], 2: [0, 8], 3: [0, 4, 8], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
function dieEl(value, sides) {
  const d = document.createElement('div');
  if (sides === 6) {
    d.className = 'die pips';
    for (let i = 0; i < 9; i++) {
      const c = document.createElement('div');
      if (PIPS[value].includes(i)) c.className = 'pip';
      d.append(c);
    }
  } else {
    d.className = 'die poly';
    d.textContent = value;
    const s = document.createElement('span');
    s.className = 'sides';
    s.textContent = 'd' + sides;
    d.append(s);
  }
  return d;
}
let diceBusy = false;
$('dice-roll').addEventListener('click', async () => {
  if (diceBusy) return;
  const count = Math.min(20, Math.max(1, parseInt($('dice-count').value, 10) || 1));
  const sides = parseInt($('dice-sides').value, 10);
  const mod = parseInt($('dice-mod').value, 10) || 0;
  $('dice-count').value = count;
  diceBusy = true;
  const area = $('dice-area');
  for (let t = 0; t < 7; t++) {
    area.replaceChildren(...Array.from({ length: count }, () => dieEl(randInt(1, sides), sides)));
    await sleep(55);
  }
  const vals = Array.from({ length: count }, () => randInt(1, sides));
  area.replaceChildren(...vals.map((v) => { const e = dieEl(v, sides); e.classList.add('rolling'); return e; }));
  const sum = vals.reduce((a, b) => a + b, 0);
  const total = sum + mod;
  const modStr = mod ? (mod > 0 ? ` + ${mod}` : ` − ${-mod}`) : '';
  $('dice-total').innerHTML = count > 1 || mod
    ? `Сумма: <b>${total}</b>${count > 1 || mod ? ` <span class="note">(${vals.join(' + ')}${modStr})</span>` : ''}`
    : `Выпало: <b>${total}</b>`;
  pushHistory($('dice-history'), `${count}d${sides}${mod ? (mod > 0 ? '+' + mod : mod) : ''}: [${vals.join(', ')}] = ${total}`);
  diceBusy = false;
});

/* ================= Случайное число ================= */
$('num-go').addEventListener('click', () => {
  const err = $('num-error');
  err.textContent = '';
  let min = Number($('num-min').value);
  let max = Number($('num-max').value);
  const count = parseInt($('num-count').value, 10);
  const unique = $('num-unique').checked;
  if (!Number.isSafeInteger(min) || !Number.isSafeInteger(max)) { err.textContent = 'Введи целые числа.'; return; }
  if (min > max) [min, max] = [max, min];
  const range = max - min + 1;
  if (!Number.isSafeInteger(range)) { err.textContent = 'Слишком большой промежуток.'; return; }
  if (!(count >= 1 && count <= 1000)) { err.textContent = 'Количество — от 1 до 1000.'; return; }
  if (unique && count > range) { err.textContent = `Без повторов можно получить не больше ${fmt(range)} чисел.`; return; }

  let res;
  if (unique) {
    // Частичная тасовка Фишера–Йетса на «разреженном» массиве — работает для любого размера промежутка.
    const swaps = new Map();
    res = [];
    for (let i = 0; i < count; i++) {
      const j = i + randBelow(range - i);
      const vj = swaps.has(j) ? swaps.get(j) : j;
      swaps.set(j, swaps.has(i) ? swaps.get(i) : i);
      res.push(vj + min);
    }
  } else {
    res = Array.from({ length: count }, () => randInt(min, max));
  }
  if ($('num-sort').checked) res.sort((a, b) => a - b);

  const out = $('num-result');
  out.classList.toggle('many', res.length > 1);
  out.textContent = res.join(', ');
  out.classList.remove('rolling'); void out.offsetWidth; out.classList.add('rolling');
  pushHistory($('num-history'), `[${min}…${max}] → ${res.join(', ')}`);
});

/* ================= Монетка ================= */
const coinStats = store.get('rnd_coin', { heads: 0, tails: 0, streak: 0, last: null });
let coinRot = 0;
let coinBusy = false;
function renderCoinStats() {
  const total = coinStats.heads + coinStats.tails;
  const pct = (n) => (total ? ((n / total) * 100).toFixed(1) : '0.0') + '%';
  const last = coinStats.last === null ? '' : (coinStats.last ? 'решек' : 'орлов');
  $('coin-stats').innerHTML =
    `<span>Бросков: <b>${total}</b></span>` +
    `<span>Орёл: <b>${coinStats.heads}</b> (${pct(coinStats.heads)})</span>` +
    `<span>Решка: <b>${coinStats.tails}</b> (${pct(coinStats.tails)})</span>` +
    (total ? `<span>Серия: <b>${coinStats.streak}</b> ${last} подряд</span>` : '');
}
renderCoinStats();
$('coin-flip').addEventListener('click', async () => {
  if (coinBusy) return;
  coinBusy = true;
  $('coin-flip').disabled = true;
  const tails = randBelow(2) === 1;
  coinRot = coinRot - (coinRot % 360) + 360 * 5 + (tails ? 180 : 0);
  $('coin').style.transform = `rotateY(${coinRot}deg)`;
  $('coin-result').textContent = '…';
  await sleep(1650);
  $('coin-result').innerHTML = `Выпал${tails ? 'а' : ''}: <b>${tails ? 'Решка' : 'Орёл'}</b>`;
  coinStats[tails ? 'tails' : 'heads']++;
  coinStats.streak = coinStats.last === tails ? coinStats.streak + 1 : 1;
  coinStats.last = tails;
  store.set('rnd_coin', coinStats);
  renderCoinStats();
  $('coin-flip').disabled = false;
  coinBusy = false;
});
$('coin-reset').addEventListener('click', () => {
  Object.assign(coinStats, { heads: 0, tails: 0, streak: 0, last: null });
  store.set('rnd_coin', coinStats);
  renderCoinStats();
});

/* ================= Карты ================= */
const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
const SUIT_NAMES = { '♠': 'пик', '♥': 'червей', '♦': 'бубен', '♣': 'треф' };
const RANK_NAMES = { A: 'Туз', J: 'Валет', Q: 'Дама', K: 'Король' };
function makeDeck(type) {
  const ranks = type === 36 ? RANKS.filter((r) => !['2', '3', '4', '5'].includes(r)) : RANKS;
  const deck = [];
  for (const s of SUITS) for (const r of ranks) deck.push({ rank: r, suit: s });
  if (type === 54) deck.push({ joker: true, red: true }, { joker: true, red: false });
  return deck;
}
function cardName(c) {
  if (c.joker) return (c.red ? 'Красный' : 'Чёрный') + ' джокер';
  return `${RANK_NAMES[c.rank] || c.rank} ${SUIT_NAMES[c.suit]}`;
}
function cardEl(c, hidden = false) {
  const el = document.createElement('div');
  el.className = 'card';
  if (hidden) { el.classList.add('back'); return el; }
  el.title = cardName(c);
  if (c.joker) {
    el.classList.add('joker');
    if (c.red) el.classList.add('red');
    el.innerHTML = '<div class="corner tl">★</div><div class="center">🃏<br>JOKER</div><div class="corner br">★</div>';
    return el;
  }
  if (c.suit === '♥' || c.suit === '♦') el.classList.add('red');
  el.innerHTML =
    `<div class="corner tl">${c.rank}<br>${c.suit}</div>` +
    `<div class="center">${c.suit}</div>` +
    `<div class="corner br">${c.rank}<br>${c.suit}</div>`;
  return el;
}
let deck = [];
function resetDeck() {
  deck = shuffle(makeDeck(parseInt($('deck-type').value, 10)));
  $('drawn-cards').replaceChildren();
  $('drawn-history').replaceChildren();
  updateDeckInfo('Колода перемешана.');
}
function updateDeckInfo(prefix = '') {
  $('deck-info').textContent = `${prefix} Осталось в колоде: ${deck.length}`.trim();
}
$('deck-type').addEventListener('change', resetDeck);
$('deck-reset').addEventListener('click', resetDeck);
$('draw-btn').addEventListener('click', () => {
  if (!deck.length) { updateDeckInfo('Колода пуста — перемешай её.'); return; }
  const want = Math.max(1, parseInt($('draw-count').value, 10) || 1);
  const n = Math.min(want, deck.length);
  // Перенести прошлые карты в историю
  const hist = $('drawn-history');
  [...$('drawn-cards').children].reverse().forEach((el) => hist.prepend(el));
  const drawn = deck.splice(0, n);
  $('drawn-cards').replaceChildren(...drawn.map((c, i) => {
    const el = cardEl(c);
    el.style.animationDelay = i * 0.06 + 's';
    return el;
  }));
  const names = drawn.map(cardName).join(', ');
  updateDeckInfo(n < want ? `Карт хватило только на ${n}: ${names}.` : `${names}.`);
});
resetDeck();

/* ================= Казино: баланс ================= */
const START_BALANCE = 1000;
let balance = store.get('rnd_balance', START_BALANCE);
if (!Number.isFinite(balance) || balance < 0) balance = START_BALANCE;
function setBalance(v) {
  balance = Math.max(0, Math.floor(v));
  store.set('rnd_balance', balance);
  $('balance').textContent = fmt(balance);
}
setBalance(balance);
$('bank-reset').addEventListener('click', () => setBalance(START_BALANCE));
function readBet(inputId, msgEl) {
  const bet = parseInt($(inputId).value, 10);
  if (!(bet >= 1)) { setMsg(msgEl, 'Ставка должна быть не меньше 1.', 'lose'); return null; }
  if (bet > balance) {
    setMsg(msgEl, balance ? `Не хватает фишек: на балансе ${fmt(balance)}.` : 'Фишки кончились — нажми «Сбросить баланс».', 'lose');
    return null;
  }
  return bet;
}
function setMsg(el, html, cls = '') {
  el.className = 'result-line' + (cls ? ' ' + cls : '');
  el.innerHTML = html;
}

let casinoBusy = false; // не даём переключать игры посреди раунда
document.querySelectorAll('.subtab').forEach((b) => b.addEventListener('click', () => {
  if (casinoBusy) return;
  document.querySelectorAll('.subtab').forEach((x) => x.classList.toggle('active', x === b));
  ['slots', 'roulette', 'blackjack'].forEach((g) => { $('game-' + g).hidden = g !== b.dataset.game; });
}));

/* ================= Слоты ================= */
const SLOT_SYMBOLS = [
  { s: '🍒', w: 30, pay: 5 },
  { s: '🍋', w: 25, pay: 8 },
  { s: '🍊', w: 20, pay: 10 },
  { s: '🍇', w: 12, pay: 20 },
  { s: '🔔', w: 7, pay: 40 },
  { s: '⭐', w: 4, pay: 80 },
  { s: '💎', w: 2, pay: 500 },
];
const SLOT_TOTAL = SLOT_SYMBOLS.reduce((a, x) => a + x.w, 0);
function pickSymbol() {
  let r = randBelow(SLOT_TOTAL);
  for (const x of SLOT_SYMBOLS) { if (r < x.w) return x; r -= x.w; }
  return SLOT_SYMBOLS[0];
}
$('slots-spin').addEventListener('click', async () => {
  if (casinoBusy) return;
  const msg = $('slots-msg');
  const bet = readBet('slots-bet', msg);
  if (bet === null) return;
  casinoBusy = true;
  $('slots-spin').disabled = true;
  setBalance(balance - bet);
  setMsg(msg, 'Крутим…');
  const result = [pickSymbol(), pickSymbol(), pickSymbol()];
  const reels = [0, 1, 2].map((i) => $('reel-' + i));
  reels.forEach((r) => r.classList.add('spin'));
  const stopped = [false, false, false];
  const timer = setInterval(() => {
    reels.forEach((r, i) => { if (!stopped[i]) r.textContent = SLOT_SYMBOLS[randBelow(SLOT_SYMBOLS.length)].s; });
  }, 70);
  for (let i = 0; i < 3; i++) {
    await sleep(i === 0 ? 700 : 350);
    stopped[i] = true;
    reels[i].classList.remove('spin');
    reels[i].textContent = result[i].s;
  }
  clearInterval(timer);

  const [a, b, c] = result;
  let win = 0;
  if (a === b && b === c) win = bet * a.pay;
  else if (a === b || b === c || a === c) win = Math.floor(bet * 1.2);
  setBalance(balance + win);
  if (a === b && b === c) setMsg(msg, `🎉 Три ${a.s}! Выигрыш ${fmt(win)} (×${a.pay})`, 'win');
  else if (win) setMsg(msg, `Пара! Выигрыш ${fmt(win)}`, 'win');
  else setMsg(msg, `Мимо. −${fmt(bet)}`, 'lose');
  $('slots-spin').disabled = false;
  casinoBusy = false;
});

/* ================= Рулетка (европейская, один зеро) ================= */
const WHEEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const colorOf = (n) => (n === 0 ? 'green' : REDS.has(n) ? 'red' : 'black');
const COLORS = { green: '#188a4c', red: '#b3242a', black: '#1a1a1a' };
const STEP = 360 / WHEEL.length;

(function drawWheel() {
  const cv = $('wheel');
  const ctx = cv.getContext('2d');
  const W = cv.width, c = W / 2, R = c - 2;
  WHEEL.forEach((n, k) => {
    const mid = (-90 + k * STEP) * Math.PI / 180;
    const half = (STEP / 2) * Math.PI / 180;
    ctx.beginPath();
    ctx.moveTo(c, c);
    ctx.arc(c, c, R, mid - half, mid + half);
    ctx.closePath();
    ctx.fillStyle = COLORS[colorOf(n)];
    ctx.fill();
    ctx.strokeStyle = '#d4af37';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.save();
    ctx.translate(c, c);
    ctx.rotate(mid + Math.PI / 2);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(String(n), 0, -R + 22);
    ctx.restore();
  });
  // Центр
  const g = ctx.createRadialGradient(c, c, 5, c, c, R * 0.55);
  g.addColorStop(0, '#8a6a2f');
  g.addColorStop(1, '#3b2a12');
  ctx.beginPath();
  ctx.arc(c, c, R * 0.55, 0, Math.PI * 2);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.strokeStyle = '#d4af37';
  ctx.lineWidth = 3;
  ctx.stroke();
})();

const OUTSIDE = [
  { key: 'd1', label: '1–12', col: '2 / 6', row: 4, mult: 3, test: (n) => n >= 1 && n <= 12 },
  { key: 'd2', label: '13–24', col: '6 / 10', row: 4, mult: 3, test: (n) => n >= 13 && n <= 24 },
  { key: 'd3', label: '25–36', col: '10 / 14', row: 4, mult: 3, test: (n) => n >= 25 },
  { key: 'low', label: '1–18', col: '2 / 4', row: 5, mult: 2, test: (n) => n >= 1 && n <= 18 },
  { key: 'even', label: 'Чёт', col: '4 / 6', row: 5, mult: 2, test: (n) => n !== 0 && n % 2 === 0 },
  { key: 'red', label: '🔴 Красное', col: '6 / 8', row: 5, mult: 2, test: (n) => colorOf(n) === 'red' },
  { key: 'black', label: '⚫ Чёрное', col: '8 / 10', row: 5, mult: 2, test: (n) => colorOf(n) === 'black' },
  { key: 'odd', label: 'Нечёт', col: '10 / 12', row: 5, mult: 2, test: (n) => n % 2 === 1 },
  { key: 'high', label: '19–36', col: '12 / 14', row: 5, mult: 2, test: (n) => n >= 19 },
];
const betDefs = new Map(); // key -> { mult, test, el }
const bets = new Map();    // key -> сумма

(function buildBoard() {
  const board = $('board');
  const add = (key, label, cls, col, row, mult, test) => {
    const el = document.createElement('div');
    el.className = 'cell ' + cls;
    el.textContent = label;
    el.style.gridColumn = col;
    el.style.gridRow = row;
    el.dataset.key = key;
    board.append(el);
    betDefs.set(key, { mult, test, el, label });
  };
  add('n0', '0', 'green', '1', '1 / 4', 36, (n) => n === 0);
  for (let n = 1; n <= 36; n++) {
    const col = Math.ceil(n / 3) + 1;
    const row = 3 - ((n - 1) % 3);
    add('n' + n, String(n), colorOf(n), String(col), String(row), 36, (x) => x === n);
  }
  OUTSIDE.forEach((o) => add(o.key, o.label, 'outside', o.col, String(o.row), o.mult, o.test));

  board.addEventListener('click', (e) => {
    const cell = e.target.closest('.cell');
    if (!cell || casinoBusy) return;
    const chip = parseInt($('chip-value').value, 10);
    const total = totalBets();
    if (total + chip > balance) {
      setMsg($('roulette-msg'), `Не хватает фишек: на балансе ${fmt(balance)}, уже поставлено ${fmt(total)}.`, 'lose');
      return;
    }
    bets.set(cell.dataset.key, (bets.get(cell.dataset.key) || 0) + chip);
    renderBets();
  });
  board.addEventListener('contextmenu', (e) => {
    const cell = e.target.closest('.cell');
    if (!cell || casinoBusy) return;
    e.preventDefault();
    bets.delete(cell.dataset.key);
    renderBets();
  });
})();

const totalBets = () => [...bets.values()].reduce((a, b) => a + b, 0);
function renderBets() {
  betDefs.forEach(({ el }, key) => {
    el.querySelector('.chip')?.remove();
    const v = bets.get(key);
    if (v) {
      const chip = document.createElement('span');
      chip.className = 'chip';
      chip.textContent = v >= 1000 ? Math.round(v / 100) / 10 + 'k' : v;
      el.append(chip);
    }
  });
  $('roulette-total').textContent = fmt(totalBets());
}
$('roulette-clear').addEventListener('click', () => {
  if (casinoBusy) return;
  bets.clear();
  renderBets();
  setMsg($('roulette-msg'), 'Ставки убраны. Клик — поставить, правый клик — убрать с поля.');
});

let wheelRot = 0;
$('roulette-spin').addEventListener('click', async () => {
  if (casinoBusy) return;
  const msg = $('roulette-msg');
  const total = totalBets();
  if (!total) { setMsg(msg, 'Сначала поставь фишки на поле.', 'lose'); return; }
  if (total > balance) { setMsg(msg, `Ставки (${fmt(total)}) больше баланса (${fmt(balance)}). Убери часть.`, 'lose'); return; }
  casinoBusy = true;
  $('roulette-spin').disabled = true;
  setBalance(balance - total);
  betDefs.forEach(({ el }) => el.classList.remove('hit'));
  setMsg(msg, 'Ставки сделаны, ставок больше нет…');

  const idx = randBelow(WHEEL.length);
  const n = WHEEL[idx];
  const jitter = (randBelow(1000) / 1000 - 0.5) * STEP * 0.7;
  const target = -idx * STEP + jitter;
  const delta = (((target - wheelRot) % 360) + 360) % 360;
  wheelRot += 360 * 6 + delta;
  $('wheel').style.transform = `rotate(${wheelRot}deg)`;
  await sleep(4700);

  let win = 0;
  bets.forEach((amount, key) => { const d = betDefs.get(key); if (d.test(n)) win += amount * d.mult; });
  setBalance(balance + win);
  betDefs.get('n' + n).el.classList.add('hit');
  const colorName = { green: 'зелёное', red: 'красное', black: 'чёрное' }[colorOf(n)];
  const head = `Выпало <b>${n}</b> (${colorName}). `;
  if (win > total) setMsg(msg, `${head}Выигрыш ${fmt(win)} (+${fmt(win - total)}) 🎉`, 'win');
  else if (win > 0) setMsg(msg, `${head}Вернулось ${fmt(win)} из ${fmt(total)}.`);
  else setMsg(msg, `${head}Ставки проиграли (−${fmt(total)}).`, 'lose');

  const chip = document.createElement('span');
  chip.textContent = n;
  chip.style.background = COLORS[colorOf(n)];
  const recent = $('roulette-recent');
  recent.prepend(chip);
  while (recent.children.length > 16) recent.lastChild.remove();

  $('roulette-spin').disabled = false;
  casinoBusy = false;
});
renderBets();

/* ================= Блэкджек ================= */
let shoe = [];
function draw() {
  if (shoe.length < 60) {
    shoe = [];
    for (let d = 0; d < 6; d++) shoe.push(...makeDeck(52));
    shuffle(shoe);
  }
  return shoe.pop();
}
function handValue(cards) {
  let total = 0, aces = 0;
  for (const c of cards) {
    if (c.rank === 'A') { total += 11; aces++; }
    else if (['J', 'Q', 'K'].includes(c.rank)) total += 10;
    else total += parseInt(c.rank, 10);
  }
  while (total > 21 && aces) { total -= 10; aces--; }
  return total;
}
const isBJ = (cards) => cards.length === 2 && handValue(cards) === 21;

const bj = { player: [], dealer: [], bet: 0, active: false, hideHole: false };
function renderBJ() {
  $('player-cards').replaceChildren(...bj.player.map((c) => cardEl(c)));
  $('dealer-cards').replaceChildren(...bj.dealer.map((c, i) => cardEl(c, bj.hideHole && i === 1)));
  $('player-score').textContent = bj.player.length ? handValue(bj.player) : '';
  $('dealer-score').textContent = !bj.dealer.length ? '' : bj.hideHole ? handValue([bj.dealer[0]]) + ' + ?' : handValue(bj.dealer);
}
function setBJButtons(playing) {
  $('bj-deal').disabled = playing;
  $('bj-hit').disabled = !playing;
  $('bj-stand').disabled = !playing;
  $('bj-double').disabled = !playing || bj.player.length !== 2 || balance < bj.bet;
}
$('bj-deal').addEventListener('click', () => {
  if (casinoBusy) return;
  const msg = $('bj-msg');
  const bet = readBet('bj-bet', msg);
  if (bet === null) return;
  setBalance(balance - bet);
  Object.assign(bj, { bet, player: [draw()], dealer: [draw()], active: true, hideHole: true });
  bj.player.push(draw());
  bj.dealer.push(draw());
  casinoBusy = true;
  renderBJ();
  setMsg(msg, 'Ещё или хватит?');
  if (isBJ(bj.player) || isBJ(bj.dealer)) { finishBJ(); return; }
  setBJButtons(true);
});
$('bj-hit').addEventListener('click', () => {
  if (!bj.active) return;
  bj.player.push(draw());
  renderBJ();
  setBJButtons(true);
  const v = handValue(bj.player);
  if (v > 21) finishBJ();
  else if (v === 21) dealerPlay();
});
$('bj-stand').addEventListener('click', () => { if (bj.active) dealerPlay(); });
$('bj-double').addEventListener('click', () => {
  if (!bj.active || bj.player.length !== 2 || balance < bj.bet) return;
  setBalance(balance - bj.bet);
  bj.bet *= 2;
  bj.player.push(draw());
  renderBJ();
  if (handValue(bj.player) > 21) finishBJ();
  else dealerPlay();
});
async function dealerPlay() {
  setBJButtons(false);
  $('bj-deal').disabled = true;
  bj.active = false;
  bj.hideHole = false;
  renderBJ();
  while (handValue(bj.dealer) < 17) {
    await sleep(550);
    bj.dealer.push(draw());
    renderBJ();
  }
  finishBJ();
}
function finishBJ() {
  bj.active = false;
  bj.hideHole = false;
  renderBJ();
  const pv = handValue(bj.player), dv = handValue(bj.dealer);
  const pBJ = isBJ(bj.player), dBJ = isBJ(bj.dealer);
  const msg = $('bj-msg');
  let pay = 0, text, cls;
  if (pv > 21) { text = `Перебор (${pv}). −${fmt(bj.bet)}`; cls = 'lose'; }
  else if (pBJ && dBJ) { pay = bj.bet; text = 'У обоих блэкджек — ничья.'; }
  else if (pBJ) { pay = Math.floor(bj.bet * 2.5); text = `Блэкджек! +${fmt(pay - bj.bet)} 🎉`; cls = 'win'; }
  else if (dBJ) { text = `У дилера блэкджек. −${fmt(bj.bet)}`; cls = 'lose'; }
  else if (dv > 21) { pay = bj.bet * 2; text = `У дилера перебор (${dv}). +${fmt(bj.bet)} 🎉`; cls = 'win'; }
  else if (pv > dv) { pay = bj.bet * 2; text = `${pv} против ${dv} — победа! +${fmt(bj.bet)} 🎉`; cls = 'win'; }
  else if (pv === dv) { pay = bj.bet; text = `${pv} на ${dv} — ничья, ставка возвращена.`; }
  else { text = `${pv} против ${dv} — дилер выиграл. −${fmt(bj.bet)}`; cls = 'lose'; }
  setBalance(balance + pay);
  setMsg(msg, text, cls);
  setBJButtons(false);
  casinoBusy = false;
}
