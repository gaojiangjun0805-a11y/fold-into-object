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
    // A child is one unit along either local X or local Y. The other axis
    // is the hinge, so a fold only rotates that unit vector and the normal.
    const joints=sequence.slice(1).map(i=>{
      const parent=parents[i];
      const [dx,dy]=sub(cells[i],cells[parent]);
      return {i,parent,axis:dx?0:1,sign:dx||dy};
    });
    const combine=(p,a,q,b)=>[
      p[0]*a+q[0]*b,p[1]*a+q[1]*b,p[2]*a+q[2]*b
    ];
    function pose(step){
      const poses=[];
      poses[root]={center:cells[root],axes:[[1,0,0],[0,1,0],[0,0,1]]};
      for(const {i,parent,axis,sign} of joints){
        const base=poses[parent],dir=base.axes[axis],normal=base.axes[2];
        let axes=base.axes;
        if(bend[i] && step>rank[i]){
          const fraction=clamp(step-rank[i],0,1);
          const angle=Math.PI/2*ease(fraction);
          const c=fraction===1?0:Math.cos(angle);
          const s=sign*bend[i]*Math.sin(angle);
          axes=base.axes.slice();
          axes[axis]=combine(dir,c,normal,-s);
          axes[2]=combine(dir,s,normal,c);
        }
        const half=sign*.5;
        const center=add(base.center,combine(dir,half,axes[axis],half));
        poses[i]={axes,center};
      }
      return poses.map(({center,axes},id)=>{
        const [x,y,normal]=axes;
        const u=combine(x,.5,y,-.5),v=combine(x,.5,y,.5);
        const corners=[add(center,u),add(center,v),sub(center,u),sub(center,v)];
        return {center,corners,normal,id};
      });
    }
    return {...plan,root,frames,sequence,patch,edges,hinges,pose,count:order.length};
  }
  globalThis.FoldGeometry={add,sub,dot,mul,cross,unit,transform,blend,ease,clamp,cells,neighbors,prepare};
})();
