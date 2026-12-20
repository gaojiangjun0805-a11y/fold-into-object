const test = require('node:test');
const assert = require('node:assert/strict');
require('../geometry.js');
require('../bank.js');
require('../models.js');
const {sub,cross,dot,normal,compare} = FoldGeometry;
const {items,sample,targets} = FoldModels;
const key = p => p.map(n => Math.round(n*1e5)).join(',');
const distance = (a,b) => Math.hypot(...sub(a,b));
const near = (a,b,label) => assert.ok(Math.abs(a-b)<1e-6,label);

// Trace the one boundary loop, suppressing subdivisions along straight sides.
function outline(net) {
  const boundary = net.edges.filter(e => e.type==='border');
  const next = new Map(boundary.map(({a,b}) => [a,b]));
  assert.equal(next.size,boundary.length);
  const loop=[];
  let id = boundary[0].a;
  do {
    loop.push(net.vertices[id]);
    const previous=id;
    id=next.get(id);
    assert.ok(next.delete(previous));
  } while (id!==boundary[0].a);
  assert.equal(next.size,0,'No internal cuts, holes or disconnected pieces');
  return loop.filter((p,i) => {
    const u=sub(p,loop[(i+loop.length-1)%loop.length]),v=sub(loop[(i+1)%loop.length],p);
    return Math.abs(u[0]*v[1]-u[1]*v[0])>1e-6;
  }).map(key).sort();
}

// A closed oriented shell uses every edge twice in opposite directions.
// Split long edges at intermediate vertices before pairing the half-edges.
function verifyShell(polygons) {
  const points = new Map(polygons.flat().map(p => [key(p),p]));
  const pairs = new Map();
  let volume=0;
  for (const poly of polygons) {
    for (let j=1;j<poly.length-1;j++) volume+=dot(poly[0],cross(poly[j],poly[j+1]))/6;
    poly.forEach((a,i) => {
      const b=poly[(i+1)%poly.length], len=distance(a,b);
      const line=[...points.values()].filter(p => Math.abs(distance(a,p)+distance(b,p)-len)<1e-7)
        .sort((p,q) => distance(p,a)-distance(q,a)).map(key);
      for (let k=1;k<line.length;k++) {
        const from=line[k-1], to=line[k];
        const name=[from,to].sort().join('/');
        const directions=pairs.get(name) || [];
        directions.push(from<to ? 1 : -1);
        pairs.set(name,directions);
      }
    });
  }
  assert.ok(Math.abs(volume)>1);
  for (const [edge,directions] of pairs) assert.deepEqual(directions.sort(),[-1,1],edge);
  assert.equal(points.size-pairs.size+polygons.length,2,'Closed solid without holes');
  return [...points.keys()].sort().join('/');
}

const reference=outline(sample.net);
const buildings=new Set(), diagrams=new Set();
for (const {name,net} of [...items,sample]) {
  test(name,() => {
    assert.deepEqual(outline(net),reference);
    const {vertices,edges,faces,panels,steps}=net;
    assert.equal(vertices.length-edges.length+faces.length,1);
    const flat=net.fold(0);
    flat.forEach((p,i) => near(distance(p,[...vertices[i],0]),0,'Unfolded vertex'));
    const area=faces.reduce((sum,f) => sum+f.reduce((s,id,i) =>
      s+cross(flat[id],flat[f[(i+1)%f.length]])[2]/2,0),0);
    near(area,841.614,'Area of the common blank');
    assert.ok(['ridge','valley'].every(type => edges.some(e => e.type===type)));
    for (let k=1;k<=steps*2;k++) {
      const pts=net.fold(k/(steps*2));
      faces.forEach((ids,i) => {
        for (const a of ids) {
          near(distance(panels[i].point(vertices[a],k/2),pts[a]),0,'Unbroken joint');
          for (const b of ids) near(distance(pts[a],pts[b]),distance(flat[a],flat[b]),'Rigid panel');
        }
      });
      for (const {a,left,right,type,step} of edges) {
        if (step!==Math.floor(k/2) || k%2===0) continue;
        const n=normal(faces[left].map(id => pts[id]));
        const lifts=faces[right].map(id => dot(n,sub(pts[id],pts[a])));
        assert.ok(type==='valley' ? Math.max(...lifts)>1e-7 : Math.min(...lifts)<-1e-7);
      }
    }
    const final=net.fold(1);
    const signatures=[];
    for (const solid of ['center','stairs','left','right']) {
      const polygons=faces.filter((_,i) => panels[i].solid===solid && !panels[i].hidden)
        .map(ids => ids.map(id => final[id]));
      signatures.push(verifyShell(polygons));
    }
    // Retracted gable folds must fit inside the exterior polygon.
    let gable;
    panels.forEach(({role,hidden},i) => {
      if (role!=='gable') return;
      if (!hidden) gable=faces[i].map(id => final[id]);
      const n=normal(gable);
      for (const id of faces[i]) gable.forEach((p,j) => {
        const side=sub(gable[(j+1)%gable.length],p);
        assert.ok(dot(cross(side,sub(final[id],p)),n)>-1e-6,'Tuck stays inside gable');
      });
    });
    const shape=signatures.join('|');
    const diagram=edges.filter(e => e.type==='ridge'||e.type==='valley')
      .map(({a,b,type}) => [key(flat[a]),key(flat[b])].sort().join('/')+type).sort().join('|');
    assert.ok(!buildings.has(shape) && !diagrams.has(diagram));
    buildings.add(shape);
    diagrams.add(diagram);
  });
}

test('One answer for each of the five challenges',() => {
  assert.equal(items.length,48);
  assert.equal(new Set(targets).size,5);
  for (const target of targets) {
    const answers=items.filter(other => {
      const diff=compare(target.net,other.net);
      return diff.samePositions && !diff.opposite.size;
    });
    assert.deepEqual(answers,[target]);
  }
});
