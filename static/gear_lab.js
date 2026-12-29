/* Local regional manufacturing data. All item/gear links use the host detail stack. */
(function(root){
 'use strict';
 const region=()=>root.Profiles?.region()||'JP';
 function source(){return typeof gearLabData!=='undefined' && gearLabData?.region===region() ? gearLabData : {}}
 function has(id){
  const d=source();
  return !!(d.routes?.[id]?.length || d.blueprints?.[id]);
 }
 function cleanSources(values){
  const good={};
  for(const [key,raw] of Object.entries(values||{})){
   if(typeof raw!=='string')continue;
   // Some cached Wiki results joined an empty field to the next "|field=value".
   const value=raw.replace(/\[\[([^|\]]+)\|([^\]]+)\]\]/g,'$2').replace(/\[\[([^\]]+)\]\]/g,'$1')
    .replace(/<br\s*\/?>/gi,' · ').split(/\|\s*[^|=]{1,30}\s*=/,1)[0].trim();
   if(value&&!/^[|{}]+$/.test(value)) good[key]=value;
  }
  return good;
 }
 function render(id){
  if(!has(id))return '';
  const d=source(),routes=d.routes?.[id]||[],design=d.blueprints?.[id];
  const lookup=typeof cat==='undefined'?{}:cat?.equips||{};
  const names=typeof itemNames==='undefined'?{}:itemNames||{};
  const supply=typeof extra==='undefined'?null:extra;
  const inventory=Array.isArray(supply?.items)?new Map(supply.items.map(v=>[+v.id,v.count])):null;
  const equips=typeof stock==='undefined'?null:stock?.equips;
  function cost(item,amount){
   const coins=item===0;
   const owned=coins?supply?.player?.gold:inventory?(inventory.get(item)??0):null;
   const label=coins?tr('物资','Coins','資金'):names[item]?nm(names[item]):'#'+item;
   const img=coins?ic('Coins',18):d.icons?.[item]?iconItem({icon:d.icons[item]}):ic('BookOpen',18);
   const mark=Number.isFinite(owned)?`<small class="${owned>=amount?'gl-ok':'gl-low'}">${tr('持有','Owned','所持')} ${owned}</small>`:'';
   return `<div class="gl-cost"><span class="gl-art">${img}</span><span>${esc(label)}</span><b>× ${amount}</b>${mark}</div>`;
  }
  function gear(i){
   const item=lookup[i],q=equips?.[i];
   if(!item)return `<span>#${i}</span>`;
   const owned=equips?`<small>${tr('仓库','Depot','倉庫')} ${q?.idle||0}　${tr('装备中','Equipped','装備中')} ${q?.worn||0}</small>`:'';
   return `<button type="button" class="gl-gear" data-how="equips:${i}" data-act="eq:equips:${i}">${iconItem(item)}<span>${esc(nm(item))} T${item.tech} × 1${owned}</span>${ic('ChevronRight',16)}</button>`;
  }
  // Display every upstream branch, keeping costs scoped to one conversion.
  function branch(row,seen){
   const next=row.from,up=seen.has(next)?[]:d.routes?.[next]||[];
   const note=d.blueprints?.[next];
   const option=note?`<div class="gl-note">${tr('该前置也可合成','This prerequisite can also be crafted','この素材装備は製作も可能')} · ${tr('设计图','Designs','設計図')} × ${note.count} ＋ ${tr('物资','Coins','資金')} × ${note.coins}</div>`:'';
   const upstream=up.map(r=>`<details class="gl-pre"><summary>${tr('上一步','Previous step','前の開発')} · ${esc(nm(lookup[r.from])||'#'+r.from)} T${lookup[r.from]?.tech??'?'} → ${esc(nm(lookup[next]))} T${lookup[next]?.tech??'?'}</summary>${branch(r,new Set([...seen,next]))}</details>`).join('');
   return `<div class="gl-step">${gear(next)}<div class="gl-costs">${row.items.map(pair=>cost(...pair)).join('')}${cost(0,row.coins)}</div>${option}${upstream}</div>`;
  }
  const header=(glyph,title)=>`<h3>${ic(glyph,17)} ${title}<small>${region()}</small></h3>`;
  const lab=routes.length?header('Route',tr('装备研发','Gear Lab','兵装開発'))+
   `<div class="gl-note">${tr('每条路线消耗一件前置装备及下列材料。点击前置装备查看获取方式。','Each route consumes one prerequisite and the listed materials. Select the gear to view its sources.','各ルートにつき素材装備1個と下記の素材を消費します。装備を選ぶと入手先を確認できます。')}</div>`+
   routes.map((r,n)=>(routes.length>1?`<b class="gl-route">${tr('路线','Route','ルート')} ${n+1} / ${routes.length}</b>`:'')+branch(r,new Set([+id]))).join(''):'';
  const periods=design?.series?.join(' / ');
  const research=periods?`<div class="gl-note">${tr(`科研项目第 ${periods} 期的奖励预览含该设计图，实际掉落随机。`,`Research series ${periods} lists this design as a possible reward. Drops are random.`,`科学研究室の第 ${periods} 期の報酬候補にこの設計図があります。入手はランダムです。`)}</div>`:'';
  const craft=design?header('Layers',tr('设计图合成','Gear crafting','装備製作'))+`<div class="gl-costs">${cost(design.item,design.count)}${cost(0,design.coins)}</div>${research}`:'';
  return `<section class="gear-lab">${lab}${craft}</section>`;
 }
 root.GearLab={render,has,cleanSources};
})(window);
