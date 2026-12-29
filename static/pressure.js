/* Isolate one attacker and one defender for the full selected time window. */
(function(root){
 'use strict';
 const fmt=(n,digits=1)=>Number.isFinite(n)?n.toLocaleString('en-US',{maximumFractionDigits:digits}):'—';
 const pct=n=>Number.isFinite(n)?fmt(n*100)+'%':'—';
 const armorNames=()=>({
  auto:tr('自动','Auto','自動'),light:tr('轻甲','Light','軽装甲'),
  medium:tr('中甲','Medium','中装甲'),heavy:tr('重甲','Heavy','重装甲')
 });
 function field(key,label,items,selected){
  const options=items.map(([value,text])=>`<option value="${value}"${value===selected?' selected':''}>${esc(text)}</option>`);
  return `<label>${label}<select data-run="${key}">${options.join('')}</select></label>`;
 }

 function selectors(row,d,idx,slot,phase,armor){
  const enemies=row.enemies.map((e,i)=>[i,`${e.name||'#'+e.id} · Lv.${e.level} · ${tr('波次','Wave','ウェーブ')} ${e.wave??'—'}${e.count>1?' ×'+e.count:''}`]);
  const ships=row.team.flatMap((s,i)=>s?[[i,shipName(s)]]:[]);
  const steps=(row.enemies[idx].phases||[]).map((p,i)=>[i+1,
    `${tr('阶段','Phase','段階')} ${p.index??i} · +${p.add?.length||0} −${p.remove?.length||0}`]);
  const initial=[0,d.autoPhase?tr('自动切换','Timed phases','自動切替'):tr('基础武器','Base weapons','基本兵装')];
  return `<div class="pr-select">
   ${field('enemyIndex',tr('敌舰样本','Enemy sample','敵艦サンプル'),enemies,idx)}
   ${steps.length?field('phase',tr('武器阶段','Weapon phase','兵装段階'),[initial,...steps],phase==='auto'?0:phase):''}
   ${field('defender',tr('受击舰船','Defender','被弾艦'),ships,slot)}
   ${field('defenderArmor',tr('我方装甲','Allied armor','味方装甲'),Object.entries(armorNames()),armor)}
  </div>`;
 }

 function panels(enemy,r){
  const stats=[
   [tr('耐久','HP','耐久'),enemy.hp],[tr('炮击','FP','火力'),enemy.fp],
   [tr('雷击','TRP','雷装'),enemy.trp],[tr('航空','AVI','航空'),enemy.avi],
   [tr('装填','RLD','装填'),enemy.rld],[tr('命中','HIT','命中'),enemy.hit],
   [tr('幸运','Luck','運'),enemy.luck],[tr('机动','EVA','回避'),enemy.eva],
   [tr('防空','AA','対空'),enemy.aa],[tr('反潜','ASW','対潜'),enemy.asw]
  ];
  const t=r.target;
  const armor=armorNames();
  return `<div class="pr-stats">
   <b>${tr('敌方','Enemy','敵')} #${esc(enemy.id)} · ${armor[enemy.armor]||'—'}</b>
   ${stats.map(([k,v])=>`<span>${k} ${fmt(v)}</span>`).join('')}
   <span>${tr('结算等级','Effective level','計算Lv.')} ${fmt(r.attacker.level)}</span></div>
   <div class="pr-stats"><b>${tr('我方','Ally','味方')} Lv.${fmt(t.level)} · ${armor[t.armor]}</b>
   <span>${tr('耐久','HP','耐久')} ${fmt(t.hp)}</span><span>${tr('机动','EVA','回避')} ${fmt(t.dodge)}</span>
   <span>${tr('防空','AA','対空')} ${fmt(t.aa)}</span><span>${tr('幸运','Luck','運')} ${fmt(t.luck)}</span></div>`;
 }

 function metric(label,value,note){
  return `<div>${label}<strong>${value}</strong><small>${note}</small></div>`;
 }
 function summary(r){
  const hits=r.crash.map(p=>p.damage).filter(Number.isFinite);
  const min=Math.min(...hits),max=Math.max(...hits);
  const leak=min===max?fmt(min):hits.length?fmt(min)+'–'+fmt(max):'—';
  const burn=r.weapons.length&&r.events.some(e=>e.burn);
  const hp=r.target.hp>0&&Number.isFinite(r.total)?' · '+pct(r.total/r.target.hp)+' HP':'';
  return `<div class="pr-metrics">
   ${metric(tr('期望直伤','Expected direct','直撃期待値')+' · '+fmt(r.duration)+' s',
     fmt(r.total),fmt(r.dps)+' DPS'+hp)}
   ${metric(tr('首次点燃','First burn','初回炎上'),burn?fmt(r.burn.damage):'—',
     burn?tr('触发率','Chance','発動率')+' '+pct(r.burn.chance):tr('无已知触发','No modeled proc','対象なし'))}
   ${metric(tr('漏机神风','Aircraft crash','敵機到達'),leak,
     tr('每架命中后排','Per plane reaching main fleet','主力に到達した1機あたり'))}
  </div>`;
 }

 function weaponList(row,r){
  const kinds={gun:tr('舰炮','Gun','砲撃'),torpedo:tr('鱼雷','Torpedo','魚雷'),air:tr('航空','Air','航空')};
  // A timed phase can attach one mount repeatedly. Keep one row per ID.
  const totals=new Map();
  for(const w of r.weapons){
   const total=totals.get(w.id);
   if(!total){totals.set(w.id,{...w});continue}
   total.damage+=w.damage;
   total.count+=w.count;
   total.first=Math.min(total.first,w.first);
  }
  const rows=[...totals.values()].map(w=>{
   const spec=row.weapons[w.id];
   const parts=spec.shots.map(s=>fmt(s[0])+' × '+fmt(s[1]));
   return `<tr><th scope="row">${kinds[w.kind]} #${esc(w.id)}${w.temporary?' · '+tr('阶段','Phase','段階'):''}
    <small>${parts.join(' + ')}</small></th>
    <td>${fmt(w.first,2)}</td><td>${fmt(w.cycle,2)}</td><td>${fmt(w.count)}</td><td>${fmt(w.damage)}</td></tr>`;
  }).join('');
  return `<div class="pr-table"><table><thead><tr>
   <th>${tr('武器 · 单轮基础伤害 × 数量','Weapon · base × count per salvo','兵装 · 1回の基礎威力 × 数')}</th>
   <th>${tr('首发','First','初回')} (s)</th><th>${tr('周期','Cycle','周期')} (s)</th>
   <th>${tr('启动轮数','Starts','発動数')}</th><th>${tr('窗口直伤','Direct','直撃')}</th>
   </tr></thead><tbody>${rows}</tbody></table></div>`;
 }

 function render(row,d){
  if(!row.enemies?.length||!row.team?.some(Boolean))return '';
  const idx=row.enemies[d.enemyIndex]?Number(d.enemyIndex):0;
  const i=row.team[d.defender]?Number(d.defender):row.team.findIndex(Boolean);
  const enemy=row.enemies[idx];
  const armor=Object.hasOwn(armorNames(),d.defenderArmor)?d.defenderArmor:'auto';
  const manual=enemy.phases?.[row.phase-1]?Number(row.phase):0;
  const phase=d.autoPhase&&!manual?'auto':manual;
  const options={...row.environment,duration:row.duration,phase,panel:row.panels[i],
   contact:d.contact,arcingContact:d.arcing,armor};
  const r=root.Incoming.estimate({...enemy,level:enemy.level+(row.bonusLevel||0)},
    row.weapons,row.team[i],row.copies[i],options);
  const warnings=[];
  if(!r.weapons.length)warnings.push(tr('可用数据不足，无法估算直伤。','Insufficient data for direct damage.','直撃ダメージのデータ不足。'));
  if(r.skipped.length)warnings.push(tr('未纳入的武器','Unmodeled weapons','未集計の兵装')+' '+r.skipped.map(id=>'#'+esc(id)).join(', '));
  if(r.target.assumedArmor)warnings.push(tr('装甲未知，暂按中甲。','Unknown armor. Assuming medium.','装甲不明のため中装甲を仮定。'));
  if(r.target.assumedLuck)warnings.push(tr('幸运未知，暂按 0。','Unknown luck. Assuming 0.','運不明のため0を仮定。'));
  if(phase==='auto'&&enemy.phases?.some(p=>p.switchType!==1))warnings.push(tr(
    '自动切换仅推演定时阶段，遇到其他触发条件时停止切换。',
    'Automatic switching stops at the first non-timed trigger.',
    '時間以外の条件では自動切替を停止します。'));
  const used=new Set(r.weapons.map(w=>w.id)).size;
  return `<section class="pr-panel"><h3>${tr('单舰承伤估算','Incoming damage to one ship','単艦の被ダメージ推定')}</h3>
   ${selectors(row,d,idx,i,r.phase,armor)}
   ${summary(r)}
   <p>${tr('假设一艘敌舰持续攻击所选舰船。直伤不含点燃、漏机或回复，未模拟走位、拦截或转火。',
    'One enemy attacks the selected ship for the full window. Direct damage excludes burns, crashes and healing. No movement, interception or retargeting.',
    '敵1隻が選択艦を攻撃し続ける想定。直撃に炎上・敵機到達・回復を含みません。移動・迎撃・目標変更は未計算。')}</p>
   ${warnings.length?`<p class="pr-warn">${warnings.join('　')}</p>`:''}
   <details><summary>${tr('面板与武器','Stats and weapons','能力と兵装')} · ${used}/${used+r.skipped.length}</summary>
    ${panels(enemy,r)}
    <div class="pr-stats">
     <span>${tr('接触后命中率','Hit on contact','接触時の命中率')} ${pct(r.hit)}</span>
     <span>${tr('命中后暴击率','Crit on hit','命中時のクリ率')} ${pct(r.crit)}</span>
    </div>
    ${used?weaponList(row,r):''}
    ${manual?`<p>${tr('按选定阶段的装备计算。新增武器至多发射一轮，未模拟阶段持续时间。','Selected phase loadout. Added weapons fire at most once. Phase duration is unknown.','指定段階の装備で計算。追加兵装は最大1回。段階の長さは未再現。')}</p>`:''}
   </details></section>`;
 }
 root.Pressure={render};
})(window);
