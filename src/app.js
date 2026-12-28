import { clear, el } from './core/dom.js';
import { createAudio } from './core/audio.js';
import {
  loadRemoteQuizBest,
  loadRemoteSettings,
  normalizeSettings,
  readCachedSettings,
  saveSettings
} from './core/storage.js';
import { mountHome } from './views/home.js';
import { mountRace } from './views/race/race-view.js';
import { mountQuiz } from './views/quiz/quiz-view.js';

const audio = createAudio();
const settings = normalizeSettings(readCachedSettings());
audio.setEnabled(settings.sound);

const root = document.getElementById('app');
let currentView = null;

const ctx = {
  settings,
  audio,
  updateSettings(patch) {
    const saved = saveSettings({ ...settings, ...patch });
    Object.assign(settings, saved);
    if (Object.prototype.hasOwnProperty.call(patch, 'sound')) {
      audio.setEnabled(settings.sound);
    }
    return settings;
  },
  navigate(hash) {
    if (window.location.hash === hash) render();
    else window.location.hash = hash;
  }
};

function parseRoute() {
  const hash = window.location.hash || '#/';
  if (hash === '#/race' || hash.startsWith('#/race?')) return 'race';
  if (hash === '#/quiz' || hash.startsWith('#/quiz?')) return 'quiz';
  return 'home';
}

function renderError(error) {
  console.error(error);
  clear(root);
  root.appendChild(
    el(
      'main',
      { class: 'fatal-error' },
      el('p', { class: 'eyebrow' }, '页面遇到一点问题'),
      el('h1', { class: 'page-title' }, '这一页没能打开'),
      el('p', { class: 'page-desc' }, '请刷新页面重试。如果问题一直出现，可以回到首页换一个游戏。'),
      el('p', {}, el('a', { class: 'btn', href: '#/' }, '回到首页'))
    )
  );
}

function render() {
  if (currentView && typeof currentView.destroy === 'function') {
    try {
      currentView.destroy();
    } catch (error) {
      console.error(error);
    }
  }
  currentView = null;

  const route = parseRoute();
  const titles = {
    home: 'jsyGames',
    race: '森林赛跑 · jsyGames',
    quiz: '老师点名 · jsyGames'
  };
  document.title = titles[route];

  try {
    const mount = route === 'race' ? mountRace : route === 'quiz' ? mountQuiz : mountHome;
    currentView = mount(root, ctx) || null;
  } catch (error) {
    renderError(error);
  }
  window.scrollTo(0, 0);
}

async function boot() {
  try {
    const remote = await loadRemoteSettings();
    Object.assign(settings, remote);
    audio.setEnabled(settings.sound);
    await loadRemoteQuizBest();
  } catch (error) {
    console.warn('读取本地数据失败，使用本机缓存。', error);
  }
  window.addEventListener('hashchange', render);
  render();
}

boot();
