import { el } from '../../core/dom.js';
import { egg, stage, need, advance, care } from './model.js';
import { paint } from './art.js';

import { openSave } from './save.js';
const stats = [['food','饱腹'],['joy','快乐'],['energy','体力'],['clean','清洁'],['bond','亲密']];
const forms = ['向日芽','蜜桃芽','星冠芽'];

export function mountPet(root, ctx) {
  let disposed = false, game;
  root.replaceChildren(el('p',{},'正在读取芽芽岛存档…'));
  openSave().then(store => {
    if (!disposed) game = startGame(root, ctx, store);
  }).catch(error => {
    if (!disposed) root.replaceChildren(el('p',{},error.message),el('a',{href:'#/'},'返回首页'));
  });
  return {destroy(){ disposed = true; game?.destroy(); }};
}

function startGame(root, ctx, store) {
  let p = store.state;
  const canvas = el('canvas',{width:192,height:100});
  const info = el('div',{class:'bud-info'});
  const meters = el('div',{class:'bud-meters'});
  const line = el('div',{'aria-live':'polite',class:'bud-line'});
  const menu = el('div',{class:'bud-menu'});
  const note = el('small');
  const scene = el('button',{class:'bud-scene',onclick:()=> {
    if (!mode) act(p.hatched?'pet':'hatch');
  }},canvas);
  root.replaceChildren(el('main',{class:'bud-page'},
    el('section',{class:'bud'},
      el('header',{},el('a',{href:'#/'},'◀ 首页'),el('h1',{},'芽芽岛'),info),
      scene, meters,line,menu,note)));
  let mode = '', message = '', until = 0, happy = 0;
  let sequence = [], step = 0, reveal = 0;
  const input = el('input',{maxLength:8,'aria-label':'宠物名字',placeholder:'给小伙伴起名'});
  const offline = advance(p, Date.now());

  function save() {
    store.save(p,note);
  }
  function button(label,fn) {
    return el('button',{type:'button',onclick:()=>{
      tick();
      ctx.audio.play('pop');
      fn();
    }},label);
  }
  function say(text, duration=3000) {
    message = text;
    until = Date.now()+duration;
    line.textContent = text;
  }
  function act(action) {
    tick();
    const result = care(p,action);
    if (['pet','win','train','hatch'].includes(action) && !p.sleeping && !p.sick) happy = Date.now()+900;
    if (action === 'hatch') p.last = Date.now();
    show();
    say(result);
  }
  function status() {
    info.textContent = '● '+p.coins+' 金';
    scene.setAttribute('aria-label',p.hatched?'摸摸头':'孵化');
    scene.disabled = !!mode;
    meters.replaceChildren(...stats.map(([field,label])=>el('div',{},
      label+' '+p[field],el('span',{},el('i',{style:{width:p[field]+'%'}})))));
    if (!mode && Date.now() >= until) line.textContent = promptText();
  }
  function promptText() {
    return p.hatched ? p.name+' · '+stage(p)+' ｜ '+need(p) : need(p);
  }
  function tick() {
    if (document.hidden) return;
    if (advance(p,Date.now())) {
      status();
      save();
    }
  }
  function start(kind) {
    if (p.sleeping || p.sick || p.energy < 10 || p.food < 5) return say(need(p));
    sequence = Array.from({length:kind==='train'?4:8},()=>Math.floor(Math.random()*3));
    step = 0;
    reveal = kind==='train'?Date.now()+2400:0;
    show(kind);
  }
  function choose(i) {
    if (Date.now()<reveal) return;
    if (sequence[step]!==i) {
      show();
      return say('差一点！再试一次吧。');
    }
    if (++step===sequence.length) return act(mode);
    show(mode);
  }
  function show(next='') {
    mode = next;
    menu.dataset.mode = mode;
    until = 0;
    status();
    save();
    menu.replaceChildren();
    const add = (...items)=>menu.append(...items);
    const go = (label,page)=>button(label,()=>show(page));
    const doIt = (label,id)=>button(label,()=>act(id));
    const desc = text=>el('div',{class:'bud-desc'},text);
    const back = go('返回','');
    const arrows = ['←','↑','→'];
    if (!p.hatched) {
      line.textContent = '第 '+p.generation+' 代 · 轻点种子蛋孵化';
      add(doIt('孵化种子蛋','hatch'));
    } else if (!mode) {
      add(go('喂食','food'),doIt('打扫洗澡','wash'),go('玩耍','play'),doIt('药箱','heal'),
        doIt(p.sleeping?'开灯叫醒':'关灯睡觉','sleep'),doIt('摸摸头','pet'),go('小卖部','store'),go('成长册','book'));
    } else if (mode==='food') {
      line.textContent = '饭团填肚子，甜点让心情变好。';
      add(doIt('饭团 +35','meal'),doIt('甜点 +10','sweet'),back);
    } else if (mode==='play') {
      line.textContent = '每次成功消耗 10 体力和 5 饱腹，奖励 5 金。';
      add(button('跟着跳',()=>start('win')),button('记忆训练',()=>start('train')),back);
    } else if (mode==='win'||mode==='train') {
      line.textContent = mode==='win'?'照着按  '+arrows[sequence[step]]+'    '+(step+1)+'/8':
        reveal?'记住顺序  '+sequence.map(i=>arrows[i]).join('  '):'按记忆输入第 '+(step+1)+' 个方向';
      add(...arrows.map((a,i)=>button(a,()=>choose(i))),back);
    } else if (mode==='store') {
      line.textContent = '买过的饰品可随时换上或摘下。';
      for (const [hat,price] of [['蝴蝶结',10],['小皇冠',25]]) {
        const owned = p.owned.includes(hat);
        add(button(hat+(owned?p.hat===hat?' · 摘下':' · 戴上':' '+price+'金'),()=>{
          if (!owned) {
            if (p.coins<price) return say('金币不够，玩小游戏赚金币吧！');
            p.coins-=price;
            p.owned.push(hat);
          }
          p.hat = p.hat===hat?'':hat;
          show('store');
        }));
      }
      add(back);
    } else if (mode==='book') {
      line.textContent = p.name+' · 第 '+p.generation+' 代 · '+stage(p)+' · '+Math.floor(p.age/60)+' 时 '+p.age%60+' 分';
      input.value = p.name;
      add(desc('30 分钟长成小苗，3 小时结花苞，8 小时定型。训练满 3 次优先成为星冠芽，否则跟跳满 3 次成为蜜桃芽，其余成为向日芽。'),
        desc('训练 '+p.training+' 次 · 跟跳 '+p.games+' 次 ｜ '+forms.map(f=>(p.album.includes(f)?'★':'☆')+f).join(' ')),
        input,button('改名',()=>{p.name=input.value.trim()||p.name;show('book');}),back);
      if (p.form) add(go('下一代','confirm'));
    } else if (mode==='confirm') {
      line.textContent = '送成年伙伴去远航？保留图鉴、金币和饰品，无法撤销。';
      add(button('确认远航',()=>{
        p = {...egg(),generation:p.generation+1,album:p.album,coins:p.coins,owned:p.owned};
        show();
      }),back);
    }
  }
  show();
  if (offline) say('欢迎回来！离线成长了 '+offline+' 分钟。');
  function frame() {
    tick();
    const now = Date.now();
    if (reveal && now>=reveal && mode==='train') {
      reveal = 0;
      show(mode);
    }
    if (!mode && message && now>=until) {
      message = '';
      line.textContent = promptText();
    }
    paint(canvas,p,now,now<happy);
  }
  frame();
  const timer = setInterval(frame,120);
  document.addEventListener('visibilitychange',tick);
  window.addEventListener('online',save);
  return {destroy(){
    clearInterval(timer);
    document.removeEventListener('visibilitychange',tick);
    window.removeEventListener('online',save);
  }};
}
