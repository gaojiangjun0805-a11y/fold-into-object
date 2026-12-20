const test = require('node:test');
const assert = require('node:assert/strict');
require('../bank.js');
require('../geometry.js');
require('../models.js');
require('../view.js');

test('folding never rotates the stationary panel in the chosen view', t => {
  // Capture the projected root quad through the 2D fallback. Normalizing its
  // edges allows the renderer to fit the paper without changing its angle.
  global.window = {devicePixelRatio:1};
  global.document = {createElement:()=>({getContext:()=>null})};
  t.after(()=>{delete global.window; delete global.document;});
  let path,quad;
  const ctx = {
    setTransform(){},clearRect(){},save(){},restore(){},stroke(){},
    beginPath(){path=[];},closePath(){},
    moveTo(x,y){path.push([x,y]);},lineTo(x,y){path.push([x,y]);},
    fill(){if (path.length===4) quad=path;}
  };
  const canvas={clientWidth:550,clientHeight:400,getContext:()=>ctx};
  for(const model of FoldModels){
    const still={...model,edges:[],pose:s=>[model.pose(s)[model.root]]};
    for(const view of [FoldView.defaultView(model),{yaw:-1.1,pitch:.22,zoom:1.4}]){
      let start;
      for(const fraction of [0,.08,.4,.8,.99,1]){
        quad=null;
        FoldView.modelView(canvas,still,model.count*fraction,view);
        const edges=[1,3].flatMap(i=>FoldGeometry.sub(quad[i],quad[0]));
        const normalized=FoldGeometry.unit(edges);
        start ??= normalized;
        assert.ok(Math.hypot(...FoldGeometry.sub(normalized,start))<1e-8,model.id);
      }
    }
  }
});
