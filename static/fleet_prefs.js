(function(root){
 'use strict';
 const titles=()=>({power:tr('极限输出','Damage','火力重視'),auto:tr('稳定自律','Stable auto','安定オート'),
   oil:tr('省油','Low oil','省燃費'),train:tr('科研带练','PR training','開発艦育成')});
 const key=()=>Profiles.key('fleetPrefs');
 let settings;
 function load(){
   const data=JSON.parse(localStorage[key()]||'{}');
   settings={locks:data.locks||[],ban:data.ban||[],goal:data.goal||'auto'};
 }
 function locked(){
   return settings.locks.flatMap(({id,group})=>{
     const ship=byId.get(id);
     return ship?.group===group?[ship]:[];
   });
 }
 const excluded=g=>settings.ban.includes(g);
 const goal=()=>settings.goal;
 const title=()=>tr('选舰规则','Ship rules','選艦条件');
 function check(flat){
   const missing=settings.locks.filter(r=>!flat.some(s=>s?.id===r.id&&s.group===r.group));
   const invalid=flat.filter(s=>s&&excluded(s.group));
   return [
    missing.length&&tr('未能安排锁定舰','Locked ships missing','固定艦を配置できません')+' · '+missing.map(r=>nm(cat.ships[r.group])+' #'+r.id).join(' / '),
    invalid.length&&tr('已排除','Excluded','除外')+' · '+invalid.map(shipName).join(' / ')
   ].filter(Boolean).join('　');
 }
 const rear=s=>[4,5,6,7,10,12,13,21,24].includes(htype(s));
 function reserve(base=six(()=>null),positions=[0,1,2,3,4,5]){
   const locks=locked(),picks=base.map(s=>s&&!excluded(s.group)&&!locks.some(l=>l.group===s.group&&l.id!==s.id)?s:null);
   const held=new Set(locks.map(s=>s.id));
   for(const s of locks){
     if(picks.some(v=>v?.id===s.id))continue;
     const row=positions.filter(i=>(i<3)===rear(s));
     const pos=row.find(i=>!picks[i])??row.slice().reverse().find(i=>!held.has(picks[i]?.id));
     if(pos!=null&&!held.has(picks[pos]?.id))picks[pos]=Engine.make(s);
   }
   return picks;
 }
 function start(){return {draft:structuredClone(settings),q:'',limit:36}}
 function results(d){
   const ids=new Set(slots().filter(Boolean).map(s=>s.id));
   const ships=owned.filter(s=>def(s)&&![8,17,22].includes(htype(s))&&matches(def(s),d.q,s))
     .sort((a,b)=>Number(ids.has(b.id))-Number(ids.has(a.id)));
   return ships.slice(0,d.limit).map(s=>{
     const on=d.draft.locks.some(v=>s.id===v.id),off=d.draft.ban.includes(s.group);
     return `<div class="fpShip">${img(def(s))}<div><b>${esc(shipName(s))}</b><small>Lv.${s.level} · #${s.id}</small></div>
      ${mini('fp:lock:'+s.id,'Lock',tr('锁定实舰','Lock ship','固定'),on?'primary':'plain')}
      ${mini('fp:ban:'+s.group,'CircleMinus',tr('排除同名舰','Exclude group','同名艦を除外'),off?'fpBanned':'plain')}</div>`;
   }).join('')+(ships.length>d.limit?btn('fp:more','ChevronDown',tr('更多','More','もっと見る')):'');
 }
 function render(d){
   const {locks,ban}=d.draft;
   const chips=locks.map(r=>btn('fp:lock:'+r.id,'Lock',nm(cat.ships[r.group])+' #'+r.id+' ×'))
     .concat(ban.map(g=>btn('fp:ban:'+g,'CircleMinus',nm(cat.ships[g])+' ×','fpBanned')));
   const body=`<p>${tr('锁定指定的实舰，排除则跳过所有同名舰。适用于常规、活动及大世界推荐。已保存方案不变。','Lock a specific copy or exclude all copies. Applies to standard, event and Siren recommendations. Saved plans stay unchanged.','実艦を固定、同名艦をまとめて除外。通常・イベント・セイレーン作戦に適用。保存済み編成は変更しません。')}</p>
    <div class="row wrap">${ic('Lock',16)}${tr('锁定','Locked','固定')} ${locks.length}　${ic('CircleMinus',16)}${tr('排除','Excluded','除外')} ${ban.length}
    ${btn('fp:clear','RotateCcw',tr('清空','Clear','リセット'),'plain')}</div>
    <div class="row wrap">${chips.join('')}</div>
    <input id="fpQuery" placeholder="${L('search')}" value="${esc(d.q)}"><div id="fpRows">${results(d)}</div>`;
   const after=()=>$('fpQuery').oninput=e=>{d.q=e.target.value;d.limit=36;$('fpRows').innerHTML=results(d)};
   return {head:title(),body,after,foot:btn('back','',L('cancel'))+btn('fp:save','Check',L('apply'),'primary')};
 }
 function remember(value){
   if(!titles()[value])return;
   settings.goal=value;
   localStorage[key()]=JSON.stringify(settings);
 }
 function act(d,k,y){
   const a=d.draft,v=+y;
   if(k==='save'){
     settings=a;remember(a.goal);
     const prev=modalStack.at(-2);
     if(prev){prev.current=null;prev.editing=-1;prev.skip=[]}
     return back();
   }
   if(k==='lock'){
     const current=a.locks.find(r=>r.id===v),group=current?.group||byId.get(v)?.group;
     a.locks=a.locks.filter(r=>r.group!==group);
     a.ban=a.ban.filter(g=>g!==group);
     if(!current&&group)a.locks.push({id:v,group});
   }
   if(k==='ban'){
     a.locks=a.locks.filter(r=>r.group!==v);
     a.ban=a.ban.includes(v)?a.ban.filter(g=>g!==v):[...a.ban,v];
   }
   if(k==='clear'){a.locks=[];a.ban=[]}
   if(k==='more')d.limit+=60;
   d.scroll=dialog.scrollTop;showModal();
 }
 root.FleetPrefs={start,render,act,load,check,reserve,excluded,locked,goal,remember,titles};
})(window);
