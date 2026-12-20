(function () {
  const {square,add,sub,mul,dot,cross,unit,rad,mix,side,clip,sheet,eps} = FoldGeometry;

  // Non-crossing chords. Rotate the entire moving side about the current
  // position of the hinge, so earlier folds travel with the paper.
  function hinges(lines, anchor = [50,50]) {
    let polys = [square];
    const axes = lines.map(([a,b,angle]) => {
      const distance = side(a,b);
      polys = polys.flatMap(poly => [clip(poly,distance),clip(poly,p => -distance(p))]).filter(p => p.length);
      const sign = distance(anchor) > 0 ? -1 : 1;
      return {a,b,angle:rad(angle)*sign,moving:p => sign*distance(p) > eps};
    });
    function pose(vertices,t) {
      const points = vertices.map(p => [...p,0]);
      for (let i=0; i<axes.length && i<t*axes.length; i++) {
        const {a,b,angle,moving} = axes[i];
        const amount = Math.min(1,t*axes.length-i);
        const theta = angle*amount*amount*(3-2*amount);
        const locate = p => points[vertices.findIndex(q => Math.hypot(...sub(p,q)) < eps)];
        const origin = locate(a), axis = unit(sub(locate(b),origin));
        vertices.forEach((p,j) => {
          if (!moving(p)) return;
          const v = sub(points[j],origin);
          const center = add(origin,mul(axis,dot(v,axis)));
          points[j] = add(mix(center,points[j],Math.cos(theta)),mul(cross(axis,v),Math.sin(theta)));
        });
      }
      return points;
    }
    const net = sheet(polys,pose,axes.length);
    for (const edge of net.edges) {
      if (edge.type === 'border') continue;
      edge.step = axes.findIndex(({a,b}) => [edge.a,edge.b].every(i => Math.abs(side(a,b)(net.vertices[i])) < eps));
    }
    return net;
  }

  // Radial pleats share a vertex. Alternate two elevations while keeping
  // the dot product of adjacent unit rays equal to cos(sector angle).
  function flower(cx,cy,count,offset,tilt) {
    const center = [cx,cy], sector = 2*Math.PI/count;
    const rays = Array.from({length:count},(_,i) => {
      const angle = rad(offset)+sector*i;
      return [Math.cos(angle),Math.sin(angle)];
    });
    const polys = rays.map((ray,i) => {
      const next = rays[(i+1)%count];
      return clip(clip(square,side(center,add(center,ray))),side(add(center,next),center));
    });
    function pose(vertices,t) {
      const a = rad(tilt)*t;
      const b = 2*Math.atan(Math.tan(a/2)*Math.cos(sector)/(1+Math.sin(sector)));
      const lifted = rays.map(([x,y],i) => {
        const h = i%2 ? b : a;
        return [x*Math.cos(h),y*Math.cos(h),Math.sin(h)];
      });
      return vertices.map(p => {
        const v = sub(p,center);
        const angle = Math.atan2(v[1],v[0])-rad(offset);
        const i = (Math.floor(angle/sector)+count)%count, j = (i+1)%count;
        const u = side([0,0],rays[i])(v)/Math.sin(sector);
        const w = dot(v,rays[i])-u*Math.cos(sector);
        return add([...center,0],add(mul(lifted[i],w),mul(lifted[j],u)));
      });
    }
    return sheet(polys,pose,6,true);
  }

  // A Miura sheet is the sum of two polygonal curves. In coordinates
  // u=x-offset(y), the two tangents keep their lengths and dot product
  // through the whole motion. Clip the pattern to the same square.
  function miura(columns,rows,angle) {
    const strips = rows.slice(1).map(([top,end],i) => {
      const [bottom,start] = rows[i];
      const slope = (end-start)/(top-bottom);
      const u = ([x,y]) => x-start-slope*(y-bottom);
      return {bottom,top,slope,u};
    });
    const polys = [];
    for (const {bottom,top,u} of strips) {
      const row = clip(clip(square,([,y]) => y-bottom),([,y]) => top-y);
      const bounds = [-Infinity,...columns];
      [...columns,Infinity].forEach((right,i) => {
        const cell = clip(clip(row,p => u(p)-bounds[i]),p => right-u(p));
        if (cell.length) polys.push(cell);
      });
    }
    function pose(vertices,t) {
      const a = rad(angle)*t, c = Math.cos(a), s = Math.sin(a);
      return vertices.map(p => {
        const [x,y] = p;
        const u = strips.find(row => y <= row.top+eps).u(p);
        let height = u;
        columns.forEach((k,i) => { height += (i%2 ? 2 : -2)*Math.max(0,u-k); });
        let depth = 0;
        for (const {bottom,top,slope} of strips) {
          const length = Math.max(0,Math.min(y,top)-bottom);
          depth += length*Math.sqrt(1-(slope*s/c)**2);
        }
        return [u*c+(x-u)/c,depth,height*s];
      });
    }
    return sheet(polys,pose,6,true);
  }

  globalThis.FoldBank = {hinges,flower,miura};
})();
