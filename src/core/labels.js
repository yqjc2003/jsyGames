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
