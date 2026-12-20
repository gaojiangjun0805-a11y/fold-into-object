// The front of the unfolded sheet faces +Z. Coordinates are in paper units.
(function () {
  const square = [[0,0], [100,0], [100,100], [0,100]];
  const add = (a,b) => a.map((v,i) => v+b[i]);
  const sub = (a,b) => a.map((v,i) => v-b[i]);
  const mul = (a,k) => a.map(v => v*k);
  const dot = (a,b) => a.reduce((sum,v,i) => sum+v*b[i],0);
  const cross = (a,b) => [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]];
  const unit = v => mul(v,1/Math.hypot(...v));
  const rad = angle => angle*Math.PI/180;
  const mix = (a,b,t) => add(a,mul(sub(b,a),t));
  const side = ([x,y],[u,v]) => ([a,b]) => (u-x)*(b-y)-(v-y)*(a-x);
  const eps = 1e-7;

  // Intersect a convex face with a half-plane, keeping its CCW winding.
  function clip(poly, distance) {
    const out = [];
    poly.forEach((p,i) => {
      const q = poly[(i+1)%poly.length], a = distance(p), b = distance(q);
      if (a >= -eps) out.push(p);
      if ((a > eps && b < -eps) || (a < -eps && b > eps)) out.push(mix(p,q,a/(a-b)));
    });
    return out.length >= 3 ? out : [];
  }

  function normal([a,b,c]) {
    return unit(cross(sub(b,a),sub(c,a)));
  }

  // Shared vertices and edges keep the diagram, animation and answer in sync.
  function sheet(polygons, pose, steps, linked = false) {
    const vertices = [], seams = new Map();
    const faces = polygons.map((poly,face) => {
      const ids = poly.map(p => {
        const i = vertices.findIndex(q => Math.hypot(...sub(q,p)) < eps);
        return i < 0 ? vertices.push(p)-1 : i;
      });
      ids.forEach((a,i) => {
        const b = ids[(i+1)%ids.length], key = [Math.min(a,b),Math.max(a,b)].join('/');
        if (!seams.has(key)) seams.set(key,{a,b,left:face});
        else seams.get(key).right = face;
      });
      return ids;
    });
    const edges = [...seams.values()];
    const fold = t => pose(vertices,t);
    const final = fold(1);
    const normals = faces.map(ids => normal(ids.map(i => final[i])));
    for (const edge of edges) {
      const {a,b,left,right} = edge;
      // Looking along a directed edge, a valley lifts the face on its left.
      edge.type = right === undefined ? 'border' :
        dot(sub(final[b],final[a]),cross(normals[right],normals[left])) > 0 ? 'valley' : 'ridge';
    }
    // Alternate two paper tints across creases without encoding the answer in the fill.
    const tones = [0];
    const queue = [0];
    for (const face of queue) {
      for (const {left,right} of edges) {
        const next = left === face ? right : right === face ? left : undefined;
        if (next !== undefined && tones[next] === undefined) {
          tones[next] = 1-tones[face];
          queue.push(next);
        }
      }
    }
    return {vertices,faces,edges,fold,steps,linked,tones};
  }

  // Compare the same physical segments, regardless of which face owns them.
  function compare(target,selection) {
    function segments(net) {
      const key = id => net.vertices[id].map(n => Math.round(n*1e5)).join(',');
      return new Map(net.edges.filter(e => e.type !== 'border').map(e =>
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
    return {matching,opposite,samePositions:a.size === b.size && shared === a.size};
  }

  globalThis.FoldGeometry = {compare,square,add,sub,mul,dot,cross,unit,rad,mix,side,clip,normal,sheet,eps};
})();
