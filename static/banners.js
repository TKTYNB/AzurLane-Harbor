// A regional rate-up roster has a different scope from the permanent construction pools.
(function(root){
 'use strict';
 const akashi='https://azurlane-anime.jp/character/images/29_m.jpg';
 const artSource='https://azurlane-anime.jp/character/29.html';
 const region=()=>root.Profiles?.region()||'JP';
 const zone=()=>root.Profiles?.zone()||'JST';
 const stamp=value=>root.Profiles?.clock(value)||value?.slice(0,16).replace('T',' ')||'';
 const notice=()=>region()+' '+tr('公告','news','公式告知');
 function evaluate(data,unlocked,now=Date.now()){
  if(data?.status!=='verified'||data.region!==region()||data.schema!==1||!Array.isArray(data.pools))return [];
  return data.pools.filter(p=>p?.verified===true&&Date.parse(p.start)<=now&&now<Date.parse(p.end)
   &&Array.isArray(p.ships)&&p.ships.length&&p.ships.every(s=>Number.isInteger(s.group)&&s.group>0)
   &&new Set(p.ships.map(s=>s.group)).size===p.ships.length).map(pool=>{
    const known=unlocked?.size>0;
    const missing=known?pool.ships.filter(row=>!unlocked.has(row.group)):[];
    return {pool,missing,known,complete:known&&missing.length===0}
   }).sort((a,b)=>b.missing.length-a.missing.length)
 }
 function active(){
  const consistent=(!dock.region||dock.region===region())&&(!extra.region||extra.region===region())&&extra.capture_end_local===dock.capture_end_local&&extra.groups?.length;
  return evaluate(bannerData,consistent?got:null)
 }
 const poolName=p=>p.title?.[lang]||p.name;
 const poolIds=entries=>entries.map(x=>x.pool.id).join(',');
 const shipTitle=s=>cat.ships[s.group]?nm(cat.ships[s.group]):s.name||'#'+s.group;
 const date=iso=>stamp(iso).slice(5,10).replace('-','/');
 const heading=()=>tr('限时建造','Limited build','期間限定建造');
 function closing(pool){
  const day=date(pool.end);
  if(pool.maintenanceEnd)return tr(day+' 维护前',day+' before maintenance',day+' メンテ前');
  return day+' '+stamp(pool.end).slice(11,16)+' '+zone()
 }
 function buttons(){
  const events=root.Updates?.title('events')||tr('只更新活动','Events only','イベントのみ更新');
  const center=root.Updates?.title('updates')||tr('更新中心','Update center','更新センター');
  return `<div class="bn-refresh">${btn('banners','',L('bannerUpdate'))}${btn('events','',events)}
    ${btn('update','',L('fullUpdate'))}${btn('updates','Layers','','',center)}</div>`
 }
 function unknown(){
  return `<p class="bn-unknown">${tr('暂无可核实的当期名单，请更新卡池或查看该区服公告。','No confirmed roster. Refresh pools or check news for your region.','確認できる開催情報がありません。建造情報を更新するか公式告知をご確認ください。')}</p>`
 }
 function complete(){
  return `<a class="bn-akashi" href="${artSource}" target="_blank" rel="noopener noreferrer">
    <img alt="${tr('茗老板','Akashi','明石')}" src="${akashi}" data-alt="${url(cat.ships[31201]?.art)}">
    <span><small>${ic('CircleCheck',15)} ${tr('本期活动建造舰已集齐','All featured ships unlocked','対象艦は入手済み')}</small>
    <strong>${tr('当前卡池不用抽取哦，喵～','You can skip this pool, nya!','今回は引かなくていいにゃ！')}</strong></span></a>`
 }
 function teaser(entries){
  const first=entries[0];
  if(!first)return unknown();
  const {pool,known,missing}=first;
  const multi=entries.length>1;
  const name=multi?tr('全部活动池合计','All featured pools','全期間限定枠の合計'):poolName(pool);
  const period=multi?tr('各池时间见名单','See roster for dates','開催期間は一覧へ'):closing(pool);
  const title=`<div class="bn-title" data-ids="${esc(poolIds(entries))}"><span>${esc(name)}</span><small>${period}</small></div>`;
  if(!known)return title+`<p class="muted">${tr('请先同步账号核对图鉴。','Sync to check your collection.','同期して図鑑を照合してください。')}</p>`;
  const allMissing=new Map();
  for(const entry of entries)for(const row of entry.missing)allMissing.set(row.group,row);
  if(!allMissing.size){
   if(bannerData.uncertain?.length)return title+unknown();
   return title+complete()
  }
  const ships=[...allMissing.values()];
  const lead=ships[0],o=cat.ships[lead.group];
  const names=ships.map(shipTitle).join(' · ');
  const action=!multi&&ships.length===1&&o?'ship:'+lead.group+':0':'poolList';
  return title+`<button class="bn-new" data-act="${action}" title="${esc(names)}">
    <span class="bn-face rank${o?.rarity||lead.rarity||0}">${o?img(o,false,false,'',true):ic('Ship',26)}</span>
    <span class="bn-info"><span><b>NEW</b>${tr('还差 '+ships.length+' 艘，记得补图鉴',(ships.length===1?'1 featured ship missing':ships.length+' featured ships missing'),'未入手の対象艦 '+ships.length+' 隻')}</span>
    <strong>${esc(names)}</strong></span>${ic('ChevronRight',19)}</button>`
 }
 function home(entries=active()){
  const more=entries.length>1?' · '+entries.length:'';
  return `<div class="line"><h2>${ic('Sparkles',20)}${heading()}${more}</h2>
   <button class="path" data-act="poolList">${tr('查看名单','Roster','対象一覧')}${ic('ChevronRight',16)}</button></div>
   ${teaser(entries)}${buttons()}`
 }
 function member(s,known){
  const o=cat.ships[s.group];
  const missing=known&&!got.has(s.group);
  const state=missing?'NEW':known?L('unlocked'):'—';
  const rate=Number.isFinite(s.rate)?s.rate+'%':'';
  const title=esc(shipTitle(s));
  const who=o?'data-act="ship:'+s.group+':0"':'disabled';
  return `<button class="bn-member" ${who} data-new="${missing}">
   <span class="bn-face rank${o?.rarity||s.rarity||0}">${o?img(o):ic('Ship')}</span>
   <span class="grow"><strong>${title}</strong><small>${s.pickup?'UP · ':''}${rate}${!o?' · '+L('fullUpdate'):''}</small></span>
   <b>${state}</b>${o?ic('ChevronRight',16):''}</button>`
 }
 function details(entries=active()){
  const text=tr('按历史图鉴核对当期活动建造舰，含非 UP 活动舰。未计常驻陪跑、个人自选池和仅活动奖励舰。','Compares featured ships, including non-UP event ships, with past unlocks. Excludes permanent fillers, personal picks and reward-only ships.','図鑑の入手履歴と対象艦を照合します。非PUの期間限定艦を含み、通常枠、選べる建造、報酬限定艦は除外します。');
  const cards=entries.map(({pool,known,missing})=>{
   const rows=[...pool.ships].sort((a,b)=>Number(got.has(a.group))-Number(got.has(b.group)));
   const label=known?(rows.length-missing.length)+' / '+rows.length:'—';
   const source=pool.sourceKind?.endsWith('_config')?region()+' '+tr('配置','data','データ'):notice();
   return `<section class="bn-group"><div class="line"><h2>${esc(poolName(pool))}</h2><b>${label}</b></div>
    <div class="line"><small>${date(pool.start)} – ${closing(pool)}</small>${link(pool.source,source)}</div>
    ${rows.map(s=>member(s,known)).join('')}</section>`
  }).join('');
  const missing=entries.some(({pool})=>pool.ships.some(s=>!cat.ships[s.group]));
  const warning=missing?`<div class="bn-warning">${tr('部分舰船尚未收录。','Some featured ships are missing from the catalog.','一部の艦船が図鑑にありません。')}
    ${btn('ships','Ship',tr('更新舰船','Update ships','艦船を更新'))}</div>`:'';
  return `<div id="jpRoster" class="bn-list" data-ids="${esc(poolIds(entries))}"><p class="muted">${text}</p>${warning}${cards}
    ${!entries.length||bannerData.uncertain?.length?unknown()+link(root.Profiles?.news()||'https://azurlane.jp/news/',notice()):''}
    <p class="muted">${region()} · ${esc(bannerData.version||'—')}　${tr('核对于','Checked','確認日時')} ${esc(stamp(bannerData.checkedAt)||'—')} ${zone()}</p>
    ${buttons()}</div>`
 }
 function refresh(onTimer=false){
  const node=$('jpBanners'),roster=$('jpRoster');
  if(!node&&!roster)return;
  const entries=active(),ids=poolIds(entries);
  // Keep keyboard focus on timer ticks, but always show a manual refresh.
  const shown=node?.querySelector('.bn-title')?.dataset.ids||'';
  if(node&&(!onTimer||shown!==ids))node.innerHTML=home(entries);
  if(roster&&(!onTimer||roster.dataset.ids!==ids))roster.outerHTML=details(entries)
 }
 root.Banners={evaluate,heading,home,details,refresh};
})(window);
