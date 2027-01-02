import test from 'node:test';
import assert from 'node:assert/strict';
import { colors, names, makeGrid, nearest, flower, sprinkle, validGrid, code, colorIndex, beadCount } from '../src/views/bead-grid.js';

test('透明区域留空，白色衣料保留，自由撒豆不能填入透明格', () => {
  const g=makeGrid(3,3,(x,y)=>x===1 && y===1 ? 255 : null);
  assert.equal(g.color,code(255));
  assert.equal(beadCount(g),1);
  for (const free of [false,true]) {
    g.free=free;
    const cells=[...g.placed];
    sprinkle(g,cells,1,1,4);
    assert.equal(cells.join(''),g.target);
    assert.ok(validGrid({...g,placed:cells.join('')}));
  }
  assert.ok(!validGrid({...g,placed:'0........'}));
  assert.throws(()=>makeGrid(1,1,()=>null));
});

test('调色板色号与名称一致，颜色能正确还原', () => {
  assert.equal(colors.length,names.length);
  colors.forEach((hex,i) => {
    assert.equal(nearest(...hex.slice(1).match(/../g).map(v=>parseInt(v,16))),i);
  });
  assert.ok(validGrid(flower()));
});

test('照图撒豆只填同色，边缘不串行，自由模式允许覆盖', () => {
  const g = makeGrid(4,2,(x,y)=>x===1 ? 1 : 0);
  const cells = [...g.placed];
  sprinkle(g,cells,0,1,2);
  assert.equal(cells.join(''),'0...0.0.');
  g.free = true;
  g.color = 'a';
  sprinkle(g,cells,0,0,0);
  assert.equal(cells.join(''),'a...0.0.');
});

test('拒绝损坏的图纸和越界色号', () => {
  const g = flower();
  for (const change of [{placed:''},{w:257},{target:null},{color:'u'},{free:1},{finish:'invalid'}]) {
    assert.ok(!validGrid({...g,...change}));
  }
});

test('256 色高清图纸可存档，旧 30 色编号保持不变', () => {
  assert.equal(colors.length,256);
  const g = makeGrid(256,256,x=>x);
  for (let i=0;i<256;i++) {
    assert.equal(colorIndex(g.target[i]),i);
    if (i<30) assert.equal(code(i),i.toString(36));
  }
  g.finish='sparkle';
  g.color=code(255);
  const cells=[...g.placed], changed=new Set();
  sprinkle(g,cells,255,255,2,changed);
  assert.equal(changed.size,3);
  g.placed=cells.join('');
  assert.ok(validGrid(JSON.parse(JSON.stringify(g))));
});
