(function(){
  const add=(a,b)=>a.map((x,i)=>x+b[i]);
  const sub=(a,b)=>a.map((x,i)=>x-b[i]);
  const mul=(a,s)=>a.map(x=>x*s);
  const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
  const cross=([a,b,c],[x,y,z])=>[b*z-c*y,c*x-a*z,a*y-b*x];
  const unit=a=>mul(a,1/Math.hypot(...a));
  const blend=(a,b,t)=>add(mul(a,1-t),mul(b,t));
  const ease=t=>t*t*(3-2*t);
  const clamp=(x,l,h)=>Math.min(h,Math.max(l,x));
  const transform=(axes,p)=>p.reduce((q,v,i)=>add(q,mul(axes[i],v)),[0,0,0]);

  function rotate(p,n,angle){
    const c=Math.cos(angle),s=Math.sin(angle);
    return add(add(mul(p,c),mul(cross(n,p),s)),mul(n,dot(n,p)*(1-c)));
  }

  const cells=[];
  FoldBank.rows.forEach((row,y)=>[...row].forEach((v,x)=>{
    if(v==='#') cells.push([x+.5,FoldBank.rows.length-y-.5,0]);
  }));
  const deltas=[[1,0,0],[0,1,0],[-1,0,0],[0,-1,0]];
  const neighbors=cells.map(p=>deltas.map(d=>cells.findIndex(q=>dot(sub(q,p),d)===1 && Math.hypot(...sub(q,p))===1)));

  // Each parent-child connection is a permanent hinge. Neighboring cells
  // that move independently need a slit, even if they meet again at the end.
  function prepare(plan){
    const {parents,bend,order,basis}=plan;
    const root=parents.indexOf(-1);
    const frames=[...basis,cross(...basis)];
    const [x,y,z]=frames;
    const angle=Math.acos((x[0]+y[1]+z[2]-1)/2);
    const axis=angle===0 ? [1,0,0] : angle===Math.PI
      ? unit(frames.map((v,i)=>v.map((t,j)=>t+Number(i===j))).find(v=>dot(v,v)>0))
      : unit([y[2]-z[1],z[0]-x[2],x[1]-y[0]]);
    const sequence=[root],patch=[];
    patch[root]=root;
    for(const i of sequence) parents.forEach((p,j)=>{
      if(p===i){
        sequence.push(j);
        patch[j]=bend[j] ? j : patch[i];
      }
    });
    const edges=[];
    neighbors.forEach((adj,i)=>adj.forEach((j,d)=>{
      if(j>=0 && j<i) return;
      const dir=deltas[d],mid=add(cells[i],mul(dir,.5));
      const off=[-dir[1]/2,dir[0]/2,0];
      const child=parents[i]===j && j>=0 ? i : parents[j]===i ? j : -1;
      const type=j<0 ? 'border' : patch[i]===patch[j] ? 'flat' : child<0 ? 'cut' :
        bend[child]===-1 ? 'valley' : 'ridge';
      edges.push({a:sub(mid,off),b:add(mid,off),i,j,d,type,step:order.indexOf(child)+1,child});
    }));
    const hinges=order.map((_,k)=>edges.find(e=>e.step===k+1));
    const rank=cells.map((_,id)=>order.indexOf(id));
    const local=cells.map((p,i)=>i===root ? null : sub(p,cells[parents[i]]));

    // A rigid frame per panel permits separate vertices along cuts. Child
    // frames rotate about the shared edge, never interpolate between meshes.
    function pose(step){
      const poses=[];
      poses[root]={center:cells[root],axes:[[1,0,0],[0,1,0],[0,0,1]]};
      for(const i of sequence.slice(1)){
        const parent=poses[parents[i]],axis=parent.axes;
        const dir=transform(axis,local[i]);
        const angle=bend[i]*Math.PI/2*ease(clamp(step-rank[i],0,1));
        const pivot=cross(axis[2],dir);
        const axes=angle ? axis.map(v=>rotate(v,pivot,angle)) : axis;
        const center=add(parent.center,mul(add(dir,transform(axes,local[i])),.5));
        poses[i]={axes,center};
      }
      return poses.map(({center,axes},id)=>{
        const [x,y,normal]=axes;
        const u=mul(x,.5),v=mul(y,.5);
        const corners=[sub(add(center,u),v),add(add(center,u),v),add(sub(center,u),v),sub(sub(center,u),v)];
        return {center,corners,normal,id};
      });
    }
    return {...plan,root,frames,axis,angle,sequence,patch,edges,hinges,pose,count:order.length};
  }
  globalThis.FoldGeometry={add,sub,dot,mul,cross,unit,transform,rotate,blend,ease,clamp,cells,neighbors,prepare};
})();
