export const GRADE_NAMES = {
  1: '一年级',
  2: '二年级',
  3: '三年级',
  4: '四年级',
  5: '五年级',
  6: '六年级'
};

export const GRADE_SHORT = {
  1: '一',
  2: '二',
  3: '三',
  4: '四',
  5: '五',
  6: '六'
};

export const GRADE_OPTIONS = [1, 2, 3, 4, 5, 6];

export const SUBJECT_LIST = [
  { id: 'chinese', name: '语文', en: 'CHINESE' },
  { id: 'math', name: '数学', en: 'MATH' },
  { id: 'english', name: '英语', en: 'ENGLISH' }
];

export const SUBJECT_NAMES = Object.fromEntries(SUBJECT_LIST.map((item) => [item.id, item.name]));

export const EDITION_NAMES = Object.freeze({
  rjb: '人教/统编',
  sjb: '苏教版',
  yl: '译林版'
});

export const EDITION_PRESETS = [
  { id: 'rjb', name: '人教 / PEP 版', math: 'rjb', english: 'rjb' },
  { id: 'jiangsu', name: '苏教 / 译林版', math: 'sjb', english: 'yl' }
];

export function editionsForPreset(presetId) {
  const preset = EDITION_PRESETS.find((item) => item.id === presetId) ?? EDITION_PRESETS[0];
  return { chinese: 'rjb', math: preset.math, english: preset.english };
}

export function presetForEditions(editions) {
  const match = EDITION_PRESETS.find(
    (item) => item.math === editions?.math && item.english === editions?.english
  );
  return match ? match.id : 'rjb';
}
