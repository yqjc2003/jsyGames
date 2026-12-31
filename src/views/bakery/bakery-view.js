import { el } from '../../core/dom.js';
import { createQuizCard } from '../../core/quiz-card.js';
import { createQuestionDeck, loadQuestionBank, reportQuestionResult } from '../../core/question-pool.js';
import { loadGameState, saveGameState } from '../../core/game-state.js';
import { DESSERTS, getDessert } from './menu.js';
import { createOrder, createShift, finishShift, money, loadModes, saveModes, recordBakeAnswer, recordOrder, unlockDessert } from './logic.js';
import { friends, charms, spells, styles, costs, costInUnits, ranks, sales, level, furnish, collect } from './studio.js';

const box = (cls,...kids) => el('div',{class:cls},...kids);
const row = (...kids) => box('row',...kids);
const btn = (label,onclick,cls='') => el('button',{type:'button',class:cls,onclick},label);
const action = (label,fn) => btn(label,fn,'primary');
const sprite = (i,type='food') => el('span',{class:'sprite '+type,style:{
  backgroundPosition: (i%3)*50+'% '+Math.floor(i/3)*100+'%'
}});
const title = text => el('h2',{},text);
const heart = n => '♥'.repeat(n)+'♡'.repeat(5-n);
const picture = work => {
  const cake = sprite(DESSERTS.indexOf(getDessert(work.id)));
  for (const d of work.dots) cake.append(el('span',{style:{
    left:d.x+'%',top:d.y+'%',fontSize:d.size+'cqw',transform:'translate(-50%,-50%) rotate('+d.angle+'deg)'
  }},d.icon));
  return cake;
};

