import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeBakeryState } from '../src/views/bakery/logic.js';
import { level, collect, furnish } from '../src/views/bakery/studio.js';

test('旧档保留余额和销量，装修按等级解锁且只扣一次', () => {
  const state = normalizeBakeryState({version:1,coins:100,sold:{'strawberry-cake':5}});
  assert.equal(level(state),2);
  assert.equal(furnish(state,0,3),false);
  assert.equal(furnish(state,0,1),true);
  assert.equal(furnish(state,0,0),true);
  assert.equal(furnish(state,0,1),true);
  assert.equal(furnish(state,1,2),false);
  assert.equal(state.coins,60);
  assert.deepEqual(normalizeBakeryState(state),state);
});

test('装饰配方去重，好友满心，作品刷新后可读', () => {
  const state = normalizeBakeryState(null);
  const dot = {icon:'🍓',x:30,y:60,size:17,angle:30};
  const work = {name:'春天',id:'strawberry-cake',dots:[dot,dot]};
  assert.deepEqual(collect(state,work,0),{found:['莓果']});
  collect(state,work,0);
  assert.deepEqual(collect(state,work,0),{found:[]});
  assert.equal(state.coins,0);
  assert.equal(state.hearts[0],5);
  state.gallery.push(work);
  assert.deepEqual(normalizeBakeryState(JSON.parse(JSON.stringify(state))),state);
  assert.deepEqual(normalizeBakeryState({gallery:[null,{}, {...work,dots:[null]}]}).gallery,[]);
});
