import { fetchJson } from '../core/storage.js';
import { colors, names, code, colorIndex, makeGrid, nearest, flower, sprinkle, validGrid, beadCount } from './bead-grid.js';
import { takeOutfit } from './outfit-transfer.js';

const url = '/api/game-state/beads';
let pending = Promise.resolve();
const cell = 32;

function bead(color,finish='classic') {
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = cell;
  const ctx = sprite.getContext('2d');
  const circle = (x,y,r,fill) => {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(x,y,r,0,2*Math.PI);
    ctx.fill();
  };
  circle(16,17,15,'#44243544');
  circle(16,15,14.7,color);
  const light = ctx.createLinearGradient(10,0,21,30);
  light.addColorStop(0,'#ffffffad');
  light.addColorStop(.42,'#ffffff00');
  light.addColorStop(1,'#28103155');
  circle(16,15,14.7,light);
  circle(16,16,5.8,'#ffffff77');
  circle(16,15,5.3,'#36213988');
  circle(16,16.5,4,'#fff9ef');
  if (finish==='pearl') {
    const shine = ctx.createRadialGradient(10,7,1,10,7,10);
    shine.addColorStop(0,'#fff');
    shine.addColorStop(1,'#fff0');
    circle(11,8,8,shine);
    circle(22,23,3,'#ffffff99');
  } else if (finish==='sparkle') {
    ctx.fillStyle = '#fff';
    for (const [x,y] of [[10,7],[24,15],[9,22]]) {
      ctx.fillRect(x-3,y-1,6,2);
      ctx.fillRect(x-1,y-3,2,6);
    }
  }
  return sprite;
}
const sprites = new Map();
function sprite(id,finish='classic') {
  const key = id+finish;
  if (!sprites.has(key)) sprites.set(key,bead(colors[id],finish));
  return sprites.get(key);
}

// 在缩略图上找透明边界，再从原图采样，白色衣服和高光仍然保留。
function subjectBounds(image) {
  const canvas = document.createElement('canvas');
  const scale = Math.min(1,1024/Math.max(image.width,image.height));
  const w = canvas.width = Math.max(1,Math.round(image.width*scale));
  const h = canvas.height = Math.max(1,Math.round(image.height*scale));
  const ctx = canvas.getContext('2d');
  ctx.drawImage(image,0,0,w,h);
  const pixels = ctx.getImageData(0,0,w,h).data;
  let left=w, top=h, right=-1, bottom=-1, transparent=false;
  for (let i=0;i<w*h;i++) {
    if (pixels[i*4+3]<64) { transparent=true; continue; }
    const x=i%w, y=Math.floor(i/w);
    left=Math.min(left,x);
    top=Math.min(top,y);
    right=Math.max(right,x);
    bottom=Math.max(bottom,y);
  }
  if (right<0) throw new Error('空白图片');
  return {x:left*image.width/w,y:top*image.height/h,
    width:(right-left+1)*image.width/w,height:(bottom-top+1)*image.height/h,transparent};
}

async function photo(file, size) {
  const image = await createImageBitmap(file);
  try {
    const bounds = subjectBounds(image);
    const side = size || (bounds.transparent || file.name?.startsWith('梦幻换装屋-') ? 192 : 128);
    const scale = side / Math.max(bounds.width,bounds.height);
    const canvas = document.createElement('canvas');
    const w = canvas.width = Math.max(1,Math.round(bounds.width*scale));
    const h = canvas.height = Math.max(1,Math.round(bounds.height*scale));
    const ctx = canvas.getContext('2d');
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image,bounds.x,bounds.y,bounds.width,bounds.height,0,0,w,h);
    const pixels = ctx.getImageData(0,0,w,h).data;
    return makeGrid(w,h,(x,y) => {
      const i = (y*w+x)*4;
      if (pixels[i+3]<64) return null;
      return nearest(pixels[i],pixels[i+1],pixels[i+2]);
    });
  } finally {
    image.close();
  }
}

