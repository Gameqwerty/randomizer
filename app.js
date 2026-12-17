'use strict';

/* ================= Случайность ================= */
// Равномерное целое в [0, n) без перекоса по модулю.
const rbuf = new Uint32Array(2);
function randBelow(n) {
  if (!Number.isSafeInteger(n) || n <= 0) throw new Error('bad range');
  if (n === 1) return 0;
  if (n <= 2 ** 32) {
    const limit = Math.floor(2 ** 32 / n) * n;
    for (;;) { crypto.getRandomValues(rbuf); if (rbuf[0] < limit) return rbuf[0] % n; }
  }
  const limit = Math.floor(2 ** 53 / n) * n;
  for (;;) {
    crypto.getRandomValues(rbuf);
    const r = (rbuf[0] & 0x1fffff) * 2 ** 32 + rbuf[1];
    if (r < limit) return r % n;
  }
}
const randInt = (min, max) => min + randBelow(max - min + 1);
function shuffle(a) {
  for (let i = a.length - 1; i > 0; i--) { const j = randBelow(i + 1); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/* ================= Утилиты ================= */
const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const nf = new Intl.NumberFormat('ru-RU', { useGrouping: 'min2' });
const fmt = (n) => nf.format(n);
const signed = (n) => (n > 0 ? '+' : n < 0 ? '−' : '') + fmt(Math.abs(n));
const pct = (x) => (x * 100).toLocaleString('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' %';
function plural(n, one, few, many) {
  const a = Math.abs(n) % 100, b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b === 1) return one;
  if (b >= 2 && b <= 4) return few;
  return many;
}
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* приватный режим */ } },
};

/* ================= Логотип: каждая буква случайным шрифтом ================= */
const LOGO_FONTS = ['Bungee Shade', 'Creepster', 'Kablammo', 'Monoton', 'Nabla', 'Rubik Glitch', 'Rubik Puddles', 'Rubik Wet Paint'];
const LOGO_INKS = ['var(--ink)', 'var(--red)', 'var(--felt)'];
function shuffleLogo() {
  const logo = $('logo');
  if (!logo) return;
  let prev = -1;
  logo.querySelectorAll('.logo-num, .logo-word').forEach((part) => {
    part.dataset.text ??= part.textContent;
    part.replaceChildren(...[...part.dataset.text].map((ch) => {
      let i;
      do { i = randBelow(LOGO_FONTS.length); } while (i === prev); // соседние буквы — разными шрифтами
      prev = i;
      const s = document.createElement('span');
      s.textContent = ch;
      s.style.fontFamily = `"${LOGO_FONTS[i]}", var(--ui)`;
      s.style.color = LOGO_INKS[randBelow(LOGO_INKS.length)];
      return s;
    }));
  });
}
shuffleLogo();
$('logo')?.parentElement.addEventListener('mouseenter', shuffleLogo);

/* ================= Журнал ================= */
const PAGE = document.body.dataset.page;
const JOURNAL_SHORT = 10;
let journalAll = false;
const KIND_NAMES = { dice: 'кубики', number: 'число', coin: 'монетка', cards: 'карта', casino: 'казино' };
let journal = store.get('rnd_journal', []);
if (!Array.isArray(journal)) journal = [];
const JOURNAL_MAX = 500;

