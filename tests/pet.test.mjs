import test from 'node:test';
import assert from 'node:assert/strict';
import { egg, advance, care, stage } from '../src/views/pet/model.js';

test('种子蛋等待孵化，离线只结算一次且上限八小时', () => {
  const p = egg(0);
  const day = 86400000;
  advance(p,day);
  assert.equal(p.age,0);
  care(p,'hatch');
  assert.equal(advance(p,2*day),480);
  assert.equal(advance(p,2*day),0);
  assert.equal(p.age,480);
  assert.ok(p.sick);
  care(p,'heal');
  care(p,'meal');
  care(p,'wash');
  advance(p,2*day+60000);
  assert.ok(!p.sick && !p.mess);
});

test('睡眠恢复体力并自动醒来，睡眠时不能玩耍', () => {
  const p = egg(0);
  care(p,'hatch');
  care(p,'sleep');
  care(p,'win');
  assert.equal(p.games,0);
  advance(p,600000);
  assert.equal(p.energy,100);
  assert.equal(p.sleeping,false);
});

test('成长分支锁定，图鉴随存档保留', () => {
  for (const [action,form] of [['win','蜜桃芽'],['train','星冠芽'],['pet','向日芽']]) {
    const p = egg(0);
    care(p,'hatch');
    for (let i=0;i<3;i++) care(p,action);
    advance(p,30*60000);
    assert.equal(stage(p),'小苗');
    advance(p,180*60000);
    assert.equal(stage(p),'花苞');
    advance(p,480*60000);
    assert.equal(stage(p),form);
    assert.deepEqual(JSON.parse(JSON.stringify(p)).album,[form]);
  }
});
