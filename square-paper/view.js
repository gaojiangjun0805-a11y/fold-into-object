(function () {
  const G = FoldGeometry;
  const rgb = hex => [1,3,5].map(i => parseInt(hex.slice(i,i+2),16)/255);
  const css = c => 'rgb('+c.map(v => Math.round(v*255)).join(',')+')';
  const ink = {border:'#364842',ridge:'#13627b',valley:'#ae481a'};
  const tint = (net,i,{colored,white}) => white ? '#ffffff' : !colored ? '#fffaf0' :
    ({step:'#dfbd8d',floor:'#94beb2',roof:'#d68a64',wall:'#f4dbad',gable:'#ffe9c6',joint:'#b9c9ba'})[net.panels[i].role];

  function canvasFrame(canvas){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h) return null;
    const ratio=Math.min(Math.max(devicePixelRatio||1,1.5),2);
    if(canvas.width!==Math.round(w*ratio) || canvas.height!==Math.round(h*ratio)){
      canvas.width=Math.round(w*ratio);
      canvas.height=Math.round(h*ratio);
    }
    const ctx=canvas.getContext('2d');
    ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
    ctx.clearRect(0,0,w,h);
    return {ctx,w,h};
  }
  function trace(ctx,points){
    ctx.moveTo(...points[0]);
    for(const p of points.slice(1)) ctx.lineTo(...p);
    ctx.closePath();
  }

  function layout(w,h,net,rotation) {
    const [[l,r],[b,t]]=net.bounds;
    const tile=Math.min(w,h)<150;
    const width=rotation%2 ? t-b : r-l, height=rotation%2 ? r-l : t-b;
    const scale=Math.min(w/width,h/height)*(tile ? .95 : .91);
    return {scale,cx:(l+r)/2,cy:(b+t)/2,tile};
  }
  function dash(type,tile) {
    if (type === 'border') return [];
    return type === 'ridge' ? (tile ? [3.4,1.6] : [10,4]) : (tile ? [1.05,1.55] : [2.5,3.5]);
  }
  function drawNet(canvas,net,options={}) {
    const {rotation=0,zoom=1,pan=[0,0],comparison} = options;
    const frame = canvasFrame(canvas);
    if (!frame) return;
    const {ctx,w,h} = frame;
    const {scale,cx,cy,tile} = layout(w,h,net,rotation);
    ctx.save();
    ctx.translate(w/2+pan[0],h/2+pan[1]);
    ctx.rotate(-rotation*Math.PI/2);
    const points = net.vertices.map(([u,v]) => [(u-cx)*scale*zoom,(cy-v)*scale*zoom]);
    if (!comparison) {
      net.faces.forEach((ids,i) => {
        ctx.fillStyle = tint(net,i,options);
        ctx.beginPath();
        trace(ctx,ids.map(id => points[id]));
        ctx.fill();
      });
    }
    ctx.lineJoin = 'round';
    for (const edge of net.edges) {
      const {a,b,type} = edge;
      if (type === 'border' || type === 'flat') continue;
      const [ax,ay] = points[a], [bx,by] = points[b];
      ctx.beginPath();
      const reversed = comparison?.opposite.has(edge);
      ctx.strokeStyle = comparison?.matching.has(edge) ? '#87938e' : comparison?.color || ink[type];
      ctx.lineWidth = tile ? 1 : reversed ? 2.8 : 1.7;
      // Separate coincident creases with conflicting assignments by two pixels.
      if (reversed) {
        const sign = (ax < bx || (ax === bx && ay < by) ? 1 : -1)*comparison.offset;
        const length = Math.hypot(bx-ax,by-ay);
        ctx.save();
        ctx.translate(sign*(ay-by)/length,sign*(bx-ax)/length);
      }
      ctx.setLineDash(dash(type,tile));
      ctx.moveTo(ax,ay);
      ctx.lineTo(bx,by);
      ctx.stroke();
      if (reversed) ctx.restore();
    }
    ctx.beginPath();
    ctx.setLineDash([]);
    ctx.lineWidth = tile ? 1.05 : 1.85;
    ctx.strokeStyle = ink.border;
    ctx.lineCap='round';
    for (const {a,b,type} of net.edges) {
      if (type!=='border') continue;
      ctx.moveTo(...points[a]);
      ctx.lineTo(...points[b]);
    }
    ctx.stroke();
    ctx.restore();
  }

  function createRaster(){
    const canvas=document.createElement('canvas');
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
  let raster;
  function paintRaster(frame,polys,lines){
    if(raster===undefined) raster=createRaster();
    const {ctx,w,h}=frame;
    if(!raster||raster.gl.isContextLost()){
      // Paint lines with their faces so the backs of pleats stay hidden.
      polys.sort((a,b)=>b.depth-a.depth);
      for(const {points,c,id} of polys){
        ctx.fillStyle=css(c);
        ctx.beginPath();
        trace(ctx,points.map(p=>p.slice(0,2)));
        ctx.fill();
        for(const {a,b,c,left,right} of lines){
          if(left!==id && right!==id) continue;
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
    const {width,height}=ctx.canvas;
    if(canvas.width!==width||canvas.height!==height){
      canvas.width=width;
      canvas.height=height;
    }
    const data=[];
    for(const {points,c:ink} of polys) for(let i=1;i<points.length-1;i++)
      for(const [x,y,z] of [points[0],points[i],points[i+1]]) data.push(x/w*2-1,1-y/h*2,z,...ink);
    gl.viewport(0,0,width,height);
    gl.clearColor(0,0,0,0);
    gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER,vertex);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(data),gl.STREAM_DRAW);
    gl.enableVertexAttribArray(p);
    gl.enableVertexAttribArray(c);
    gl.vertexAttribPointer(p,3,gl.FLOAT,false,24,0);
    gl.vertexAttribPointer(c,3,gl.FLOAT,false,24,12);
    gl.drawArrays(gl.TRIANGLES,0,data.length/6);
    if(lines.length){
      const vertices=lines.flatMap(({a,b,c:ink})=>[a,b].flatMap(([x,y,z])=>[x/w*2-1,1-y/h*2,z,...ink]));
      gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(vertices),gl.STREAM_DRAW);
      gl.drawArrays(gl.LINES,0,vertices.length/6);
    }
    ctx.drawImage(canvas,0,0,w,h);
  }

  const initialPitch = .39, initialYaw = .59;
  function drawModel(canvas,net,options={}) {
    const {yaw=0,pitch=0,progress=1,rotation=0,zoom=1,pan=[0,0],flat=false} = options;
    const frame = canvasFrame(canvas);
    if (!frame) return;
    const {ctx,w,h} = frame, base = layout(w,h,net,rotation);
    const easing = progress*progress*(3-2*progress);
    const az = yaw + initialYaw*easing - (rotation === 3 ? -1 : rotation)*Math.PI/2*(1-easing);
    const el = pitch + Math.PI/2 + (initialPitch-Math.PI/2)*easing;
    const right = [Math.cos(az),Math.sin(az),0];
    const direction = [Math.sin(az)*Math.cos(el),-Math.cos(az)*Math.cos(el),Math.sin(el)];
    const up = G.cross(direction,right);
    const world = net.fold(progress);
    const view = world.map(p => [G.dot(p,right),G.dot(p,up),G.dot(p,direction)]);
    const bounds = [0,1,2].map(i => {
      const values = view.map(p => p[i]);
      const min = Math.min(...values), max = Math.max(...values);
      return {center:(min+max)/2,span:max-min};
    });
    const [x,y,z] = bounds;
    const scale = zoom*(flat ? base.scale : Math.min(.91*w/x.span,(.91-.04*easing)*h/y.span));
    const points = view.map(([u,v,d]) => [
      w/2+(u-x.center)*scale+pan[0], h/2-(v-y.center)*scale+pan[1], (z.center-d)/(z.span+1)
    ]);
    if (progress > .55 && el>0 && el<1.45) {
      ctx.save();
      ctx.translate(w/2,h/2+y.span*scale*.45);
      ctx.scale(Math.max(1,x.span*scale*.56),h*.1);
      const shadow = ctx.createRadialGradient(0,0,0,0,0,1);
      shadow.addColorStop(0,'rgba(46,45,34,'+(.38*(progress-.55))+')');
      shadow.addColorStop(1,'rgba(46,45,34,0)');
      ctx.fillStyle = shadow;
      ctx.fillRect(-1,-1,2,2);
      ctx.restore();
    }
    const light = G.unit([-.62,.93,.6]);
    const polys = net.faces.map((ids,i) => {
      const normal = G.normal(ids.map(id => view[id]));
      const lit = G.dot(light,normal)*(normal[2]<0 ? -1 : 1);
      const color = rgb(tint(net,i,options));
      const shade = G.mix(color,[.15,.22,.26],(.38-.37*lit)*Math.min(1,progress*5));
      return {id:i,points:ids.map(id => points[id]),c:shade,depth:ids.reduce((v,id) => v+points[id][2],0)/ids.length};
    });
    const lines = [];
    if (progress===1) {
      // Fully tucked layers are coplanar with their exterior faces.
      // Render the exterior polygons once to avoid depth-buffer flicker.
      const shell = polys.filter(p => !net.panels[p.id].hidden);
      for (const {points:corners,id} of shell) {
        corners.forEach((p,i) => {
          const offset=[0,0,-.0007];
          lines.push({left:id,a:G.add(p,offset),b:G.add(corners[(i+1)%corners.length],offset),c:[.35,.37,.37]});
        });
      }
      paintRaster(frame,shell,lines);
      return;
    }
    for (const {a,b,type,step,left,right} of net.edges) {
      if (type==='flat') continue;
      const start = points[a], end = points[b];
      const delta = G.sub(end,start), len = Math.hypot(...delta.slice(0,2));
      const active = !flat && progress < 1 && step === Math.floor(progress*net.steps);
      const c = active ? rgb(ink[type]) :
        G.mix(rgb(ink[type]),type === 'border' ? [.26,.32,.34] : [.48,.53,.54],easing);
      const [stroke,gap] = progress < .76 ? dash(type,false) : [];
      const at = (t,k) => G.add(G.mix(start,end,t),[-k*delta[1]/len,k*delta[0]/len,-.0003]);
      for (let i=0; i<len; i+=stroke ? stroke+gap : len) {
        for (const offset of active ? [-1,0,1] : [0]) {
          lines.push({left,right,a:at(i/len,offset),b:at(stroke ? Math.min(1,(i+stroke)/len) : 1,offset),c});
        }
      }
    }
    paintRaster(frame,polys,lines);
  }

  globalThis.FoldView = {drawNet,drawModel,initialPitch,initialYaw,ink};
})();