function timeOf(ts) {
  const d = new Date(ts), now = new Date();
  const t = d.toLocaleTimeString('ru-RU');
  return d.toDateString() === now.toDateString() ? t : d.toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' }) + ' ' + t.slice(0, 5);
}
function rowHtml(e, fresh) {
  const res = esc(e.res).replace(/[♥♦]/g, '<span class="red">$&</span>');
  const delta = e.delta === undefined ? '' : `<span class="${e.delta > 0 ? 'plus' : e.delta < 0 ? 'minus' : ''}">${signed(e.delta)}</span>`;
  return `<tr${fresh ? ' class="fresh"' : ''}>` +
    `<td class="t" title="${esc(new Date(e.ts).toLocaleString('ru-RU'))}">${timeOf(e.ts)}</td>` +
    `<td class="k">${esc(e.what)}</td>` +
    `<td class="r">${res}</td>` +
    `<td class="num">${delta}</td>` +
    `<td class="num">${e.bal === undefined ? '' : fmt(e.bal)}</td></tr>`;
}
function renderJournal(freshTs) {
  const f = $('journal-filter').value;
  const rows = journal.filter((e) => !f || e.kind === f);
  const shown = journalAll ? rows : rows.slice(0, JOURNAL_SHORT);
  $('journal-body').innerHTML = shown.map((e) => rowHtml(e, e.ts === freshTs)).join('');
  const ledger = document.querySelector('.ledger');
  ledger.hidden = rows.length === 0;
  ledger.classList.toggle('no-chips', !shown.some((e) => e.delta !== undefined));
  $('journal-empty').hidden = rows.length > 0;
  $('journal-empty').textContent = !journal.length
    ? 'Пока пусто. Первый результат появится здесь строкой со временем.'
    : `Записей «${KIND_NAMES[f]}» пока нет. Остальные видны, если выбрать «все записи».`;
  const more = $('journal-more');
  more.hidden = rows.length <= JOURNAL_SHORT;
  more.textContent = journalAll ? 'Показать только последние 10' : `Показать все ${rows.length}`;
}
$('journal-more').addEventListener('click', () => { journalAll = !journalAll; renderJournal(); });
if (PAGE && $('journal-filter').querySelector(`option[value="${PAGE}"]`)) $('journal-filter').value = PAGE;
function log(kind, what, res, delta, bal) {
  const e = { ts: Date.now(), kind, what, res };
  if (delta !== undefined) { e.delta = delta; e.bal = bal; }
  journal.unshift(e);
  if (journal.length > JOURNAL_MAX) journal.length = JOURNAL_MAX;
  store.set('rnd_journal', journal);
  $('journal-note').textContent = '';
  renderJournal(e.ts);
}
$('journal-filter').addEventListener('change', () => renderJournal());
$('journal-copy').addEventListener('click', async () => {
  const f = $('journal-filter').value;
  const rows = journal.filter((e) => !f || e.kind === f);
  if (!rows.length) { $('journal-note').textContent = 'Копировать нечего: журнал пуст.'; return; }
  const text = rows.map((e) => [new Date(e.ts).toLocaleString('ru-RU'), e.what, e.res,
    e.delta === undefined ? '' : signed(e.delta), e.bal === undefined ? '' : e.bal].join('\t')).join('\n');
  try {
    await navigator.clipboard.writeText(text);
    $('journal-note').textContent = `Скопировано ${rows.length} ${plural(rows.length, 'строка', 'строки', 'строк')}, можно вставить в чат или таблицу.`;
  } catch {
    $('journal-note').textContent = 'Браузер не дал доступ к буферу обмена.';
  }
});
$('journal-clear').addEventListener('click', () => {
  if (!journal.length) return;
  if (!confirm(`Удалить из журнала ${journal.length} ${plural(journal.length, 'запись', 'записи', 'записей')}? Вернуть их не получится.`)) return;
  journal = [];
  store.set('rnd_journal', journal);
  $('journal-note').textContent = 'Журнал очищен. Фишки и остаток в казино не изменились.';
  renderJournal();
});
renderJournal();

/* ================= Кубики ================= */
if (PAGE === 'dice') {
const PIPS = { 1: [4], 2: [2, 6], 3: [2, 4, 6], 4: [0, 2, 6, 8], 5: [0, 2, 4, 6, 8], 6: [0, 2, 3, 5, 6, 8] };
function diceParams() {
  const count = Math.min(20, Math.max(1, parseInt($('dice-count').value, 10) || 1));
  const sides = parseInt($('dice-sides').value, 10);
  const mod = parseInt($('dice-mod').value, 10) || 0;
  return { count, sides, mod, code: `${count}d${sides}${mod > 0 ? '+' + mod : mod < 0 ? '−' + -mod : ''}` };
}
function dieEl(v, sides) {
  const d = document.createElement('span');
  d.className = 'die';
  d.setAttribute('aria-label', String(v));
  if (sides === 6) {
    d.classList.add('pips');
    for (let i = 0; i < 9; i++) {
      const c = document.createElement('span');
      if (PIPS[v].includes(i)) c.className = 'pip';
      d.append(c);
    }
  } else d.textContent = v;
  return d;
}
const updateDiceBtn = () => { $('dice-btn').textContent = 'Бросить ' + diceParams().code; };
['dice-count', 'dice-sides', 'dice-mod'].forEach((id) => $(id).addEventListener('input', updateDiceBtn));
$('dice-form').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const { count, sides, mod, code } = diceParams();
  $('dice-count').value = count;
  const vals = Array.from({ length: count }, () => randInt(1, sides));
  const total = vals.reduce((a, b) => a + b, 0) + mod;
  $('dice-out').hidden = false;
  $('dice-faces').replaceChildren(...vals.map((v) => dieEl(v, sides)));
  const parts = vals.join(' + ') + (mod ? (mod > 0 ? ' + ' + mod : ' − ' + -mod) : '');
  $('dice-sum').innerHTML = count === 1 && !mod ? `Выпало <b>${total}</b>` : `Сумма <b>${total}</b> = ${parts}`;
  log('dice', code, count === 1 && !mod ? String(total) : `${parts} = ${total}`);
});
updateDiceBtn();
}

