/**
 * 通用答题卡：四个新玩法共用的答题弹层。
 * 展示题干与选项 → 选择后立刻判定并给出正确答案与解析 → 点「继续」把结果交回玩法。
 */
import { el } from './dom.js';
import { GRADE_NAMES, SUBJECT_NAMES } from './labels.js';

const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F'];

export function createQuizCard({ audio } = {}) {
  let onDone = null;
  let onCancel = null;
  let dismissible = false;
  let answered = false;
  let locked = false;
  let chosenIndex = -1;
  let correctIndex = -1;
  let optionButtons = [];
  let lastFocused = null;

  const badgeEl = el('span', { class: 'qcard-badge' }, '');
  const closeButton = el(
    'button',
    { type: 'button', class: 'qcard-close', 'aria-label': '关闭答题卡' },
    '先不做'
  );
  const leadEl = el('p', { class: 'qcard-lead', hidden: true }, '');
  const stemEl = el('h2', { class: 'qcard-stem', id: 'qcard-stem' }, '');
  const optionsEl = el('div', { class: 'qcard-options', role: 'group', 'aria-label': '选项' });
  const verdictEl = el('p', { class: 'qcard-verdict' }, '');
  const answerEl = el('p', { class: 'qcard-answer' }, '');
  const explainEl = el('p', { class: 'qcard-explain' }, '');
  const continueButton = el('button', { type: 'button', class: 'btn btn-primary qcard-continue' }, '继续');
  const feedbackEl = el(
    'div',
    { class: 'qcard-feedback', hidden: true, 'aria-live': 'polite' },
    verdictEl,
    answerEl,
    explainEl,
    el('div', { class: 'qcard-feedback-actions' }, continueButton)
  );
  const cardEl = el(
    'section',
    { class: 'qcard', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'qcard-stem' },
    el('header', { class: 'qcard-top' }, badgeEl, closeButton),
    leadEl,
    stemEl,
    optionsEl,
    feedbackEl
  );
  const layerEl = el('div', { class: 'qcard-layer', hidden: true }, el('div', { class: 'qcard-backdrop' }), cardEl);

  function handleKeydown(event) {
    if (layerEl.hidden) return;
    const key = event.key;
    if (key === 'Escape') {
      if (dismissible && !answered) {
        event.preventDefault();
        cancel();
      }
      return;
    }
    if (key === 'Enter' && answered) {
      event.preventDefault();
      finish();
      return;
    }
    if (answered || locked) return;
    let index = -1;
    if (/^[1-6]$/.test(key)) index = Number(key) - 1;
    else if (/^[a-fA-F]$/.test(key)) index = key.toLowerCase().charCodeAt(0) - 97;
    if (index >= 0 && index < optionButtons.length) {
      event.preventDefault();
      choose(index);
    }
  }

  function syncCloseVisibility() {
    closeButton.hidden = !dismissible || answered;
  }

  function showFeedback() {
    answered = true;
    syncCloseVisibility();
    const correct = chosenIndex === correctIndex;
    for (let index = 0; index < optionButtons.length; index += 1) {
      const button = optionButtons[index];
      button.disabled = true;
      button.classList.toggle('is-correct', index === correctIndex);
      button.classList.toggle('is-wrong', index === chosenIndex && index !== correctIndex);
      button.classList.toggle('is-dim', index !== correctIndex && index !== chosenIndex);
      const mark = button.querySelector('.qcard-mark');
      if (mark) {
        if (index === correctIndex) mark.textContent = '✓';
        else if (index === chosenIndex) mark.textContent = '✕';
      }
    }
    cardEl.classList.toggle('is-correct', correct);
    cardEl.classList.toggle('is-wrong', !correct);
    verdictEl.textContent = correct ? '答对啦，真棒！' : '差一点，看看解析再出发～';
    const correctText = optionButtons[correctIndex]?.querySelector('.qcard-option-text')?.textContent ?? '';
    answerEl.textContent = `正确答案：${LETTERS[correctIndex] ?? ''}. ${correctText}`;
    const explain = String(currentQuestion?.explain ?? '').trim();
    explainEl.textContent = explain ? `解析：${explain}` : '记住这个知识点，下次一定行！';
    explainEl.hidden = false;
    feedbackEl.hidden = false;
    audio?.play(correct ? 'correct' : 'wrong');
    try {
      continueButton.focus({ preventScroll: true });
    } catch {
      continueButton.focus();
    }
  }

  function choose(index) {
    if (answered || locked || index < 0 || index >= optionButtons.length) return;
    chosenIndex = index;
    showFeedback();
  }

  function finish() {
    if (!answered) return;
    const result = { correct: chosenIndex === correctIndex, chosen: chosenIndex };
    const callback = onDone;
    close();
    callback?.(result);
  }

  function cancel() {
    const callback = onCancel;
    close();
    callback?.();
  }

  continueButton.addEventListener('click', () => {
    audio?.play('click');
    finish();
  });
  closeButton.addEventListener('click', () => {
    audio?.play('click');
    cancel();
  });

  let currentQuestion = null;

  function open(options = {}) {
    const question = options.question;
    if (!question || !Array.isArray(question.options) || question.options.length === 0) return false;
    currentQuestion = question;
    onDone = typeof options.onDone === 'function' ? options.onDone : null;
    onCancel = typeof options.onCancel === 'function' ? options.onCancel : null;
    dismissible = Boolean(options.dismissible);
    answered = false;
    locked = false;
    chosenIndex = -1;
    correctIndex = Number.isInteger(question.answer) ? question.answer : 0;
    if (correctIndex < 0 || correctIndex >= question.options.length) correctIndex = 0;

    lastFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const subjectKey = ['chinese', 'math', 'english'].includes(question.subject) ? question.subject : 'chinese';
    badgeEl.className = `qcard-badge qcard-badge--${subjectKey}`;
    badgeEl.textContent = `${SUBJECT_NAMES[subjectKey] ?? '题目'} · ${GRADE_NAMES[question.grade] ?? ''}`;
    if (options.kicker) {
      badgeEl.textContent = `${options.kicker} · ${badgeEl.textContent}`;
    }

    leadEl.hidden = !options.lead;
    leadEl.textContent = options.lead ?? '';
    stemEl.textContent = question.stem ?? '';
    cardEl.classList.remove('is-correct', 'is-wrong');
    feedbackEl.hidden = true;
    verdictEl.textContent = '';
    answerEl.textContent = '';
    explainEl.textContent = '';
    continueButton.textContent = options.continueLabel || '继续';
    closeButton.textContent = options.dismissLabel || '先不做';
    syncCloseVisibility();

    optionsEl.replaceChildren();
    optionButtons = question.options.map((text, index) => {
      const mark = el('span', { class: 'qcard-mark', 'aria-hidden': 'true' }, '');
      const button = el(
        'button',
        {
          type: 'button',
          class: 'qcard-option',
          dataset: { index: String(index) },
          onclick: () => choose(index)
        },
        el('span', { class: 'qcard-letter', 'aria-hidden': 'true' }, LETTERS[index] ?? String(index + 1)),
        el('span', { class: 'qcard-option-text' }, String(text)),
        mark
      );
      optionsEl.appendChild(button);
      return button;
    });
    optionsEl.classList.toggle('is-long', question.options.some((text) => String(text).length > 14));

    layerEl.hidden = false;
    document.body.classList.add('qcard-open');
    document.addEventListener('keydown', handleKeydown);
    try {
      optionButtons[0]?.focus({ preventScroll: true });
    } catch {
      optionButtons[0]?.focus();
    }
    return true;
  }

  function close() {
    if (layerEl.hidden) return;
    layerEl.hidden = true;
    document.body.classList.remove('qcard-open');
    document.removeEventListener('keydown', handleKeydown);
    currentQuestion = null;
    onDone = null;
    onCancel = null;
    if (lastFocused && typeof lastFocused.focus === 'function' && document.contains(lastFocused)) {
      try {
        lastFocused.focus({ preventScroll: true });
      } catch {
        /* ignore */
      }
    }
    lastFocused = null;
  }

  function destroy() {
    close();
    layerEl.remove();
  }

  document.body.appendChild(layerEl);

  return {
    open,
    close,
    destroy,
    get isOpen() {
      return !layerEl.hidden;
    },
    element: layerEl
  };
}
