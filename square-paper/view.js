(function(){
  const {cells,add,sub,dot,mul,cross,unit,transform,clamp,blend}=FoldGeometry;
  const inks={cut:'#2d3d3a',border:'#253e38',ridge:'#136fa0',valley:'#ce592a'};
  const paper=['#e3f1ea','#d3e8de','#eaf4f0','#d6e5e6'];
  const css=c=>'rgb('+c.map(v=>Math.round(255*v)).join(',')+')';
  function trace(ctx,points){
    ctx.moveTo(...points[0]);
    for(const p of points.slice(1)) ctx.lineTo(...p);
    ctx.closePath();
  }
  const xy=([x,y])=>[x*60,540-y*60];
  const node=(tag,attrs,body='')=>'<'+tag+' '+attrs+'>'+body+'</'+tag+'>';
  const path=pts=>'M'+pts.map(p=>xy(p).join(' ')).join('L');
  const letters='ABCDEFGHI';
  function location(id){
    const [x,y]=cells[id];
    return letters[Math.floor(x)]+Math.ceil(9-y);
  }
  function diagram(model,{numbers=false,plain=false,grid=false,selected=-1,coords=true}={}){
    let body='';
    if(coords) for(let j=0;j<9;j++){
      const label='font-size="14" fill="#72857e" font-family="monospace" text-anchor="middle"';
      body+=node('text',label+' x="'+(j*60+30)+'" y="-11"',letters[j]);
      body+=node('text',label+' x="-19" y="'+(j*60+35)+'"',j+1);
    }
    const colors=new Map();
    cells.forEach((p,i)=>{
      const [x,y]=xy(p),group=model.patch[i];
      if(!colors.has(group))colors.set(group,colors.size%paper.length);
      const color=plain?'#fff':i===selected?'#ffba44':paper[colors.get(group)];
      const rect='x="'+(x-30)+'" y="'+(y-30)+'" width="60" height="60"';
      body+=node('rect',rect+' fill="'+color+'" stroke="'+(grid?'#99b6a7':color)+'" stroke-width="'+(grid?1.1:.7)+'"');
    });
    // Cuts run to their true endpoints. Numbers sit beside, never on, a hinge.
    for(const type of ['ridge','valley','cut','border']){
      const edges=model.edges.filter(e=>e.type===type);
      const d=edges.map(e=>path([e.a,e.b])).join('');
      const dash=type==='valley'?'3 4.5':type==='ridge'?'11 4':'none';
      const width=type==='border'?3.1:type==='cut'?2.6:2.45;
      body+=node('path','d="'+d+'" stroke="'+inks[type]+'" fill="none" stroke-width="'+width+'" stroke-dasharray="'+dash+'" stroke-linecap="'+(dash==='none'?'round':'butt')+'"');
    }
    if(numbers)for(const e of model.hinges){
      const mid=mul(add(e.a,e.b),.5);
      const [x,y]=xy(blend(mid,cells[e.child],.4));
      body+=node('circle','cx="'+x+'" cy="'+y+'" r="10.2" fill="#fff"');
      body+=node('text','x="'+x+'" y="'+(y+4.7)+'" text-anchor="middle" font-family="sans-serif" font-size="13.6" font-weight="bold" fill="'+inks[e.type]+'"',e.step);
    }
    return '<svg viewBox="'+(coords?'-38 -34 594 590':'-9 -9 558 558')+'" role="img" aria-label="裁切与折叠图" xmlns="http://www.w3.org/2000/svg">'+body+'<g class="now"></g></svg>';
  }
  function mark(svg,edge){
    if(!svg)return;
    const group=svg.querySelector('.now');
    const id=edge ? edge.step : 0;
    if(group.dataset.step===String(id))return;
    group.dataset.step=id;
    if(!edge){group.innerHTML='';return;}
    const [x,y]=xy(cells[edge.child]);
    const d=path([edge.a,edge.b]);
    group.innerHTML=node('rect','x="'+(x-29)+'" y="'+(y-29)+'" width="58" height="58" fill="#ffba23" fill-opacity=".36"')+
      node('path','d="'+d+'" stroke="#ffca52" stroke-width="10" opacity=".9"')+
      node('path','d="'+d+'" stroke="'+inks[edge.type]+'" stroke-width="4.5" stroke-dasharray="'+(edge.type==='valley'?'3 4.5':'11 4')+'"');
  }
  function createRaster(canvas=document.createElement('canvas')){
    const gl=canvas.getContext('webgl',{alpha:true,antialias:true,preserveDrawingBuffer:true,premultipliedAlpha:false});
    if(!gl) return null;
    const program=gl.createProgram();
    for(const [kind,code] of [
      [gl.VERTEX_SHADER,'attribute vec3 p; attribute vec3 c; varying vec3 col; void main(){gl_Position=vec4(p,1.0);col=c;}'],
      [gl.FRAGMENT_SHADER,'precision mediump float; varying vec3 col; void main(){gl_FragColor=vec4(col,1.0);}'],
    ]){
      const shader=gl.createShader(kind);
      gl.shaderSource(shader,code);
      gl.compileShader(shader);
      if(!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) return null;
      gl.attachShader(program,shader);
    }
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)) return null;
    const vertex=gl.createBuffer();
    const p=gl.getAttribLocation(program,'p'),c=gl.getAttribLocation(program,'c');
    return {canvas,gl,program,vertex,p,c};
  }
  let detailRaster,atlasRaster;
  function paintRaster(frame,polys,lines){
    if(!frame.direct&&detailRaster===undefined)detailRaster=createRaster();
    const raster=frame.direct||detailRaster;
    const {ctx,w,h}=frame;
    if(!raster||raster.gl.isContextLost()){
      // Paint lines with their faces so the backs of pleats stay hidden.
      const strokes=new Map();
      for(const line of lines)for(const id of [line.left,line.right]){
        if(id===undefined)continue;
        if(!strokes.has(id))strokes.set(id,[]);
        strokes.get(id).push(line);
      }
      polys.sort((a,b)=>b.depth-a.depth);
      for(const {points,c,id} of polys){
        ctx.fillStyle=css(c);
        ctx.beginPath();
        trace(ctx,points.map(p=>p.slice(0,2)));
        ctx.fill();
        for(const {a,b,c} of strokes.get(id)||[]){
          ctx.strokeStyle=css(c);
          ctx.lineWidth=1;
          ctx.beginPath();
          ctx.moveTo(a[0],a[1]);
          ctx.lineTo(b[0],b[1]);
          ctx.stroke();
        }
      }
      return;
    }
    const {gl,canvas,program,vertex,p,c}=raster;
    const {width,height}=frame.direct?canvas:ctx.canvas;
    if(canvas.width!==width||canvas.height!==height){
      canvas.width=width;
      canvas.height=height;
    }
    const data=new Float32Array(polys.length*36);
    let k=0;
    for(const {points,c:ink} of polys) for(let i=1;i<points.length-1;i++)
      for(const [x,y,z] of [points[0],points[i],points[i+1]]){
        data[k++]=x/w*2-1;data[k++]=1-y/h*2;data[k++]=z;
        data[k++]=ink[0];data[k++]=ink[1];data[k++]=ink[2];
      }
    gl.viewport(0,0,width,height);
    gl.clearColor(0,0,0,0);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER,vertex);
    gl.bufferData(gl.ARRAY_BUFFER,data,gl.STREAM_DRAW);
    gl.enableVertexAttribArray(p);
    gl.enableVertexAttribArray(c);
    gl.vertexAttribPointer(p,3,gl.FLOAT,false,24,0);
    gl.vertexAttribPointer(c,3,gl.FLOAT,false,24,12);
    gl.drawArrays(gl.TRIANGLES,0,data.length/6);
    if(lines.length){
      const vertices=new Float32Array(lines.length*12);
      k=0;
      for(const {a,b,c} of lines)for(const v of [a,b]){
        vertices[k++]=v[0]/w*2-1;vertices[k++]=1-v[1]/h*2;vertices[k++]=v[2];
        vertices[k++]=c[0];vertices[k++]=c[1];vertices[k++]=c[2];
      }
      gl.bufferData(gl.ARRAY_BUFFER,vertices,gl.STREAM_DRAW);
      gl.drawArrays(gl.LINES,0,vertices.length/6);
    }
    if(!frame.direct)ctx.drawImage(canvas,0,0,w,h);
  }

  function frameOf(canvas,printSize,limit=2,direct=null){
    const w=printSize||canvas.clientWidth,h=printSize||canvas.clientHeight;
    if(!w||!h)return;
    const ratio=Math.min(limit,clamp(window.devicePixelRatio||1,1.6,2));
    if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
      canvas.width=Math.round(w*ratio);
      canvas.height=Math.round(h*ratio);
    }
    if(direct)return {direct,w,h};
    const ctx=canvas.getContext('2d');
    ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
    ctx.clearRect(0,0,w,h);
    return {ctx,w,h};
  }

  // Hide subdivisions between coplanar squares in the finished shell.
  function outline(faces){
    const found=new Map(),key=p=>p.map(v=>Math.round(v*1000)).join(',');
    for(const {corners,normal,id} of faces){
      corners.forEach((a,i)=>{
        const b=corners[(i+1)%4];
        const k=[key(a),key(b)].sort().join('/');
        const edge=found.get(k);
        if(!edge)found.set(k,{a,b,normal,left:id});
        else if(dot(normal,edge.normal)>.99999)found.delete(k);
        else edge.right=id;
      });
    }
    return [...found.values()];
  }

  function defaultView(m){
    return m.id==='plane' ? {yaw:-.62,pitch:.7,zoom:1} : {yaw:.59,pitch:.46,zoom:1};
  }

  function modelView(canvas,m,step,options={},printSize){
    const {yaw:az,pitch:el,white=true,zoom,grid=false,selected=-1}={...defaultView(m),...options};
    const frame=frameOf(canvas,printSize);
    if(!frame)return;
    const {w,h,ctx}=frame;
    const done=step>=m.count;
    const faces=m.pose(step);
    // Only the hinges depend on progress. The root and view axes stay fixed.
    const right=[Math.cos(az),Math.sin(az),0];
    const eye=[Math.sin(az)*Math.cos(el),-Math.cos(az)*Math.cos(el),Math.sin(el)];
    const up=cross(eye,right);
    const world=p=>transform(m.frames,p);
    const view=p=>[dot(p,right),dot(p,up),dot(p,eye)];
    const toCamera=p=>view(world(p));
    const pts=faces.flatMap(f=>f.corners.map(toCamera));
    const bounds=[0,1,2].map(i=>{
      const values=pts.map(p=>p[i]),min=Math.min(...values),max=Math.max(...values);
      return {mid:(min+max)/2,size:max-min};
    });
    const [x,y,z]=bounds;
    const scale=zoom*Math.min(w*.82/x.size,h*.78/y.size);
    const px=([a,b,c])=>[w/2+(a-x.mid)*scale,h*.485-(b-y.mid)*scale,(z.mid-c)/(z.size+1)];
    const point=p=>px(toCamera(p));
    if(done && el>.05 && el<1.52){
      const base=Math.min(...faces.flatMap(f=>f.corners.map(p=>world(p)[2])));
      ctx.save();
      ctx.filter='blur('+Math.min(24,scale*.2)+'px)';
      ctx.beginPath();
      for(const face of faces)if(world(face.normal)[2]<-.9){
        trace(ctx,face.corners.map(p=>{
          const [a,b]=world(p);
          return px(view([a+.08,b-.04,base])).slice(0,2);
        }));
      }
      ctx.fillStyle='rgba(31,51,43,.24)';
      ctx.fill();
      ctx.restore();
    }
    const light=unit([-.72,1,.52]);
    const active=!done&&step>0 ? m.hinges[Math.ceil(step)-1] : null;
    const polys=faces.map(f=>{
      const normal=toCamera(f.normal);
      const lit=dot(normal,light)*(normal[2]<0?-1:1);
      const shade=clamp(.33-.44*lit,.012,.69);
      const base=f.id===selected?[1,.68,.14]:white?[1,.999,.977]:[.68,.87,.79];
      const c=blend(base,[.12,.22,.24],f.id===selected?shade*.22:shade);
      const points=f.corners.map(point);
      return {id:f.id,points,c,depth:points.reduce((s,p)=>s+p[2],0)/4};
    });
    const lines=[];
    function stroke(a,b,c,left,right,thick=false){
      const start=point(a),end=point(b);
      const dx=end[0]-start[0],dy=end[1]-start[1],len=Math.hypot(dx,dy)||1;
      for(const k of thick?[-1.3,-.7,0,.7,1.3]:[-.27,.27]){
        const off=[-dy*k/len,dx*k/len,-.00055];
        lines.push({a:add(start,off),b:add(end,off),c,left,right});
      }
    }
    if(grid){
      for(const f of faces)for(let d=0;d<4;d++)
        stroke(f.corners[d],f.corners[(d+1)%4],[.32,.46,.43],f.id);
    }
    if(done){
      for(const e of outline(faces))stroke(e.a,e.b,[.31,.38,.37],e.left,e.right);
    }else{
      const lookup=new Map(faces.map(f=>[f.id,f]));
      for(const e of m.edges){
        if(e.type==='flat')continue;
        for(const i of [e.i,e.j]){
          const face=lookup.get(i);
          if(!face)continue;
          const d=i===e.i?e.d:(e.d+2)%4;
          const hot=e===active;
          const c=hot?[.95,.44,.05]:e.type==='cut'||e.type==='border'?[.18,.27,.25]:
            e.type==='valley'?[.78,.32,.13]:[.10,.42,.56];
          stroke(face.corners[d],face.corners[(d+1)%4],c,i,undefined,hot);
        }
      }
    }
    paintRaster(frame,polys,lines);
  }
  // All tiles share a single depth buffer. Project into disjoint rectangles
  // before batching, keeping the same hinge geometry as the single-model view.
  function drawAtlas(canvas,models,progress,layout,defaults,yaw,pitch){
    if(atlasRaster===undefined)atlasRaster=createRaster(canvas);
    if(atlasRaster?.gl.isContextLost())return;
    const maxRatio=4096/Math.max(canvas.clientWidth,canvas.clientHeight);
    const frame=frameOf(canvas,0,Math.min(progress===1?1.6:1,maxRatio),atlasRaster);
    if(!frame)return;
    const polys=[],lines=[],done=progress===1;
    const light=unit([-.72,1,.52]);
    models.forEach((m,index)=>{
      const {x,y,w,h}=layout[index], base=defaults[index];
      const az=base.yaw+yaw,el=clamp(base.pitch+pitch,-Math.PI/2,Math.PI/2);
      const right=[Math.cos(az),Math.sin(az),0];
      const eye=[Math.sin(az)*Math.cos(el),-Math.cos(az)*Math.cos(el),Math.sin(el)];
      const axes=[right,cross(eye,right),eye].map(axis=>m.frames.map(v=>dot(axis,v)));
      const view=([a,b,c])=>axes.map(v=>a*v[0]+b*v[1]+c*v[2]);
      const step=progress*m.count, faces=m.pose(step);
      let l=Infinity,r=-Infinity,b=Infinity,t=-Infinity;
      const corners=faces.map(f=>f.corners.map(p=>{
        const q=view(p);
        l=Math.min(l,q[0]);r=Math.max(r,q[0]);
        b=Math.min(b,q[1]);t=Math.max(t,q[1]);
        return q;
      }));
      const scale=.91*Math.min(w/(r-l),h/(t-b));
      const active=done?null:m.hinges[Math.ceil(step)-1];
      const offset=index*faces.length;
      for(const f of faces){
        const normal=view(f.normal);
        const lit=dot(normal,light)*(normal[2]<0?-1:1);
        const shade=clamp(.37-.45*lit,.05,.69);
        const c=blend([.97,.99,.95],[.10,.28,.26],shade);
        const points=corners[f.id];
        let depth=0;
        for(const q of points){
          q[0]=x+(q[0]-(l+r)/2)*scale;
          q[1]=y-(q[1]-(b+t)/2)*scale;
          q[2]/=-32;
          depth+=q[2];
        }
        polys.push({id:f.id+offset,points,c,depth:depth/4});
      }
      function edge(i,d,color){
        const a=corners[i][d],b=corners[i][(d+1)%4];
        lines.push({a:[a[0],a[1],a[2]-.0006],b:[b[0],b[1],b[2]-.0006],c:color,left:offset+i});
      }
      if(done){
        if(!m.rim){
          const pairs=new Map();
          for(const f of faces)for(let d=0;d<4;d++){
            const key=add(f.corners[d],f.corners[(d+1)%4]).map(Math.round).join();
            const twin=pairs.get(key);
            if(!twin)pairs.set(key,[f.id,d]);
            else if(dot(f.normal,faces[twin[0]].normal)>.999)pairs.delete(key);
          }
          m.rim=[...pairs.values()];
        }
        for(const [i,d] of m.rim)edge(i,d,[.24,.38,.34]);
      }else{
        for(const e of m.edges){
          if(e.type==='flat')continue;
          const ink=e===active?[1,.45,.05]:e.type==='ridge'?[.13,.42,.56]:e.type==='valley'?[.8,.35,.16]:[.22,.35,.32];
          edge(e.i,e.d,ink);
          if(e.type==='cut')edge(e.j,(e.d+2)%4,ink);
        }
      }
    });
    paintRaster(frame,polys,lines);
  }
  globalThis.FoldView={drawAtlas,defaultView,modelView,diagram,mark,location};
})();
