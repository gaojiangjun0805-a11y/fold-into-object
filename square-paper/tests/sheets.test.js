const test = require('node:test');
const assert = require('node:assert/strict');
require('../bank.js');
require('../geometry.js');
require('../models.js');

const {cells, add, sub, mul, dot, cross, transform} = FoldGeometry;
const key = p => p.map(x => Math.round(1e6 * x)).join(',');
const same = (a,b) => Math.hypot(...sub(a,b)) < 1e-7;
const outline = (m,type) => m.edges.filter(e => e.type === type).map(e => [e.a,e.b]);

test('one compact sheet, fifty distinct cuts and crease patterns', () => {
  assert.equal(FoldModels.length,50);
  assert.equal(new Set(FoldModels.map(m => m.id)).size,50);
  assert.equal(new Set(FoldModels.map(m => m.name)).size,50);
  assert.deepEqual(FoldBank.rows,[
    '..##.##..', '.#######.', '#########', '.#######.', '#########',
    '########.', '.########', '###.####.', '..#.##...'
  ]);
  assert.equal(cells.length, 62);
  for (const m of FoldModels) {
    assert.deepEqual(m.pose(0).map(f => f.center), cells);
    assert.deepEqual(outline(m,'border'), outline(FoldModels[0],'border'));
    assert.equal(new Set(m.sequence).size, 62);
    assert.equal(m.sequence.length, 62);
    assert.ok(m.sequence.slice(1).every(i =>
      m.edges.some(e => e.child === i && e.type !== 'cut' && e.j >= 0)));
    assert.deepEqual(m.hinges.map(e => e.child), m.order);
    assert.equal(new Set(m.order).size, m.bend.filter(Boolean).length);
    assert.ok(m.bend.every(a => [-1,0,1].includes(a)));
    assert.ok(m.hinges.every(h => ['ridge','valley'].includes(h.type)));
  }
  for (const type of ['cut','ridge','valley']) {
    const patterns = FoldModels.map(m => JSON.stringify(outline(m,type)));
    assert.equal(new Set(patterns).size, FoldModels.length);
    assert.ok(patterns.every(s => s !== '[]'));
  }
});

// Build a reference surface from unit cubes independently of the crease data.
const solids=require('./solids.json');
test('no duplicate solids under translations, axis permutations or reflections',()=>{
  assert.equal(solids.length,FoldModels.length);
  const canonical=solids.map(cubes=>{
    const keys=[];
    for(const axes of [[0,1,2],[0,2,1],[1,0,2],[1,2,0],[2,0,1],[2,1,0]]){
      for(let signs=0;signs<8;signs++){
        const variant=cubes.map(c=>axes.map((a,i)=>(signs>>i)&1?-c[a]:c[a]));
        const origin=axes.map((_,i)=>Math.min(...variant.map(c=>c[i])));
        keys.push(variant.map(c=>sub(c,origin).join(',')).sort().join('|'));
      }
    }
    return keys.sort()[0];
  });
  assert.equal(new Set(canonical).size,solids.length);
});

function target(cubes) {
  const normals = [[1,0,0],[0,1,0],[0,0,1],[-1,0,0],[0,-1,0],[0,0,-1]];
  const surface = [];
  for (const c of cubes) for (const n of normals) {
    if (cubes.some(q => same(q, add(c,n)))) continue;
    surface.push(key([...add(add(c,[.5,.5,.5]),mul(n,.5)), ...n]));
  }
  return surface.sort();
}

// Separating axes for two zero-thickness unit squares. Edge contact is allowed.
function overlap(p,q) {
  const delta = sub(p.center,q.center);
  if (dot(delta,delta) > 2+1e-7) return false;
  const axes = t => [sub(t.corners[1],t.corners[0]),sub(t.corners[2],t.corners[1]),t.normal];
  const a=axes(p), b=axes(q);
  for (const n of [...a,...b,...a.slice(0,2).flatMap(u => b.slice(0,2).map(w => cross(u,w)))]) {
    if (dot(n,n) < 1e-10) continue;
    const width = .5*(Math.abs(dot(n,a[0]))+Math.abs(dot(n,a[1]))+
                      Math.abs(dot(n,b[0]))+Math.abs(dot(n,b[1])));
    const distance = Math.abs(dot(n,delta));
    if (width>1e-7 ? distance>=width-1e-7 : distance>1e-7) return false;
  }
  return true;
}

for (const [index,m] of FoldModels.entries()) {
  test(m.id + ' closes with exactly the expected exterior and no open seams', () => {
    const shell = m.pose(m.count);
    assert.equal(shell.length, 62);
    assert.equal(new Set(shell.map(f => key(f.center))).size, 62);
    assert.deepEqual(shell.map(f => f.id), cells.map((_,i) => i));
    const world = p => transform(m.frames,p);
    const vertices = shell.flatMap(f => f.corners.map(world));
    const origin = [0,1,2].map(d => Math.min(...vertices.map(v => v[d])));
    const faces = shell.map(f => key([...sub(world(f.center),origin), ...world(f.normal)]));
    assert.deepEqual(faces.sort(),target(solids[index]));
    const edges = new Set();
    for (const f of shell) for (let i=0; i<4; i++) {
      edges.add(key(f.corners[i])+'|'+key(f.corners[(i+1)%4]));
    }
    assert.equal(edges.size, 4*shell.length);
    for (const edge of edges) assert.ok(edges.has(edge.split('|').reverse().join('|')));
    assert.equal(new Set(vertices.map(key)).size - edges.size/2 + shell.length, 2);
  });

  test(m.id + ' keeps every hinge attached and all 62 squares distinct during folding', () => {
    const joined = m.edges.filter(e => e.type!=='cut' && e.type!=='border');
    for (let k=0; k<=m.count*12; k++) {
      const pose = m.pose(k/12);
      assert.equal(pose.length,62);
      for (const {i,j,d} of joined) {
        const a=pose[i].corners, b=pose[j].corners;
        assert.ok(same(a[d],b[(d+3)%4]) && same(a[(d+1)%4],b[(d+2)%4]));
      }
      for (const f of pose) {
        for (let i=0; i<4; i++) {
          assert.ok(Math.abs(Math.hypot(...sub(f.corners[i],f.corners[(i+1)%4]))-1)<1e-7);
        }
        for (let i=0; i<f.id; i++) {
          if (overlap(f,pose[i])) {
            assert.fail('Faces '+i+' and '+f.id+' intersect at step '+k/12);
          }
        }
      }
    }
  });
}