function draw(canvas,g,cells,preview=false, changed=null) {
  const size = preview ? 2 : Math.min(cell,Math.floor(4096/Math.max(g.w,g.h)));
  if (canvas.width !== g.w*size || canvas.height !== g.h*size) {
    canvas.width = g.w*size;
    canvas.height = g.h*size;
  }
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fffaf4';
  if (!changed) ctx.clearRect(0,0,canvas.width,canvas.height);
  function paintCell(i) {
    if (g.target[i]==='.') return;
    const v = cells[i];
    const x = i%g.w*size, y = Math.floor(i/g.w)*size;
    const empty = v === '.';
    const id = colorIndex(empty ? g.target[i] : v);
    if (preview) {
      ctx.fillStyle = colors[id];
      ctx.fillRect(x,y,size,size);
    } else {
      ctx.fillRect(x,y,size,size);
      const match = !g.free && v!==g.target[i] && g.target[i] === g.color;
      ctx.globalAlpha = empty ? (match ? .84 : .61) : 1;
      ctx.drawImage(sprite(id,g.finish),x,y,size,size);
      ctx.globalAlpha = 1;
      if (match) {
        ctx.beginPath();
        ctx.arc(x+size/2,y+size/2,size/2-1,0,2*Math.PI);
        ctx.strokeStyle = '#573895';
        ctx.lineWidth = size/16;
        ctx.stroke();
      }
    }
  }
  if (changed) changed.forEach(paintCell);
  else for (let i=0;i<cells.length;i++) paintCell(i);
}

