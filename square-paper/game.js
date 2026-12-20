(function(){
  const $=id=>document.getElementById(id);
  const models=FoldModels, V=FoldView;
  const {clamp,cells,blend,transform,sub,mul,dot,ease}=FoldGeometry;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const number=n=>String(n).padStart(2,'0');
  const canvas=$('model');
  let index=0,model,step,frame=0,numbers=false,white=true;
  let quiz=false,selected,submitted=false,choices=[];
  let grid=false,selectedCell=-1,cellView=null;
  const camera={yaw:0,pitch:0,zoom:1};
  const pointers=new Map();
  const pitch=m=>m.id==='plane'?.7:.46;
  const yaw=m=>m.id==='plane'?-.62:.59;
  const hashIndex=()=>Math.max(0,models.findIndex(m=>'#'+m.id===location.hash));

  function printPage(){
    const h=document.createElement('h1');
    h.textContent='折面成物　'+number(index+1)+' / 03　'+model.name;
    $('paper').replaceChildren(h,document.querySelector('.legend').cloneNode(true));
    $('paper').insertAdjacentHTML('beforeend',V.diagram(model,{numbers:true,plain:true})+
      '<div class="steps"><div>'+
      '<p>① 图案朝上，沿黑色实线裁外轮廓和内部切口。剪到线端就停。</p>'+
      '<p>② 按数字顺序，折动虚线旁标有该数字的一侧。保留全部 62 格，每格各占一处外表面。</p>'+
      '<p>③ 蓝色长虚线山折 90°，橙色短虚线谷折 90°。向你凸起的是山折，向里凹下的是谷折。</p>'+
      '<p>④ 参照右图合拢各面，用透明胶带固定接缝。</p>'+
      '</div><canvas></canvas></div>');
    V.modelView($('paper').querySelector('canvas'),model,model.count,{},480);
  }
  function showNet(){
    $('net').innerHTML=V.diagram(model,{numbers,grid,selected:selectedCell});
    $('net').classList.toggle('tracking',grid);
    $('track').setAttribute('aria-pressed',grid);
    $('numbers').setAttribute('aria-pressed',numbers);
    $('numbers').textContent=numbers?'隐藏折序':'显示折序';
  }
  function draw(){
    if(cellView){
      // Start with the sheet face up, then turn toward the tracked face.
      const t=ease(clamp((step/model.count-.75)*4,0,1));
      camera.yaw=cellView.yaw*t;
      camera.pitch=cellView.pitch*t;
    }
    V.modelView(canvas,model,step,{...camera,white,grid:grid&&!quiz,selected:selectedCell});
  }
  function sync(){
    const k=Math.ceil(step), edge=model.hinges[k-1];
    const finished=step>=model.count,flat=step===0;
    $('scrub').max=model.count;
    $('scrub').value=step;
    $('scrub').setAttribute('aria-valuetext','第 '+k+' 折，共 '+model.count+' 折');
    $('count').textContent=number(k)+' / '+model.count+' 折';
    $('previous-step').disabled=$('flat').disabled=flat;
    $('next-step').disabled=finished;
    $('play').textContent=frame?'Ⅱ　暂停':flat||finished?'▶　播放折叠':'▶　继续折叠';
    let note=flat?'沿黑色实线裁开，保留所有方格':finished?'折叠完成 · 拖动模型查看各面':'';
    if(grid&&finished)note=selectedCell<0?'点展开图中的方格，查看它在成品上的位置':V.location(selectedCell)+' · 这一格在成品上标为金色';
    if(!note){
      const action={valley:'谷折 90°',ridge:'山折 90°'}[edge.type];
      note=V.location(edge.child)+' 与 '+V.location(model.parents[edge.child])+' 之间 · '+action;
    }
    if($('status').textContent!==note)$('status').textContent=note;
    V.mark($('net').querySelector('svg'),finished ? null : edge);
    draw();
  }
  function stop(){
    cancelAnimationFrame(frame);
    frame=0;
  }
  function seek(value){
    stop();
    step=clamp(value,0,model.count);
    sync();
  }
  function playTo(target,ms){
    stop();
    const start=step, t0=performance.now();
    function tick(time){
      const t=clamp((time-t0)/ms,0,1);
      step=t===1?target:start+(target-start)*t;
      frame=t===1?0:requestAnimationFrame(tick);
      sync();
    }
    frame=requestAnimationFrame(tick);
    sync();
  }
  function reset(keepCell=false){
    if(!keepCell)cellView=null;
    Object.assign(camera,{yaw:0,pitch:0,zoom:1});
    pointers.clear();
  }
  $('play').onclick=()=>{
    if(frame){stop();sync();return;}
    if(step===model.count || step===0){reset(true);step=0;}
    playTo(model.count,Math.max(200,(model.count-step)*430));
    if(window.innerWidth<=760)$('playback').scrollIntoView({block:'end',behavior:reduced.matches?'instant':'smooth'});
  };
  $('scrub').oninput=e=>seek(Number(e.target.value));
  $('flat').onclick=()=>{reset(true);seek(0);};
  function byStep(dir){
    const next=clamp(dir>0?Math.floor(step)+1:Math.ceil(step)-1,0,model.count);
    if(reduced.matches)seek(next);
    else playTo(next,380);
  }
  $('previous-step').onclick=()=>byStep(-1);
  $('next-step').onclick=()=>byStep(1);
  $('track').onclick=()=>{
    grid=!grid;
    selectedCell=-1;
    reset();
    showNet();
    seek(model.count);
  };
  $('numbers').onclick=()=>{numbers=!numbers;showNet();sync();};
  $('color').onclick=()=>{
    white=!white;
    $('color').setAttribute('aria-pressed',!white);
    $('color').textContent=white?'上色':'白模';
    $('result').querySelector('h2').textContent=white?'立体白模':'立体纸模';
    draw();
  };
  $('print').onclick=()=>{stop();sync();printPage();window.print();};
  window.addEventListener('beforeprint',printPage);
  $('help').onclick=()=>{stop();sync();$('guide').showModal();};

  // Aim at the selected square from outside. Check several rays so that
  // recesses and the faces between the posts can be seen, too.
  function locateCell(id){
    const world=p=>transform(model.frames,p);
    const faces=model.pose(model.count).map(f=>({
      id:f.id,center:world(f.center),normal:world(f.normal),corners:f.corners.map(world)
    }));
    const target=faces[id];
    const origins=[target.center,...target.corners.map(c=>blend(target.center,c,.8))];
    let best=-Infinity;
    reset();
    for(let i=0;i<32;i++)for(let j=-8;j<=8;j++){
      const a=i*Math.PI/16,b=j*Math.PI/16;
      const eye=[Math.sin(a)*Math.cos(b),-Math.cos(a)*Math.cos(b),Math.sin(b)];
      const facing=dot(eye,target.normal);
      if(facing<.15)continue;
      let rating=facing-.45*Math.abs(facing-.85)-.25*Math.abs(b-.46)+.1*Math.cos(a-yaw(model));
      if(rating<=best)continue;
      for(const origin of origins){
        const blocked=faces.some(f=>{
          const k=dot(eye,f.normal);
          if(f.id===id||Math.abs(k)<1e-6)return false;
          const delta=sub(f.center,origin), t=dot(delta,f.normal)/k;
          return t>1e-6 && sub(delta,mul(eye,t)).every(x=>Math.abs(x)<.5001);
        });
        if(blocked)rating-=origin===target.center?10:1;
        if(rating<=best)break;
      }
      if(rating>best){
        best=rating;
        camera.yaw=a-yaw(model);
        camera.pitch=b-pitch(model);
      }
    }
    cellView={yaw:Math.atan2(Math.sin(camera.yaw),Math.cos(camera.yaw)),pitch:camera.pitch};
    selectedCell=id;
    showNet();
    seek(model.count);
  }

  // Transform screen coordinates into the diagram's viewBox at any size.
  $('net').onclick=event=>{
    const svg=$('net').querySelector('svg');
    const p=new DOMPoint(event.clientX,event.clientY).matrixTransform(svg.getScreenCTM().inverse());
    const x=p.x/60,y=9-p.y/60;
    if(grid){
      const id=cells.findIndex(([u,v])=>Math.abs(x-u)<=.5&&Math.abs(y-v)<=.5);
      if(id>=0)locateCell(id);
      return;
    }
    let best=.16,match;
    for(const e of model.hinges){
      const [a,b]=e.a,[c,d]=e.b;
      const t=clamp((x-a)*(c-a)+(y-b)*(d-b),0,1);
      const dist=Math.hypot(x-a-t*(c-a),y-b-t*(d-b));
      const [u,v]=blend(blend(e.a,e.b,.5),cells[e.child],.4);
      const delta=numbers?Math.min(dist,Math.hypot(x-u,y-v)):dist;
      if(delta<best){best=delta;match=e;}
    }
    if(!match){openZoom(model);return;}
    reset();
    step=match.step-1;
    if(reduced.matches)seek(match.step);
    else playTo(match.step,820);
  };

  // A quiz uses the very same three plans. Choosing a diagram never changes
  // which mesh is shown until the answer has been checked.
  function newQuestion(){
    submitted=false;selected=null;
    $('check').disabled=true;
    $('verify').hidden=$('retry').hidden=true;
    $('verdict').textContent='选择一张图，放大后再确认答案。';
    $('options').replaceChildren();
    choices=[...models];
    for(let i=2;i>0;i--){
      const j=Math.floor(Math.random()*(i+1));
      [choices[i],choices[j]]=[choices[j],choices[i]];
    }
    choices.forEach((m,i)=>{
      const b=document.createElement('button');
      b.innerHTML=V.diagram(m,{coords:false})+String.fromCharCode(65+i);
      b.setAttribute('aria-pressed','false');
      b.onclick=()=>{
        if(!submitted){
          selected=m;
          [...$('options').children].forEach(el=>el.setAttribute('aria-pressed',el===b));
          $('check').disabled=false;
          $('verdict').textContent='已选 '+String.fromCharCode(65+i)+'，可以重新选择。';
        }
        openZoom(m,'选项 '+String.fromCharCode(65+i));
      };
      $('options').append(b);
    });
  }
  $('check').onclick=()=>{
    if(!selected||submitted)return;
    submitted=true;
    $('check').disabled=true;
    $('verify').hidden=$('retry').hidden=false;
    const answer=choices.indexOf(model);
    $('options').children[answer].classList.add('correct');
    if(selected!==model)$('options').children[choices.indexOf(selected)].classList.add('wrong');
    $('verdict').textContent=selected===model?'答对了！这张图能折出'+model.name+'。':
      '你选的是'+selected.name+'。正确答案是 '+String.fromCharCode(65+answer)+'，能折出'+model.name+'。';
  };
  $('verify').onclick=()=>{show(index,false);$('play').click();};
  $('retry').onclick=newQuestion;
  const dots=models.map((m,i)=>{
    const b=document.createElement('button');
    b.setAttribute('aria-label','第 '+(i+1)+' 张');
    b.onclick=()=>show(i,quiz);
    $('dots').append(b);return b;
  });
  function show(next,challenge){
    stop();
    quiz=challenge;
    index=(next+models.length)%models.length;
    model=models[index];
    selectedCell=-1;
    step=model.count;
    reset();
    dots.forEach((b,i)=>{if(i===index)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');});
    $('counter').textContent=number(index+1)+' / 03';
    $('name').textContent=quiz?'猜折法':model.name;
    $('hint').textContent=quiz?'旋转模型，再选出对应的展开图。':model.hint;
    $('browse').setAttribute('aria-pressed',!quiz);
    $('quiz').setAttribute('aria-pressed',quiz);
    $('choices').hidden=!quiz;
    $('pattern').hidden=$('playback').hidden=$('print').hidden=quiz;
    if(quiz)newQuestion();
    else{
      history.replaceState(null,'','#'+model.id);
      showNet();
    }
    sync();
  }
  $('prev').onclick=()=>show(index-1,quiz);
  $('next').onclick=()=>show(index+1,quiz);
  $('quiz').onclick=()=>show(index,true);
  $('browse').onclick=()=>show(index,false);
  window.addEventListener('hashchange',()=>show(hashIndex(),false));
  document.addEventListener('keydown',e=>{
    if(document.querySelector('dialog[open]') || e.target.matches('canvas,input') || e.altKey||e.ctrlKey||e.metaKey)return;
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();show(index+(e.key==='ArrowLeft'?-1:1),quiz);
    }
  });
  for(const area of [document.querySelector('.titlebar'),$('net')]){
    let start;
    area.addEventListener('touchstart',e=>{
      start=e.touches.length===1 ? e.touches[0] : null;
    },{passive:true});
    area.addEventListener('touchend',e=>{
      if(!start)return;
      const dx=e.changedTouches[0].clientX-start.clientX,dy=e.changedTouches[0].clientY-start.clientY;
      start=null;
      if(Math.abs(dx)>55 && Math.abs(dx)>2*Math.abs(dy)){
        if(e.cancelable)e.preventDefault();
        show(index+(dx<0?1:-1),quiz);
      }
    },{passive:false});
  }

  function turn(x,y){
    cellView=null;
    camera.yaw+=x;
    camera.pitch=clamp(camera.pitch+y,-Math.PI/2-pitch(model),Math.PI/2-pitch(model));
    draw();
  }
  $('left').onclick=()=>turn(-Math.PI/6,0);
  $('right').onclick=()=>turn(Math.PI/6,0);
  $('reset').onclick=()=>{reset();draw();};
  for(const [id,a] of [['front',0],['top',Math.PI/2],['base',-Math.PI/2]]){
    $(id).onclick=()=>{reset();turn(-yaw(model),a-pitch(model));};
  }
  canvas.onkeydown=e=>{
    const move={ArrowLeft:[-.2,0],ArrowRight:[.2,0],ArrowUp:[0,.2],ArrowDown:[0,-.2]}[e.key];
    if(move){e.preventDefault();turn(...move);}
  };
  canvas.onpointerdown=e=>{
    pointers.set(e.pointerId,[e.clientX,e.clientY]);
    canvas.setPointerCapture(e.pointerId);
  };
  canvas.onpointermove=e=>{
    const prev=pointers.get(e.pointerId);
    if(!prev)return;
    const now=[e.clientX,e.clientY];
    pointers.set(e.pointerId,now);
    if(pointers.size===2){
      const q=[...pointers].find(([id])=>id!==e.pointerId)[1];
      const len=p=>Math.hypot(p[0]-q[0],p[1]-q[1])||1;
      camera.zoom=clamp(camera.zoom*len(now)/len(prev),.5,3);
      draw();
    }else turn((now[0]-prev[0])*.012,(prev[1]-now[1])*.012);
  };
  canvas.onlostpointercapture=e=>pointers.delete(e.pointerId);
  canvas.onwheel=e=>{e.preventDefault();camera.zoom=clamp(camera.zoom*Math.exp(-e.deltaY*.002),.5,3);draw();};
  new ResizeObserver(draw).observe(canvas);

  let zoom=1,offset=[0,0],drag;
  const stage=$('zoom-stage');
  function setZoom(value){
    zoom=clamp(value,1,4);
    offset=offset.map((n,i)=>{
      const lim=(zoom-1)*(i?stage.clientHeight:stage.clientWidth)/2;
      return clamp(n,-lim,lim);
    });
    $('fit').textContent=Math.round(zoom*100)+'%';
    $('minus').disabled=zoom===1;
    $('plus').disabled=zoom===4;
    $('zoom-net').style.transform='translate('+offset[0]+'px,'+offset[1]+'px) scale('+zoom+')';
  }
  function openZoom(m,title){
    stop();sync();
    $('zoom-title').textContent=title||m.name+' · 展开图';
    $('zoom-net').innerHTML=V.diagram(m,{numbers:!quiz&&numbers,grid:!quiz&&grid,selected:selectedCell});
    $('zoom-dialog').showModal();
    setZoom(1);
  }
  $('enlarge').onclick=()=>openZoom(model);
  $('fit').onclick=()=>setZoom(1);
  $('minus').onclick=()=>setZoom(zoom-.5);
  $('plus').onclick=()=>setZoom(zoom+.5);
  stage.onwheel=e=>{e.preventDefault();setZoom(zoom*Math.exp(-e.deltaY*.002));};
  stage.onpointerdown=e=>{drag=[e.clientX,e.clientY,...offset];stage.setPointerCapture(e.pointerId);};
  stage.onpointermove=e=>{if(drag){offset=[drag[2]+e.clientX-drag[0],drag[3]+e.clientY-drag[1]];setZoom(zoom);}};
  stage.onlostpointercapture=()=>{drag=null;};
  show(hashIndex(),false);
})();
