import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MIN_QTY,
  MAX_QTY,
  SHIFT_TARGET,
  money, loadModes, saveModes,
  buildCheckoutQuestion,
  createBakeryState,
  createOrder,
  createShift,
  finishShift,
  normalizeBakeryState,
  recordBakeAnswer,
  recordOrder,
  unlockDessert
} from '../src/views/bakery/logic.js';
import { DESSERTS, INITIAL_UNLOCKED, getDessert } from '../src/views/bakery/menu.js';
import { mulberry32 } from '../src/core/rng.js';
import { furnish } from '../src/views/bakery/studio.js';

test('甜品屋：初始状态与默认值', () => {
  const state = createBakeryState();
  assert.equal(state.coins, 0);
  assert.deepEqual(state.unlocked, INITIAL_UNLOCKED);
  assert.equal(state.unlocked.length, 3);
  assert.equal(DESSERTS.length, 6);
  assert.equal(state.bestRevenue, 0);
  assert.equal(state.stats.answered, 0);
});

test('甜品屋：订单数量、价格、英文表达与找零都正确', () => {
  const rng = mulberry32(2026);
  const seen = new Set();
  for (let i = 0; i < 200; i += 1) {
    const order = createOrder({ unlocked: state_unlocked(), rng });
    const dessert = getDessert(order.dessertId);
    assert.ok(dessert);
    assert.ok(order.qty >= MIN_QTY && order.qty <= MAX_QTY);
    assert.equal(order.unitPrice, dessert.price);
    assert.equal(order.total, order.unitPrice * order.qty);
    assert.ok(order.paid > order.total, '付款应大于总价');
    assert.equal(order.change, order.paid - order.total);
    assert.ok(order.change >= 0);
    assert.match(order.english, /, please!$/);
    assert.ok(/^(Two|Three|Four) /.test(order.english), order.english);
    assert.ok(order.english.includes(dessert.enPlural));
    assert.equal(order.zh, `${order.qty} 个${dessert.zh}`);
    seen.add(order.dessertId);
  }
  assert.equal(seen.size, 3, '只会从已解锁的 3 款甜品里出单');
});

function state_unlocked() {
  return INITIAL_UNLOCKED;
}

test('甜品屋：订单会使用解锁后的新甜品', () => {
  const rng = mulberry32(7);
  const unlocked = DESSERTS.map((dessert) => dessert.id);
  const seen = new Set();
  for (let i = 0; i < 120; i += 1) {
    seen.add(createOrder({ unlocked, rng }).dessertId);
  }
  assert.equal(seen.size, 6);
});

test('甜品屋：收银找零题 4 个选项互不相同，正确答案位置正确', () => {
  const rng = mulberry32(99);
  for (let i = 0; i < 150; i += 1) {
    const order = createOrder({ unlocked: state_unlocked(), rng });
    const question = buildCheckoutQuestion(order, rng);
    assert.equal(question.options.length, 4);
    assert.equal(new Set(question.options).size, 4);
    assert.ok(question.values.every((value) => Number.isInteger(value) && value >= 0));
    assert.equal(question.values[question.answer], order.change);
    assert.equal(question.options[question.answer], `￥${order.change}元`);
    assert.ok(question.stem.includes(`${order.qty} 个`));
    assert.ok(question.stem.includes(`每个 ￥${order.unitPrice}元`));
    assert.ok(question.stem.includes(`付了 ￥${order.paid}元`));
    assert.ok(question.explain.includes(`${order.qty} × ￥${order.unitPrice}元 = ￥${order.total}元`));
    assert.ok(question.explain.includes(`￥${order.paid}元 − ￥${order.total}元 = ￥${order.change}元`));
  }
});

test('甜品屋：解锁扣款，余额不足或重复解锁被拒绝', () => {
  const state = createBakeryState();
  assert.equal(unlockDessert(state, 'mango-tart').reason, 'no-coins');
  state.coins = 20;
  const res = unlockDessert(state, 'mango-tart');
  assert.equal(res.ok, true);
  assert.equal(res.dessert.zh, '芒果挞');
  assert.equal(state.coins, 8);
  assert.ok(state.unlocked.includes('mango-tart'));
  assert.equal(unlockDessert(state, 'mango-tart').reason, 'owned');
  assert.equal(unlockDessert(state, 'matcha-cookie').reason, 'no-coins');
  assert.equal(unlockDessert(state, 'nope').reason, 'unknown');
  state.coins = 8;
  assert.equal(unlockDessert(state, 'matcha-cookie').shortfall, 8);
});

