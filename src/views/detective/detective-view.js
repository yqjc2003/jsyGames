/**
 * 小小侦探社（#/detective）：
 * 案件列表 → 进入案件 → 解开语文/数学/英语谜题找到 3 条线索 → 线索排除嫌疑人 → 指认真凶 → 结案得推理星。
 * 进度存入 /api/game-state/detective（带 localStorage 回退）。
 */
import { clear, el } from '../../core/dom.js';
import { SUBJECT_NAMES } from '../../core/labels.js';
import { createQuizCard } from '../../core/quiz-card.js';
import { createQuestionDeck, loadQuestionBank, reportQuestionResult } from '../../core/question-pool.js';
import { loadGameState, saveGameState } from '../../core/game-state.js';
import {
  CASE_LIST,
  STARS_PER_CASE,
  TOTAL_CASE_COUNT,
  TOTAL_STARS,
  accuseSuspect,
  allCluesRevealed,
  caseStars,
  caseStatus,
  createDetectiveState,
  findEliminationClue,
  findSuspect,
  getCase,
  isCaseUnlocked,
  nextUnlockedCaseId,
  normalizeDetectiveState,
  recordClueResult,
  revealedCount,
  solvedCount,
  totalStars
} from './logic.js';
import { renderSuspectPortrait } from './scene.js';

const GAME_ID = 'detective';
const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

function pad2(value) {
  return String(value).padStart(2, '0');
}