/* ================= Число ================= */
if (PAGE === 'number') {
// Пасхалка: при 1–67 и одном числе шесть щелчков по «без повторов» за 10 секунд
// (начиная с пустого квадратика) включают особый список. Следующий щелчок или перезагрузка — выключают.
const SECRET_LIST = [56, 58, 63, 59, 60, 62, 52, 22, 24, 16, 57, 38, 46, 41, 7];
let secret = false;
let toggles = [];
const secretRange = () => Number($('num-min').value) === 1 && Number($('num-max').value) === 67 && Number($('num-count').value) === 1;
$('num-unique').addEventListener('change', (e) => {
  if (secret) {
    secret = false;
    toggles = [];
    e.target.classList.remove('secret');
    return;
  }
  const now = Date.now();
  toggles.push(now);
  toggles = toggles.filter((t) => now - t <= 10000).slice(-6);
  // После шести переключений с пустого квадратика он снова пустой.
  if (toggles.length === 6 && !e.target.checked && secretRange()) {
    secret = true;
    toggles = [];
    e.target.classList.add('secret');
  }
});
function numLabel() {
  let a = Number($('num-min').value), b = Number($('num-max').value);
  const n = parseInt($('num-count').value, 10) || 1;
  if (a > b) [a, b] = [b, a];
  return n === 1 ? `Выбрать число от ${a} до ${b}` : `Выбрать ${n} ${plural(n, 'число', 'числа', 'чисел')} от ${a} до ${b}`;
}
['num-min', 'num-max', 'num-count'].forEach((id) => $(id).addEventListener('input', () => { $('num-btn').textContent = numLabel(); }));
$('num-form').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const err = $('num-error');
  const fail = (msg, id) => { err.textContent = msg; if (id) $(id).setAttribute('aria-invalid', 'true'); };
  err.textContent = '';
  ['num-min', 'num-max', 'num-count'].forEach((id) => $(id).removeAttribute('aria-invalid'));
  let min = Number($('num-min').value), max = Number($('num-max').value);
  const count = Number($('num-count').value);
  const unique = $('num-unique').checked;
  if ($('num-min').value === '' || !Number.isSafeInteger(min)) return fail('В поле «От» нужно целое число.', 'num-min');
  if ($('num-max').value === '' || !Number.isSafeInteger(max)) return fail('В поле «До» нужно целое число.', 'num-max');
  if (min > max) [min, max] = [max, min];
  const range = max - min + 1;
  if (!Number.isSafeInteger(range)) return fail('Промежуток слишком большой: разница должна быть меньше 9 квадриллионов.', 'num-max');
  if (!Number.isInteger(count) || count < 1 || count > 1000) return fail('Чисел можно выбрать от 1 до 1000 за раз.', 'num-count');
  if (unique && count > range) return fail(`Без повторов от ${min} до ${max} есть только ${fmt(range)} ${plural(range, 'число', 'числа', 'чисел')}.`, 'num-count');

  let res;
  if (unique) {
    // Частичная тасовка Фишера–Йетса на разреженном массиве: работает для любого промежутка.
    const sw = new Map();
    res = [];
    for (let i = 0; i < count; i++) {
      const j = i + randBelow(range - i);
      const vj = sw.has(j) ? sw.get(j) : j;
      sw.set(j, sw.has(i) ? sw.get(i) : i);
      res.push(vj + min);
    }
  } else if (secret && min === 1 && max === 67 && count === 1) {
    res = [SECRET_LIST[randBelow(SECRET_LIST.length)]];
  } else res = Array.from({ length: count }, () => randInt(min, max));
  if ($('num-sort').checked) res.sort((a, b) => a - b);

  const out = $('num-out');
  out.classList.toggle('many', res.length > 1);
  out.textContent = res.join(', ');
  log('number', `${min}–${max}${count > 1 ? ` × ${count}` : ''}${unique && count > 1 ? ', без повторов' : ''}`, res.join(', '));
});
}

/* ================= Монетка ================= */
if (PAGE === 'coin') {
const coin = store.get('rnd_coin', { heads: 0, tails: 0, streak: 0, last: null });
function renderCoin() {
  const n = coin.heads + coin.tails;
  if (!n) { $('coin-stats').textContent = ''; return; }
  const last = coin.last ? plural(coin.streak, 'решка', 'решки', 'решек') : plural(coin.streak, 'орёл', 'орла', 'орлов');
  $('coin-stats').textContent =
    `${n} ${plural(n, 'бросок', 'броска', 'бросков')}: орёл ${coin.heads} (${pct(coin.heads / n)}), решка ${coin.tails} (${pct(coin.tails / n)}). ` +
    (coin.streak > 1 ? `Сейчас ${coin.streak} ${last} подряд.` : '') +
    ' ';
  const reset = document.createElement('button');
  reset.type = 'button';
  reset.className = 'link';
  reset.textContent = 'Обнулить счёт';
  reset.addEventListener('click', () => { Object.assign(coin, { heads: 0, tails: 0, streak: 0, last: null }); store.set('rnd_coin', coin); renderCoin(); });
  $('coin-stats').append(reset);
}
$('coin-btn').addEventListener('click', () => {
  const tails = randBelow(2) === 1;
  coin[tails ? 'tails' : 'heads']++;
  coin.streak = coin.last === tails ? coin.streak + 1 : 1;
  coin.last = tails;
  store.set('rnd_coin', coin);
  $('coin-res').hidden = false;
  $('coin-word').textContent = tails ? 'решка' : 'орёл';
  renderCoin();
  log('coin', 'монетка', (tails ? 'решка' : 'орёл') + (coin.streak > 1 ? `, ${coin.streak}-й раз подряд` : ''));
});
renderCoin();
}

