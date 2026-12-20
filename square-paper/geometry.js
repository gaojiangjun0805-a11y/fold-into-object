// Paper coordinates are in the XY plane. The face visible in the diagram faces +Z.
(function () {
  const add = (a,b) => a.map((v,i) => v+b[i]);
  const sub = (a,b) => a.map((v,i) => v-b[i]);
  const mul = (a,k) => a.map(v => v*k);
  const dot = (a,b) => a.reduce((sum,v,i) => sum+v*b[i],0);
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
  const unit = v => mul(v,1/Math.hypot(...v));
  const mix = (a,b,t) => add(a,mul(sub(b,a),t));
  const eps = 1e-7;
  const normal = ([a,b,c]) => unit(cross(sub(b,a),sub(c,a)));

  function clip(poly,distance) {
    const out = [];
    poly.forEach((p,i) => {
      const q = poly[(i+1)%poly.length], a = distance(p), b = distance(q);
      if (a >= -eps) out.push(p);
      if ((a > eps && b < -eps) || (a < -eps && b > eps)) out.push(mix(p,q,a/(a-b)));
    });
    return out.length >= 3 ? out : [];
  }

  // Split long edges where a shorter flap meets them. The render polygons stay
  // convex and have no redundant vertices, even at a T junction.
  function sheet(panels,steps) {
    const vertices = [], samplers = [], seams = new Map();
    const faces = panels.map(({polygon,point}) => {
      const area = polygon.reduce((s,[x,y],i) => {
        const [u,v] = polygon[(i+1)%polygon.length];
        return s+x*v-y*u;
      },0);
      if (area<0) polygon.reverse();
      return polygon.map(p => {
        const i = vertices.findIndex(q => Math.abs(q[0]-p[0])<eps && Math.abs(q[1]-p[1])<eps);
        if (i>=0) return i;
        samplers.push(t => point(p,t));
        return vertices.push(p)-1;
      });
    });
    faces.forEach((ids,face) => ids.forEach((from,i) => {
      const a = vertices[from], b = vertices[ids[(i+1)%ids.length]], d = sub(b,a);
      const run = [], squared = dot(d,d);
      vertices.forEach((p,id) => {
        const x=p[0]-a[0], y=p[1]-a[1];
        if (Math.abs(x*d[1]-y*d[0])>=eps) return;
        const u=(x*d[0]+y*d[1])/squared;
        if (u>=-eps && u<=1+eps) run.push({id,u});
      });
      run.sort((p,q) => p.u-q.u);
      for (let j=1;j<run.length;j++) {
        const a = run[j-1].id, b = run[j].id, key = [Math.min(a,b),Math.max(a,b)].join('/');
        if (!seams.has(key)) seams.set(key,{a,b,left:face,type:'border'});
        else Object.assign(seams.get(key),{right:face,type:'flat'});
      }
    }));
    const edges = [...seams.values()];
    const fold = t => samplers.map(fn => fn(t*steps));
    // Read the sign during motion. A fully tucked (180°) fold has zero
    // signed sine in its final position, so the endpoint alone is ambiguous.
    for (let step=0;step<steps;step++) {
      const points = fold((step+.5)/steps);
      const normals = faces.map(ids => normal(ids.map(i => points[i])));
      for (const edge of edges) {
        if (edge.type!=='flat') continue;
        const {a,b,left,right} = edge;
        const sine = dot(unit(sub(points[b],points[a])),cross(normals[right],normals[left]));
        if (Math.abs(sine)>eps) Object.assign(edge,{type:sine>0?'valley':'ridge',step});
      }
    }
    const bounds = [0,1].map(i => {
      const coords = vertices.map(v => v[i]);
      return [Math.min(...coords),Math.max(...coords)];
    });
    return {vertices,faces,edges,steps,fold,bounds,panels};
  }

  function compare(target,selection) {
    function segments(net) {
      const key = id => net.vertices[id].map(n => Math.round(n*1e5)).join(',');
      return new Map(net.edges.filter(e => e.type==='ridge'||e.type==='valley').map(e =>
        [[key(e.a),key(e.b)].sort().join('/'),e]));
    }
    const a = segments(target), b = segments(selection);
    const matching = new Set(), opposite = new Set();
    let shared = 0;
    for (const [key,edge] of a) {
      const other = b.get(key);
      if (!other) continue;
      shared++;
      const set = edge.type === other.type ? matching : opposite;
      set.add(edge);
      set.add(other);
    }
    return {matching,opposite,samePositions:a.size===b.size && shared===a.size};
  }
  globalThis.FoldGeometry = {add,sub,mul,dot,cross,unit,mix,normal,clip,sheet,compare,eps};
})();