export function mountBakery(root,ctx) {
  const shop = box('sugar'), bar = box('bar'), stage = box('stage'), toast = box('notice');
  const modal = el('dialog',{'aria-label':'甜品屋手册'});
  toast.setAttribute('role','status');
  shop.append(bar,stage,modal,toast);
  root.replaceChildren(shop);
  const quiz = createQuizCard({audio:ctx.audio});
  let modes, state, deck, order, guest, work, timer, destroyed, shift = createShift();
  const save = () => saveGameState('bakery',saveModes(modes));
  const fmt = value => money(value,state.hard);
  const price = yuan => fmt(costInUnits(state,yuan));
  function switchMode(key) {
    modes.selected = key;
    state = modes[key];
    save();
    lobby();
  }
  function tell(message) {
    clearTimeout(timer);
    toast.textContent = message;
    (modal.open ? modal : shop).append(toast);
    timer = setTimeout(()=>toast.textContent='',3000);
  }
  function header() {
    shop.classList.toggle('advanced',!!state.hard);
    shop.dataset.cloth = state.decor[0];
    shop.dataset.sky = state.decor[1] || (state.shifts % 2 ? 'day' : 'night');
    bar.dataset.lamp = state.decor[2] ? styles[2][state.decor[2]].split(' ')[0] : '';
    bar.replaceChildren(el('a',{href:'#/','aria-label':'返回首页'},'←'),
      box('brand','魔法甜品屋',el('small',{},(state.hard?'高难度版 · ':'普通版 · ')+'Lv.'+level(state)+' · '+ranks[level(state)-1])),
      box('balance',fmt(state.coins)),
      btn('装修',()=>book(0)),btn('图鉴',()=>book(1)),btn('好友',()=>book(2)),btn('作品',()=>book(3)),
      btn(ctx.settings.sound?'🔊':'🔇',()=>{ctx.updateSettings({sound:!ctx.settings.sound});header()}));
  }
  function book(tab) {
    const tabs = ['店铺装修','甜品图鉴','好友手册','作品集'];
    const page = box('pages');
    modal.replaceChildren(row(tabs.map((s,i)=>btn(s,()=>book(i),tab===i?'primary':'')),btn('关闭',()=>modal.close())),page);
    if (!modal.open) modal.showModal();
    if (tab===0) {
      page.append(title(fmt(state.coins)+'  ·  '+ranks[level(state)-1]),
        box('',level(state)<6?'再完成 '+(5-sales(state)%5)+' 单升级':'已达到最高等级'));
      styles.forEach((group,i)=>page.append(title(['柜台桌布','窗外光景','店铺挂饰'][i]),
        row(group.map((s,j)=>btn(s+' · '+(state.decor[i]===j?'使用中':state.owned[i][j]?'换上':
          level(state)<j?'Lv.'+j:price(costs[j])),()=>{
          if (!furnish(state,i,j)) return tell(level(state)<j?'升到 Lv.'+j+' 即可购买':'余额不足');
          save();header();book(tab);
        },state.decor[i]===j?'primary':'')))));
    } else if (tab===1) {
      page.append(title('魔法配方 '+state.recipes.flat().filter(Boolean).length+'/36'),
        '营业时为甜品加上不同魔法装饰，交付后点亮配方。',
        box('grid',DESSERTS.map((d,i)=>box('tile',sprite(i),d.zh,box('',d.en),
          state.unlocked.includes(d.id)?box('',state.recipes[i].map((ok,j)=>ok?charms[j]:'◇').join(' ')):
          action('解锁 '+price(d.unlockCost),()=>{
            const result = unlockDessert(state,d.id);
            if (!result.ok) return tell(result.message);
            save();header();book(tab);
          })))));
    } else if (tab===2) {
      page.append(title('送上喜欢的装饰，多得一颗心'),
        box('grid',friends.map((name,i)=>box('tile',sprite(i,'friend'),name+' · 喜欢 '+charms[i],box('hearts',heart(state.hearts[i]))))));
    } else {
      page.append(title('我的甜品橱窗 · '+state.gallery.length+'/30'),state.gallery.length?'':'在自由创作或营业中保存你的第一份甜品吧。',
        box('grid',state.gallery.map((w,i)=>box('tile',picture(w),w.name,btn('移除',()=>{
          if (confirm('要从作品集移除「'+w.name+'」吗？')) {state.gallery.splice(i,1);save();book(tab)}
        })))));
    }
  }
  function display(...kids) {
    header();
    stage.replaceChildren(...kids);
  }
  function scene(message,...controls) {
    return box('scene',box('guest',sprite(guest,'friend'),box('tag',friends[guest]+'  '+heart(state.hearts[guest]))),
      box('bubble',title(message),row(...controls)));
  }
  function shelf(free=false) {
    return box('shelf',DESSERTS.map((d,i)=>state.unlocked.includes(d.id)?
      btn([sprite(i),d.zh,box('price',fmt(state.hard?d.hardPriceFen:d.price))],()=>{
        if (!free && order.dessertId!==d.id) return tell('这是 '+d.en+'，再看看订单吧');
        work = {id:d.id,dots:[],name:d.zh};
        if (free) decorate(true);
        else mix();
      }):null));
  }
  function lobby() {
    guest = sales(state)%friends.length;
    display(scene(state.hard?'挑战千元找零！':'今天想做什么甜品？',
      box('mode-picker', [['normal','普通版'],['advanced','高难度版']].map(([key,label])=>
        el('button',{'aria-pressed':String(modes.selected===key),onclick:()=>switchMode(key)},label)),
        el('small',{},state.hard?'元、角、分 · 最高 ￥1000元 · 独立存档':'整元找零 · 独立存档')),

      action('开始营业',start),btn('自由创作',choose)),
      box('counter',row('每轮 5 位客人 · 最高营业额 '+fmt(state.bestRevenue),btn('查看食谱',()=>book(1))),
        row(DESSERTS.map((d,i)=>state.unlocked.includes(d.id)?sprite(i):null))));
  }
  function choose() {
    display(scene('挑一款甜品，随心装饰吧！',btn('返回店铺',lobby)),box('counter',shelf(true)));
  }
  function start() {
    shift = createShift();
    next();
  }
  function speak() {
    const synth = window.speechSynthesis;
    const voice = synth?.getVoices().find(v=>v.localService && /^en/i.test(v.lang));
    if (!voice) return tell('设备暂无可用的离线英语语音');
    synth.cancel();
    const line = new SpeechSynthesisUtterance(order.english);
    line.voice = voice;
    line.rate = .82;
    synth.speak(line);
  }
  function next() {
    guest = sales(state)%friends.length;
    order = createOrder({hard:state.hard,unlocked:state.unlocked});
    display(scene(order.english,btn('🔊 听订单',speak),btn('翻译',()=>tell(order.zh))),
      box('counter',row('第 '+(shift.served+1)+'/5 位 · 选出客人要的甜品',btn('结束营业',summary)),shelf()));
  }
  function mix() {
    const flavor = ['🍓 草莓','🍫 巧克力','🌼 香草','🥭 芒果','🍵 抹茶','🫐 蓝莓'][DESSERTS.indexOf(order.dessert)];
    const ingredients = row();
    const bowl = box('bowl');
    const caption = box('','把三种食材加入碗里，再沿着碗边画圈搅拌');
    let turns = 0, previous;
    const spoon = el('span',{},'🥄');
    function stir(delta) {
      if (ingredients.childElementCount || turns>=Math.PI*4) return;
      turns+=delta;
      spoon.style.transform='rotate('+turns+'rad)';
      caption.textContent='搅拌进度 '+Math.min(100,Math.floor(turns*25/Math.PI))+'%';
      if (turns>=Math.PI*4) {
        bowl.replaceChildren('✨');
        caption.textContent='搅拌完成！';
        tap.replaceWith(action('倒入模具',portion));
      }
    }
    bowl.onpointerdown = e=>{previous=undefined;bowl.setPointerCapture(e.pointerId)};
    bowl.onpointermove = e=>{
      if (!bowl.hasPointerCapture(e.pointerId)) return;
      const r=bowl.getBoundingClientRect();
      const x=e.clientX-r.left-r.width/2, y=e.clientY-r.top-r.height/2;
      if (Math.hypot(x,y)<22) return;
      const a=Math.atan2(y,x);
      if (previous!==undefined) stir(Math.acos(Math.cos(a-previous)));
      previous=a;
    };
    const tap = btn('点按搅拌',()=>stir(Math.PI/2));
    tap.disabled = true;
    for (const item of ['🥚 鸡蛋','🥛 牛奶',flavor]) {
      const add = btn(item,()=>{
        add.remove();
        bowl.append(item.split(' ')[0]);
        if (!ingredients.childElementCount) {
          tap.disabled = false;
          bowl.append(spoon);
          caption.textContent='沿碗边画两圈，或点按搅拌';
        }
      });
      ingredients.append(add);
    }
    display(box('panel',title('调制'+order.dessert.zh),caption,bowl,ingredients,tap));
  }
  function portion() {
    let count = 0;
    const tray = box('tray');
    const pour = action('添加一份',()=>{
      tray.append(sprite(DESSERTS.indexOf(order.dessert)));
      count++;
      if (count===4) pour.disabled=true;
    });
    display(box('panel',title(order.english),'按订单数量分装，每个模具装一份。',tray,row(pour,btn('重来',portion),
      action('送入魔法烤炉',()=>count===order.qty?bake():tell(count<order.qty?'还差一点，再加一份吧':'装多了，重新分装吧')))));
  }
  function bake() {
    const question = deck?.next();
    if (!question) {tell('暂无可用题目，直接出炉');return decorate(false)}
    quiz.open({question,kicker:'魔法烤炉',lead:'完成这道题，甜品就能出炉啦！',dismissible:false,
      continueLabel:'装饰甜品',onDone:({correct})=>{
        if (destroyed) return;
        reportQuestionResult(question,correct);
        recordBakeAnswer(state,correct);
        shift.answered++;
        if (correct) shift.correct++;
        save();decorate(false);
      }});
  }
  function decorate(free) {
    let icon = charms[0], size = 17, angle = 0, drag;
    const board = btn('',null,'board');
    board.setAttribute('aria-label','点击甜品放置装饰');
    const paint = ()=>board.replaceChildren(picture(work));
    function point(e) {
      const r = board.getBoundingClientRect();
      const clamp = n=>Math.max(10,Math.min(90,n));
      return {x:clamp(100*(e.clientX-r.left)/r.width),y:clamp(100*(e.clientY-r.top)/r.height)};
    }
    board.onpointerdown = e=>{
      const p = point(e);
      drag = work.dots.findLast(d=>Math.hypot(d.x-p.x,d.y-p.y)<d.size/2);
      if (!drag) {
        if (work.dots.length>=24) return tell('最多放 24 个装饰');
        drag = {icon,size,angle,...p};
        work.dots.push(drag);
      }
      board.setPointerCapture(e.pointerId);
      paint();
    };
    board.onpointermove = e=>{if (drag) {Object.assign(drag,point(e));paint()}};
    board.onlostpointercapture = ()=>drag=null;
    board.onclick = e=>{
      if (!e.detail && work.dots.length<24) {work.dots.push({icon,size,angle,x:50,y:50});paint()}
    };
    const palette = row();
    const tools = ()=>palette.replaceChildren(...charms.map((c,i)=>btn(c+spells[i],()=>{icon=c;tools()},icon===c?'primary':'')));
    tools();paint();
    const name = el('input',{maxlength:20,value:work.name,'aria-label':'作品名称'});
    const store = btn('收藏作品',()=>{
      if (state.gallery.length>=30) return tell('作品集满啦，请先移除一件作品');
      work.name = name.value.trim() || getDessert(work.id).zh;
      state.gallery.unshift(structuredClone(work));
      save();tell('已放进作品橱窗');
    });
    function resize(delta,turn=0) {
      const last = work.dots.at(-1);
      size = Math.max(10,Math.min(30,size+delta));
      angle = (angle+turn)%360;
      if (last) Object.assign(last,{size,angle});
      paint();
    }
    display(box('panel',title(free?'自由创作':friends[guest]+'喜欢 '+charms[guest]+' · '+spells[guest]),
      '选好装饰后，点在甜品上，按住可拖动。',box('editor',board,box('tools',palette,
        row(btn('缩小',()=>resize(-3)),btn('放大',()=>resize(3)),btn('旋转',()=>resize(0,30)),btn('撤销',()=>{work.dots.pop();paint()})),
        row(name,store),free?row(btn('重新选款',choose),action('回店铺',lobby)):action('包装收银',checkout)))));
  }
  function checkout() {
    const bills = [];
    let amount = 0;
    const cash = title('已找 '+fmt(0));
    cash.setAttribute('aria-live','polite');
    const stacks = box('change-stacks');
    const selected = box('change-selection','已选找零 · 点击对应面额撤回一张或一枚',stacks);
    const undo = btn('撤回上一次',()=>{bills.pop();update()});
    const reset = btn('清空',()=>{bills.length=0;update()});
    const hint = box('');
    const update = () => {
      amount = bills.reduce((sum,n)=>sum+n,0);
      cash.textContent = '已找 '+fmt(amount);
      hint.textContent = '';
      undo.disabled = reset.disabled = !bills.length;
      const counts = new Map();
      for (const value of bills) counts.set(value,(counts.get(value) ?? 0)+1);
      stacks.replaceChildren(...Array.from(counts,([value,count])=>{
        const isCoin = state.hard && value < 100;
        const yuan = state.hard ? value/100 : value;
        const label = isCoin ? coinLabel(value) : money(yuan);
        const remove = () => {
          bills.splice(bills.lastIndexOf(value),1);
          update();
          stacks.querySelector('[data-amount="'+value+'"]')?.focus({preventScroll:true});
        };
        const item = isCoin ? coin(value,remove) : note(yuan,remove);
        item.dataset.amount = value;
        item.setAttribute('aria-label',label+'，共'+count+(isCoin?'枚，撤回一枚':'张，撤回一张'));
        item.append(el('span',{class:'change-count'},'×'+count));
        return item;
      }));
    };
    const denominations = [1,5,10,20,50,100];
    function add(value) {
      bills.push(value);
      update();
    }
    function coinLabel(n) {
      return n>=10?n/10+'角':n+'分';
    }
    function coin(n,click) {
      return btn(coinLabel(n),click,n>=10?'coin jiao':'coin');
    }
    function note(n,click) {
      const face = [box('note-value',money(n)),sprite(denominations.indexOf(n),'friend')];
      const bill = click ? btn(face,click,'note') : box('note',face);
      bill.dataset.value = n;
      return bill;
    }
    update();
    display(box('panel register',title('魔法收银台'),row(picture(work),box('',order.zh+' × 单价 '+fmt(order.unitPrice),
      cash),state.hard ? box('payment',fmt(order.paid),note(100),'顾客付款 · '+order.paid/10000+' 张') :
        box('payment','顾客付款',note(order.paid))),
      state.hard?'点选纸钞和硬币 · 1 元 = 10 角，1 角 = 10 分':'点击纸钞找零，可重复选择',
      box('drawer',denominations.filter(n=>state.hard || n<100).map(n=>note(n,()=>add(costInUnits(state,n))))),
      state.hard && box('coin-tray',[50,10,5,2,1].map(n=>coin(n,()=>add(n)))),
      selected,hint,
      row(undo,reset,action('确认找零',()=>{
        if (amount!==order.change) {
          hint.textContent='总价是 '+order.qty+' × '+fmt(order.unitPrice)+' = '+fmt(order.total)+'，'+(amount>order.change?'找多了':'还不够')+'，再试一次吧';
          return;
        }
        const {found} = collect(state,work,guest);
        recordOrder(state,order);
        shift.served++;
        shift.revenue+=order.total;
        if (shift.served===shift.target) finishShift(state,shift);
        save();ctx.audio.play('finish');
        display(scene('谢谢！找零 '+fmt(amount)+' 正好！', '本单收入 '+fmt(order.total)),
          box('counter',row(picture(work),box('',found.length?'发现配方 · '+found.join('、'):'订单完成',title('今日 '+shift.served+'/5'),
            shift.served===shift.target?action('营业小结',summary):action('下一位顾客',next)))));
      }))));
  }
  function summary() {
    display(box('panel',title('营业小结'),title('营业额 '+fmt(shift.revenue)),
      box('','招待 '+shift.served+' 位 · 答对 '+shift.correct+'/'+shift.answered),
      row(btn('回店铺',lobby),action('再开一轮',start))));
  }
  stage.append(box('panel','正在准备甜品…'));
  window.speechSynthesis?.getVoices();
  Promise.all([loadGameState('bakery',loadModes),loadQuestionBank().catch(()=>null)]).then(([saved,bank])=>{
    if (destroyed) return;
    modes = saved;
    state = modes[modes.selected];
    if (bank) deck = createQuestionDeck(bank,{grade:ctx.settings.grade,editions:ctx.settings.editions});
    lobby();
  });
  return {destroy(){destroyed=true;clearTimeout(timer);quiz.destroy();window.speechSynthesis?.cancel()}};
}