/* ================= Карты ================= */
const SUITS = ['♠', '♥', '♦', '♣'];
const RANKS = ['2', '3', '4', '5', '6', '7', '8', '9', '10', 'В', 'Д', 'К', 'Т'];
const SUIT_NAMES = { '♠': 'пик', '♥': 'червей', '♦': 'бубен', '♣': 'треф' };
const RANK_NAMES = { 'В': 'валет', 'Д': 'дама', 'К': 'король', 'Т': 'туз' };
function makeDeck(type) {
  const ranks = type === 36 ? RANKS.slice(4) : RANKS;
  const d = [];
  for (const s of SUITS) for (const r of ranks) d.push({ rank: r, suit: s });
  if (type === 54) d.push({ joker: true, red: true }, { joker: true, red: false });
  return d;
}
const short = (c) => (c.joker ? (c.red ? 'красный джокер' : 'чёрный джокер') : c.rank + c.suit);
const fullName = (c) => (c.joker ? short(c) : `${RANK_NAMES[c.rank] || c.rank} ${SUIT_NAMES[c.suit]}`);
function cardEl(c, faceDown = false) {
  const el = document.createElement('span');
  el.className = 'card';
  if (faceDown) { el.classList.add('back'); el.setAttribute('aria-label', 'карта рубашкой вверх'); return el; }
  el.setAttribute('aria-label', fullName(c));
  el.title = fullName(c);
  if (c.joker) {
    el.classList.add('joker');
    if (c.red) el.classList.add('red');
    el.innerHTML = '<span class="ix">Дж</span><span class="pip-big">джокер</span>';
  } else {
    if (c.suit === '♥' || c.suit === '♦') el.classList.add('red');
    el.innerHTML = `<span class="ix">${c.rank}<br>${c.suit}</span><span class="pip-big">${c.suit}</span>`;
  }
  return el;
}
if (PAGE === 'cards') {
let deck = [];
let deckSize = 52;
function deckInfo() {
  $('deck-info').textContent = deck.length ? `В колоде ${deck.length} из ${deckSize}.` : `Колода кончилась: все ${deckSize} карт вытянуты. Собери её заново.`;
  $('draw-btn').disabled = !deck.length;
}
function resetDeck(logIt) {
  deckSize = parseInt($('deck-type').value, 10);
  deck = shuffle(makeDeck(deckSize));
  $('drawn').replaceChildren();
  deckInfo();
  if (logIt) log('cards', `колода ${deckSize}`, 'собрана и перемешана');
}
const updateDrawBtn = () => {
  const n = Math.max(1, parseInt($('draw-count').value, 10) || 1);
  $('draw-btn').textContent = `Вытянуть ${n} ${plural(n, 'карту', 'карты', 'карт')}`;
};
$('draw-count').addEventListener('input', updateDrawBtn);
$('deck-type').addEventListener('change', () => resetDeck(true));
$('deck-reset').addEventListener('click', () => resetDeck(true));
$('card-form').addEventListener('submit', (ev) => {
  ev.preventDefault();
  if (!deck.length) return;
  const want = Math.max(1, parseInt($('draw-count').value, 10) || 1);
  const drawn = deck.splice(0, Math.min(want, deck.length));
  $('drawn').replaceChildren(...drawn.map((c) => cardEl(c)));
  deckInfo();
  if (drawn.length < want) $('deck-info').textContent = `Хватило только на ${drawn.length}. ` + $('deck-info').textContent;
  log('cards', `колода ${deckSize}`, drawn.map(short).join(', '));
});
updateDrawBtn();
resetDeck(false);
}

