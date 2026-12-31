import { fetchJson } from '../../core/storage.js';
import { egg } from './model.js';

const url = '/api/game-state/pet';
const key = 'jsygames.gameState.v1.pet';
const legacy = 'jsyGames.pet.v1';
let queue = Promise.resolve();

function valid(p) {
  return p && typeof p.hatched === 'boolean' && Number.isFinite(p.last)
    && Array.isArray(p.album) && Array.isArray(p.owned);
}

function read(key) {
  try { return JSON.parse(localStorage.getItem(key)); }
  catch { return null; }
}

export async function openSave() {
  await queue;
  const local = read(key);
  const old = read(legacy);
  let state = valid(local?.state) ? local.state : valid(old) ? old : egg();
  let version = local?.version || 'new';
  let online = false;
  let pending = !!local?.pending;
  let remote;
  try { remote = await fetchJson(url); }
  catch { /* 网络恢复后按保存版本重试，避免覆盖其他设备的进度。 */ }
  if (remote) {
    if (remote.state !== null && !valid(remote.state) || !remote.state && remote.updatedAt) {
      throw new Error('服务器存档异常，已停止写入。');
    }
    online = true;
    if (remote.state) {
      if (!pending || version !== remote.updatedAt) state = remote.state;
      pending = pending && version === remote.updatedAt;
      version = remote.updatedAt;
    } else {
      version = 'new';
      pending = state.hatched || state.generation > 1;
    }
  } else if (!local && valid(old) && (old.hatched || old.generation > 1)) {
    pending = true;
  }
  let last = JSON.stringify(state);
  let blocked = false;
  let revision = 0;
  function cache() {
    try {
      localStorage.setItem(key, JSON.stringify({state:JSON.parse(last), version, pending}));
      return true;
    } catch { return false; }
  }
  function save(p, note) {
    const body = JSON.stringify(p);
    if (body !== last && (p.hatched || p.generation > 1)) pending = true;
    last = body;
    if (blocked) return;
    const cached = cache();
    const report = text => { note.textContent = text + ' · 离线最多成长 8 小时'; };
    if (!pending) {
      report(!online ? '未连接服务器' : version === 'new' ? '孵化后自动保存' : '已保存到服务器');
      return;
    }
    const current = ++revision;
    report('正在保存…');
    queue = queue.then(async () => {
      if (blocked || current !== revision) return;
      try {
        const result = await fetchJson(url, {
          method:'PUT', keepalive:true, body,
          headers:{'Content-Type':'application/json', 'X-Save-Version':version}
        });
        version = result.updatedAt;
        online = true;
        pending = current !== revision;
        cache();
        if (!pending) report('已保存到服务器');
      } catch (error) {
        online = false;
        blocked = error.message === 'HTTP 409';
        if (blocked) report('其他页面已更新存档，请刷新');
        else report(cached ? '仅保存到本浏览器，等待同步' : '保存失败，请勿关闭页面');
      }
    });
  }
  return {state,save};
}