export function mountBeads(root) {
  root.innerHTML = `<main class="beads">
    <header><a href="#/">← 游戏首页</a><h1>彩虹拼豆</h1>
      <button id="album">我的作品</button></header>
    <section class="bd-layout" hidden>
      <div class="bd-paper">
        <div class="bd-count"><strong></strong><progress></progress><b></b></div>
        <div class="bd-zoom"><span></span><button id="minus" aria-label="缩小">−</button><button id="fit">全图</button><button id="plus" aria-label="放大">＋</button><button id="pan">移动</button></div>
        <div class="bd-stage"><canvas aria-label="拼豆图纸，点一点或拖动撒豆"></canvas></div>
        <div class="bd-actions"><button id="undo">↶ 撤回</button><button id="reset">重新拼</button>
        <button id="export">保存图片</button></div>
      </div>
      <aside>
        <button class="bd-primary" id="upload">＋ 用照片做拼豆</button>
        <div class="bd-modes"><button id="guide">照图拼</button><button id="free">自由撒</button></div>
        <h2></h2><p class="bd-tip" aria-live="polite"></p>
        <div class="bd-palette"></div>
        <label>豆子款式<select id="finish"><option value="classic">经典豆</option><option value="pearl">珍珠豆</option><option value="sparkle">星闪豆</option></select></label>
        <label>每次撒多少<select id="brush"><option value="0">一颗</option><option value="2" selected>一小把</option><option value="4">一大把</option><option value="10">一大勺</option><option value="24">一整碗</option></select></label>
      </aside>
    </section>
    <footer role="status">正在打开作品…</footer>
    <dialog id="gallery"><form method="dialog"><h2>我的作品</h2><button>关闭</button></form><div></div></dialog>
    <dialog id="create"><form method="dialog"><h2>新作品</h2><button>关闭</button></form>
      <p>长边格子越多，照片越清楚，需要拼的豆子也越多。最多可用 256 种颜色。</p>
      <label>图纸大小<select id="size"><option value="0">自动适配</option><option value="20">简单 · 20 格</option><option value="48">轻松 · 48 格</option><option value="80">清晰 · 80 格</option><option value="128">高清 · 128 格</option><option value="192">精细 · 192 格</option><option value="256">超清 · 256 格</option></select></label>
      <p>在<a href="#/dressup">梦幻换装屋</a>点「去拼豆」，就能拼 20 格的小仙女。手动上传时，自动适配会为穿搭图选 192 格，普通照片选 128 格。</p>
      <p>原照片留在你的设备上。图纸和进度会存到游戏数据库，大家都能看到。</p>
      <input type="file" accept="image/*" hidden><button class="bd-primary" id="pick">选择照片</button>
    </dialog>
  </main>`;
  const $ = selector => root.querySelector('.beads '+selector);
  const board = $('canvas'), status = $('footer'), layout = $('.bd-layout');
  const gallery = $('#gallery'), create = $('#create'), file = $('input');
  let album, version, grid, cells, stroke, disposed = false;
  const history = [];
  const stage = $('.bd-stage');
  let zoom = 1, pan = false, drag;
  function setZoom(value) {
    if (!grid || disposed) return;
    const cx = (stage.scrollLeft+stage.clientWidth/2)/stage.scrollWidth;
    const cy = (stage.scrollTop+stage.clientHeight/2)/stage.scrollHeight;
    zoom = Math.min(16,Math.max(1,value));
    const scale = Math.min(stage.clientWidth/grid.w,stage.clientHeight/grid.h)*zoom;
    board.style.width = grid.w*scale+'px';
    board.style.height = grid.h*scale+'px';
    stage.scrollLeft = cx*stage.scrollWidth-stage.clientWidth/2;
    stage.scrollTop = cy*stage.scrollHeight-stage.clientHeight/2;
    $('.bd-zoom span').textContent = grid.w+' × '+grid.h+' 格';
    $('#minus').disabled = zoom===1;
    $('#plus').disabled = zoom===16;
    $('#fit').textContent = zoom===1 ? '全图' : zoom+'×';
    $('#fit').title = '回到全图';
    $('#pan').disabled = zoom===1;
    if (zoom===1) setPan(false);
  }
  function setPan(value) {
    pan = value;
    $('#pan').ariaPressed = String(pan);
    $('#pan').textContent = pan ? '去拼豆' : '移动';
    board.style.cursor = pan ? 'grab' : 'crosshair';
  }
  $('#minus').onclick = () => setZoom(zoom/2);
  $('#plus').onclick = () => setZoom(zoom*2);
  $('#fit').onclick = () => setZoom(1);
  $('#pan').onclick = () => setPan(!pan);
  const observer = new ResizeObserver(()=>setZoom(zoom));
  observer.observe(stage);
  $('#album').disabled = true;

  function save() {
    const body = JSON.stringify(album);
    status.textContent = '正在保存…';
    pending = pending.then(async () => {
      const data = await fetchJson(url,{method:'PUT',body,keepalive:new Blob([body]).size<60000,
        headers:{'Content-Type':'application/json','X-Save-Version':version}});
      version = data.updatedAt;
      status.textContent = '✓ 进度已保存';
    }).catch(error => {
      status.textContent = error.message === 'HTTP 409'
        ? '其他页面更新了作品，本页未保存。请先保存图片，再刷新。'
        : '保存失败，请检查连接后重试。';
      const retry = document.createElement('button');
      retry.textContent = '再试一次';
      retry.onclick = save;
      status.append(retry);
    });
  }

  function open(index) {
    album.active = index;
    grid = album.items[index];
    $('#brush').value = Math.max(grid.w,grid.h)>=100 ? '10' : '2';
    $('#finish').value = grid.finish ?? 'classic';
    cells = [...grid.placed];
    history.length = 0;
    setZoom(1);
    render();
  }

  async function load() {
    await pending;
    const result = await fetchJson(url);
    if (disposed) return;
    version = result.updatedAt ?? 'new';
    album = result.state ?? {items:[flower()],active:0};
    if (!Array.isArray(album.items) || !album.items.every(validGrid) ||
      !Number.isInteger(album.active) || !album.items[album.active]) throw Error('Invalid album');
    layout.hidden = false;
    $('#album').disabled = false;
    open(album.active);
    status.textContent = '图纸和进度会自动保存';
    const outfit = takeOutfit();
    if (outfit) await addImage(outfit,20);
  }

  function render() {
    const remaining = new Map();
    let count = 0;
    cells.forEach((v,i) => {
      const c = grid.target[i];
      if (c==='.') return;
      if (v === c) count++;
      else remaining.set(c,(remaining.get(c) || 0)+1);
    });
    const free = grid.free;
    const done = free ? cells.filter(v => v!=='.').length : count;
    if (!free && remaining.size && !remaining.has(grid.color)) grid.color = remaining.keys().next().value;
    draw(board,grid,cells);
    const total = beadCount(grid);
    const used = new Set(grid.target);
    used.delete('.');
    $('progress').max = total;
    $('progress').value = done;
    $('.bd-count strong').textContent = album.active ? '作品 '+album.active : '笑脸花';
    $('.bd-count b').textContent = done+' / '+total;
    $('#guide').ariaPressed = String(!free);
    $('#free').ariaPressed = String(free);
    $('#undo').disabled = !history.length;
    $('#reset').disabled = !cells.some(c=>c!=='.');
    $('aside h2').textContent = '彩豆盒 · '+names[colorIndex(grid.color)]+' · '+(free ? colors.length : used.size)+' 色';
    $('.bd-tip').textContent = done===total ? '拼好啦！快保存这幅作品吧 ✨' :
      free ? '选一颗彩豆，在图上随心涂色吧！' : '沿着紫圈拖一拖，拼好就会自动换色。';
    const palette = $('.bd-palette');
    const previous = palette.scrollTop;
    palette.replaceChildren();
    const choices = free ? colors.map((_,i)=>code(i)) : [...used];
    if (!free) choices.sort((a,b)=>(remaining.get(b)||0)-(remaining.get(a)||0));
    for (const id of choices) {
      const i = colorIndex(id);
      const btn = document.createElement('button');
      btn.style.setProperty('--bean',colors[i]);
      btn.ariaPressed = String(grid.color===id);
      btn.disabled = !free && !remaining.has(id);
      btn.title = names[i]+' '+colors[i];
      btn.textContent = free ? names[i].replace('彩豆','') : remaining.get(id) || '✓';
      btn.setAttribute('aria-label',btn.title+' '+btn.textContent);
      btn.onclick = () => { grid.color = id; render(); save(); };
      palette.append(btn);
    }
    palette.scrollTop = previous;
    const selected = palette.querySelector('[aria-pressed=true]');
    if (selected && (selected.offsetTop<palette.scrollTop || selected.offsetTop+selected.offsetHeight>palette.scrollTop+palette.clientHeight)) {
      palette.scrollTop = selected.offsetTop-palette.clientHeight/2;
    }
  }

  function paint(e) {
    if (stroke?.id !== e.pointerId) return;
    const rect = board.getBoundingClientRect();
    const x = Math.floor((e.clientX-rect.left)*grid.w/rect.width);
    const y = Math.floor((e.clientY-rect.top)*grid.h/rect.height);
    if (x<0 || x>=grid.w || y<0 || y>=grid.h) return;
    const dx = x-(stroke.x ?? x), dy = y-(stroke.y ?? y);
    if (!dx && !dy && stroke.x !== undefined) return;
    const steps = Math.max(1,Math.abs(dx),Math.abs(dy));
    const changed = new Set();
    for (let n=0;n<steps;n++) {
      sprinkle(grid,cells,Math.round(x-dx*n/steps),Math.round(y-dy*n/steps),Number($('#brush').value),changed);
    }
    stroke.x=x;
    stroke.y=y;
    draw(board,grid,cells,false,changed);
  }

  function commit() {
    const next = cells.join('');
    if (next === grid.placed) return;
    history.push(grid.placed);
    if (history.length>50) history.shift();
    grid.placed = next;
    render();
    save();
  }
  function finish() {
    if (!stroke) return;
    stroke = null;
    commit();
  }
  board.onpointerdown = e => {
    if (stroke || drag || e.button!==0) return;
    board.setPointerCapture(e.pointerId);
    if (pan) {
      drag = {id:e.pointerId,x:e.clientX+stage.scrollLeft,y:e.clientY+stage.scrollTop};
      return;
    }
    stroke = {id:e.pointerId};
    paint(e);
  };
  board.onpointermove = e => {
    if (drag?.id===e.pointerId) {
      stage.scrollLeft = drag.x-e.clientX;
      stage.scrollTop = drag.y-e.clientY;
    } else paint(e);
  };
  board.onlostpointercapture = e => { if (drag?.id===e.pointerId) drag=null; if (stroke?.id===e.pointerId) finish(); };
  $('#finish').onchange = e => {
    grid.finish = e.target.value;
    draw(board,grid,cells);
    save();
  };
  $('#guide').onclick = $('#free').onclick = e => {
    finish();
    grid.free = e.currentTarget.id==='free';
    render();
    save();
  };
  $('#undo').onclick = () => {
    grid.placed = history.pop();
    cells = [...grid.placed];
    render();
    save();
  };
  $('#reset').onclick = () => {
    if (!confirm('要重新拼这张图吗？其他作品会保留。')) return;
    cells.fill('.');
    commit();
  };
  $('#export').onclick = () => {
    const link = document.createElement('a');
    link.download = '彩虹拼豆-'+album.active+'.png';
    board.toBlob(blob => {
      if (!blob) return;
      link.href = URL.createObjectURL(blob);
      link.click();
      setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    });
  };
  $('#upload').onclick = () => create.showModal();
  $('#pick').onclick = () => file.click();
  file.onchange = async () => {
    const image = file.files[0];
    if (!image) return;
    file.value = '';
    await addImage(image,Number($('#size').value));
  };
  async function addImage(image,size) {
    const pick = $('#pick');
    pick.disabled = true;
    try {
      const next = await photo(image,size);
      if (disposed) return;
      // 预留每个空格换成双字节色号的空间。
      if ([...album.items,next].reduce((bytes,g)=>bytes+4*g.target.length+160,64)>1024*1024) {
        alert('作品册满啦，请先在我的作品里移除一张图纸。');
        return;
      }
      album.items.push(next);
      open(album.items.length-1);
      save();
      create.close();
    } catch {
      alert('这张照片打不开，请试试 JPG 或 PNG 图片。');
    } finally {
      pick.disabled = false;
    }
  }

  function showGallery() {
    const list = gallery.querySelector('div');
    list.replaceChildren();
    album.items.forEach((g,i) => {
      const row = document.createElement('article');
      const thumb = document.createElement('canvas');
      const select = document.createElement('button');
      const values = [...g.placed];
      draw(thumb,g,values,true);
      const count = values.filter((v,j)=>v!=='.' && (g.free || v===g.target[j])).length;
      select.append(thumb,(i ? '作品 '+i : '笑脸花')+' · '+Math.floor(count/beadCount(g)*100)+'%');
      select.ariaPressed = String(i===album.active);
      select.onclick = () => { open(i); save(); gallery.close(); };
      row.append(select);
      if (i) {
        const remove = document.createElement('button');
        remove.textContent = '移除';
        remove.onclick = () => {
          if (!confirm('移除作品 '+i+' 和它的进度？移除后不能恢复。')) return;
          album.items.splice(i,1);
          open(Math.max(0,album.items.indexOf(grid)));
          save();
          showGallery();
        };
        row.append(remove);
      }
      list.append(row);
    });
  }
  $('#album').onclick = () => { finish(); showGallery(); gallery.showModal(); };
  load().catch(() => {
    status.textContent = '暂时打不开作品册，请刷新再试。';
  });
  return { destroy() { finish(); observer.disconnect(); disposed = true; } };
}