export function mountDetective(root, ctx) {
  let destroyed = false;
  let ready = false;
  let state = createDetectiveState();
  let decks = null;
  let view = 'list';
  let activeCaseId = null;
  let accusedWrongId = null;
  let accusedWrongHint = '';
  let toastTimer = null;

  const quizCard = createQuizCard({ audio: ctx.audio });

  /* ------------------------------------------------------------------ */
  /* 顶栏与 HUD                                                          */
  /* ------------------------------------------------------------------ */

  const soundText = el('span', {}, ctx.settings.sound ? '音效 开' : '音效 关');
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
        soundButton.setAttribute('aria-pressed', String(ctx.settings.sound));
        soundText.textContent = ctx.settings.sound ? '音效 开' : '音效 关';
      }
    },
    el('span', { class: 'sound-dot', 'aria-hidden': 'true' }),
    soundText
  );

  const topbar = el(
    'header',
    { class: 'topbar topbar--wide topbar--compact detective-topbar' },
    el('a', { class: 'back-link', href: '#/' }, '← 返回首页'),
    el('span', { class: 'topbar-center' }, '小小侦探社'),
    el('div', { class: 'topbar-right' }, soundButton)
  );

  const starTotalEl = el('b', {}, `0/${TOTAL_STARS}`);
  const solvedTotalEl = el('b', {}, `0/${TOTAL_CASE_COUNT}`);

  const container = el(
    'div',
    { class: 'detective-container' },
    el('p', { class: 'detective-loading' }, '正在整理案件档案…')
  );

  const toastEl = el('div', { class: 'detective-toast', role: 'status', 'aria-live': 'polite', hidden: true }, '');

  const main = el(
    'main',
    { class: 'detective-main' },
    el(
      'div',
      { class: 'detective-hud' },
      el(
        'div',
        { class: 'detective-intro' },
        el('h1', { class: 'detective-heading' }, '小小侦探社'),
        el('p', { class: 'detective-sub' }, '解开语文、数学、英语谜题收集线索，用线索排除嫌疑人，找出每起案件的真凶。')
      ),
      el(
        'div',
        { class: 'detective-resources' },
        el(
          'span',
          { class: 'detective-chip detective-chip--star' },
          el('span', { 'aria-hidden': 'true' }, '⭐'),
          '推理星',
          starTotalEl
        ),
        el(
          'span',
          { class: 'detective-chip detective-chip--solved' },
          el('span', { 'aria-hidden': 'true' }, '🗂'),
          '已结案',
          solvedTotalEl
        )
      )
    ),
    container,
    toastEl
  );

  clear(root);
  root.append(topbar, main);

  /* ------------------------------------------------------------------ */
  /* 提示与持久化                                                        */
  /* ------------------------------------------------------------------ */

  function showToast(text, duration = 2800) {
    toastEl.textContent = text;
    toastEl.hidden = false;
    toastEl.classList.remove('is-pop');
    void toastEl.offsetWidth;
    toastEl.classList.add('is-pop');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
      toastTimer = null;
    }, duration);
  }

  function persist() {
    saveGameState(GAME_ID, state);
  }

  function updateHud() {
    starTotalEl.textContent = `${totalStars(state)}/${TOTAL_STARS}`;
    solvedTotalEl.textContent = `${solvedCount(state)}/${TOTAL_CASE_COUNT}`;
  }

  /* ------------------------------------------------------------------ */
  /* 通用小组件                                                          */
  /* ------------------------------------------------------------------ */

  function starsRow(count, max, className) {
    const row = el('span', { class: className, role: 'img', 'aria-label': `推理星 ${count}/${max}` });
    for (let i = 0; i < max; i += 1) {
      row.append(el('span', { class: `star${i < count ? ' is-on' : ''}`, 'aria-hidden': 'true' }, '★'));
    }
    return row;
  }

  function subjectPill(subject) {
    return el('span', { class: `subject-pill subject-pill--${subject}` }, SUBJECT_NAMES[subject] ?? '题目');
  }

  /* ------------------------------------------------------------------ */
  /* 渲染：案件列表                                                      */
  /* ------------------------------------------------------------------ */

  const STATUS_TEXT = {
    new: '新案件',
    investigating: '调查中',
    solved: '已结案',
    locked: '未解锁'
  };

  function buildCaseList() {
    const wrap = el('section', { class: 'case-list-view' });

    wrap.append(
      el(
        'div',
        { class: 'case-intro' },
        el('div', { class: 'case-intro-icon', 'aria-hidden': 'true' }, '🔎'),
        el(
          'div',
          {},
          el('h2', { class: 'case-intro-title' }, '侦探须知'),
          el(
            'p',
            { class: 'case-intro-text' },
            '每起案件有 3 条线索：解开一道语文、数学或英语谜题，就能找到 1 条线索。线索会帮你排除嫌疑人，把 3 条线索都找齐，就能指出真正的嫌疑人。每条线索第一次就答对，可以拿到 1 颗推理星。'
          )
        )
      )
    );

    const grid = el('div', { class: 'case-grid' });
    for (const caseDef of CASE_LIST) {
      const status = caseStatus(state, caseDef.id);
      const unlocked = status !== 'locked';
      const progress = state.cases[caseDef.id];
      const stars = caseStars(progress);
      const revealed = revealedCount(state, caseDef.id);
      const goText = status === 'solved' ? '再看一遍' : status === 'investigating' ? '继续调查' : '开始调查';
      const summary =
        status === 'locked'
          ? '解开上一件案子，就能解锁这起新案件。'
          : status === 'investigating'
            ? `${caseDef.summary}（线索 ${revealed}/3）`
            : caseDef.summary;

      const children = [
        el(
          'div',
          { class: 'case-card-top' },
          el('span', { class: 'case-no' }, `案件 ${pad2(caseDef.no)}`),
          el('span', { class: `case-status case-status--${status}` }, STATUS_TEXT[status])
        ),
        el('span', { class: 'case-icon', 'aria-hidden': 'true' }, unlocked ? caseDef.icon : '🔒'),
        el('h3', { class: 'case-title' }, caseDef.title),
        el('span', { class: 'case-place' }, unlocked ? caseDef.place : '？？？'),
        el('p', { class: 'case-summary' }, summary),
        starsRow(stars, STARS_PER_CASE, 'case-stars'),
        el(
          'div',
          { class: 'case-foot' },
          el('span', { class: 'case-foot-note' }, status === 'locked' ? '完成上一案后开放' : `推理星 ${stars}/${STARS_PER_CASE}`),
          unlocked ? el('span', { class: 'case-go' }, `${goText} →`) : null
        )
      ];

      const card = unlocked
        ? el(
            'button',
            {
              type: 'button',
              class: `case-card case-card--${caseDef.tone} is-${status}`,
              dataset: { case: caseDef.id },
              'aria-label': `${caseDef.title}，${STATUS_TEXT[status]}，推理星 ${stars}/${STARS_PER_CASE}`,
              onclick: () => openCase(caseDef.id)
            },
            children
          )
        : el(
            'article',
            {
              class: `case-card case-card--${caseDef.tone} is-locked`,
              dataset: { case: caseDef.id },
              'aria-label': `${caseDef.title}，未解锁`
            },
            children
          );
      grid.append(card);
    }
    wrap.append(grid);

    if (solvedCount(state) >= TOTAL_CASE_COUNT) {
      wrap.append(
        el('p', { class: 'case-all-done', role: 'status' }, '🏅 四起案件全部告破！推理星 ' + `${totalStars(state)}/${TOTAL_STARS}，你就是森林里最厉害的小侦探！`)
      );
    }

    return wrap;
  }

  /* ------------------------------------------------------------------ */
  /* 渲染：案件详情                                                      */
  /* ------------------------------------------------------------------ */

  function buildClueCard(caseDef, progress, clue, index) {
    const revealed = progress.revealed[index];
    if (!revealed) {
      const button = el(
        'button',
        {
          type: 'button',
          class: 'btn btn-accent clue-btn',
          dataset: { clue: String(index) },
          disabled: !ready || progress.solved,
          onclick: () => startClue(caseDef.id, index)
        },
        '🔍 寻找线索'
      );
      return el(
        'article',
        { class: 'clue-card is-pending', dataset: { clue: String(index) } },
        el(
          'div',
          { class: 'clue-top' },
          el('span', { class: 'clue-num' }, `线索 ${index + 1}`),
          subjectPill(clue.subject)
        ),
        el('p', { class: 'clue-placeholder' }, '这条线索还藏在谜题后面……'),
        button
      );
    }

    const gotStar = progress.firstTry[index] === true;
    return el(
      'article',
      { class: `clue-card is-revealed${gotStar ? '' : ' is-missed'}`, dataset: { clue: String(index) } },
      el(
        'div',
        { class: 'clue-top' },
        el('span', { class: 'clue-num' }, `线索 ${index + 1}`),
        subjectPill(clue.subject),
        el(
          'span',
          {
            class: `clue-star${gotStar ? ' is-on' : ''}`,
            title: gotStar ? '第一次就答对，拿到推理星' : '第一次没答对，这条线索没有推理星',
            'aria-label': gotStar ? '已获得推理星' : '未获得推理星'
          },
          gotStar ? '⭐' : '☆'
        )
      ),
      el('p', { class: 'clue-evidence' }, clue.evidence),
      el(
        'p',
        { class: 'clue-deduction' },
        el('span', { class: 'deduction-tag' }, '推理'),
        el('span', { class: 'deduction-text' }, clue.deduction)
      ),
      gotStar ? null : el('p', { class: 'clue-missed-note' }, '第一次没答对，这条线索没有推理星～')
    );
  }

  function buildSuspectCard(caseDef, progress, suspect, allRevealed) {
    const solved = progress.solved;
    const elimInfo = findEliminationClue(caseDef, progress, suspect.id);
    const isEliminated = Boolean(elimInfo);
    const isCulprit = solved && suspect.id === caseDef.culprit;
    const canAccuse = !solved && allRevealed && !isEliminated;
    const isWrongPick = !solved && accusedWrongId === suspect.id;

    const canvas = el('canvas', {
      class: 'suspect-canvas',
      role: 'img',
      'aria-label': `${suspect.name}的头像`
    });
    renderSuspectPortrait(canvas, suspect, { size: 128 });

    const classes = ['suspect-card'];
    if (isEliminated) classes.push('is-eliminated');
    if (isCulprit) classes.push('is-culprit');
    if (isWrongPick) classes.push('is-wrong');
    if (canAccuse) classes.push('is-suspect');

    const children = [
      el(
        'div',
        { class: 'suspect-portrait' },
        canvas,
        isCulprit
          ? el('span', { class: 'suspect-stamp suspect-stamp--culprit' }, '真凶')
          : isEliminated
            ? el('span', { class: 'suspect-stamp suspect-stamp--out' }, '排除')
            : null
      ),
      el('h4', { class: 'suspect-name' }, suspect.name),
      el('p', { class: 'suspect-desc' }, suspect.desc)
    ];

    if (isEliminated && !isCulprit) {
      children.push(
        el(
          'p',
          { class: 'suspect-reason' },
          el('span', { class: 'suspect-reason-tag' }, `线索 ${elimInfo.index + 1}`),
          elimInfo.clue.deduction
        )
      );
    }

    if (isWrongPick) {
      children.push(el('p', { class: 'suspect-hint', role: 'alert' }, `💡 ${accusedWrongHint}`));
    }

    if (canAccuse) {
      children.push(
        el(
          'button',
          {
            type: 'button',
            class: 'btn btn-accent suspect-accuse',
            dataset: { suspect: suspect.id },
            onclick: () => handleAccuse(caseDef.id, suspect.id)
          },
          '指认 TA'
        )
      );
    }

    if (isCulprit) {
      children.push(el('p', { class: 'suspect-culprit-note' }, '就是 TA，案件告破！'));
    }

    return el('article', { class: classes.join(' '), dataset: { suspect: suspect.id } }, children);
  }

  function buildVerdict(caseDef, progress) {
    const culprit = findSuspect(caseDef, caseDef.culprit);
    const stars = caseStars(progress);
    const nextId = nextUnlockedCaseId(state, caseDef.id);

    const steps = caseDef.clues.map((clue, index) =>
      el(
        'li',
        { class: 'verdict-step' },
        el('span', { class: 'verdict-step-no' }, `线索 ${index + 1}`),
        el('span', {}, clue.deduction)
      )
    );

    const actions = el('div', { class: 'verdict-actions' });
    if (nextId) {
      actions.append(
        el(
          'button',
          {
            type: 'button',
            class: 'btn btn-accent verdict-next',
            onclick: () => openCase(nextId)
          },
          '下一个案件 →'
        ),
        el('button', { type: 'button', class: 'btn verdict-back', onclick: backToList }, '回到案件列表')
      );
    } else {
      actions.append(el('button', { type: 'button', class: 'btn btn-accent verdict-back', onclick: backToList }, '回到案件列表'));
    }

    const allDone = solvedCount(state) >= TOTAL_CASE_COUNT;

    return el(
      'section',
      { class: 'verdict-card', role: 'status', 'aria-live': 'polite' },
      el('p', { class: 'verdict-eyebrow' }, '结案报告'),
      el('h3', { class: 'verdict-title' }, '🎉 结案！真凶找到了'),
      el(
        'div',
        { class: 'verdict-culprit' },
        el('span', { class: 'verdict-culprit-label' }, '真凶是'),
        el('b', { class: 'verdict-culprit-name' }, culprit ? culprit.name : '？')
      ),
      el('div', { class: 'verdict-stars' }, starsRow(stars, STARS_PER_CASE, 'case-stars case-stars--big'), el('span', {}, `本案推理星 ${stars}/${STARS_PER_CASE}`)),
      el('ol', { class: 'verdict-steps' }, steps),
      el('p', { class: 'verdict-ending' }, caseDef.ending),
      allDone
        ? el('p', { class: 'verdict-alldone' }, `🏅 四起案件全部告破！你一共拿到 ${totalStars(state)}/${TOTAL_STARS} 颗推理星，是森林里最厉害的小侦探！`)
        : null,
      actions
    );
  }

  function buildCaseView(caseDef) {
    const caseId = caseDef.id;
    const progress = state.cases[caseId];
    const allRevealed = allCluesRevealed(state, caseId);
    const solved = progress.solved;
    const revealed = revealedCount(state, caseId);
    const stars = caseStars(progress);

    const backButton = el('button', { type: 'button', class: 'case-back', onclick: backToList }, '← 案件列表');

    const head = el(
      'div',
      { class: `case-head case-head--${caseDef.tone}` },
      backButton,
      el(
        'div',
        { class: 'case-heading' },
        el('span', { class: 'case-icon case-icon--big', 'aria-hidden': 'true' }, caseDef.icon),
        el(
          'div',
          { class: 'case-heading-text' },
          el('p', { class: 'case-eyebrow' }, `案件 ${pad2(caseDef.no)} · ${caseDef.place}`),
          el('h2', { class: 'case-name' }, caseDef.title)
        ),
        starsRow(stars, STARS_PER_CASE, 'case-stars case-stars--big')
      ),
      el('p', { class: 'case-story' }, caseDef.story)
    );

    const cluePanel = el(
      'section',
      { class: 'clue-panel', 'aria-label': '线索板' },
      el(
        'div',
        { class: 'panel-head' },
        el('h3', { class: 'panel-title' }, '🔍 线索板'),
        el('span', { class: 'panel-count' }, `已找到 ${revealed}/${caseDef.clues.length} 条`)
      ),
      el(
        'div',
        { class: 'clue-list' },
        caseDef.clues.map((clue, index) => buildClueCard(caseDef, progress, clue, index))
      )
    );

    const suspects = caseDef.suspects;

    const panelNote = solved
      ? '案件已经结案啦！可以再看一看推理过程，或者回到案件列表挑战下一案。'
      : allRevealed
        ? '线索齐了！被排除的嫌疑人打了 ✗，剩下的那位就是真凶——点「指认 TA」结案吧。'
        : `还差 ${caseDef.clues.length - revealed} 条线索。找齐线索后，才能指认嫌疑人哦。`;

    const suspectPanel = el(
      'section',
      { class: 'suspect-panel', 'aria-label': '嫌疑人' },
      el(
        'div',
        { class: 'panel-head' },
        el('h3', { class: 'panel-title' }, '🕵 嫌疑人'),
        el('span', { class: 'panel-count' }, allRevealed && !solved ? '可以指认啦' : `${caseDef.suspects.length} 位`)
      ),
      el('p', { class: `suspect-panel-note${allRevealed && !solved ? ' is-ready' : ''}` }, panelNote),
      el(
        'div',
        { class: 'suspect-grid' },
        suspects.map((suspect) => buildSuspectCard(caseDef, progress, suspect, allRevealed))
      )
    );

    const section = el(
      'section',
      { class: `case-view case-view--${caseDef.tone}` },
      head,
      el('div', { class: 'case-board' }, cluePanel, suspectPanel)
    );
    if (solved) section.append(buildVerdict(caseDef, progress));
    return section;
  }

  /* ------------------------------------------------------------------ */
  /* 渲染入口                                                            */
  /* ------------------------------------------------------------------ */

  function renderAll(preserveScroll = false) {
    const scrollY = window.scrollY;
    updateHud();
    const activeCase = view === 'case' && activeCaseId ? getCase(activeCaseId) : null;
    if (activeCase) {
      container.replaceChildren(buildCaseView(activeCase));
    } else {
      view = 'list';
      activeCaseId = null;
      container.replaceChildren(buildCaseList());
    }
    if (preserveScroll) window.scrollTo(0, scrollY);
  }

  /* ------------------------------------------------------------------ */
  /* 交互                                                                */
  /* ------------------------------------------------------------------ */

  function openCase(caseId) {
    if (destroyed) return;
    const caseDef = getCase(caseId);
    if (!caseDef) return;
    if (!isCaseUnlocked(state, caseId)) {
      ctx.audio.play('wrong');
      showToast('先解开上一件案子，这起案件才会解锁哦');
      return;
    }
    if (!ready) {
      showToast('档案还在整理中，稍等一下～');
      return;
    }
    ctx.audio.unlock();
    ctx.audio.play('click');
    view = 'case';
    activeCaseId = caseId;
    accusedWrongId = null;
    accusedWrongHint = '';
    renderAll();
    window.scrollTo(0, 0);
  }

  function backToList() {
    if (destroyed) return;
    ctx.audio.play('click');
    view = 'list';
    activeCaseId = null;
    accusedWrongId = null;
    accusedWrongHint = '';
    renderAll();
    window.scrollTo(0, 0);
  }

  function startClue(caseId, clueIndex) {
    if (destroyed || !ready || quizCard.isOpen) return;
    const caseDef = getCase(caseId);
    const progress = state.cases[caseId];
    if (!caseDef || !progress || progress.solved || progress.revealed[clueIndex]) return;
    const clue = caseDef.clues[clueIndex];
    if (!clue) return;
    const question = decks?.[clue.subject]?.next() ?? clue.question;
    const subjectName = SUBJECT_NAMES[question.subject] ?? SUBJECT_NAMES[clue.subject] ?? '小';
    ctx.audio.unlock();
    ctx.audio.play('click');

    quizCard.open({
      question,
      kicker: '寻找线索',
      lead: `解开这道${subjectName}题，就能找到第 ${clueIndex + 1} 条线索。第一次就答对，还能拿到 1 颗推理星！`,
      dismissible: true,
      dismissLabel: '先不找',
      continueLabel: '收下线索',
      onDone: (result) => {
        if (destroyed) return;
        reportQuestionResult(question, result.correct);
        const res = recordClueResult(state, caseId, clueIndex, result.correct);
        if (!res.ok) return;
        persist();
        updateHud();
        renderAll(true);
        if (res.allRevealed) {
          ctx.audio.play('unlock');
          showToast('🎉 3 条线索都找到了！根据推理，指出真正的嫌疑人吧', 3600);
        } else if (res.correct) {
          ctx.audio.play('star');
          showToast(`🔍 找到线索 ${clueIndex + 1}，推理星 +1！还差 ${caseDef.clues.length - res.revealedCount} 条线索`);
        } else {
          showToast(`线索 ${clueIndex + 1} 找到了！不过第一次没答对，这条线索拿不到推理星～`, 3200);
        }
      }
    });
  }

  function handleAccuse(caseId, suspectId) {
    if (destroyed || !ready) return;
    ctx.audio.unlock();
    const res = accuseSuspect(state, caseId, suspectId);
    if (!res.ok) {
      if (res.reason === 'clues-pending') {
        ctx.audio.play('wrong');
        showToast('先把 3 条线索找齐，才能指认嫌疑人哦');
      }
      return;
    }
    persist();
    if (res.correct) {
      accusedWrongId = null;
      accusedWrongHint = '';
      ctx.audio.play('finish');
      renderAll(true);
      showToast(`🎉 结案！真凶就是${res.culprit.name}`, 3200);
      if (res.allSolved) {
        if (toastTimer) clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
          if (!destroyed) showToast(`🏅 四起案件全部告破！你拿到了 ${totalStars(state)}/${TOTAL_STARS} 颗推理星，太厉害了！`, 4600);
        }, 3400);
      }
      return;
    }

    accusedWrongId = suspectId;
    accusedWrongHint = res.hint;
    ctx.audio.play('wrong');
    updateHud();
    renderAll(true);
    showToast('这位不是真凶哦，看看卡片上的小提示，再想一想～', 2800);
  }

  /* ------------------------------------------------------------------ */
  /* 初始化                                                              */
  /* ------------------------------------------------------------------ */

  async function init() {
    const [saved, bank] = await Promise.all([
      loadGameState(GAME_ID, normalizeDetectiveState).catch((error) => {
        if (!destroyed) console.warn('读取侦探社进度失败，先使用默认进度。', error);
        return null;
      }),
      loadQuestionBank().catch(() => null)
    ]);
    if (destroyed) return;
    if (saved) state = saved;
    if (bank) {
      const grade = ctx.settings.grade;
      const editions = ctx.settings.editions;
      decks = {
        chinese: createQuestionDeck(bank, { grade, subjects: ['chinese'], editions }),
        math: createQuestionDeck(bank, { grade, subjects: ['math'], editions }),
        english: createQuestionDeck(bank, { grade, subjects: ['english'], editions })
      };
    }
    ready = true;
    renderAll();
  }

  renderAll();
  init();

  return {
    destroy() {
      destroyed = true;
      if (toastTimer) clearTimeout(toastTimer);
      quizCard.destroy();
      document.body.classList.remove('qcard-open');
    }
  };
}
