/**
 * 首批 10 名同学的确定性外观配置（座位顺序：后排 0–2、中排 3–5、前排 6–9）。
 */
export const STUDENTS = [
  {
    id: 'xiaoman',
    name: '小满',
    hair: 'short',
    hairColor: '#2f2a25',
    skin: '#e9c8aa',
    shirt: '#34d399',
    glasses: false,
    armSide: 1
  },
  {
    id: 'kexin',
    name: '可心',
    hair: 'bob',
    hairColor: '#4a362b',
    skin: '#f0d3b8',
    shirt: '#fb7185',
    glasses: false,
    armSide: -1
  },
  {
    id: 'yinuo',
    name: '一诺',
    hair: 'short',
    hairColor: '#332c27',
    skin: '#d9b08c',
    shirt: '#60a5fa',
    glasses: true,
    armSide: 1
  },
  {
    id: 'zihan',
    name: '子涵',
    hair: 'ponytail',
    hairColor: '#3b2e28',
    skin: '#efcdb0',
    shirt: '#fbbf24',
    glasses: false,
    armSide: -1
  },
  {
    id: 'haohao',
    name: '浩浩',
    hair: 'buzz',
    hairColor: '#2a2522',
    skin: '#d8a67e',
    shirt: '#2dd4bf',
    glasses: false,
    armSide: 1
  },
  {
    id: 'duoduo',
    name: '朵朵',
    hair: 'buns',
    hairColor: '#513a2d',
    skin: '#f2d6bc',
    shirt: '#f472b6',
    glasses: false,
    armSide: -1
  },
  {
    id: 'jiajia',
    name: '嘉嘉',
    hair: 'bob',
    hairColor: '#33271f',
    skin: '#e4be9b',
    shirt: '#a78bfa',
    glasses: false,
    armSide: 1
  },
  {
    id: 'chenxi',
    name: '晨曦',
    hair: 'long',
    hairColor: '#3c2d25',
    skin: '#f0cfb1',
    shirt: '#fb923c',
    glasses: true,
    armSide: -1
  },
  {
    id: 'azhe',
    name: '阿哲',
    hair: 'short',
    hairColor: '#241f1c',
    skin: '#cfa27c',
    shirt: '#a3e635',
    glasses: false,
    armSide: 1
  },
  {
    id: 'yueyue',
    name: '悦悦',
    hair: 'ponytail',
    hairColor: '#453128',
    skin: '#f1d3b6',
    shirt: '#38bdf8',
    glasses: false,
    armSide: -1
  }
];

export const STUDENT_COUNT = 10;
export const ROSTER = [
  ...STUDENTS,
  ...'安安 星辰 小禾 沐晴 乐乐 可乐 松松 远航 小鹿 佳音'.split(' ').map((name, i) => ({
    ...STUDENTS[(i + 3) % 10],
    id: 'guest-' + i,
    name,
    glasses: i % 3 === 0,
    shirt: [
      '#986ee6',
      '#eb7676',
      '#65bfee',
      '#62c8ba',
      '#ffb457',
      '#5079e2',
      '#89be53',
      '#f272b6',
      '#ff9849',
      '#1ea99f'
    ][i],
    hairColor: i % 2 ? '#693e37' : '#292238'
  }))
];
export function drawRoster(rng = Math.random) {
  const pool = ROSTER.slice();
  return Array.from({ length: STUDENT_COUNT }, () => pool.splice(Math.floor(rng() * pool.length), 1)[0]);
}
