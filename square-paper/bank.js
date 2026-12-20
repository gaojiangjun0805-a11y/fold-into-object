// A single connected blank. Accordion folds bring the three floor slabs
// together. The front and back of each wing use the same clipping folds.
(function () {
  const {sub,dot,clip,sheet,eps} = FoldGeometry;
  const pi = Math.PI, turn = pi/2;
  const half = 1.9, depth = 6.4, stock = 10, gap = 1.4, webs = 6;
  const wings = [
    {sign:-1,w:5.4,y:-1.25,d:6.9,band:22},
    {sign:1,w:4.4,y:.8,d:6.35,band:21}
  ];
  const steps = ['调整两翼进深','收起余纸','立起主楼后墙','调整主楼高度','合上主楼屋面','折好主楼三面墙',
    '竖起山墙与台阶侧板','立起外墙与踏步','合上台阶，折起屋坡','转向屋脊','收拢屋面','折好内侧屋坡','合上内墙','两翼并入主楼'];
  function phase(t,i,duration=1) {
    const v = Math.max(0,Math.min(1,(t-i)/duration));
    return v*v*(3-2*v);
  }
  const rect = (a,b,c,d) => [[a,b],[c,b],[c,d],[a,d]];
  const rotate = (x,y,a) => [x*Math.cos(a)-y*Math.sin(a),x*Math.sin(a)+y*Math.cos(a)];

  // Position along a strip of rigid panels, measured from the first hinge.
  // Negative turns and alternating return folds stow surplus material inside.
  function chain(parts,u,t) {
    let angle=0,x=0,z=0;
    for (const {len,bend,step,duration} of parts) {
      angle+=bend*phase(t,step,duration);
      const travel=Math.min(u,len);
      x+=travel*Math.cos(angle);
      z+=travel*Math.sin(angle);
      u-=travel;
      if (u<eps) break;
    }
    return [x,z,angle];
  }
  function returns(length,limit) {
    const parts=[];
    while (length>eps) {
      const len=Math.min(length,limit);
      parts.push({len,bend:parts.length%2 ? -pi : pi,step:0,hidden:true});
      length-=len;
    }
    return parts;
  }
  function building(height,leftRoof,rightRoof,setbacks) {
    const panels=[];
    let solid="center";
    const add=(polygon,point,role,hidden=false) => panels.push({polygon,point,role,hidden,solid});
    add(rect(-half,0,half,depth),([x,y]) => [x,y,0],'floor');

    // A staircase is part of the blank, including the two stepped cheeks,
    // four risers, four treads, underside and the wall against the entrance.
    solid="stairs";
    const tread=.82, rise=.42, run=4*tread;
    add(rect(-half,-run,half,0),([x,y]) => [x,y,0],'floor');
    for (const sign of [-1,1]) {
      for (let j=0;j<4;j++) {
        add(rect(sign*half,-run+j*tread,sign*(half+(j+1)*rise),-run+(j+1)*tread),([x,y],t) => {
          const [u,z]=rotate(Math.abs(x)-half,0,turn*phase(t,5));
          return [sign*(half+u),y,z];
        },'wall');
      }
    }
    const stair=[];
    for (let j=0;j<4;j++) {
      stair.push({len:rise,bend:j ? -turn : turn,step:j ? 6 : 7},
        {len:tread,bend:turn,step:6});
    }
    stair.push({len:rise*4,bend:turn,step:6});
    let nose=run;
    for (const part of stair) {
      add(rect(-half,-nose,half,-nose-part.len),([x,y],t) => {
        const [v,z]=chain(stair,-y-run,t);
        return [x,-run-v,z];
      },'step');
      nose+=part.len;
    }

    // Main block: back, roof, front and two ears hinged to the roof.
    solid="center";
    const p=(stock-height)/2;
    const back=[{len:height,bend:turn,step:1},
      {len:p,bend:pi,step:2,hidden:true},{len:p,bend:-pi,step:2,hidden:true}];
    const center=[...back,{len:depth,bend:turn,step:3,roof:true},
      {len:height,bend:turn,step:4},...returns(stock-height,height-.25)];
    let offset=depth;
    for (const part of center) {
      if (part.len<eps) continue;
      add(rect(-half,offset,half,offset+part.len),([x,y],t) => {
        const [v,z]=chain(center,y-depth,t);
        return [x,depth+v,z];
      },part.roof?'roof':'wall',part.hidden);
      offset+=part.len;
    }
    const ears=[{len:height,bend:turn,step:4},...returns(stock-height,height-.25)];
    for (const sign of [-1,1]) {
      let a=half;
      for (const part of ears) {
        add(rect(sign*a,depth+stock,sign*(a+part.len),2*depth+stock),([x,y],t) => {
          const [v,z]=chain(center,y-depth,t);
          const angle=turn*(phase(t,1)+phase(t,3));
          const [u,h]=chain(ears,Math.abs(x)-half,t);
          return [sign*(half+u),depth+v-h*Math.sin(angle),z+h*Math.cos(angle)];
        },'wall',part.hidden);
        a+=part.len;
      }
    }

    for (const [index,{sign,w,y,d,band}] of wings.entries()) {
      solid=index===0 ? "left" : "right";
      const wingStart=panels.length;
      const roof=(index ? rightRoof : leftRoof).map(([u,z]) => [w*u,z]);
      const outer=half+webs*gap;
      const X=u => sign*(outer+u);
      // The narrow web folds into the shared vertical partition. During
      // docking both wing floors stay level and translate without scaling.
      const joint=t => turn*phase(t,12);
      const place=(u,v,z,t) => [sign*(half+webs*gap*Math.cos(joint(t))+u),y+v,z];
      for (let i=0;i<webs;i++) {
        add(rect(sign*(half+i*gap),2.25,sign*(half+(i+1)*gap),3.65),
          ([x,v],t) => {
            const q=Math.abs(x)-half;
            return [sign*(half+q*Math.cos(joint(t))),v,Math.abs((q+gap)%(2*gap)-gap)*Math.sin(joint(t))];
          },'joint',true);
      }
      add(rect(X(0),y,X(w),y+d),([x,v],t) => place(Math.abs(x)-outer,v-y,0,t),'floor');

      // Both gable blanks have the same chamfered top. Fold the excess down,
      // then fold each shoulder along its actual roof slope, through all layers.
      const blank=[[0,0],[w,0],[w,8.1],[w-.7,8.8],[.7,8.8],[0,8.1]];
      const high=Math.max(...roof.map(r => r[1]));
      const lines=[[[0,high],[w,high]]];
      for (let i=1;i<roof.length;i++) {
        if (Math.abs(roof[i][1]-roof[i-1][1])>eps) lines.push([roof[i-1],roof[i]]);
      }
      let pieces=[{poly:blank,folds:[]}];
      for (const [step,[a,b]] of lines.entries()) {
        const [dx,dz]=sub(b,a), len=Math.hypot(dx,dz);
        const n=[-dz/len,dx/len];
        const dist=([x,z]) => dot(sub([x,z],a),n);
        const fold=([x,v,h],t) => {
          const k=dist([x,v]);
          const [s,z]=rotate(k,h,pi*phase(t,step));
          return [x+(s-k)*n[0],v+(s-k)*n[1],z];
        };
        pieces=pieces.flatMap(({poly,folds}) => {
          const side=q => dist(folds.reduce((v,fn) => fn(v,steps.length),[...q,0]));
          return [{poly:clip(poly,q => -side(q)),folds},
            {poly:clip(poly,side),folds:[...folds,fold]}].filter(piece => piece.poly.length);
        });
      }
      for (const end of [-1,1]) {
        const base=end===1 ? d : 0;
        for (const {poly,folds} of pieces) {
          add(poly.map(([u,v]) => [X(u),y+base+end*v]),([x,v],t) => {
            const [u,s,h]=folds.reduce((q,fn) => fn(q,t),[Math.abs(x)-outer,end*(v-y-base),0]);
            const [run,z]=rotate(s,h,turn*phase(t,5));
            return place(u,base+end*run,z,t);
          },'gable',folds.length>0);
        }
      }

      // Wrap one continuous strip over the two gables, from the outer
      // wall to the inner wall. Every segment uses the true sloping length.
      const path=[[w,0],...roof.slice().reverse(),[0,0]];
      const parts=[];
      let angle=0,remaining=band;
      for (let i=1;i<path.length;i++) {
        const [dx,dz]=sub(path[i],path[i-1]), len=Math.hypot(dx,dz);
        let next=Math.atan2(dz,dx);
        if (next<0) next+=2*pi;
        const last=i===path.length-1;
        const roofPanel=i>1 && !last;
        const duration=roofPanel ? 4/(roof.length-1) : 1;
        parts.push({len,bend:next-angle,step:last ? 11 : i===1 ? 6 : 7+(i-2)*duration,
          duration,roof:roofPanel});
        remaining-=len;
        angle=next;
      }
      if (remaining < -eps) throw Error('Roof strip too short');
      parts.push(...returns(remaining,roof[0][1]-.15));
      let start=w;
      for (const part of parts) {
        add(rect(X(start),y,X(start+part.len),y+d),([x,v],t) => {
          const [u,z]=chain(parts,Math.abs(x)-outer-w,t);
          return place(w+u,v-y,z,t);
        },part.roof?'roof':'wall',part.hidden);
        start+=part.len;
      }

      // A parallel pleat across the strip shortens the wing without changing
      // the die line. The two folded layers end up behind the stationary panel.
      const delta=setbacks[index];
      if (delta) {
        const dir=delta>0 ? -1 : 1, width=Math.abs(delta)/2;
        const hinge=dir<0 ? 2.2 : 3.7;
        const q=([,v]) => dir*(v-hinge);
        for (const original of panels.splice(wingStart)) {
          const limits=[-Infinity,0,width,2*width,Infinity];
          for (let i=0;i<4;i++) {
            const polygon=clip(clip(original.polygon,p => q(p)-limits[i]),p => limits[i+1]-q(p));
            if (!polygon.length) continue;
            const point=(p,t) => {
              const [x,v,z]=original.point(p,Math.max(0,t));
              const d=Math.max(0,Math.min(width,q(p)));
              const angle=pi*phase(t,-1);
              return [x,v+dir*d*(Math.cos(angle)-1),z+d*Math.sin(angle)];
            };
            add(polygon,point,original.role,original.hidden || i===1 || i===2);
          }
        }
      }
    }
    for (const panel of panels) {
      const sample=panel.point;
      panel.point=(p,t) => sample(p,t-1);
    }
    const net=sheet(panels,steps.length);
    net.stages=steps;
    return net;
  }
  globalThis.FoldBank={building};
})();