/* ================= Казино: фишки и итоги ================= */
if (PAGE === 'casino') {
const START = 1000;
let balance = store.get('rnd_balance', START);
if (!Number.isFinite(balance) || balance < 0) balance = START;
let balHist = store.get('rnd_balhist', [balance]);
const GAMES = { roulette: 'Рулетка', slots: 'Слоты', blackjack: 'Блэкджек' };
const emptyStats = () => ({ roulette: { n: 0, staked: 0, paid: 0 }, slots: { n: 0, staked: 0, paid: 0 }, blackjack: { n: 0, staked: 0, paid: 0 } });
let stats = store.get('rnd_casino', emptyStats());

function setBalance(v) {
  balance = Math.max(0, Math.floor(v));
  store.set('rnd_balance', balance);
  $('balance').textContent = fmt(balance);
}
function drawSpark() {
  const svg = $('spark');
  const pts = balHist.slice(-60);
  if (pts.length < 2) { svg.innerHTML = ''; return; }
  const W = 120, H = 24, lo = Math.min(...pts, START), hi = Math.max(...pts, START);
  const y = (v) => (hi === lo ? H / 2 : H - 2 - ((v - lo) / (hi - lo)) * (H - 4));
  const x = (i) => (i / (pts.length - 1)) * W;
  svg.innerHTML = `<line x1="0" x2="${W}" y1="${y(START)}" y2="${y(START)}"></line>` +
    `<polyline points="${pts.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}"></polyline>`;
}
function settle(game, staked, paid, res) {
  // Ставка уже списана; здесь зачисляем выигрыш и пишем строку.
  setBalance(balance + paid);
  const s = stats[game];
  s.n++; s.staked += staked; s.paid += paid;
  store.set('rnd_casino', stats);
  balHist.push(balance);
  if (balHist.length > 200) balHist = balHist.slice(-200);
  store.set('rnd_balhist', balHist);
  drawSpark();
  renderStats();
  log('casino', GAMES[game].toLowerCase(), res, paid - staked, balance);
}
function canStake(amount, outEl) {
  if (!(amount >= 1)) { outEl.textContent = 'Ставка — хотя бы 1 фишка.'; return false; }
  if (amount > balance) {
    outEl.innerHTML = balance
      ? `Столько нет: у тебя ${fmt(balance)} ${plural(balance, 'фишка', 'фишки', 'фишек')}.`
      : 'Фишки кончились. Можно начать заново с 1000, кнопка выше.';
    return false;
  }
  return true;
}
let busy = false;

/* ================= Слоты ================= */
const SLOT = [
  { s: '♣', w: 30, pay: 5 },
  { s: '♦', w: 25, pay: 8 },
  { s: '♥', w: 20, pay: 10 },
  { s: '♠', w: 12, pay: 20 },
  { s: 'BAR', w: 7, pay: 40 },
  { s: '★', w: 4, pay: 80 },
  { s: '7', w: 2, pay: 500 },
];
const PAIR = 1.2;
const SLOT_W = SLOT.reduce((a, x) => a + x.w, 0);
const SLOT_RTP = SLOT.reduce((a, x) => { const p = x.w / SLOT_W; return a + p ** 3 * x.pay + 3 * p * p * (1 - p) * PAIR; }, 0);
const RULES_RTP = { roulette: 36 / 37, slots: SLOT_RTP, blackjack: null };
const isRedSym = (s) => s === '♦' || s === '♥' || s === '7';
function setReel(el, sym) {
  el.textContent = sym;
  el.classList.toggle('red', isRedSym(sym));
  el.classList.toggle('small', sym.length > 1);
}
$('paytable').innerHTML = [...SLOT].reverse().map((x) =>
  `<tr><td${isRedSym(x.s) ? ' class="minus"' : ''}>${x.s} ${x.s} ${x.s}</td><td>${x.pay}</td></tr>`).join('') +
  `<tr><td>любые два</td><td>${String(PAIR).replace('.', ',')}</td></tr>`;
function pickSym() {
  let r = randBelow(SLOT_W);
  for (const x of SLOT) { if (r < x.w) return x; r -= x.w; }
  return SLOT[0];
}
$('slots-bet').addEventListener('input', () => { $('slots-btn').textContent = `Крутить за ${parseInt($('slots-bet').value, 10) || 0}`; });
$('slots-form').addEventListener('submit', async (ev) => {
  ev.preventDefault();
  if (busy) return;
  const out = $('slots-out');
  const bet = parseInt($('slots-bet').value, 10);
  if (!canStake(bet, out)) return;
  busy = true;
  $('slots-btn').disabled = true;
  setBalance(balance - bet);
  const res = [pickSym(), pickSym(), pickSym()];
  const reels = [...$('reels').children];
  if (!reduceMotion.matches) {
    reels.forEach((r) => setReel(r, ''));
    for (let i = 0; i < 3; i++) { await sleep(120); setReel(reels[i], res[i].s); }
  } else reels.forEach((r, i) => setReel(r, res[i].s));
  const [a, b, c] = res;
  let win = 0;
  if (a === b && b === c) win = bet * a.pay;
  else if (a === b || b === c || a === c) win = Math.floor(bet * PAIR);
  const line = res.map((x) => x.s).join(' ');
  if (a === b && b === c) out.innerHTML = `Три ${a.s}: выплата <b class="plus">${fmt(win)}</b>`;
  else if (win) out.innerHTML = `Пара: выплата <b>${fmt(win)}</b>, чистыми ${signed(win - bet)}`;
  else out.innerHTML = `Ничего не совпало: <b class="minus">${signed(-bet)}</b>`;
  settle('slots', bet, win, `${line}, ставка ${fmt(bet)}`);
  $('slots-btn').disabled = false;
  busy = false;
});

/* ================= Рулетка (европейская, одно зеро) ================= */
const WHEEL = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
const REDS = new Set([1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]);
const colorOf = (n) => (n === 0 ? 'zero' : REDS.has(n) ? 'red' : 'black');
const COLOR_WORD = { zero: 'зеро', red: 'красное', black: 'чёрное' };
const STEP = 360 / WHEEL.length;

function drawWheel() {
  const cv = $('wheel'), ctx = cv.getContext('2d');
  const css = getComputedStyle(document.documentElement);
  const C = { zero: css.getPropertyValue('--felt').trim(), red: css.getPropertyValue('--red').trim(), black: css.getPropertyValue('--ink').trim() };
  const W = cv.width, c = W / 2, R = c;
  ctx.clearRect(0, 0, W, W);
  WHEEL.forEach((n, k) => {
    const mid = ((-90 + k * STEP) * Math.PI) / 180, half = ((STEP / 2) * Math.PI) / 180;
    ctx.beginPath(); ctx.moveTo(c, c); ctx.arc(c, c, R, mid - half, mid + half); ctx.closePath();
    ctx.fillStyle = C[colorOf(n)]; ctx.fill();
    ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.save(); ctx.translate(c, c); ctx.rotate(mid + Math.PI / 2);
    ctx.fillStyle = '#FFFFFF'; ctx.font = '22px "PT Mono", monospace'; ctx.textAlign = 'center';
    ctx.fillText(String(n), 0, -R + 30);
    ctx.restore();
  });
  ctx.beginPath(); ctx.arc(c, c, R * 0.58, 0, Math.PI * 2);
  ctx.fillStyle = css.getPropertyValue('--desk').trim(); ctx.fill();
  ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 2; ctx.stroke();
}
drawWheel();
// Шрифт мог загрузиться позже: перерисуем цифры.
document.fonts?.ready.then(drawWheel);

const OUTSIDE = [
  { key: 'd1', label: '1–12', name: '1–12', c: '2 / 6', r: '4', mc: '4', mr: '2 / 6', mult: 3, test: (n) => n >= 1 && n <= 12 },
  { key: 'd2', label: '13–24', name: '13–24', c: '6 / 10', r: '4', mc: '4', mr: '6 / 10', mult: 3, test: (n) => n >= 13 && n <= 24 },
  { key: 'd3', label: '25–36', name: '25–36', c: '10 / 14', r: '4', mc: '4', mr: '10 / 14', mult: 3, test: (n) => n >= 25 },
  { key: 'low', label: '1–18', name: '1–18', c: '2 / 4', r: '5', mc: '5', mr: '2 / 4', mult: 2, test: (n) => n >= 1 && n <= 18 },
  { key: 'even', label: 'Чёт', name: 'чёт', c: '4 / 6', r: '5', mc: '5', mr: '4 / 6', mult: 2, test: (n) => n !== 0 && n % 2 === 0 },
  { key: 'red', label: 'Красное', name: 'красное', c: '6 / 8', r: '5', mc: '5', mr: '6 / 8', mult: 2, test: (n) => colorOf(n) === 'red', cls: 'red' },
  { key: 'black', label: 'Чёрное', name: 'чёрное', c: '8 / 10', r: '5', mc: '5', mr: '8 / 10', mult: 2, test: (n) => colorOf(n) === 'black', cls: 'black' },
  { key: 'odd', label: 'Нечёт', name: 'нечёт', c: '10 / 12', r: '5', mc: '5', mr: '10 / 12', mult: 2, test: (n) => n % 2 === 1 },
  { key: 'high', label: '19–36', name: '19–36', c: '12 / 14', r: '5', mc: '5', mr: '12 / 14', mult: 2, test: (n) => n >= 19 },
];
const betDefs = new Map();
const bets = new Map();
(function buildBoard() {
  const board = $('board');
  const add = (d) => {
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'cell ' + (d.cls || '');
    el.textContent = d.label;
    el.style.setProperty('--c', d.c); el.style.setProperty('--r', d.r);
    el.style.setProperty('--mc', d.mc); el.style.setProperty('--mr', d.mr);
    el.dataset.key = d.key;
    el.setAttribute('aria-label', `Ставка на ${d.name}`);
    board.append(el);
    betDefs.set(d.key, { ...d, el });
  };
  add({ key: 'n0', label: '0', name: '0', c: '1', r: '1 / 4', mc: '1 / 4', mr: '1', mult: 36, test: (n) => n === 0 });
  for (let n = 1; n <= 36; n++) {
    add({ key: 'n' + n, label: String(n), name: String(n), cls: colorOf(n),
      c: String(Math.ceil(n / 3) + 1), r: String(3 - ((n - 1) % 3)),
      mc: String(((n - 1) % 3) + 1), mr: String(Math.ceil(n / 3) + 1),
      mult: 36, test: (x) => x === n });
  }
  OUTSIDE.forEach((o) => add({ ...o, cls: 'outside ' + (o.cls || '') }));

  let pressTimer = null, longPressed = false;
  const remove = (key) => { bets.delete(key); renderBets(); };
  board.addEventListener('click', (e) => {
    const cell = e.target.closest('.cell');
    if (!cell || busy) return;
    if (longPressed) { longPressed = false; return; }
    const chip = parseInt($('chip').value, 10);
    if (totalBets() + chip > balance) {
      $('roulette-out').textContent = `Не хватает фишек: у тебя ${fmt(balance)}, на поле уже ${fmt(totalBets())}.`;
      return;
    }
    bets.set(cell.dataset.key, (bets.get(cell.dataset.key) || 0) + chip);
    renderBets();
  });
  board.addEventListener('contextmenu', (e) => {
    const cell = e.target.closest('.cell');
    if (!cell || busy) return;
    e.preventDefault();
    remove(cell.dataset.key);
  });
  board.addEventListener('pointerdown', (e) => {
    const cell = e.target.closest('.cell');
    if (!cell || e.pointerType === 'mouse') return;
    pressTimer = setTimeout(() => { longPressed = true; remove(cell.dataset.key); }, 550);
  });
  ['pointerup', 'pointerleave', 'pointercancel'].forEach((t) => board.addEventListener(t, () => clearTimeout(pressTimer)));
})();
const totalBets = () => [...bets.values()].reduce((a, b) => a + b, 0);
function renderBets() {
  betDefs.forEach((d, key) => {
    d.el.querySelector('.stake')?.remove();
    const v = bets.get(key);
    if (v) {
      const s = document.createElement('span');
      s.className = 'stake';
      s.textContent = v >= 1000 ? Math.floor(v / 100) / 10 + 'к' : v;
      d.el.append(s);
    }
  });
  const t = totalBets();
  $('spin-btn').textContent = t ? `Поставить ${fmt(t)} и крутить` : 'Сначала поставь фишки';
  $('spin-btn').disabled = !t || busy;
  $('bets-clear').disabled = !t || busy;
}
$('bets-clear').addEventListener('click', () => { if (!busy) { bets.clear(); renderBets(); } });

let wheelRot = 0;
$('spin-btn').addEventListener('click', async () => {
  if (busy) return;
  const out = $('roulette-out');
  const total = totalBets();
  if (!total || !canStake(total, out)) return;
  busy = true;
  renderBets();
  setBalance(balance - total);
  betDefs.forEach((d) => d.el.classList.remove('hit'));
  out.textContent = 'Ставок больше нет.';

  const idx = randBelow(WHEEL.length), n = WHEEL[idx];
  const jitter = (randBelow(1000) / 1000 - 0.5) * STEP * 0.7;
  const target = -idx * STEP + jitter;
  wheelRot += 360 * 5 + ((((target - wheelRot) % 360) + 360) % 360);
  $('wheel').style.transform = `rotate(${wheelRot}deg)`;
  if (!reduceMotion.matches) await sleep(4100);

  let paid = 0;
  bets.forEach((amt, key) => { const d = betDefs.get(key); if (d.test(n)) paid += amt * d.mult; });
  betDefs.get('n' + n).el.classList.add('hit');
  const head = `<b>${n}</b> ${COLOR_WORD[colorOf(n)]}. `;
  if (paid > total) out.innerHTML = `${head}Выплата ${fmt(paid)}, чистыми <span class="plus">${signed(paid - total)}</span>.`;
  else if (paid > 0) out.innerHTML = `${head}Вернулось ${fmt(paid)} из ${fmt(total)}.`;
  else out.innerHTML = `${head}Все ставки проиграли: <span class="minus">${signed(-total)}</span>.`;
  const list = [...bets].map(([k, v]) => `${betDefs.get(k).name}: ${v}`).join(', ');
  settle('roulette', total, paid, `${n} ${COLOR_WORD[colorOf(n)]}; ставки ${list}`);
  busy = false;
  renderBets();
});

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
  let t = 0, aces = 0;
  for (const c of cards) {
    if (c.rank === 'Т') { t += 11; aces++; }
    else if (c.rank === 'В' || c.rank === 'Д' || c.rank === 'К') t += 10;
    else t += parseInt(c.rank, 10);
  }
  while (t > 21 && aces) { t -= 10; aces--; }
  return t;
}
const isBJ = (h) => h.length === 2 && handValue(h) === 21;
const bj = { player: [], dealer: [], bet: 0, staked: 0, active: false, hide: false };
function renderBJ() {
  $('player-hand').replaceChildren(...bj.player.map((c) => cardEl(c)));
  $('dealer-hand').replaceChildren(...bj.dealer.map((c, i) => cardEl(c, bj.hide && i === 1)));
  $('player-score').textContent = bj.player.length ? handValue(bj.player) : '';
  $('dealer-score').textContent = !bj.dealer.length ? '' : bj.hide ? handValue([bj.dealer[0]]) + ' и одна закрыта' : handValue(bj.dealer);
}
function bjButtons(playing) {
  $('bj-deal').disabled = playing;
  $('bj-bet').disabled = playing;
  $('bj-hit').disabled = !playing;
  $('bj-stand').disabled = !playing;
  $('bj-double').disabled = !playing || bj.player.length !== 2 || balance < bj.bet;
}
$('bj-bet').addEventListener('input', () => { $('bj-deal').textContent = `Раздать за ${parseInt($('bj-bet').value, 10) || 0}`; });
$('bj-form').addEventListener('submit', (ev) => {
  ev.preventDefault();
  if (busy) return;
  const out = $('bj-out');
  const bet = parseInt($('bj-bet').value, 10);
  if (!canStake(bet, out)) return;
  setBalance(balance - bet);
  Object.assign(bj, { bet, staked: bet, player: [draw()], dealer: [draw()], active: true, hide: true });
  bj.player.push(draw()); bj.dealer.push(draw());
  busy = true;
  renderBJ();
  out.textContent = 'Ещё карту или хватит?';
  if (isBJ(bj.player) || isBJ(bj.dealer)) { finishBJ(); return; }
  bjButtons(true);
});
$('bj-hit').addEventListener('click', () => {
  if (!bj.active) return;
  bj.player.push(draw());
  renderBJ();
  bjButtons(true);
  const v = handValue(bj.player);
  if (v > 21) finishBJ(); else if (v === 21) dealerPlay();
});
$('bj-stand').addEventListener('click', () => { if (bj.active) dealerPlay(); });
$('bj-double').addEventListener('click', () => {
  if (!bj.active || bj.player.length !== 2 || balance < bj.bet) return;
  setBalance(balance - bj.bet);
  bj.staked += bj.bet;
  bj.bet *= 2;
  bj.player.push(draw());
  renderBJ();
  if (handValue(bj.player) > 21) finishBJ(); else dealerPlay();
});
async function dealerPlay() {
  bj.active = false;
  bjButtons(false);
  $('bj-deal').disabled = true;
  bj.hide = false;
  renderBJ();
  while (handValue(bj.dealer) < 17) {
    if (!reduceMotion.matches) await sleep(450);
    bj.dealer.push(draw());
    renderBJ();
  }
  finishBJ();
}
function finishBJ() {
  bj.active = false;
  bj.hide = false;
  renderBJ();
  const pv = handValue(bj.player), dv = handValue(bj.dealer);
  const pB = isBJ(bj.player), dB = isBJ(bj.dealer);
  let paid = 0, text;
  if (pv > 21) text = `Перебор, ${pv}.`;
  else if (pB && dB) { paid = bj.bet; text = 'Блэкджек у обоих, ставка вернулась.'; }
  else if (pB) { paid = Math.floor(bj.bet * 2.5); text = 'Блэкджек, выплата 3 к 2.'; }
  else if (dB) text = 'У дилера блэкджек.';
  else if (dv > 21) { paid = bj.bet * 2; text = `У дилера перебор, ${dv}.`; }
  else if (pv > dv) { paid = bj.bet * 2; text = `${pv} против ${dv}, твоя рука старше.`; }
  else if (pv === dv) { paid = bj.bet; text = `${pv} на ${dv}, ничья, ставка вернулась.`; }
  else text = `${pv} против ${dv}, у дилера старше.`;
  const net = paid - bj.staked;
  $('bj-out').innerHTML = `${text} <b class="${net > 0 ? 'plus' : net < 0 ? 'minus' : ''}">${signed(net)}</b>`;
  settle('blackjack', bj.staked, paid, `${pv} против ${dv}${pB ? ', блэкджек' : ''}; ставка ${fmt(bj.staked)}`);
  bjButtons(false);
  busy = false;
}