test('甜品屋：答题结果不影响订单收入与一轮营业统计', () => {
  const state = createBakeryState();
  const rng = mulberry32(5);
  const order = createOrder({ unlocked: state.unlocked, rng });

  for (const correct of [true, false]) {
    const before = state.coins;
    recordBakeAnswer(state, correct);
    assert.equal(state.coins, before);
    recordOrder(state, order);
    assert.equal(state.coins, before + order.total);
  }
  assert.deepEqual(state.stats, { answered: 2, correct: 1 });
  assert.equal(state.sold[order.dessertId], 2);

  const shift = createShift();
  assert.equal(shift.target, SHIFT_TARGET);
  assert.equal(shift.served, 0);
  shift.served = 5;
  shift.revenue = 88;
  shift.correct = 4;
  shift.answered = 5;
  const finished = finishShift(state, shift);
  assert.equal(finished.isNewBest, true);
  assert.equal(state.bestRevenue, 88);
  assert.equal(state.shifts, 1);

  shift.revenue = 60;
  const finished2 = finishShift(state, shift);
  assert.equal(finished2.isNewBest, false);
  assert.equal(state.bestRevenue, 88);
  assert.equal(state.shifts, 2);
});

test('甜品屋：normalize 能修复损坏数据', () => {
  const fallback = normalizeBakeryState(null);
  assert.deepEqual(fallback.unlocked, INITIAL_UNLOCKED);
  assert.equal(fallback.coins, 0);

  const normalized = normalizeBakeryState({
    coins: -3,
    unlocked: ['mango-tart', 'ghost', 'mango-tart'],
    sold: { 'mango-tart': 2.8, ghost: 4, 'matcha-cookie': -1 },
    bestRevenue: 'abc',
    shifts: 3.9,
    stats: { answered: 5, correct: 9 }
  });
  assert.equal(normalized.coins, 0);
  assert.equal(normalized.bestRevenue, 0);
  assert.equal(normalized.shifts, 3);
  // 三款初始甜品始终保留；非法 id 被丢弃
  assert.ok(normalized.unlocked.includes('mango-tart'));
  assert.ok(INITIAL_UNLOCKED.every((id) => normalized.unlocked.includes(id)));
  assert.ok(!normalized.unlocked.includes('ghost'));
  assert.deepEqual(normalized.sold, { 'mango-tart': 2 });
  assert.equal(normalized.stats.answered, 5);
  assert.equal(normalized.stats.correct, 5);
});

test('高难度按分计算，支持百元找零和千元整单', () => {
  const rng = mulberry32(312);
  const unlocked = DESSERTS.map(d=>d.id);
  let exact = false, hundreds = false;
  for (let i=0; i<500; i++) {
    const order = createOrder({unlocked, hard:true, rng});
    assert.equal(order.unitPrice, order.dessert.hardPriceFen);
    assert.equal(order.total, order.unitPrice * order.qty);
    assert.ok(order.paid <= 100000 && order.change >= 0);
    assert.equal(order.paid % 10000, 0);
    assert.equal(order.total + order.change, order.paid);
    assert.equal(buildCheckoutQuestion(order,rng).correctText,money(order.change,true));
    if (order.total === 100000 && order.change === 0) exact = true;
    if (order.change >= 20000) hundreds = true;
  }
  assert.ok(exact && hundreds);
  assert.equal(money(12),'￥12元');
  assert.equal(money(1258,true),'￥12元5角8分');
  assert.equal(money(52,true),'￥0元5角2分');
  assert.equal(money(100000,true),'￥1000元');
  assert.equal(money(1200,true),'￥12元');
  assert.equal(money(1250,true),'￥12元5角');
  assert.equal(money(1208,true),'￥12元0角8分');
  assert.equal(money(0,true),'￥0元');
});

test('高难度收支保留角分，普通版旧档不受影响', () => {
  const modes = loadModes({coins:75,bestRevenue:32});
  modes.selected = 'advanced';
  const state = modes.advanced;
  const order = createOrder({hard:true,unlocked:['strawberry-cake'],rng:()=>0.99});
  assert.equal(order.change,52);
  recordOrder(state,order);
  assert.ok(unlockDessert(state,'mango-tart').ok);
  assert.ok(furnish(state,0,1));
  finishShift(state,{revenue:order.total});
  const saved = loadModes(JSON.parse(JSON.stringify(saveModes(modes))));
  assert.equal(saved.selected,'advanced');
  assert.equal(saved.advanced.coins,94748);
  assert.equal(saved.advanced.bestRevenue,99948);
  assert.equal(saved.normal.coins,75);
  assert.equal(saved.normal.bestRevenue,32);
  assert.deepEqual(saved.normal.unlocked,INITIAL_UNLOCKED);
});
