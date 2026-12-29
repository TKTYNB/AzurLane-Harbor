'use strict';
(function(root){
 // The old catalog points to the incomplete dadan_rw layer. Use the same
 // BWIKI illustration as build_catalog.py without modifying the local catalog.
 const hardiFile='c/cd/ggqyactla86zkkzsydv5yjm34qm1zu8.jpg';
 const wiki='https://patchwiki.biligame.com/images/blhx/';
 const hardiOriginal=o=>o.group===80105&&(!o.art||o.art.endsWith('/dadan_rw.webp')||o.art===wiki+hardiFile);

 function art(o,retro){
  if(retro&&o.retro_art)return o.retro_art;
  return hardiOriginal(o)?wiki+hardiFile:o.art;
 }
 function alt(o,retro){
  if(hardiOriginal(o)&&!(retro&&o.retro_art)){
   return wiki+'thumb/'+hardiFile+'/700px-'+encodeURIComponent('大胆立绘.jpg');
  }
  return o.icon_alt||o.icon;
 }

 // Index only public definitions. Quantities and equipped copies are always
 // read from the current profile and must not survive a profile switch.
 let indexed,byGroup;
 function exclusives(group){
  if(indexed!==cat.spweapons){
   indexed=cat.spweapons;
   byGroup=new Map();
   for(const item of Object.values(indexed)){
    if(!item.unique)continue;
    if(!byGroup.has(item.unique))byGroup.set(item.unique,[]);
    byGroup.get(item.unique).push(item);
   }
  }
  return byGroup.get(group)||[];
 }
 const base=id=>cat.spweapon_base?.[id]??id;

 function inspect(s,planned=false){
  if(!s?.id)return [];
  const copy=planned?ship(s):s;
  if(!copy||copy.group!==s.group||copy.npc||copy.activity_npc)return [];
  const worn=base(copy.spweapon?.[0]?.template_id);
  const current=cat.spweapons[planned?base(s.sp):worn];
  // Special-weapon rarity 3 is purple T2. Normal equipment uses a different scale.
  if(!current||current.unique!==0||current.rarity!==3||current.tech!==2)return [];
  const options=exclusives(copy.group);
  if(!options.length)return [];
  const template=cat.templates?.[copy.template_id];
  return options.map(item=>{
   const stock=qty('spweapons',item.id);
   let availability='missing';
   if(worn===item.id)availability='equipped';
   else if(stock.idle>0)availability='idle';
   else if(stock.total>0)availability='busy';
   let restriction='';
   if(typeof template?.sp!=='boolean'||!template.type)restriction='unknown';
   else if(!template.sp||!Engine.spUnlocked(copy))restriction='locked';
   else if(!Engine.canEquip(copy,5,current.id)||!Engine.canEquip(copy,5,item.id))restriction='incompatible';
   return {item,availability,restriction};
  });
 }

 function status(key){
  switch(key){
   case 'idle':return tr('仓库有闲置','In storage','倉庫にあり');
   case 'busy':return tr('已持有，其他舰船装备中','Equipped elsewhere','他の艦船が装備中');
   case 'equipped':return tr('本舰实际已装备','Already equipped on this ship','この艦に装備済み');
   case 'missing':return tr('尚未持有','Not owned','未所持');
   case 'unknown':return tr('槽位状态待核对','Check slot status','装備枠の状態を要確認');
   case 'locked':return tr('兵装槽尚未开放','Augment slot locked','特殊装備枠が未解放');
   case 'incompatible':return tr('当前舰种不可用','Hull type incompatible','現在の艦種では装備不可');
  }
 }
 function badge(s){
  const choice=inspect(s).find(row=>!row.restriction);
  if(!choice)return '';
  const {item,availability}=choice;
  const label=tr('专武','Unique','専用');
  const title=esc(`${nm(item)} · ${status(availability)}`);
  return `<span class="dp-badge dp-${availability}" title="${title}" aria-label="${title}">${label}</span>`;
 }
 function notice(s,planned=false){
  const choices=inspect(s,planned);
  if(!choices.length)return '';
  const label=planned?tr('方案使用紫色通用兵装','Plan uses a purple general augment','編成案は紫の汎用特殊装備')
                     :tr('正使用紫色通用兵装','Purple general augment equipped','紫の汎用特殊装備を装備中');
  const unique=tr('专武','Unique','専用');
  return choices.map(({item,availability,restriction})=>{
   const details=[label,status(availability)];
   if(restriction)details.push(status(restriction));
   return `<button class="dp-notice dp-${availability}" data-act="eq:spweapons:${item.id}" data-how="spweapons:${item.id}">
    ${iconItem(item)}<span class="grow"><b>${unique} · ${esc(nm(item))}</b><small>${details.join(' · ')}</small></span>${ic('ChevronRight',16)}
   </button>`;
  }).join('');
 }
 root.DockPlus={art,alt,inspect,badge,notice};
})(window);
