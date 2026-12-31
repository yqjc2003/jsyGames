const ink = '#362949';
const cream = '#fff6da';
const body = [
  '.....#######.....',
  '...##wwwwwww##...',
  '..#wwwwwwwwwww#..',
  '.#wwwwwwwwwwwww#.',
  '.#wwwwwwwwwwwww#.',
  '#wwwwwwwwwwwwwww#',
  '#www##wwwww##www#',
  '#www##wwwww##www#',
  '#www##wwwww##www#',
  '#wppwww#w#wwwppw#',
  '#wwwwwww#wwwwwww#',
  '.#wwwwwwwwwwwww#.',
  '.#sswwwwwwwwwss#.',
  '..##sssssssss##..',
  '...###########...',
  '...#pp#...#pp#...',
  '....##.....##....'
];

export function paint(canvas, p, time, happy) {
  const ctx = canvas.getContext('2d');
  const box = (x,y,w,h,c) => {
    ctx.fillStyle = c;
    ctx.fillRect(Math.round(x), Math.round(y), w, h);
  };
  function oval(x,y,w,h,c) {
    for (let i = -h; i <= h; i++) {
      const r = Math.round(w * Math.sqrt(1 - (i/(h+.2))**2));
      box(x-r,y+i,2*r+1,1,c);
    }
  }
  function sprite(rows,x,y,k,colors) {
    rows.forEach((row,j) => [...row].forEach((v,i) => {
      if (v !== '.') box(x+i*k,y+j*k,k,k,colors[v]);
    }));
  }
  const night = p.sleeping;
  const t = Math.floor(time / 300);
  box(0,0,192,100,night ? '#383876' : '#69ceff');
  box(0,35,192,26,night ? '#685897' : '#a4e8ff');
  oval(150,17,10,10,'#ffdf69');
  oval(150,17,8,8,'#fff699');
  if (night) oval(146,14,8,8,'#383876');
  for (let i=0;i<6;i++) {
    const x = (i*43+Math.floor(t/4))%242-24, y = 9+i%3*10;
    if (night) {
      box(x,y,3,1,cream);
      box(x+1,y-1,1,3,cream);
    } else {
      box(x-12,y,25,3,cream);
      box(x-9,y-3,15,4,cream);
      box(x-4,y-6,7,4,cream);
    }
  }
  for (let i=0;i<8;i++) {
    oval(i*31,59,22,16+i%3*6,'#54bdb5');
    oval(i*31-3,57,18,14+i%3*6,'#87dba9');
  }
  box(0,55,192,17,'#36a9db');
  for (let i=0;i<31;i++) box((i*37+t%4)%192,56+i%9,5,1,'#93eff2');
  box(0,66,192,34,'#77c84c');
  box(0,69,192,27,'#b5e967');
  for (let x=0;x<192;x+=12) {
    box(x,56,6,13,'#b36649');
    box(x,55,5,12,'#ffda91');
    box(x+1,54,3,1,cream);
    box(x,59,12,4,'#d98c58');
    box(x,59,12,1,cream);
  }
  for (const [x,y] of [[13,42],[177,36]]) {
    box(x-5,y,11,30,'#854450');
    box(x-3,y,5,29,'#ca774e');
    for (const [dx,dy] of [[-11,0],[10,1],[0,-12]]) {
      oval(x+dx,y+dy,16,14,'#26705e');
      oval(x+dx,y+dy-2,15,11,'#39ae69');
      oval(x+dx-3,y+dy-6,11,7,'#90db50');
      box(x+dx,y+dy,5,5,'#e84b59');
      box(x+dx+1,y+dy,2,2,'#ffcb7a');
    }
  }
  for (let i=0;i<55;i++) {
    const x=i*37%192,y=71+(i*17+i*i)%24;
    box(x,y,3,1,'#82cc51');
    if (i%4===0) {
      box(x,y-4,1,4,'#458555');
      oval(x,y-4,2,2,i%3 ? cream : '#ff829c');
      box(x,y-4,1,1,'#ff9524');
    }
  }
  if (night) box(0,0,192,100,'#20144e77');
  oval(96,81,22,4,'#478451');
  const y = 48 + t%2 - (happy ? 6 : 0);
  if (!p.hatched) {
    oval(96,y+14,15,19,ink);
    oval(96,y+14,13,17,cream);
    for (const [a,b] of [[90,55],[102,65],[92,73]]) oval(a,b+t%2,3,3,'#58cc86');
    return;
  }
  const k = p.form ? 2.5 : p.age >= 30 ? 2.25 : 2;
  const scale = Math.round(k*17);
  const top = y+34-scale;
  const colors = {'#':ink,w:p.sick?'#b4d7a1':p.form==='蜜桃芽'?'#ffbfbd':p.form==='星冠芽'?'#cab9ff':'#ffe578',s:'#f59d50',p:'#ff7381'};
  const face = body.slice();
  if (night || t%15===0) face[6]=face[7]=face[5];
  for (let j=0;j<17;j++) for (let i=0;i<17;i++) {
    const c = colors[face[j][i]];
    if (c) box(96-Math.floor(scale/2)+i*k,top+j*k,Math.ceil(k),Math.ceil(k),c);
  }
  sprite(['####...####','#ggg#.#ggg#','.##gg#gg##.','...#####...','.....#.....'],85,top-9,2,{'#':ink,g:'#66db75'});
  if (p.age >= 180) {
    oval(96,top-11,5,5,ink);
    oval(96,top-11,4,4,p.form==='星冠芽'?'#ffda45':'#ff6787');
    box(95,top-12,3,3,cream);
  }
  if (p.hat) sprite(p.hat==='蝴蝶结'?['##...##','#r###r#','#rrrrr#','#r###r#','##...##']:['#..#..#','#r#r#r#','#rrrrr#','#######'],99,top-4,2,{'#':ink,r:p.hat==='蝴蝶结'?'#ff4982':'#ffcd37'});
  if (p.mess) for (let i=0;i<3;i++) oval(131,83-i*3,7-i*2,2,'#934932');
  if (happy) sprite(['.rr.rr.','rrrrrrr','rrrrrrr','.rrrrr.','..rrr..','...r...'],119,26,2,{r:'#ff386b'});
  else if (night || p.sick) sprite(night?['#####','...#.','..#..','.#...','#####']:['.rr.','.rr.','rrrr','.rr.','.rr.'],123,31+t%2,2,{'#':cream,r:'#e32d59'});
}
