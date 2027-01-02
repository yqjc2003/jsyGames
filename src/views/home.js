import { sticker } from './stickers.js'
import { clear, el } from '../core/dom.js';
import {
  EDITION_PRESETS,
  GRADE_NAMES,
  GRADE_OPTIONS,
  editionsForPreset,
  presetForEditions
} from '../core/labels.js';

export function mountHome(root, ctx) {
  const gradeSelect = el(
    'select',
    { class: 'select', id: 'home-grade', 'aria-label': '选择年级' },
    GRADE_OPTIONS.map((grade) =>
      el('option', { value: String(grade), selected: grade === ctx.settings.grade }, GRADE_NAMES[grade])
    )
  );

  const editionSelect = el(
    'select',
    { class: 'select', id: 'home-edition', 'aria-label': '选择教材版本' },
    EDITION_PRESETS.map((preset) =>
      el(
        'option',
        {
          value: preset.id,
          selected: preset.id === presetForEditions(ctx.settings.editions)
        },
        preset.name
      )
    )
  );
  editionSelect.addEventListener('change', () => {
    ctx.updateSettings({ editions: editionsForPreset(editionSelect.value) });
    ctx.audio.play('click');
  });

  const soundText = el('span', {}, soundLabel(ctx.settings.sound));
  const soundButton = el(
    'button',
    {
      type: 'button',
      class: 'sound-toggle',
      'aria-pressed': String(ctx.settings.sound),
      'aria-label': '开关音效',
      onclick: () => {
        const next = !ctx.settings.sound;
        ctx.updateSettings({ sound: next });
        if (next) ctx.audio.play('click');
        syncSound();
      }
    },
    el('span', { class: 'sound-dot', 'aria-hidden': 'true' }),
    soundText
  );

  function soundLabel(on) {
    return on ? '音效 开' : '音效 关';
  }

  function syncSound() {
    const on = ctx.settings.sound;
    soundButton.setAttribute('aria-pressed', String(on));
    soundText.textContent = soundLabel(on);
  }

  gradeSelect.addEventListener('change', () => {
    ctx.updateSettings({ grade: Number(gradeSelect.value) });
    ctx.audio.play('click');
  });

  const games = [
    {
      index: '01',
      name: '森林赛跑',
      desc: '交替按 ← → 摆腿前进，选一只动物冲过森林终点。',
      href: '#/race'
    },
    {
      index: '02',
      name: '老师点名',
      desc: '当一回老师，看看哪位同学答得对。',
      href: '#/quiz'
    },
    {
      index: '03',
      name: '魔法花园',
      desc: '答题浇灌花苗，设计自己的花束。',
      href: '#/garden'
    },
    {
      index: '04',
      name: '魔法甜品屋',
      desc: '读懂英文订单，烘焙答题、收银找零，解锁新甜品。',
      href: '#/bakery'
    },
    {
      index: '05',
      name: '小小侦探社',
      desc: '解开语数英谜题找线索，用线索排除嫌疑人，指出真凶。',
      href: '#/detective'
    },
    {
      index: '06',
      name: '梦幻换装屋',
      desc: '按主题给小仙女换装，满足穿搭要求走上舞台走秀，解锁新单品。',
      href: '#/dressup'
    },
    {
      index: '07',
      name: '芽芽岛',
      desc: '孵出一只像素小伙伴，照顾它、陪它玩，发现不同的成长模样。',
      href: '#/pet'
    },
    {
      index: '08',
      name: '彩虹拼豆',
      desc: '把照片变成拼豆图纸，选一把彩豆，撒出自己的作品！',
      href: '#/beads'
    }
  ];

  const topbar = el(
    'header',
    { class: 'topbar topbar--bordered' },
    el('a', { class: 'brand', href: '#/', 'aria-label': 'jsyGames 首页' }, 'jsyGames', el('small', {}, '课间小游戏')),
    el(
      'div',
      { class: 'topbar-actions' },
      el('label', { class: 'setting', for: 'home-grade' }, el('span', { class: 'setting-label' }, '年级'), gradeSelect),
      el('label', { class: 'setting', for: 'home-edition' }, el('span', { class: 'setting-label' }, '教材'), editionSelect),
      soundButton
    )
  );

  const main = el(
    'main',
    { class: 'home-main' },
    el(
      'section',
      { class: 'home-hero' },
      el('p', { class: 'eyebrow' }, '✦  我的课间手账  ✦'),
      el('h1', { class: 'page-title home-title' }, '今天，玩哪一局？'),
      el('p', { class: 'page-desc' }, '选好年级，翻开今天的快乐一页。')
    ),
    el(
      'nav',
      { class: 'game-list', 'aria-label': '游戏列表' },
      games.map((game) =>
        el(
          'a',
          { class: 'game-row', href: game.href },
          el('img',{class:'sticker',src:sticker(+game.index-1),alt:''}), el('span', { class: 'game-index', 'aria-hidden': 'true' }, game.index),
          el(
            'span',
            { class: 'game-body' },
            el('span', { class: 'game-name' }, game.name),
            el('span', { class: 'game-desc' }, game.desc)
          ),
          el(
            'span',
            { class: 'game-go', 'aria-hidden': 'true' },
            el('span', { class: 'game-go-text' }, '开始'),
            el('span', { class: 'game-arrow' }, '→')
          )
        )
      )
    ),
    el(
      'footer',
      { class: 'home-footer' },
      el('span', {}, '年级、教材与音效设置会保存在本地数据库里'),
      el('span', {}, 'jsyGames · 本地版')
    )
  );

  clear(root);
  root.append(topbar, main);

  return {
    destroy() {
      /* 节点移除后事件监听自然释放 */
    }
  };
}
