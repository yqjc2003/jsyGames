import { studio } from '../../core/studio.js';
import { createClassroom as fallback } from './classroom.js';
export function createClassroom(canvas, options) {
  const world = studio(960, 540);
  if (!world) return fallback(canvas, options);
  const { scene, shape: s, box: b, group } = world,
    ctx = canvas.getContext('2d');
  canvas.width = 960;
  canvas.height = 540;
  const wood = '#bc7954',
    pine = '#ffcc88',
    white = '#fff6da',
    dark = '#332339';
  b(scene, 480, 270, -300, 970, 550, 20, '#ffe7bf');
  b(scene, 480, 160, -279, 960, 320, 12, '#dda57e');
  for (let j = 0; j < 14; j++) b(scene, j * 76, 160, -270, 2, 320, 2, wood);
  b(scene, 480, 420, -260, 510, 205, 10, wood);
  b(scene, 480, 420, -251, 488, 186, 10, '#245951');
  for (let x of [106, 854]) {
    b(scene, x, 434, -261, 192, 201, 10, white);
    for (let a of [-1, 1]) for (let d of [-1, 1]) b(scene, x + a * 44, 434 + d * 46, -245, 80, 84, 8, '#92dfff');
    for (let j = 0; j < 5; j++) s(scene, x - 75 + j * 38, 360, -230, 30, 20 + (j % 2) * 18, 10, '#79b68c');
  }
  // 学生和课桌共用座位坐标，起立只移动学生。
  const kids = options.roster.map((k, i) => {
    let row = i < 3 ? 0 : i < 6 ? 1 : 2,
      x = row === 2 ? 132 + (i - 6) * 232 : 193 + (i % 3) * 287,
      y = 405 - row * 146;
    const desk = group(scene, x, y, -100 + row * 260),
      person = group(desk, 0, 0, 0);
    s(desk, 0, -108, -20, 88, 12, 5, '#b97b5d');
    s(person, 0, -53, 0, 39, 40, 22, k.shirt);
    s(person, 0, 3, -8, 46, 45, 34, k.hairColor);
    s(person, 0, 0, 0, 43, 39, 34, k.skin);
    for (let side of [-1, 1]) {
      s(person, side * 41, -3, 2, 8, 10, 6, k.skin);
      s(person, side * 16, -4, 32, 5, 7, 4, dark);
      s(person, side * 15, -2, 36, 1.8, 2, 1, white);
      s(person, side * 25, -14, 27, 7, 3, 2, '#ff938b');
      if (k.glasses) {
        s(person, side * 16, -4, 31, 14, 13, 3, dark);
        s(person, side * 16, -4, 34, 12, 11, 1, k.skin);
        s(person, side * 16, -4, 36, 5, 6, 1, dark);
      }
      if (k.hair === 'buns' || (k.hair === 'ponytail' && side === 1))
        s(person, side * 38, 31, 1, 19, 21, 20, k.hairColor);
      if (['bob', 'long'].includes(k.hair))
        s(person, side * 40, -10, 9, 9, k.hair === 'long' ? 53 : 32, 13, k.hairColor);
      if (side !== k.armSide) s(person, side * 33, -58, 29, 12, 19, 9, k.skin);
    }
    for (let j = -2; j <= 2; j++)
      s(
        person,
        j * 15,
        26 - j * j * 1.5,
        23 - Math.abs(j) * 3,
        15,
        k.hair === 'buzz' ? 9 : 16 + j,
        12,
        k.hairColor
      ).rotation.z = 0.5;
    for (let j = -3; j <= 3; j++) s(person, j * 2, -18 + j * j * 0.32, 33, 1.8, 1.5, 1, dark);
    for (let side of [-1, 1]) {
      const collar = s(person, side * 9, -40, 25, 11, 5, 6, white);
      collar.rotation.z = side * 0.55;
    }
    if (k.glasses) b(person, 0, -3, 35, 8, 2, 2, dark);
    if (k.hair === 'buns' || k.hair === 'ponytail') s(person, 32, 19, 25, 7, 6, 6, k.shirt);
    const arm = group(person, 34 * k.armSide, -41, 9);
    s(arm, 0, -16, 0, 12, 20, 12, k.shirt);
    s(arm, 0, -43, 0, 9, 23, 10, k.skin);
    s(arm, 0, -69, 0, 12, 14, 10, k.skin);
    b(desk, 0, -90, 53, 169, 44, 22, wood);
    b(desk, 0, -67, 64, 180, 16, 44, pine);
    b(desk, 0, -60, 88, 60, 8, 3, white);
    return { person, arm, x, y, k };
  });
  let raised = [],
    selected = null,
    hover = null,
    frame;
  function render() {
    let moving = false;
    kids.forEach(({ person, arm, k }, i) => {
      arm.rotation.z += ((raised.includes(i) ? 2.78 : 0.32) * k.armSide - arm.rotation.z) * 0.22;
      if (
        Math.abs(arm.rotation.z - (raised.includes(i) ? 2.78 : 0.32) * k.armSide) > 0.003 ||
        Math.abs(person.position.y - (selected === i ? 25 : 0)) > 0.03
      )
        moving = true;
      person.position.y += ((selected === i ? 25 : 0) - person.position.y) * 0.22;
    });
    world.paint(ctx);
    ctx.textAlign = 'center';
    ctx.font = 'bold 18px Microsoft YaHei';
    kids.forEach(({ x, y, k }, i) => {
      ctx.fillStyle = i === hover ? '#ffef72' : raised.includes(i) ? '#89ffdf' : '#fff6de';
      ctx.fillRect(x - 42, 540 - y + 75, 84, 28);
      ctx.fillStyle = dark;
      ctx.fillText(k.name, x, 540 - y + 96);
    });
    frame = moving ? requestAnimationFrame(render) : null;
  }
  function update() {
    if (!frame) frame = requestAnimationFrame(render);
  }
  render();
  return {
    resize: options.onResize,
    reset() {
      raised = [];
      selected = null;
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
      return {
        x: (kids[i].x * canvas.clientWidth) / 960,
        y: ((540 - kids[i].y - 63) * canvas.clientHeight) / 540
      };
    },
    hitTest(x, y) {
      const i = kids.findIndex(
        (k) =>
          Math.abs(k.x - (x * 960) / canvas.clientWidth) < 92 &&
          Math.abs(540 - k.y + 29 - (y * 540) / canvas.clientHeight) < 74
      );
      return i < 0 ? null : i;
    },
    destroy() {
      cancelAnimationFrame(frame);
      world.destroy();
    }
  };
}
