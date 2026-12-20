const test = require('node:test');
const assert = require('node:assert/strict');
require('../bank.js');
require('../geometry.js');
require('../models.js');

const {cells, add, sub, mul, dot, cross, transform} = FoldGeometry;
const key = p => p.map(x => Math.round(1e6 * x)).join(',');
const same = (a,b) => Math.hypot(...sub(a,b)) < 1e-7;
const outline = (m,type) => m.edges.filter(e => e.type === type).map(e => [e.a,e.b]);

test('one compact sheet, three distinct cuts and crease patterns', () => {
  assert.deepEqual(FoldModels.map(m => m.id), ['chair','arch','plane']);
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
    for (const axis of [[1,0,0],[0,1,0],[0,0,1]]) {
      assert.ok(same(FoldGeometry.rotate(axis,m.axis,m.angle),transform(m.frames,axis)));
    }
  }
  for (const type of ['cut','ridge','valley']) {
    const patterns = FoldModels.map(m => JSON.stringify(outline(m,type)));
    assert.equal(new Set(patterns).size, 3);
    assert.ok(patterns.every(s => s !== '[]'));
  }
});

// Build a reference surface from unit cubes independently of the crease data.
function target(id) {
  const cubes = [];
  for (let x=0; x<7; x++) for (let y=0; y<6; y++) for (let z=0; z<4; z++) {
    const chair = x<3 && y<4 && (z===1 || (y===3 && z===2) ||
                  (z===0 && x!==1 && (y===0 || y===3)));
    const arch = y===0 && (z===2 || x===1 || x===5 || (z===0 && (x===0 || x===6)));
    const plane = (z===0 && (x===2 || (y===2 && x<5) || (y===5 && (x===1 || x===3)))) ||
                  (z===1 && ((x===2 && y===5) || (y===2 && (x===0 || x===4))));
    if ({chair,arch,plane}[id]) cubes.push([x,y,z]);
  }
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

for (const m of FoldModels) {
  test(m.id + ' closes with exactly the expected exterior and no open seams', () => {
    const shell = m.pose(m.count);
    assert.equal(shell.length, 62);
    assert.equal(new Set(shell.map(f => key(f.center))).size, 62);
    assert.deepEqual(shell.map(f => f.id), cells.map((_,i) => i));
    const world = p => transform(m.frames,p);
    const vertices = shell.flatMap(f => f.corners.map(world));
    const origin = [0,1,2].map(d => Math.min(...vertices.map(v => v[d])));
    const faces = shell.map(f => key([...sub(world(f.center),origin), ...world(f.normal)]));
    assert.deepEqual(faces.sort(),target(m.id));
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
