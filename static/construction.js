/* Regional permanent construction. Keep the recommendation independent of album filters. */
(() => {
'use strict';
const region=()=>window.Profiles?.region()||'JP';
const pools = ['light', 'heavy', 'special'];
const names = {
 light:['轻型','Light','小型艦'],
 heavy:['重型','Heavy','大型艦'],
 special:['特型','Special','特型艦']
};
const label = key => tr(...names[key]);
let opened = '';

function evaluate(data, ships, unlocked) {
 if ((data?.region||'JP')!==region() || !data?.pools || !ships || !unlocked?.has) return null;
 const rows=[];
 for (const key of pools) {
  const p = data.pools[key];
  if (!Array.isArray(p?.groups) || !p.groups.length || !(p.cubes>0 && p.coins>0)) return null;
  const ids = [...new Set(p.groups)];
  if (ids.some(id => !ships[id])) return null;
  const missing = ids.filter(id=>!unlocked.has(id)).map(id=>ships[id])
    .sort((a,b)=>b.rarity-a.rarity || a.group-b.group);
  rows.push({key, total:ids.length, cubes:p.cubes, coins:p.coins, missing});
 }
 const max = Math.max(...rows.map(r=>r.missing.length));
 const best = max ? rows.filter(r=>r.missing.length===max) : [];
 return {rows,best};
}

function poolButton(row, recommended) {
 const {key,cubes,coins,total,missing}=row;
 const n=missing.length;
 const costs=tr(`每次消耗 ${cubes} 个心智魔方和 ${coins} 物资`,
  `Each build costs ${cubes} ${cubes===1?'cube':'cubes'} and ${coins} coins`,
  `1回につきキューブ${cubes}個、資金${coins}`);
 const count=tr(`共 ${total} 艘，${n} 艘未解锁`,`${n} of ${total} missing`,`全${total}隻中${n}隻未入手`);
 const desc=[label(key),count,costs].join(' · ');
 return `<button type="button" class="ct-pool${recommended?' ct-best':''}" data-build="${key}" aria-controls="ct-panel" aria-expanded="${opened===key}" aria-label="${esc(desc)}" title="${esc(desc)}">
  <span class="ct-label">${label(key)}${ic('ChevronDown',14)}</span>
  <span class="ct-count"><strong>${n}</strong><span> / ${total}</span></span>
  <span class="ct-price" title="${esc(costs)}"><span>${ic('Box',14)}${cubes}</span><span>${ic('Coins',14)}${formatNum(coins)}</span></span>
 </button>`;
}

function sourceInfo() {
 const {date,version,revision}=construction;
 const root=`https://github.com/AzurLaneTools/AzurLaneLuaScripts/blob/${encodeURIComponent(revision)}/${region()}/sharecfg/`;
 const sources=[
  [root+'ship_data_group.lua', region()+' '+tr('图鉴','collection','図鑑')],
  [root+'ship_data_create_material.lua',tr('单次消耗','Costs','消費資源')]
 ];
 return `<div class="ct-info"><div class="ct-refs"><strong>${region()} ${esc(version)} · ${esc(date)} ${window.Profiles?.zone()||'JST'}</strong>
  ${sources.map(([url,title])=>`<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(title)} ${ic('ExternalLink',13)}</a>`).join('')}</div>
  <p>${tr('按完整图鉴统计各池未解锁舰船，已退役的舰船仍算已解锁。只纳入本服图鉴明确标注的常驻池，排除限时、须先解锁和来源不明的舰船。跨池舰船在各池各算一次，并列时同时推荐。',
  'Counts use the full collection, including retired ships as unlocked. Only confirmed standard pool entries for this region count. Limited, gated and unconfirmed entries are excluded. Shared ships count once per eligible pool. Ties share the recommendation.',
  '図鑑全体を対象に、退役済みも入手済みとして集計します。対象地域の図鑑で通常建造が明記された艦のみを対象とし、期間限定・条件付き・入手先不明の艦を除きます。複数の建造に登場する艦は各建造で1回ずつ数え、同数なら両方をおすすめします。')}</p>
  <span>${ic('Box',14)} ${tr('心智魔方','Wisdom Cube','メンタルキューブ')}　${ic('Coins',14)} ${tr('物资','Coins','資金')} · ${tr('每次建造消耗','Per build','建造1回の消費量')}</span></div>`;
}

function panel(rows) {
 if (opened==='info') return sourceInfo();
 const row=rows.find(r=>r.key===opened);
 if (!row) return '';
 const {missing,key}=row;
 const n=missing.length;
 const headline=n?tr(`${label(key)}建造 · ${n} 艘未解锁`,`${label(key)} build · ${n} missing`,`${label(key)}建造・未入手${n}隻`):
  tr(`${label(key)}池已全部解锁`,`All ${label(key)} ships unlocked`,`${label(key)}建造は全艦入手済み`);
 return `<div class="ct-detail"><div class="ct-detail-head"><strong>${headline}</strong>
  ${n?`<span>${tr('按稀有度排序','By rarity','レア度順')}</span>`:''}</div>
  ${n?`<div class="ct-list">${missing.map(o=>`<button type="button" data-act="ship:${o.group}:0" class="ct-ship" title="${esc(nm(o))}">
   <span class="ct-icon rank${o.rarity}">${img(o)}</span>
   <span class="ct-identity"><b>${esc(nm(o))}</b><small>${rank(o.rarity)} · ${esc(hull(o.type))}</small></span>
  </button>`).join('')}</div>`:''}</div>`;
}

function render() {
 const result=typeof construction==='undefined'?null:evaluate(construction,cat?.ships,got);
 const title=tr('每日建造','Daily build','毎日の建造');
 const unavailable=tr('缺少常驻池或图鉴数据','Pool or collection data unavailable','通常建造または図鑑データがありません');
 if (!result || (typeof extra!=='undefined'&&!extra?.groups?.length)) {
  return `<div class="ct-unavailable">${title} · ${unavailable}</div>`;
 }
 const {rows,best}=result;
 const leaders=best.map(r=>label(r.key)).join(tr('、',' / ','・'));
 const decision=best.length?tr('推荐'+leaders,'Try '+leaders,leaders+'がおすすめ'):tr('全部解锁','All unlocked','全艦入手済み');
 const basis=tr('未解锁数 / 池内总数，不代表出率','Missing / total, not drop rates','未入手数 / 総数。出現率とは異なります');
 const info=tr('数据来源与统计范围','Sources and scope','出典と集計範囲');
 return `<section class="ct-build" aria-label="${title}">
  <div class="ct-header"><div class="ct-intro"><div><strong>${title}</strong><b>${decision}</b>
  <button class="ct-about" type="button" aria-controls="ct-panel" aria-expanded="${opened==='info'}" aria-label="${info}" title="${info}" data-build="info">${ic('Info',16)}</button></div>
  <small>${basis}</small></div>
  ${rows.map(row=>poolButton(row,best.includes(row))).join('')}</div>
  <div id="ct-panel"${opened?'':' hidden'}>${panel(rows)}</div></section>`;
}

document.addEventListener('click',event=>{
 const trigger=event.target.closest('.ct-build [data-build]');
 if(!trigger) return;
 const root=trigger.closest('.ct-build');
 const state=evaluate(construction,cat.ships,got);
 if(!state) return;
 opened=opened===trigger.dataset.build?'':trigger.dataset.build;
 for(const button of root.querySelectorAll('[data-build]')){
  button.setAttribute('aria-expanded',String(button.dataset.build===opened));
 }
 const detail=root.querySelector('#ct-panel');
 detail.hidden=!opened;
 detail.innerHTML=panel(state.rows);
});
window.Construction={render,evaluate};
})();
