import { ROSTER } from './students.js';

const ink = '#543b49';
const paper = '#fffdf1';
const coats = [
  ['#ffbd62', '#d57b35'],
  ['#fff9ed', '#cc9983'],
  ['#c6baff', '#8777be'],
  ['#efa876', '#b06448'],
  ['#a6e2eb', '#589fb5'],
  ['#ffc3cc', '#db778c'],
  ['#ffe788', '#d39c37'],
  ['#d4eaaa', '#84ae65'],
];

export function createClassroom(canvas, { roster, onResize }) {
  const c = canvas.getContext('2d');
  canvas.width = 1920;
  canvas.height = 1080;
  c.scale(2, 2);
  c.lineCap = c.lineJoin = 'round';
  c.textAlign = 'center';
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const kids = roster.map((student, i) => {
    const row = i < 3 ? 0 : i < 6 ? 1 : 2;
    const id = ROSTER.findIndex((k) => k.id === student.id);
    return {
      ...student,
      animal: ['cat', 'rabbit', 'bear', 'pup', 'mouse'][id % 5],
      coat: coats[id % coats.length],
      lift: 0,
      stand: 0,
      x: row === 2 ? 126 + (i - 6) * 236 : 192 + (i % 3) * 288,
      y: 124 + row * 151,
    };
  });
  let raised = [],
    selected = null,
    hover = null,
    frame = null;

  function paint(fill, stroke, width = 4) {
    if (fill) {
      c.fillStyle = fill;
      c.fill();
    }
    if (stroke) {
      c.strokeStyle = stroke;
      c.lineWidth = width;
      c.stroke();
    }
  }
  function oval(x, y, w, h, fill, stroke, width, angle = 0) {
    c.beginPath();
    c.ellipse(x, y, w, h, angle, 0, Math.PI * 2);
    paint(fill, stroke, width);
  }
  function box(x, y, w, h, r, fill, stroke, width) {
    c.beginPath();
    c.roundRect(x, y, w, h, r);
    paint(fill, stroke, width);
  }
  function line(color, width, ...points) {
    c.beginPath();
    c.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) c.lineTo(points[i], points[i + 1]);
    paint(null, color, width);
  }
  function room() {
    box(0, 0, 960, 540, 0, '#fff2b9');
    box(0, 185, 960, 360, 0, '#bdebdc');
    line('#75c7bb', 9, 0, 185, 960, 185);
    box(0, 320, 960, 220, 0, '#ffdfac');
    line('#ecb87c', 10, 0, 320, 960, 320);
    for (const x of [10, 822]) {
      box(x, 23, 128, 139, 9, '#94e3ff', '#60bfd9', 5);
      oval(x + 88, 56, 19, 19, '#ffe65b', '#ffbe3d');
      for (const dx of [22, 39, 54]) oval(x + dx, 85, 17, dx === 39 ? 18 : 11, paper);
      oval(x + 49, 139, 48, 19, '#94d76b');
      oval(x + 94, 144, 32, 14, '#62bd78');
      line(paper, 7, x + 64, 26, x + 64, 157);
      line(paper, 7, x + 4, 105, x + 124, 105);
      box(x - 4, 155, 136, 11, 5, paper, '#69bbcf', 3);
    }
    for (let i = 0; i < 16; i++) {
      const x = 160 + 40 * i,
        y = 6 + 18 * Math.sin((i * Math.PI) / 16);
      c.beginPath();
      c.moveTo(x, y);
      c.lineTo(x + 35, y);
      c.lineTo(x + 18, y + 25);
      c.closePath();
      paint(['#ff8799', '#56c9b0', '#ffa450', '#85baff'][i % 4]);
    }
    for (const x of [336, 624]) {
      box(x - 46, 70, 92, 78, 6, paper, '#e8ba78');
      for (let j = 0; j < 4; j++) {
        c.beginPath();
        c.arc(x, 130, 34 - j * 8, Math.PI, 2 * Math.PI);
        paint(null, ['#ff8086', '#ffc451', '#7ed4a3', '#7abefa'][j], 8);
      }
      box(x - 17, 63, 34, 14, 2, '#75d7c0');
    }
  }

  function face(k, speaking) {
    const [fur, edge] = k.coat;
    for (const side of [-1, 1]) {
      c.save();
      c.scale(side, 1);
      if (k.animal === 'cat') {
        c.beginPath();
        c.moveTo(14, -30);
        c.lineTo(37, -49);
        c.lineTo(43, -11);
        paint(fur, edge);
        line('#ff998a', 6, 28, -29, 35, -37, 36, -26);
      } else if (k.animal === 'rabbit') {
        oval(19, -40, 12, 26, fur, edge, 4, 0.22);
        oval(20, -45, 5, 14, '#ffa2aa', null, 0, 0.22);
      } else if (k.animal === 'pup') {
        oval(43, -6, 15, 30, edge, edge, 3, -0.31);
      } else {
        const r = k.animal === 'mouse' ? 21 : 14;
        oval(34, -27, r, r, fur, edge);
        oval(34, -27, r * 0.6, r * 0.6, '#ffa3a1');
      }
      c.restore();
    }
    oval(0, 0, 46, 36, fur, edge, 4);
    if (k.animal === 'pup' || k.animal === 'bear') oval(0, 13, 21, 16, '#fff2cf');
    if (k.glasses) line(ink, 3, -6, -4, 6, -4);
    for (const s of [-1, 1]) {
      oval(s * 31, 10, 8, 7, '#ff918e');
      oval(s * 16, -5, 10, 11, 'white', k.glasses ? ink : edge, k.glasses ? 3 : 2);
      oval(s * 16 + 1, -5, 4, 5, ink);
      oval(s * 16 + 2, -7, 1.5, 1.5, 'white');
      if (k.animal === 'cat' || k.animal === 'mouse') {
        for (const dy of [-4, 5]) line(edge, 2.5, s * 37, 9 + dy, s * 54, 9 + dy * 2);
      }
    }
    oval(0, 6, 5, 3.5, ink);
    if (speaking) {
      oval(0, 19, 10, 8, ink);
      oval(1, 22, 6, 3, '#ff8799');
    } else {
      c.beginPath();
      c.moveTo(-12, 15);
      c.quadraticCurveTo(0, 28, 13, 14);
      paint(null, ink, 3.5);
    }
  }

  function drawKid(k, i) {
    const active = raised.includes(i),
      chosen = selected === i;
    const [fur, edge] = k.coat;
    c.save();
    c.translate(k.x, k.y);
    oval(0, 98, 98, 10, '#ac765338');
    c.save();
    c.translate(0, -k.stand);
    if (chosen || hover === i) oval(0, 4, 64, 58, '#fff58a', '#ffbe35', 5);
    for (const s of [-1, 1]) {
      const t = s === k.armSide ? k.lift : 0;
      const x = s * (46 + 24 * t),
        y = 54 - 98 * t;
      line(edge, 14, s * 26, 45, s * 56, 46 - 45 * t, x, y);
      line(fur, 8, s * 26, 45, s * 56, 46 - 45 * t, x, y);
      if (t > 0.8) {
        for (const d of [-1, 0, 1]) {
          line('#ff9733', 5, x + d * 20, y - 23 + Math.abs(d) * 6, x + d * 28, y - 34 + Math.abs(d) * 9);
          line(edge, 7, x + d * 6, y - 4, x + d * 10, y - 15 + Math.abs(d) * 4);
        }
      }
      oval(x, y, 11, 11, fur, edge, 3);
    }
    oval(0, 58, 35, 36, k.shirt, ink, 3);
    oval(0, 44, 4, 4, paper);
    face(k, chosen);
    c.restore();
    box(-83, 61, 166, 38, 9, '#f3a75b', '#c37842');
    box(-91, 52, 182, 16, 7, '#ffce79', '#c37842');
    for (const s of [-1, 1]) box(s === 1 ? 0 : -31, 49, 31, 13, 4, paper, '#ca9660', 2);
    line(k.shirt, 5, 44, 58, 68, 55);
    box(
      -42,
      67,
      84,
      31,
      12,
      chosen || hover === i ? '#ffeb68' : active ? '#acffe0' : paper,
      active ? '#239875' : '#cf8146',
      3,
    );
    c.font = 'bold 23px "Microsoft YaHei",sans-serif';
    c.fillStyle = ink;
    c.fillText(k.name, 0, 91);
    c.restore();
  }

  function render() {
    frame = null;
    let moving = false;
    room();
    kids.forEach((k, i) => {
      for (const [key, target] of [
        ['lift', raised.includes(i) ? 1 : 0],
        ['stand', selected === i ? 20 : 0],
      ]) {
        const delta = target - k[key];
        if (motion.matches || Math.abs(delta) < 0.01) k[key] = target;
        else {
          k[key] += delta * 0.25;
          moving = true;
        }
      }
      drawKid(k, i);
    });
    if (moving) update();
  }
  function update() {
    if (frame === null) frame = requestAnimationFrame(render);
  }
  render();
  return {
    resize: onResize,
    reset() {
      raised = [];
      selected = hover = null;
      update();
    },
    setHovered(i) {
      if (hover !== i) {
        hover = i;
        update();
      }
    },
    setRaised(ids) {
      raised = ids;
      update();
    },
    selectStudent(i) {
      selected = i;
      raised = [];
      update();
    },
    getStudentAnchor(i) {
      return { x: (kids[i].x * canvas.clientWidth) / 960, y: ((kids[i].y - 63) * canvas.clientHeight) / 540 };
    },
    hitTest(x, y) {
      const px = (x * 960) / canvas.clientWidth,
        py = (y * 540) / canvas.clientHeight;
      // 举起的手可能与上一排的桌沿重叠。
      for (const i of raised) {
        const k = kids[i];
        if (Math.hypot(px - k.x - 70 * k.armSide, py - k.y + 44) < 28) return i;
      }
      const i = kids.findIndex((k) => Math.abs(px - k.x) < 94 && py >= k.y - 51 && py < k.y + 100);
      return i < 0 ? null : i;
    },
    destroy() {
      cancelAnimationFrame(frame);
    },
  };
}
