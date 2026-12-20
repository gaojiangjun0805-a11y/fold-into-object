const test = require('node:test');
const assert = require('node:assert/strict');
require('../geometry.js');
require('../bank.js');
require('../models.js');

const {items,targets,sample} = FoldModels;
const {sub,dot,cross,mix,normal,compare} = FoldGeometry;
const distance = (p,q) => Math.hypot(...sub(p,q));
const near = (a,b,label) => assert.ok(Math.abs(a-b)<1e-6,label);

// A chord must never pass through the interior of another panel.
function checkCrossings({faces,edges},points) {
  const normals = faces.map(ids => normal(ids.map(id => points[id])));
  for (const {a,b} of edges) {
    for (const [i,face] of faces.entries()) {
      if (face.includes(a) || face.includes(b)) continue;
      const n = normals[i], origin = points[face[0]];
      const d1 = dot(n,sub(points[a],origin)), d2 = dot(n,sub(points[b],origin));
      if (d1*d2 >= 0 || Math.min(Math.abs(d1),Math.abs(d2)) < 1e-6) continue;
      const p = mix(points[a],points[b],d1/(d1-d2));
      const inside = face.every((u,j) => {
        const v = face[(j+1)%face.length];
        return dot(n,cross(sub(points[v],points[u]),sub(p,points[u]))) > 1e-6;
      });
      assert.ok(!inside,'Edge crosses another face');
    }
  }
}

for (const {name,net} of [...items,sample]) {
  test(name,() => {
    const {edges,vertices,faces} = net;
    const flat = net.fold(0);
    vertices.forEach((p,i) => {
      assert.ok(p.every(x => x >= -1e-6 && x <= 100+1e-6));
      near(distance([...p,0],flat[i]),0,'Unfolded vertex');
    });
    let perimeter = 0;
    for (const {type,a,b} of edges) {
      if (type !== 'border') continue;
      const p = vertices[a], q = vertices[b];
      assert.ok(p.some((x,i) => Math.abs(x-q[i])<1e-6 && Math.min(Math.abs(x),Math.abs(100-x))<1e-6));
      perimeter += distance(p,q);
    }
    near(perimeter,400,'Square perimeter');
    const area = faces.reduce((sum,ids) => sum + ids.reduce((acc,id,i) =>
      acc + cross(flat[id],flat[ids[(i+1)%ids.length]])[2]/2,0),0);
    near(area,10000,'Square area');
    assert.equal(vertices.length-edges.length+faces.length,1);
    assert.ok(['ridge','valley'].every(type => edges.some(e => e.type===type)));

    for (let step=1; step<=2*net.steps; step++) {
      const points = net.fold(step/(2*net.steps));
      for (const ids of faces) {
        for (const a of ids) for (const b of ids) {
          near(distance(points[a],points[b]),distance(flat[a],flat[b]),'Rigid panel');
        }
      }
      if (!net.linked) checkCrossings(net,points);
      for (const {a,b,left,right,type} of edges) {
        if (type==='border') continue;
        const n = normal(faces[left].map(id => points[id]));
        const other = faces[right].find(id => id !== a && id !== b);
        const lift = dot(n,sub(points[other],points[a]));
        if (step===2*net.steps || Math.abs(lift)>1e-6) {
          assert.ok(type==='valley' ? lift>0 : lift<0,'Fold direction agrees with the diagram');
        }
      }
    }
  });
}

test('One distinct folded shape per diagram and one answer per group',() => {
  assert.equal(items.length,48);
  assert.equal(new Set(targets).size,5);
  assert.ok(targets.every(t => items.includes(t)));
  // Pairwise distances are invariant under all rotations and reflections.
  const seen = new Set();
  for (const {net} of [...items,sample]) {
    const p = net.fold(1);
    const key = p.flatMap((a,i) => p.slice(i+1).map(b => distance(a,b).toFixed(5))).sort().join();
    assert.ok(!seen.has(key));
    seen.add(key);
    const answers = items.filter(other => {
      const diff = compare(net,other.net);
      return diff.samePositions && !diff.opposite.size;
    });
    assert.equal(answers.length,net===sample.net ? 0 : 1);
  }
});

test('Matching positions with four opposite creases',() => {
  const other = items.find(m => m.name==='对折花托');
  const diff = compare(targets[0].net,other.net);
  assert.ok(diff.samePositions);
  assert.equal(diff.opposite.size/2,4);
});
