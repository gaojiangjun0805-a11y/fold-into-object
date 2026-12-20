(function () {
  // Heights in paper units. Horizontal roof coordinates are fractions of
  // each wing's width, measured from the central block to the outer eave.
  const roofs={
    chalet:[[0,3.6],[.5,6.5],[1,3.6]],
    hall:[[0,4.2],[.5,5.7],[1,4.2]],
    steep:[[0,3.6],[.5,7.35],[1,3.6]],
    loft:[[0,3.5],[.19,5.7],[.5,6.6],[.81,5.7],[1,3.5]],
    tower:[[0,5.5],[.5,8],[1,5.5]],
    lantern:[[0,4.5],[.3,7.1],[.7,7.1],[1,4.5]],
    barn:[[0,3.5],[.24,5.1],[.76,5.1],[1,3.5]],
    terrace:[[0,4.7],[1,4.7]],
    keep:[[0,7.6],[1,7.6]],
    shed:[[0,6.2],[1,3.2]],
    sail:[[0,3.6],[1,7.1]],
    offset:[[0,4.3],[.32,6.9],[1,3.5]],
    spire:[[0,5],[.18,6.8],[.5,8.1],[.82,6.8],[1,5]],
    gallery:[[0,3.2],[.34,5.4],[.7,5.4],[1,4]],
    pavilion:[[0,3.8],[.15,5.2],[.5,5.9],[.85,5.2],[1,3.8]],
    slope:[[0,6.2],[.4,6.2],[1,3.8]]
  };
  const plans=[
    ['钟楼与双山墙',8.8,'chalet','loft'],
    ['双塔门楼',3.5,'spire','spire'],
    ['高低坡屋',5.4,'steep','shed'],
    ['双翼展馆',4.2,'lantern','pavilion'],
    ['错层工坊',6.4,'sail','offset'],
    ['河谷小屋',4.4,'chalet','hall'],
    ['双坡会馆',5.5,'hall','chalet'],
    ['山顶教堂',9.5,'steep','chalet'],
    ['高台别院',7.8,'loft','terrace'],
    ['北侧尖塔',4.5,'tower','shed'],
    ['南侧尖塔',4.5,'shed','tower'],
    ['双塔城门',3.5,'tower','tower'],
    ['坡顶回廊',4.3,'loft','loft'],
    ['折线美术馆',5,'sail','shed'],
    ['中央礼堂',7.8,'gallery','gallery'],
    ['双檐仓库',5.7,'barn','barn'],
    ['尖塔书院',8.8,'loft','chalet'],
    ['错层山庄',5.2,'offset','chalet'],
    ['小镇车站',6.1,'pavilion','terrace'],
    ['高低双塔',4.1,'spire','tower'],
    ['侧翼展厅',3.6,'lantern','lantern'],
    ['阶梯办公楼',6.1,'keep','terrace'],
    ['中央岗楼',8.8,'chalet','chalet'],
    ['坡顶礼堂',6.4,'hall','pavilion'],
    ['回廊双阁',4.2,'pavilion','lantern'],
    ['斜顶工厂',5.4,'shed','steep'],
    ['屋脊市集',3.9,'offset','offset'],
    ['高塔门厅',8.3,'barn','steep'],
    ['双翼钟楼',9.2,'hall','hall'],
    ['峭壁小屋',5.5,'steep','steep'],
    ['斜坡连廊',4.7,'shed','shed'],
    ['双塔别墅',3.5,'tower','spire'],
    ['石砌城门',4.3,'keep','keep'],
    ['剧场侧厅',6.4,'offset','sail'],
    ['错层双阁',5,'lantern','loft'],
    ['山麓工坊',5,'slope','shed'],
    ['双峰屋舍',4.3,'chalet','steep'],
    ['双斜顶展厅',3.5,'sail','sail'],
    ['门楼与长廊',7.2,'pavilion','slope'],
    ['边城哨所',5.6,'gallery','spire'],
    ['坡顶旅馆',6.4,'loft','tower'],
    ['斜顶塔楼',9.1,'shed','slope'],
    ['高低阁楼',4.1,'loft','spire'],
    ['古堡前厅',5.2,'keep','steep'],
    ['阶顶书馆',5,'terrace','lantern'],
    ['层叠门廊',7.2,'gallery','barn'],
    ['双翼粮仓',4.3,'barn','offset'],
    ['长廊别院',5,'chalet','gallery']
  ];
  // Positive offsets recess the front wall. Negative ones shorten the back.
  const footprints=[[-.8,-1.3],[.35,-.75],[2.9,-2.85],[-1.85,1.35],[1.85,-.65],
    [2.5,1.1],[-1.4,-2.6],[.6,-2.4],[3.2,.55],[-.45,1.25]];
  function model([name,h,a,b],index=0) {
    let net;
    return {name,get net() { return net ??= FoldBank.building(h,roofs[a],roofs[b],footprints[index%footprints.length]); }};
  }
  const items=plans.map(model);
  const sample=model(['双坡小屋',5,'hall','hall']);
  globalThis.FoldModels={items,targets:items.slice(0,5),sample};
})();
