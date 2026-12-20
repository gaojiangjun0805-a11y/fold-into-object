(function(){
  const {clamp}=FoldGeometry;
  const $=id=>document.getElementById(id);
  const label=i=>String(i+1).padStart(2,'0');

  function create(models,open){
    const tiles=$('tiles'), canvas=$('atlas'), wall=$('wall');
    const cards=models.map((model,i)=>{
      const card=document.createElement('button');
      card.className='tile';
      card.setAttribute('aria-label','第 '+(i+1)+' 题 · '+model.name);
      card.innerHTML='<span class="mini">'+FoldView.diagram(model,{coords:false})+
        '</span><span class="caption"><b>'+label(i)+'</b>'+model.name+'</span>';
      card.onclick=()=>{if(!dragged)open(i);};
      tiles.append(card);
      return card;
    });
    let progress=0, motion=0, direction=1, frame=0, visible=false, layout=[], scroll=0;
    let yaw=0,pitch=0,drag,dragged=false;
    const defaults=models.map(m=>FoldView.defaultView(m));

    function measure(){
      const bounds=wall.getBoundingClientRect();
      layout=cards.map(card=>{
        const r=card.firstChild.getBoundingClientRect();
        return {x:r.x-bounds.x+r.width/2,y:r.y-bounds.y+r.height/2,w:r.width,h:r.height};
      });
    }
    function render(){
      if(!visible)return;
      canvas.hidden=progress===0;
      wall.classList.toggle('spatial',progress>0);
      if(progress===0)return;
      if(!layout.length)measure();
      FoldView.drawAtlas(canvas,models,progress,layout,defaults,yaw,pitch);
    }
    function update(){
      $('wall-time').value=Math.round(progress*1000);
      $('wall-percent').value=Math.round(progress*100)+'%';
      const action=motion?'Ⅱ　暂停':progress===1?'↻　重新折叠':progress===0?'▶　全部折叠':
        direction<0?'▶　继续展开':'▶　继续折叠';
      if($('fold-all').textContent!==action)$('fold-all').textContent=action;
      $('unfold-all').disabled=progress===0||motion<0;
      $('nets').setAttribute('aria-pressed',progress===0);
      $('solids').setAttribute('aria-pressed',progress===1);
      const hint=progress?'左右拖动一起旋转 · 点选单题查看':'点任意图纸，单独查看折叠步骤';
      if($('wall-hint').textContent!==hint)$('wall-hint').textContent=hint;
      render();
    }
    function pause(){
      cancelAnimationFrame(frame);
      motion=0;
      frame=0;
      update();
    }
    function jump(t){
      progress=t;
      direction=1;
      pause();
    }
    function play(nextDirection){
      direction=nextDirection;
      cancelAnimationFrame(frame);
      if(direction>0&&progress===1)progress=0;
      motion=direction;
      const from=progress, start=performance.now();
      // Each design has its own hinge count. One clock keeps their endpoints together.
      function tick(time){
        progress=clamp(from+direction*Math.max(0,time-start)/16000,0,1);
        if(progress===(direction>0?1:0)){direction=1;pause();return;}
        update();
        frame=requestAnimationFrame(tick);
      }
      update();
      frame=requestAnimationFrame(tick);
    }
    $('fold-all').onclick=()=>motion?pause():play(direction);
    $('unfold-all').onclick=()=>play(-1);
    $('nets').onclick=()=>jump(0);
    $('solids').onclick=()=>jump(1);
    $('wall-time').oninput=e=>jump(Number(e.target.value)/1000);
    $('density').onclick=()=>{
      const large=wall.classList.toggle('large');
      $('density').setAttribute('aria-pressed',large);
      $('density').textContent=large?'缩小':'放大';
      layout=[];
      render();
    };
    tiles.onpointerdown=e=>{
      dragged=false;
      if(progress>0&&e.isPrimary)drag={x:e.clientX,y:e.clientY,yaw,pitch};
    };
    tiles.onpointermove=e=>{
      if(!drag||!e.isPrimary)return;
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(!dragged&&Math.hypot(dx,dy)<6)return;
      dragged=true;
      tiles.setPointerCapture(e.pointerId);
      yaw=drag.yaw+dx*.012;
      pitch=clamp(drag.pitch-dy*.012,-2,1.2);
      if(!motion)render();
    };
    tiles.onpointerup=tiles.onpointercancel=()=>{drag=null;};
    tiles.onkeydown=()=>{dragged=false;};
    new ResizeObserver(()=>{
      layout=[];
      if(!motion)render();
    }).observe(wall);
    return {
      pause,
      enter(){
        if(!visible)window.scrollTo(0,scroll);
        visible=true;
        layout=[];
        update();
      },
      leave(){
        if(!visible)return;
        scroll=window.scrollY;
        visible=false;
        pause();
        window.scrollTo(0,0);
      }
    };
  }
  globalThis.FoldGallery={create};
})();
