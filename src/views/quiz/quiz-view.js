import { clamp, clear, el } from '../../core/dom.js';
import {
  EDITION_NAMES,
  EDITION_PRESETS,
  GRADE_NAMES,

  SUBJECT_LIST,
  SUBJECT_NAMES,
  editionsForPreset,
  presetForEditions
} from '../../core/labels.js';
import { getQuizBest, recordQuizBest } from '../../core/storage.js';
import { reportQuestionResult } from '../../core/question-pool.js';
import { drawRoster } from './students.js';
import { createRound, judge, summarizeRound } from './logic.js';
import { createClassroom } from './room.js';

const ROUND_SIZE = 5;

function letterFor(index) {
  return String.fromCharCode(65 + index);
}

export function mountQuiz(root, ctx) {
  let destroyed = false;
  let viewState = 'prep'; // prep | class | summary
  let roster;
  const selectedGrade = ctx.settings.grade;
  let selectedSubject = 'math';

  let bank = null;
  let bankLoading = false;
  let bankError = null;
  let bankRequestId = 0;

  let round = null;
  let sessionUsed = new Map();
  let questionIndex = 0;
  let phase = 'prep'; // prep | questioning | handsRaised | calling | judging | feedback
  let results = [];
  let selectedStudent = null;
  let currentOptionEls = [];

  let classroom = null;
  let phaseTimers = new Set();
  let phaseToken = 0;
  let toastTimer = null;
  let summaryBusy = false;

  /* ------------------------------------------------------------------ */
  /* 音效开关（准备页顶栏）                                               */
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

  /* ------------------------------------------------------------------ */
  /* 准备页                                                              */
  /* ------------------------------------------------------------------ */


  const editionButtons = EDITION_PRESETS.map((preset) => {
    const button = el(
      'button',
      {
        type: 'button',
        class: 'seg-btn',
        role: 'radio',
        'aria-checked': String(preset.id === presetForEditions(ctx.settings.editions)),
        dataset: { edition: preset.id },
        onclick: () => selectEdition(preset.id)
      },
      preset.name
    );
    return { id: preset.id, button };
  });

  const subjectCards = SUBJECT_LIST.map((subject) => {
    const countEl = el('span', { class: 'subject-count' }, '0 题可用');
    const bestEl = el('span', { class: 'subject-best' }, '');
    const card = el(
      'button',
      {
        type: 'button',
        class: 'subject-card',
        role: 'radio',
        'aria-checked': String(subject.id === selectedSubject),
        dataset: { subject: subject.id },
        onclick: () => selectSubject(subject.id)
      },
      el(
        'span',
        { class: 'subject-head' },
        el('span', { class: 'subject-name' }, subject.name),
        el('span', { class: 'subject-en' }, subject.en)
      ),
      countEl,
      bestEl
    );
    return { id: subject.id, card, countEl, bestEl };
  });

  const prepNote = el('p', { class: 'prep-note', id: 'prep-note' }, '正在读取题库…');
  const retryBankButton = el(
    'button',
    {
      type: 'button',
      class: 'btn btn-sm',
      hidden: true,
      onclick: () => {
        ctx.audio.play('click');
        fetchBank();
      }
    },
    '重新读取'
  );
  const startQuizButton = el(
    'button',
    {
      type: 'button',
      class: 'btn btn-primary btn-start-quiz',
      disabled: true,
      onclick: () => {
        ctx.audio.unlock();
        ctx.audio.play('click');
        startClass();
      }
    },
    '开始上课'
  );

  const prepSection = el(
    'section',
    { class: 'quiz-prep-view' },
    el(
      'header',
      { class: 'topbar topbar--bordered' },
      el('a', { class: 'back-link', href: '#/' }, '← 返回首页'),
      el('span', { class: 'topbar-page-title' }, '老师点名'),
      el('div', { class: 'topbar-right' }, soundButton)
    ),
    el(
      'main',
      { class: 'quiz-main quiz-prep' },
      el(
        'div',
        { class: 'page-head' },
        el('p', { class: 'eyebrow' }, '游戏 02 · 老师点名'),
        el('h1', { class: 'page-title' }, '今天由你来点名'),
        el(
          'p',
          { class: 'page-desc' },
          '先看题目，再点一位举手的同学。听完他的回答，由你判断对错——当一回眼尖的老师。'
        )
      ),
      el(
        'section',
        { class: 'quiz-setup', 'aria-label': '课堂设置' },
        el(
          'div',
          { class: 'setup-block' },
          el(
            'div',
            { class: 'prep-label-row' },
            el('h2', { class: 'block-label', id: 'quiz-edition-label' }, '选择教材'),
            el('span', { class: 'block-hint' }, '数学与英语按教材版本分别出题，语文统一统编版')
          ),
          el(
            'div',
            { class: 'grade-row', role: 'radiogroup', 'aria-labelledby': 'quiz-edition-label' },
            editionButtons.map((item) => item.button)
          )
        ),
        el(
          'div',
          { class: 'setup-block' },
          el(
            'div',
            { class: 'prep-label-row' },
            el('h2', { class: 'block-label', id: 'quiz-subject-label' }, '选择科目'),
            el('span', { class: 'block-hint' }, '数字是当前年级可用的题目数量')
          ),
          el(
            'div',
            { class: 'subject-grid', role: 'radiogroup', 'aria-labelledby': 'quiz-subject-label' },
            subjectCards.map((item) => item.card)
          )
        ),
        el('div', { class: 'prep-note-row' }, prepNote, retryBankButton),
        el(
          'div',
          { class: 'prep-actions' },
          startQuizButton,
          el('span', { class: 'prep-tip' }, '每局最多 5 题 · 每题 3–5 位同学举手 · 答错也没关系')
        )
      )
    )
  );

  /* ------------------------------------------------------------------ */
  /* 课堂                                                                */
  /* ------------------------------------------------------------------ */

  const scoreEl = el('span', { class: 'quiz-score', 'aria-live': 'polite' }, '判断正确 0');
  const questionMetaEl = el('p', { class: 'question-meta' }, '');
  const questionStemEl = el('h2', { class: 'question-stem' }, '');
  const optionsGridEl = el('div', { class: 'options-grid' });

  const bubbleNameEl = el('strong', { class: 'bubble-name' }, '');
  const bubbleTextEl = el('span', { class: 'bubble-text' }, '');
  const answerBubble = el(
    'div',
    { class: 'answer-bubble', id: 'answer-bubble', 'aria-live': 'polite', hidden: true },
    bubbleNameEl,
    bubbleTextEl
  );

  const classroomCanvas = el('canvas', {
    id: 'classroom-canvas',
    role: 'img',
    'aria-label': '教室里坐着 10 位同学，正在举手回答问题'
  });
  const classroomWrap = el('div', { class: 'classroom-wrap', id: 'classroom-wrap' }, classroomCanvas, answerBubble);

  const feedbackVerdictEl = el('span', { class: 'feedback-verdict' }, '');
  const feedbackDetailEl = el('span', { class: 'feedback-detail' }, '');
  const feedbackAnswerEl = el('p', { class: 'feedback-answer' }, '');
  const feedbackExplainEl = el('p', { class: 'feedback-explain' }, '');
  const feedbackPanel = el(
    'section',
    { class: 'feedback-panel', id: 'feedback-panel', 'aria-live': 'polite', hidden: true },
    el('div', { class: 'feedback-head' }, feedbackVerdictEl, feedbackDetailEl),
    feedbackAnswerEl,
    feedbackExplainEl
  );

  const judgeYesButton = el(
    'button',
    {
      type: 'button',
      class: 'judge-btn judge-yes',
      onclick: () => handleJudge(true)
    },
    '答对了'
  );
  const judgeNoButton = el(
    'button',
    {
      type: 'button',
      class: 'judge-btn judge-no',
      onclick: () => handleJudge(false)
    },
    '答错了'
  );
  const judgeRow = el('div', { class: 'judge-row', hidden: true }, judgeYesButton, judgeNoButton);

  const nextButton = el(
    'button',
    {
      type: 'button',
      class: 'btn btn-primary next-btn',
      onclick: () => nextQuestion()
    },
    '下一题 →'
  );
  const nextRow = el('div', { class: 'next-row', hidden: true }, nextButton);
  const hintLine = el('p', { class: 'hint-line', 'aria-live': 'polite' }, '');

  const leaveClassButton = el(
    'button',
    {
      type: 'button',
      class: 'back-link',
      onclick: () => {
        ctx.audio.play('click');
        goPrep({ refresh: true });
      }
    },
    '← 退出课堂'
  );

  const classSection = el(
    'section',
    { class: 'quiz-class-view', hidden: true },
    el(
      'header',
      { class: 'topbar topbar--wide topbar--compact quiz-topbar' },
      leaveClassButton,
      el('span', { class: 'topbar-center' }, '老师点名'),
      el('div', { class: 'topbar-right' }, scoreEl)
    ),
    el(
      'main',
      { class: 'quiz-stage' },
      el(
        'section',
        { class: 'question-panel', id: 'question-panel' },
        questionMetaEl,
        questionStemEl,
        optionsGridEl
      ),
      el('div', { class: 'classroom-layout' }, classroomWrap),
      el('div', { class: 'quiz-side' }, feedbackPanel, el('div', { class: 'quiz-actions' }, hintLine, judgeRow, nextRow))
    )
  );

  /* ------------------------------------------------------------------ */
  /* 结算                                                                */
  /* ------------------------------------------------------------------ */

  const summaryEyebrowEl = el('p', { class: 'eyebrow' }, '');
  const summaryScoreEl = el('h1', { class: 'summary-score' }, '');
  const summaryDotsEl = el('div', { class: 'summary-dots', 'aria-label': '每题判断结果' });
  const summaryMessageEl = el('p', { class: 'summary-message' }, '');
  const summaryBestEl = el('p', { class: 'summary-best' }, '');

  const retryRoundButton = el(
    'button',
    {
      type: 'button',
      class: 'btn btn-primary',
      onclick: () => retrySameConfig()
    },
    '再来一局'
  );
  const changeSubjectButton = el(
    'button',
    {
      type: 'button',
      class: 'btn',
      onclick: () => {
        if (summaryBusy) return;
        ctx.audio.play('click');
        goPrep({ refresh: true });
      }
    },
    '换个科目'
  );

  const summarySection = el(
    'section',
    { class: 'quiz-summary-view', hidden: true },
    el(
      'header',
      { class: 'topbar topbar--bordered' },
      el('a', { class: 'back-link', href: '#/' }, '← 返回首页'),
      el('span', { class: 'topbar-page-title' }, '课堂小结'),
      el('div', { class: 'topbar-right' })
    ),
    el(
      'main',
      { class: 'quiz-main quiz-summary' },
      el(
        'section',
        { class: 'summary-panel' },
        summaryEyebrowEl,
        summaryScoreEl,
        summaryDotsEl,
        summaryMessageEl,
        summaryBestEl,
        el(
          'div',
          { class: 'summary-actions' },
          retryRoundButton,
          changeSubjectButton,
          el('a', { class: 'btn btn-ghost', href: '#/' }, '回首页')
        )
      )
    )
  );

  clear(root);
  root.append(prepSection, classSection, summarySection);

  /* ------------------------------------------------------------------ */
  /* 题库与准备页渲染                                                     */
  /* ------------------------------------------------------------------ */

  function questionsFor(subject, grade) {
    if (!bank || !Array.isArray(bank.questions)) return [];
    const wantedEdition = ctx.settings.editions?.[subject] ?? 'rjb';
    return bank.questions.filter(
      (question) =>
        question &&
        question.subject === subject &&
        question.grade === grade &&
        (question.edition ?? 'rjb') === wantedEdition
    );
  }

  function ensureValidSubject() {
    if (!bank) return;
    if (questionsFor(selectedSubject, selectedGrade).length > 0) return;
    const alternative = SUBJECT_LIST.find((subject) => questionsFor(subject.id, selectedGrade).length > 0);
    if (alternative) selectedSubject = alternative.id;
  }

  function updatePrepNote() {
    if (bankLoading) {
      prepNote.textContent = '正在读取题库…';
      prepNote.className = 'prep-note';
      retryBankButton.hidden = true;
      return;
    }
    if (bankError) {
      prepNote.textContent = '题库读取失败，请确认服务已启动，然后点“重新读取”。';
      prepNote.className = 'prep-note is-error';
      retryBankButton.hidden = false;
      return;
    }
    retryBankButton.hidden = true;
    const pool = questionsFor(selectedSubject, selectedGrade).length;
    let text;
    let tone = '';
    if (pool === 0) {
      text = '该年级该科目暂无题目，可切换其他科目，或用 MCP 导入题库。';
      tone = ' is-empty';
    } else if (pool < ROUND_SIZE) {
      text = `当前题池有 ${pool} 道题，本局将全部抽取。`;
    } else {
      text = '当前题池题目充足，本局随机抽取 5 道。';
    }
    prepNote.textContent = text;
    prepNote.className = `prep-note${tone}`;
  }

  function renderPrep() {
    const activePreset = presetForEditions(ctx.settings.editions);
    for (const item of editionButtons) {
      item.button.setAttribute('aria-checked', String(item.id === activePreset));
    }
    for (const item of subjectCards) {
      const count = questionsFor(item.id, selectedGrade).length;
      item.card.setAttribute('aria-checked', String(item.id === selectedSubject));
      item.countEl.textContent = `${count} 题可用`;
      item.countEl.classList.toggle('is-zero', count === 0);
      const best = getQuizBest(item.id, selectedGrade);
      item.bestEl.textContent = best ? `最佳 ${best.correct} / ${best.total}` : '最佳 —';
    }
    updatePrepNote();
    const pool = questionsFor(selectedSubject, selectedGrade).length;
    startQuizButton.disabled = bankLoading || Boolean(bankError) || !bank || pool === 0;
  }

  function selectEdition(presetId) {
    if (!EDITION_PRESETS.some((preset) => preset.id === presetId)) return;
    ctx.updateSettings({ editions: editionsForPreset(presetId) });
    sessionUsed.clear();
    ensureValidSubject();
    renderPrep();
    ctx.audio.play('click');
  }

  function selectSubject(subjectId) {
    if (!SUBJECT_LIST.some((subject) => subject.id === subjectId)) return;
    selectedSubject = subjectId;
    renderPrep();
    ctx.audio.play('click');
  }

  async function fetchBank(options = {}) {
    const { autoSwitchSubject = true } = options;
    const requestId = (bankRequestId += 1);
    bankLoading = true;
    bankError = null;
    if (viewState === 'prep') renderPrep();

    try {
      const response = await fetch('/data/questions.json', { cache: 'no-store' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (!data || !Array.isArray(data.questions)) throw new Error('题库格式错误');
      if (destroyed || requestId !== bankRequestId) return false;
      bank = data;
      if (autoSwitchSubject) ensureValidSubject();
      return true;
    } catch (error) {
      if (destroyed || requestId !== bankRequestId) return false;
      bank = null;
      bankError = error?.message ?? String(error);
      return false;
    } finally {
      if (!destroyed && requestId === bankRequestId) {
        bankLoading = false;
        if (viewState === 'prep') renderPrep();
      }
    }
  }

  /* ------------------------------------------------------------------ */
  /* 课堂流程                                                            */
  /* ------------------------------------------------------------------ */

  function showSection(name) {
    viewState = name;
    prepSection.hidden = name !== 'prep';
    classSection.hidden = name !== 'class';
    summarySection.hidden = name !== 'summary';
  }

  function currentItem() {
    return round && round.items[questionIndex] ? round.items[questionIndex] : null;
  }

  function clearPhaseTimers() {
    for (const timer of phaseTimers) clearTimeout(timer);
    phaseTimers.clear();
    phaseToken += 1;
  }

  function schedule(fn, delay) {
    const token = phaseToken;
    const timer = setTimeout(() => {
      phaseTimers.delete(timer);
      if (destroyed || token !== phaseToken) return;
      fn();
    }, delay);
    phaseTimers.add(timer);
    return timer;
  }

  function clearToastTimer() {
    if (toastTimer !== null) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
  }

  function hintForPhase() {
    switch (phase) {
      case 'questioning':
        return '看看谁举手了…';
      case 'handsRaised':
        return '点一位举手的同学来回答。';
      case 'calling':
        return '同学正在回答…';
      case 'judging':
        return '他答得对吗？听完再判断。';
      case 'feedback':
        return '判定已记录，看看正确答案和解析。';
      default:
        return '';
    }
  }

  function updateHint() {
    hintLine.textContent = hintForPhase();
    hintLine.classList.remove('is-toast');
  }

  function showToast(text) {
    clearToastTimer();
    hintLine.textContent = text;
    hintLine.classList.add('is-toast');
    const token = phaseToken;
    toastTimer = setTimeout(() => {
      toastTimer = null;
      if (destroyed || token !== phaseToken) return;
      updateHint();
    }, 1350);
  }

  function setPhase(nextPhase) {
    phase = nextPhase;
    clearToastTimer();
    if (nextPhase !== 'handsRaised') classroom?.setHovered(null);
    updateHint();
    judgeRow.hidden = nextPhase !== 'judging';
    nextRow.hidden = nextPhase !== 'feedback';
    if (nextPhase === 'feedback') {
      nextButton.textContent = questionIndex + 1 < (round?.count ?? 0) ? '下一题 →' : '看结果 →';
      nextButton.focus({ preventScroll: true });
    } else if (nextPhase === 'judging') {
      judgeYesButton.focus({ preventScroll: true });
    }
  }

  function destroyClassroom() {
    if (classroom) {
      classroom.destroy();
      classroom = null;
    }
  }

  function ensureClassroom() {
    if (!classroom) {
      classroom = createClassroom(classroomCanvas, {
        roster, onResize: () => positionBubble()
      });
      classroom.resize();
    }
    return classroom;
  }

  function startClass() {
    if (!bank) return;
    const fullPool = questionsFor(selectedSubject, selectedGrade);
    if (fullPool.length === 0) {
      renderPrep();
      return;
    }
    const key = `${selectedGrade}:${selectedSubject}`;
    let used = sessionUsed.get(key);
    if (!used) {
      used = new Set();
      sessionUsed.set(key, used);
    }
    let remaining = fullPool.filter((question) => !used.has(question.id));
    if (remaining.length === 0) {
      used.clear();
      remaining = fullPool;
    }
    const nextRound = createRound(remaining, {
      grade: selectedGrade,
      subject: selectedSubject,
      count: ROUND_SIZE,
      rng: Math.random
    });
    if (nextRound.count === 0) {
      renderPrep();
      return;
    }
    for (const item of nextRound.items) {
      if (typeof item.question.id === 'string') used.add(item.question.id);
    }

    destroyClassroom(); roster=drawRoster(); round = nextRound;
    questionIndex = 0;
    results = [];
    selectedStudent = null;
    summaryBusy = false;
    scoreEl.textContent = '判断正确 0';

    showSection('class');
    window.scrollTo(0, 0);
    ensureClassroom();
    startQuestion();
  }

  function renderQuestion() {
    const item = currentItem();
    if (!item) return;
    const q = item.question;
    const editionName = EDITION_NAMES[ctx.settings.editions?.[selectedSubject] ?? 'rjb'] ?? '';
    questionMetaEl.textContent = `第 ${questionIndex + 1} / ${round.count} 题 · ${GRADE_NAMES[selectedGrade]} · ${SUBJECT_NAMES[selectedSubject]} · ${editionName}`;
    questionStemEl.textContent = q.stem;

    clear(optionsGridEl);
    currentOptionEls = q.options.map((text, index) => {
      const option = el(
        'div',
        { class: 'option', dataset: { index: String(index) } },
        el('span', { class: 'option-letter' }, letterFor(index)),
        el('span', { class: 'option-text' }, text),
        el('span', { class: 'option-tag' }, '正确答案')
      );
      optionsGridEl.appendChild(option);
      return option;
    });
  }

  function updateScore() {
    const correct = results.filter((result) => result.judgedRight).length;
    scoreEl.textContent = `判断正确 ${correct}`;
  }

  function startQuestion() {
    clearPhaseTimers();
    clearToastTimer();
    selectedStudent = null;
    answerBubble.hidden = true;
    feedbackPanel.hidden = true;
    classroom?.setHovered(null);
    classroom?.reset();

    const item = currentItem();
    if (!item) return;
    renderQuestion();
    setPhase('questioning');

    schedule(() => {
      if (phase !== 'questioning') return;
      classroom?.setRaised(item.raising);
      ctx.audio.play('raise');
      schedule(() => {
        if (phase !== 'questioning') return;
        setPhase('handsRaised');
      }, 360);
    }, 520);
  }

  function positionBubble() {
    if (answerBubble.hidden || selectedStudent === null || !classroom) return;
    const wrapWidth = classroomWrap.clientWidth;
    if (wrapWidth <= 0) return;
    const anchor = classroom.getStudentAnchor(selectedStudent);
    const bubbleWidth = answerBubble.offsetWidth || 160;
    const half = bubbleWidth / 2;
    const minCenter = half + 8;
    const maxCenter = Math.max(minCenter, wrapWidth - half - 8);
    const left = clamp(anchor.x, minCenter, maxCenter);
    const top = Math.max(answerBubble.offsetHeight + 3, anchor.y - 7);
    answerBubble.style.left = `${left}px`;
    answerBubble.style.top = `${top}px`;
  }

  function callStudent(studentId) {
    const item = currentItem();
    if (!item) return;
    clearPhaseTimers();
    clearToastTimer();
    selectedStudent = studentId;
    classroom?.setHovered(null);
    classroom?.selectStudent(studentId);

    const index = item.studentAnswerIndex;
    bubbleNameEl.textContent = roster[studentId]?.name ?? '同学';
    bubbleTextEl.textContent = `：我选 ${letterFor(index)}，${item.question.options[index]}`;
    answerBubble.hidden = false;
    positionBubble();

    setPhase('calling');
    ctx.audio.play('click');

    schedule(() => {
      if (phase !== 'calling') return;
      setPhase('judging');
    }, 380);
  }

  function renderFeedback(result, item) {
    const q = item.question;
    const correctLetter = letterFor(q.answer);
    const correctText = q.options[q.answer];

    feedbackPanel.hidden = false;
    feedbackPanel.classList.toggle('is-right', result.judgedRight);
    feedbackPanel.classList.toggle('is-wrong', !result.judgedRight);
    feedbackVerdictEl.textContent = result.judgedRight ? '判断正确 +1' : '判断错误';
    feedbackDetailEl.textContent = result.studentWasCorrect ? '这位同学其实答对了' : '这位同学其实答错了';
    feedbackAnswerEl.textContent = `正确答案：${correctLetter}. ${correctText}`;
    const explain = typeof q.explain === 'string' ? q.explain.trim() : '';
    feedbackExplainEl.textContent = explain ? `解析：${explain}` : '解析：这道题还没有写解析。';

    currentOptionEls.forEach((optionEl, index) => {
      optionEl.classList.toggle('is-correct', index === q.answer);
    });
  }

  function handleJudge(playerSaysCorrect) {
    if (phase !== 'judging' || selectedStudent === null) return;
    const item = currentItem();
    if (!item) return;

    const verdict = judge(playerSaysCorrect, item.label);
    reportQuestionResult(item.question, verdict.judgedRight);
    const result = {
      judgedRight: verdict.judgedRight,
      studentWasCorrect: verdict.studentWasCorrect,
      playerSaysCorrect: Boolean(playerSaysCorrect),
      label: item.label,
      studentIndex: selectedStudent,
      studentAnswerIndex: item.studentAnswerIndex,
      questionId: item.question.id
    };
    results.push(result);
    updateScore();
    renderFeedback(result, item);
    if (verdict.judgedRight) ctx.audio.play('correct');
    else ctx.audio.play('wrong');
    setPhase('feedback');
  }

  function nextQuestion() {
    if (phase !== 'feedback' || !round) return;
    ctx.audio.play('click');
    if (questionIndex + 1 < round.count) {
      questionIndex += 1;
      startQuestion();
    } else {
      finishRound();
    }
  }

  function renderSummary(summary) {
    summaryEyebrowEl.textContent = `${GRADE_NAMES[summary.grade]} · ${SUBJECT_NAMES[summary.subject]} · 下课啦`;
    summaryScoreEl.textContent = `判断正确 ${summary.correct} / ${summary.total}`;
    clear(summaryDotsEl);
    results.forEach((result, index) => {
      const dot = el(
        'span',
        {
          class: `dot ${result.judgedRight ? 'is-right' : 'is-wrong'}`,
          title: `第 ${index + 1} 题：${result.judgedRight ? '判断正确' : '判断错误'}`,
          'aria-label': `第 ${index + 1} 题：${result.judgedRight ? '判断正确' : '判断错误'}`
        },
        String(index + 1)
      );
      summaryDotsEl.appendChild(dot);
    });
    summaryMessageEl.textContent = summary.message;
    if (summary.best?.isNewBest) {
      summaryBestEl.textContent = '刷新了这个科目的最佳成绩。';
    } else if (summary.best?.entry) {
      summaryBestEl.textContent = `最佳成绩：${summary.best.entry.correct} / ${summary.best.entry.total}`;
    } else {
      summaryBestEl.textContent = '';
    }
  }

  function finishRound() {
    clearPhaseTimers();
    clearToastTimer();
    classroom?.setHovered(null);
    destroyClassroom();

    const summary = summarizeRound(results);
    const best = recordQuizBest(selectedSubject, selectedGrade, summary.correct, summary.total);
    const fullSummary = {
      ...summary,
      grade: selectedGrade,
      subject: selectedSubject,
      best
    };
    renderSummary(fullSummary);
    showSection('summary');
    window.scrollTo(0, 0);
  }

  function goPrep(options = {}) {
    const { refresh = true } = options;
    clearPhaseTimers();
    clearToastTimer();
    destroyClassroom();
    round = null;
    results = [];
    selectedStudent = null;
    phase = 'prep';
    answerBubble.hidden = true;
    feedbackPanel.hidden = true;
    summaryBusy = false;
    showSection('prep');
    renderPrep();
    window.scrollTo(0, 0);
    if (refresh) fetchBank();
  }

  function setSummaryBusy(busy) {
    summaryBusy = busy;
    retryRoundButton.disabled = busy;
    changeSubjectButton.disabled = busy;
  }

  async function retrySameConfig() {
    if (summaryBusy) return;
    ctx.audio.unlock();
    ctx.audio.play('click');
    setSummaryBusy(true);
    const ok = await fetchBank({ autoSwitchSubject: false });
    if (destroyed) return;
    setSummaryBusy(false);
    if (ok && bank && questionsFor(selectedSubject, selectedGrade).length > 0) {
      startClass();
    } else {
      goPrep({ refresh: false });
    }
  }

  /* ------------------------------------------------------------------ */
  /* 教室 Canvas 交互                                                    */
  /* ------------------------------------------------------------------ */

  function canvasPoint(event) {
    const rect = classroomCanvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * classroomCanvas.clientWidth / rect.width,
      y: (event.clientY - rect.top) * classroomCanvas.clientHeight / rect.height
    };
  }

  function onCanvasMove(event) {
    if (!classroom) return;
    if (phase !== 'handsRaised') {
      classroom.setHovered(null);
      return;
    }
    const item = currentItem();
    if (!item) return;
    const point = canvasPoint(event);
    const hit = classroom.hitTest(point.x, point.y);
    const highlight = hit !== null && item.raising.includes(hit) ? hit : null;
    classroom.setHovered(highlight);
  }

  function onCanvasLeave() {
    classroom?.setHovered(null);
  }

  function onCanvasClick(event) {
    if (!classroom) return;
    if (phase !== 'handsRaised' && phase !== 'questioning') return;
    const item = currentItem();
    if (!item) return;
    const point = canvasPoint(event);
    const hit = classroom.hitTest(point.x, point.y);
    if (hit === null) return;
    if (phase === 'handsRaised' && item.raising.includes(hit)) {
      callStudent(hit);
    } else {
      showToast('这位同学没举手哦');
    }
  }

  classroomCanvas.addEventListener('mousemove', onCanvasMove);
  classroomCanvas.addEventListener('mouseleave', onCanvasLeave);
  classroomCanvas.addEventListener('click', onCanvasClick);

  /* ------------------------------------------------------------------ */
  /* 初始化                                                              */
  /* ------------------------------------------------------------------ */

  renderPrep();
  showSection('prep');
  fetchBank();

  return {
    destroy() {
      destroyed = true;
      bankRequestId += 1;
      clearPhaseTimers();
      clearToastTimer();
      destroyClassroom();
      classroomCanvas.removeEventListener('mousemove', onCanvasMove);
      classroomCanvas.removeEventListener('mouseleave', onCanvasLeave);
      classroomCanvas.removeEventListener('click', onCanvasClick);
    }
  };
}