/* ================= Переключатель игр, итоги, сброс ================= */
document.querySelectorAll('.seg-btn').forEach((b) => b.addEventListener('click', () => {
  if (busy) return;
  document.querySelectorAll('.seg-btn').forEach((x) => x.setAttribute('aria-selected', String(x === b)));
  Object.keys(GAMES).forEach((g) => { $('game-' + g).hidden = g !== b.dataset.game; });
}));
function renderStats() {
  $('casino-sum').innerHTML = Object.entries(GAMES).map(([g, name]) => {
    const s = stats[g];
    const real = s.staked ? pct(s.paid / s.staked) : '—';
    const rule = RULES_RTP[g] === null ? 'от игры' : pct(RULES_RTP[g]);
    return `<tr><td>${name}</td><td>${fmt(s.n)}</td><td>${fmt(s.staked)}</td><td>${fmt(s.paid)}</td><td>${real}</td><td>${rule}</td></tr>`;
  }).join('');
}
$('bank-reset').addEventListener('click', () => {
  if (busy) return;
  setBalance(START);
  stats = emptyStats();
  store.set('rnd_casino', stats);
  balHist = [START];
  store.set('rnd_balhist', balHist);
  drawSpark();
  renderStats();
  log('casino', 'касса', 'начато заново', 0, START);
});
setBalance(balance);
drawSpark();
renderStats();
renderBets();
}
