export function egg(now = Date.now()) {
  return {
    name: '芽芽', last: now, age: 0, hatched: false, generation: 1,
    food: 55, joy: 60, energy: 80, clean: 90, bond: 0, coins: 10,
    sleeping: false, sick: false, mess: false, meals: 0, games: 0,
    training: 0, form: '', album: [], owned: [], hat: ''
  };
}

export function stage(p) {
  if (!p.hatched) return '种子蛋';
  return p.form || (p.age < 30 ? '幼芽' : p.age < 180 ? '小苗' : '花苞');
}

function change(p, key, amount) {
  p[key] = Math.min(100, Math.max(0, p[key] + amount));
}

export function advance(p, now) {
  const minutes = Math.floor((now - p.last) / 60000);
  if (minutes <= 0) return 0;
  p.last += minutes * 60000;
  if (!p.hatched) return 0;
  const elapsed = Math.min(minutes, 480);
  for (let i = 0; i < elapsed; i++) {
    p.age++;
    if (p.age % 5 === 0) change(p, 'food', -1);
    if (p.age % 8 === 0 && !p.sleeping) change(p, 'joy', -1);
    if (p.age % (p.mess ? 2 : 10) === 0) change(p, 'clean', -1);
    if (p.sleeping) {
      change(p, 'energy', 2);
      if (p.energy === 100) p.sleeping = false;
    } else if (p.age % 6 === 0) change(p, 'energy', -1);
    if (p.age % 120 === 0) p.mess = true;
    if (!p.clean || !p.food) p.sick = true;
    if (!p.form && p.age >= 480) {
      p.form = p.training >= 3 ? '星冠芽' : p.games >= 3 ? '蜜桃芽' : '向日芽';
      if (!p.album.includes(p.form)) p.album.push(p.form);
    }
  }
  return elapsed;
}

export function need(p) {
  if (!p.hatched) return '轻点种子蛋，迎接你的第一位岛民！';
  if (p.sleeping) return '呼噜噜… 睡饱了我会自己醒来。';
  if (p.sick) return '我生病了，请打开药箱。';
  if (p.food < 30) return '肚子咕咕叫，想吃饭团！';
  if (p.mess) return '地上有便便，帮我打扫一下吧！';
  if (p.clean < 40) return '我想洗个泡泡澡。';
  if (p.energy < 25) return '困了，帮我关灯吧。';
  if (p.joy < 40) return '陪我玩一会儿好吗？';
  return '今天也想和你一起探险！';
}

export function care(p, action) {
  if (action === 'hatch' && !p.hatched) {
    p.hatched = true;
    return '破壳啦！点点我可以摸摸头。';
  }
  if (!p.hatched) return need(p);
  if (action === 'sleep') {
    p.sleeping = !p.sleeping;
    return p.sleeping ? need(p) : '睡醒啦！';
  }
  if (p.sleeping) return need(p);
  switch (action) {
    case 'meal':
      if (p.food >= 95) return '吃饱啦，留到下次吧！';
      change(p, 'food', 35);
      if (++p.meals % 2 === 0) p.mess = true;
      return '饭团真香！';
    case 'sweet':
      if (p.food >= 100) return '吃不下啦！';
      change(p, 'food', 10);
      change(p, 'joy', 18);
      change(p, 'clean', -10);
      return '甜甜的，嘴巴都黏住了！';
    case 'wash':
      p.clean = 100;
      p.mess = false;
      return '小岛和我都干干净净了！';
    case 'heal':
      if (!p.sick) return '身体很健康，不用吃药。';
      p.sick = false;
      p.food = Math.max(15, p.food);
      p.clean = Math.max(15, p.clean);
      return '好多了！记得检查饱腹和清洁哦。';
    case 'pet':
      change(p, 'bond', 2);
      change(p, 'joy', 4);
      return '好喜欢你摸摸我的头！';
    case 'win':
    case 'train':
      if (p.sick || p.energy < 10 || p.food < 5) return need(p);
      change(p, 'energy', -10);
      change(p, 'food', -5);
      change(p, 'joy', 25);
      change(p, 'bond', 8);
      p.coins += 5;
      if (action === 'train') p.training++;
      else p.games++;
      return '成功啦！获得 5 枚金币，亲密度 +8';
  }
}
