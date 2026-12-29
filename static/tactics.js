/* All candidate comparisons use the same 60 s window and physical inventory.
 * The timing window is a user assumption; no skill activation is inferred. */
(function(root){
  'use strict';
  const duration=60;
  const modes={
    timing:['自动调速','Timing','発射調整'],
    boss:['Boss 针对配队','Boss counter','ボス対策'],
    compare:['方案对比','Compare plans','編成比較']
  };
  const armorNames={
    light:['轻甲','Light','軽装甲'],medium:['中甲','Medium','中装甲'],heavy:['重甲','Heavy','重装甲']
  };
  const kinds={
    all:['全部伤害','All damage','全ダメージ'],gun:['舰炮','Guns','砲撃'],
    torpedo:['水面鱼雷','Surface torpedoes','水上魚雷'],air:['舰载机','Aircraft','艦載機']
  };
  const numeric={
    first:[0,60,.1,'首窗开始 (s)','First start (s)','初回開始 (秒)'],
    period:[1,60,.1,'周期 (s)','Period (s)','周期 (秒)'],
    length:[.1,60,.1,'持续时间 (s)','Window (s)','持続 (秒)'],
    amp:[0,300,1,'窗内增伤 %','Bonus %','時間内の増傷 %'],
    resist:[0,100,1,'减伤 %','Reduction %','軽減率 %'],
    gun:[0,100,1,'舰炮接触 %','Gun contact %','砲撃接触 %'],
    torpedo:[0,100,1,'鱼雷接触 %','Torpedo contact %','魚雷接触 %'],
    air:[0,100,1,'舰载机接触 %','Air contact %','航空接触 %']
  };
  const fmt=(n,k=1)=>Number.isFinite(n)?Number(n.toFixed(k)).toLocaleString():'—';
  const delta=(a,b)=>Number.isFinite(a)&&Number.isFinite(b)?(b>a?'+':'')+fmt(b-a):'—';
  const total=rows=>rows.reduce((n,x)=>n+x,0);
  const missing=copies=>copies.flat().some(c=>c.status==='missing');
  const real=s=>s&&s.id&&byId.get(s.id)?.group===s.group;
  const valid=list=>Array.isArray(list)&&list.length===6&&list.some(Boolean)&&
    list.every(s=>!s||real(s))&&Engine.valid(list)&&!missing(Engine.allocate(list));
  const ruleError=list=>root.FleetPrefs?.check(list)||'';
  const expect=list=>valid(list)&&!ruleError(list);
  const eligibleGun=w=>w.kind==='air'||(w.kind==='gun'&&w.slot===0);
  const inWindow=(time,d)=>time>=d.first-1e-8&&
    ((time-d.first+1e-8)%d.period)<Math.min(d.length,d.period);

  function planTeams(){
    return plans.flatMap((p,index)=>{
      const lists=root.FleetMode?.lists(p)||[p.slots];
      return lists.map((slots,team)=>({
        slots,index,team,plan:p,key:lists.length===1?index:`${index}/${team}`,
        name:lists.length===1?p.name:p.name+' · '+root.FleetMode.role(p,team)
      }));
    });
  }

  // Numeric plan indices still address the current team for older callers.
  function selected(key,rows){
    return rows.find(v=>v.key===key)||rows.find(v=>v.index===key&&v.team===(v.plan.team||0));
  }

  function start(){
    const rows=planTeams(),current=selected(pi,rows);
    const others=rows.filter(row=>row!==current&&row.slots?.some(Boolean));
    const next=others.find(row=>row.index===pi&&!row.plan.solo)||others.find(row=>row.index!==pi)||others[0];
    const left=current?.key??pi;
    return {mode:'timing',left,right:next?.key??left,support:-1,armor:'medium',
      first:20,period:20,length:5,amp:40,resist:0,kind:'all',gun:100,torpedo:100,air:100,
      result:null};
  }

  function launches(w){
    if(!Number.isFinite(w.damage)||!(w.cycle>0)||!Number.isFinite(w.first))return [];
    const times=Array(w.charges||0).fill(0);
    const regular=Math.max(0,w.launches-times.length);
    for(let i=0;i<regular;i++)times.push(w.first+w.cycle*i);
    return times;
  }

  function scenario(d){
    const settings={duration,enemyLevel:125,armor:d.armor};
    if(d.mode==='boss'){
      Object.assign(settings,{gun:d.gun,torpedo:d.torpedo,air:d.air});
    }
    return settings;
  }

  function evaluate(list,d){
    const snapshot=Combat.estimate(list,scenario(d));
    const parts={gun:0,torpedo:0,air:0};
    let windowDamage=0,extra=0;
    const timeline=[],byShip=[];
    snapshot.ships.forEach((row,i)=>{
      if(!row)return;
      let shipDps=0;
      // Air slots in the same launch share a cycle. Count the launch once
      // in the chart but add each weapon's own expected damage.
      const attacks=new Map();
      for(const w of row.weapons){
        if(!Number.isFinite(w.dps))continue;
        const reduced=d.mode==='boss'&&(d.kind==='all'||d.kind===w.kind);
        const cut=reduced?1-d.resist/100:1;
        parts[w.kind]+=w.dps*cut;
        shipDps+=w.dps*cut;
        if(d.mode!=='timing'||!eligibleGun(w))continue;
        launches(w).forEach((time,n)=>{
          const on=inWindow(time,d);
          const key=w.kind+'/'+n;
          if(!attacks.has(key))attacks.set(key,{i,time,on,kind:w.kind});
          if(on){
            windowDamage+=w.damage;
            shipDps+=w.damage*d.amp/100/duration;
          }
        });
      }
      byShip[i]=shipDps;
      timeline.push(...attacks.values());
    });
    if(d.mode==='timing')extra=windowDamage*d.amp/100/duration;
    const raw=snapshot.count?total(Object.values(parts)):null;
    return {list,raw,parts,extra,dps:raw===null?null:raw+extra,timeline,byShip,
      aligned:timeline.filter(t=>t.on).length,count:snapshot.count,all:snapshot.total};
  }

  function better(next,best){
    if(!Number.isFinite(next?.dps))return false;
    if(!Number.isFinite(best?.dps))return true;
    return next.dps>best.dps+1e-6||
      (Math.abs(next.dps-best.dps)<1e-6&&next.aligned>best.aligned);
  }

  function shortlist(s,j,mode){
    const levels=stock.equips;
    const pool=[];
    for(const e of Engine.allowed(s,j)){
      const owned=levels[e.id];
      if(!owned?.total||s.gear[j]===e.id)continue;
      const level=Math.max(...Object.keys(owned.levels).map(Number));
      const ref=combatData.equipment[e.id]?.[level];
      if(!ref)continue;
      const [fp,trp,avi,rld]=ref.stats;
      const timing=!!rld||e.id===680||e.id===1260;
      const weapon=ref.shots?.length>0&&ref.reload>0;
      if(!weapon&&!timing&&(mode==='timing'||!(fp||trp||avi)))continue;
      if(mode==='timing'&&weapon&&j!==0&&![7,8,9,12].includes(e.type))continue;
      const power=weapon?total(ref.shots.map(a=>a[0]*a[1]*a[2]/100))/ref.reload:0;
      const score=power*100+fp+trp+avi+rld+(timing?60:0)+level;
      pool.push({id:e.id,score,speed:ref.reload||0});
    }
    pool.sort((a,b)=>b.score-a.score);
    if(pool.length<=18)return pool;
    const best=pool.slice(0,12);
    const weapons=pool.filter(x=>x.speed).sort((a,b)=>a.speed-b.speed);
    // Cover the available reload range, including slower weapons for late windows.
    if(weapons.length)for(let k=0;k<6;k++){
      const sample=weapons[Math.round((weapons.length-1)*k/5)];
      if(!best.includes(sample))best.push(sample);
    }
    return best;
  }

  function tuneGear(seed,d){
    let best=seed;
    for(let pass=0;pass<2;pass++){
      const initial=best;
      for(let i=0;i<6;i++){
        if(!best.list[i])continue;
        for(let j=0;j<5;j++){
          const ship=best.list[i];
          if(d.mode==='timing'&&j<3){
            const type=cat.equips[ship.gear[j]]?.type;
            const primary=j===0&&[1,2,3,4,11].includes(type);
            if(!primary&&![7,8,9,12].includes(type))continue;
          }
          const base=best.list;
          for(const option of shortlist(ship,j,d.mode)){
            const next=base.slice(),gear=ship.gear.slice();
            gear[j]=option.id;
            next[i]={...ship,gear};
            if(missing(Engine.allocate(next)))continue;
            const result=evaluate(next,d);
            if(d.mode==='timing'&&result.extra+1e-6<best.extra)continue;
            if(better(result,best))best=result;
          }
        }
      }
      if(initial===best)break;
    }
    return best;
  }

  function bossSeed(){
    const reserved=Array(6).fill(null);
    for(const ship of root.FleetPrefs?.locked()||[]){
      const position=reserved.findIndex((s,i)=>!s&&Engine.pool(i).some(x=>x.id===ship.id));
      if(position<0)return null;
      reserved[position]=Engine.make(ship);
    }
    const skip=[...new Set([...byId.values()].filter(s=>root.FleetPrefs?.excluded(s.group)).map(s=>s.group))];
    const seed=Engine.recommend('boss',false,{reserved,skip});
    return expect(seed)&&seed.slice(0,3).some(Boolean)&&seed.slice(3).some(Boolean)?seed:null;
  }

  function bossShips(initial,d){
    const held=new Set((root.FleetPrefs?.locked()||[]).map(s=>s.id));
    let best=initial;
    for(let i=0;i<6;i++){
      const source=best.list;
      if(held.has(source[i]?.id))continue;
      const keep=source.map((_,j)=>j!==i);
      const classes=new Map();
      for(const {s} of Engine.candidates(i,'boss',source)){
        if(root.FleetPrefs?.excluded(s.group))continue;
        const type=htype(s),count=classes.get(type)||0;
        if(count>=3)continue;
        classes.set(type,count+1);
        const swap=source.slice();
        swap[i]=Engine.make(s);
        const equipped=Engine.optimize(swap,'boss',keep);
        if(!expect(equipped))continue;
        const result=evaluate(equipped,d);
        if(better(result,best))best=result;
      }
    }
    return best;
  }

  function optimize(d){
    const list=selected(d.left,planTeams())?.slots;
    const before=valid(list)?evaluate(list,d):null;
    const seed=d.mode==='boss'?bossSeed():null;
    if(d.mode==='boss'&&!seed)return {before,error:tr('无法满足锁定、排除或前后排要求。','Cannot satisfy ship rules or both rows.','固定・除外または前後衛条件を満たせません。')};
    if(d.mode==='timing'&&(!before||ruleError(list))){
      return {before,error:before?ruleError(list):tr('请选择已有实舰且装备库存充足的方案。','Select a plan with owned ships and sufficient gear.','所持艦と装備在庫が揃った編成を選択してください。')};
    }
    if(d.mode==='timing'&&!before.timeline.length){
      return {before,error:tr('原方案在 60 秒内没有可调速的主炮或空袭。','No supported gun or airstrike launches in the 60 s source timeline.','元の編成には60秒以内の調整対象の発射がありません。')};
    }
    let best=before;
    if(seed){
      const baseline=evaluate(seed,d);
      if(!before||ruleError(list)||!list.slice(0,3).some(Boolean)||!list.slice(3).some(Boolean)||better(baseline,best))best=baseline;
      best=bossShips(best,d);
    }
    best=tuneGear(best,d);
    if(!Number.isFinite(best.dps)||!expect(best.list)){
      return {before,error:tr('没有可估算的武器或可用方案。','No supported weapons or valid plan.','計算可能な兵装または有効な編成がありません。')};
    }
    return {before,after:best};
  }


  function survival(list,copies){
    const data=typeof eventRules!=='undefined'?eventRules?.stats:null;
    if(!data?.keys)return null;
    const hp=data.keys.indexOf('durability');
    if(hp<0)return null;
    let sum=0;
    for(const [i,slot] of list.entries()){
      if(!slot)continue;
      const s=byId.get(slot.id),ref=data.ships[s.template_id]?.[hp];
      if(!ref)return null;
      const [base,gain,extra]=ref;
      const n=s.affinity_display??Math.floor(s.intimacy/100);
      const affinity=s.married?(n>=200?1.12:1.09):n>=100?1.06:n>=81?1.03:n>=61?1.01:1;
      const growth=((s.level-1)*gain+Math.max(0,s.level-100)*extra)/1000;
      sum+=Math.floor((base+growth)*affinity+1e-8);
      for(const step of s.transform||[]){
        for(const value of data.retro[step.id]?.slice(0,step.level)||[])sum+=value[hp];
      }
      for(const [j,id] of slot.gear.entries())sum+=data.equipment[id]?.[copies[i][j].level]?.[hp]||0;
      const augment=copies[i][5];
      const row=data.augments[slot.sp]?.[augment.level];
      sum+=row?.[hp]||0;
      for(let j=0;j<2;j++){
        if(row?.[data.keys.length+j]===hp)sum+=augment.instance?.['attr_'+(j+1)]||0;
      }
    }
    return sum;
  }

  function comparePlan(index,d,rows=planTeams()){
    const list=selected(index,rows)?.slots,provider=selected(d.support,rows)?.slots;
    if(!valid(list))return {error:tr('方案含未持有舰、缺装或空队。','Empty fleet, unowned ship or missing gear.','空編成・未所持艦・装備不足があります。')};
    if(provider&&(!valid(provider)||list.some(s=>s&&provider.some(t=>s.id===t?.id)))){
      return {error:tr('支援队无效或与出战队使用同一实舰。','Invalid support or a ship is used twice.','支援艦隊が無効、または同じ艦が重複しています。')};
    }
    const teams=provider?[list,provider]:[list],copies=Engine.allocateMany(teams.flat());
    if(missing(copies))return {error:tr('出战与支援共用库存不足。','Insufficient shared gear for support.','出撃・支援の共通在庫が不足しています。')};
    const analysis=root.CrossFleet?.analyze(teams,{mode:'event',armor:d.armor});
    if(provider&&!analysis)return {error:tr('缺少跨队技能资料。','Missing support data.','支援資料がありません。')};
    const base=Combat.estimate(list,{...scenario(d),groupSlots:teams.flat(),offset:0});
    const result=analysis?.teams[0]||{base:base.dps,total:base.dps};
    const target=analysis?.effects.filter(e=>e.to===0&&e.status==='active')||[];
    const supportScore=provider?total(target.map(e=>e.score||0)):null;
    return {list,base:result.base,total:result.total,oil:HarborFuel.fleet(list).cost,
      hp:survival(list,copies),healers:list.filter(s=>s&&Engine.roles(s.group).includes('sustain')).length,
      supportScore,buff:provider?result.buff:null,barrage:provider?result.barrage:null,
      active:target.length,coverage:base.count+'/'+base.total};
  }

  function menu(key,title,entries,value){
    const html=entries.map(([k,name])=>`<option value="${esc(k)}" ${String(k)===String(value)?'selected':''}>${esc(name)}</option>`);
    return `<label>${esc(title)}<select data-tac="${key}">${html.join('')}</select></label>`;
  }

  function fields(d,teams){
    const entries=teams.map(row=>[row.key,row.name]);
    const choices=(key,names,title)=>menu(key,title,Object.keys(names).map(k=>[k,tr(...names[k])]),d[key]);
    const left=d.mode==='compare'?tr('方案 A','Plan A','プラン A'):tr('原始方案','Source plan','元のプラン');
    let html=menu('left',left,entries,d.left);
    if(d.mode==='compare'){
      html+=menu('right',tr('方案 B','Plan B','プラン B'),entries,d.right);
      html+=menu('support',tr('共同支援队','Shared support','共通の支援'),[[-1,tr('无','None','なし')],...entries],d.support);
    }
    html+=choices('armor',armorNames,tr('装甲','Armor','装甲'));
    if(d.mode==='boss')html+=choices('kind',kinds,tr('减伤类型','Resist type','軽減対象'));
    const keys=d.mode==='boss'?['resist','gun','torpedo','air']:d.mode==='timing'?['first','period','length','amp']:[];
    for(const key of keys){
      const [min,max,step,...label]=numeric[key];
      html+=`<label>${tr(...label)}<input data-tac="${key}" type="number" min="${min}" max="${max}" step="${step}" value="${d[key]}"></label>`;
    }
    return `<div class="tc-fields">${html}</div>`;
  }

  function roster(list){
    return `<div class="tc-roster">${list.map(s=>s?`<div>${img(def(s),false,!!byId.get(s.id)?.modernized)}
      <small>${esc(shipName(s))}<br>Lv.${byId.get(s.id)?.level||'—'}</small></div>`:'<div>—</div>').join('')}</div>`;
  }

  function chart(result,d){
    if(!result)return '';
    const windows=[];
    for(let start=d.first;start<duration;start+=d.period){
      const size=Math.min(duration-start,d.length,d.period);
      windows.push(`<i style="left:${start/duration*100}%;width:${size/duration*100}%"></i>`);
    }
    const html=[];
    result.list.forEach((s,i)=>{
      const hits=result.timeline.filter(t=>t.i===i);
      if(!hits.length)return;
      const points=hits.map(t=>`<b class="${t.on?'tc-on':''}" title="${fmt(t.time,2)}s" style="left:${t.time/duration*100}%"></b>`);
      const times=hits.map(t=>`<span class="${t.on?'tc-aligned':''}">${fmt(t.time,2)}</span>`);
      html.push(`<div class="tc-track"><strong>${esc(shipName(s))}</strong><div>${windows.join('')}${points.join('')}</div>
        <small>${times.join(' · ')}</small></div>`);
    });
    if(!html.length)return `<p>${tr('无可计时的主炮或空袭。','No supported guns or airstrikes.','対象の主砲・空襲なし。')}</p>`;
    return `<div class="tc-scale"><span>0s</span><span>15</span><span>30</span><span>45</span><span>60s</span></div>${html.join('')}`;
  }

  function changes(before,after){
    const describe=e=>e?esc(nm(e)):'—';
    const lines=[];
    for(const [i,s] of after.list.entries()){
      if(!s)continue;
      const prev=before?.list[i];
      const equipment=[];
      for(let j=0;j<6;j++){
        const old=prev?item(prev,j):null,current=item(s,j);
        if(old?.id===current?.id)continue;
        equipment.push(`<span>${describe(old)} → ${describe(current)}</span>`);
      }
      if(!equipment.length&&prev?.id===s.id)continue;
      const origin=prev&&prev.id!==s.id?esc(shipName(prev))+' → ':'';
      const gain=delta(before?.byShip[i],after.byShip[i]);
      lines.push(`<div><b>${origin}${esc(shipName(s))}<br><small>${gain} DPS</small></b><div>${equipment.join('')}</div></div>`);
    }
    if(!lines.length)return tr('未找到更优的可用组合，保留原配置。','No better available combination found.','改善案がないため元の装備を維持します。');
    return `<div class="tc-changes">${lines.join('')}</div>`;
  }

  function panel(result,title,d){
    if(!result)return '';
    const detail=d.mode==='timing'?`<p>${tr('落窗轮次','In window','時間内')} <b>${result.aligned} / ${result.timeline.length}</b>
      · ${tr('窗内增益','Bonus','増加分')} +${fmt(result.extra)} DPS</p>${chart(result,d)}`:
      `<div class="tc-kinds">${Object.entries(result.parts).map(([key,val])=>`<span>${tr(...kinds[key])} <b>${fmt(val)}</b></span>`).join('')}</div>
       ${roster(result.list)}`;
    return `<section class="tc-panel"><div class="tc-title"><b>${title}</b><strong>${fmt(result.dps)} DPS</strong>
      <small>${tr('已计武器','Weapons','算入兵装')} ${result.count}/${result.all}</small></div>${detail}</section>`;
  }

  function suggestions(d){
    const {before,after,error}=d.result;
    const current=panel(before,tr('调整前','Before','変更前'),d);
    if(error)return current+`<div class="tc-error">${esc(error)}</div>`;
    const gain=before?delta(before.dps,after.dps)+' DPS':'';
    const proposed=panel(after,tr('调整后','After','変更後')+' '+gain,d);
    const reason=d.mode==='timing'?
      tr('按 60 秒内主炮与空袭发射时刻计入增伤。色带为手动设定的增伤窗，绿色为窗内发射。预装填计在 0 秒，未模拟弹道与技能触发概率。',
        'The 60 s chart uses gun and airstrike launch times. Bands are assumed windows. Green launches get the bonus. Preloads fire at 0 s. Travel time and proc chance are excluded.',
        '60秒間の主砲・空襲の発射時点で判定。帯は指定時間、緑は増傷対象。初期装填は0秒で、着弾遅延と発動確率は含みません。'):
      tr('按选定装甲比较实舰及可用装备的预计输出。接触率估算移动造成的落空，另计面板命中与暴击。分类减伤作用于该类预计伤害，未模拟具体 Boss 的行动或生存压力。',
        'Compares owned ships and available gear against this armor. Contact models movement misses separately from accuracy and crits. Type resistance scales expected damage in that category. Boss AI and survival are excluded.',
        '指定装甲で所持艦と装備を比較。接触率は移動による外れを命中・会心と別に反映。種別軽減は対象兵装の期待値に適用し、ボスの行動や生存性は未計算。');
    const replacement=before?'':tr('原方案为空、缺装或含未持有舰，以下为重新配队结果。','The source is empty or missing ships or gear. Showing a new fleet.','元の編成は空、または所持艦・装備が不足しているため新規編成を表示します。');
    return `<div class="tc-note">${reason} ${replacement}</div>${current}${proposed}
      <section class="tc-panel"><h3>${tr('舰船与装备变更','Ships and gear changes','艦船・装備の変更')}</h3>${changes(before,after)}</section>`;
  }

  function compare(d,teams){
    const sides=[selected(d.left,teams),selected(d.right,teams)];
    if(sides[0]===sides[1])return `<div class="tc-note">${tr('请选择两支不同的队伍。','Select two different fleets.','異なる艦隊を2つ選択してください。')}</div>`;
    const a=comparePlan(d.left,d,teams),b=comparePlan(d.right,d,teams);
    if(a.error||b.error)return [a,b].map((p,i)=>p.error?`<div class="tc-error">${i?'B':'A'} · ${esc(p.error)}</div>`:'').join('');
    const metrics=[
      ['base','DPS'],['buff',tr('跨队增益 DPS','Support buffs DPS','支援効果 DPS')],
      ['barrage',tr('支援弹幕 DPS','Barrage DPS','支援弾幕 DPS')],['total',tr('合计 DPS','Total DPS','合計 DPS')],
      ['hp',tr('合计耐久估算','Est. HP','推定耐久合計')],['healers',tr('续航舰','Healers','回復艦')],
      ['oil',tr('单战油耗','Oil / battle','1戦の燃料')],['active',tr('生效支援','Active effects','有効支援')],
      ['supportScore',tr('受援分','Support score','支援点')],['coverage',tr('已计武器','Weapons','算入兵装')]
    ];
    const rows=metrics.map(([key,label])=>{
      const display=x=>typeof x==='string'?x:fmt(x);
      return `<tr><th>${label}</th><td>${display(a[key])}</td><td>${display(b[key])}</td><td>${delta(a[key],b[key])}</td></tr>`;
    });
    const provider=selected(d.support,teams)?.slots;
    const cards=[a,b].map((result,i)=>`<section class="tc-panel"><h3>${i?'B':'A'} · ${esc(sides[i].name)}</h3>
      ${roster(result.list)}${provider?root.CrossFleet.summary(provider,result.list,'event'):''}</section>`);
    return `<table class="tc-table"><thead><tr><th>${tr('指标','Metric','項目')}</th><th>A</th><th>B</th><th>B − A</th></tr></thead>
      <tbody>${rows.join('')}</tbody></table><div class="tc-note">
      ${tr('两案分别与同一支援队核对库存。耐久未含舰队科技和部分强化，续航按角色标签计数。支援队不计油耗，受援分是技能覆盖评分，未折算为伤害。',
        'Both plans check gear separately against the shared support fleet. HP omits fleet tech and some enhancements. Healers use role tags. Support consumes no oil. Skill coverage scores are separate from DPS.',
        '各案と共通の支援艦隊の在庫を個別照合。耐久は艦船技術などを除く推定値、回復艦は役割で集計。支援艦隊の燃料は含まず、支援点はダメージに換算しません。')}</div>${cards.join('')}`;
  }



  function save(d){
    const proposed=d.result?.after;
    if(!proposed||!expect(proposed.list)){toast(L('invalid'));return}
    let n=1;
    const stem=tr(...modes[d.mode])+' · '+tr(...armorNames[d.armor]);
    let name=stem;
    while(plans.some(p=>p.name===name))name=stem+' '+(++n);
    plans.push({name,slots:structuredClone(proposed.list)});
    changePlan(plans.length-1);
    root.scrollTo(0,0);
    toast(L('saved'));
  }

  function act(d,x,y){
    if(x==='save'){save(d);return}
    if(x==='mode'&&modes[y])d.mode=y;
    else if(x==='run'){
      for(const input of dialog.querySelectorAll('input[data-tac]')){
        if(input.value===''||!input.validity.valid){input.focus();input.reportValidity();return}
        d[input.dataset.tac]=input.valueAsNumber;
      }
    }else if(['left','right','support'].includes(x))d[x]=String(y).includes('/')?y:Number(y);
    else if(x==='armor'&&armorNames[y])d.armor=y;
    else if(x==='kind'&&kinds[y])d.kind=y;
    else return;
    d.result=null;
    d.scroll=x==='mode'?0:dialog.scrollTop;
    showModal();
  }

  function render(d){
    const teams=planTeams();
    const nav=Object.keys(modes).map(k=>`<button data-act="tac:mode:${k}" aria-pressed="${k===d.mode}">${tr(...modes[k])}</button>`);
    if(d.mode!=='compare'&&!d.result)d.result=optimize(d);
    const note=tr('60 秒 · 敌 Lv.125 · 机动 50 · 防空 150 · 指挥喵自动匹配。有限候选搜索，按已支持武器估算。',
      '60 s · enemy Lv.125 · EVA 50 · AA 150 · auto Meowfficers. Limited search using supported weapons.',
      '60秒・敵Lv.125・回避50・対空150・オフニャ自動。候補を絞り、対応兵装のみ推定します。');
    const scope=teams.length>plans.length?tr('按所选单队评估。对比仅计手动指定的共同支援，按普通出击规则计算。','Each fleet is evaluated separately. Only the selected shared support applies, under normal sortie rules.','各艦隊を個別に評価します。比較では選択した共通の支援艦隊のみ、通常出撃の条件で計算します。'):'';
    const body=`<div class="tc-board"><div class="tc-nav">${nav.join('')}</div>${fields(d,teams)}
      <div class="tc-note">${note} ${scope}</div><div class="tc-output">${d.mode==='compare'?compare(d,teams):suggestions(d)}</div></div>`;
    let foot='';
    if(d.mode!=='compare'){
      foot=btn('tac:run','RefreshCw',tr('重新计算','Recalculate','再計算'));
      if(d.result?.after)foot+=btn('tac:save','Save',tr('另存为新方案','Save new plan','新規保存'),'primary');
    }
    function after(){
      const panel=dialog.querySelector('.tc-board');
      const commit=()=>{
        const inputs=panel.querySelectorAll('input[data-tac]');
        for(const input of inputs){
          if(input.value!==''&&input.validity.valid)d[input.dataset.tac]=input.valueAsNumber;
        }
      };
      for(const select of panel.querySelectorAll('select[data-tac]')){
        select.onchange=()=>{commit();act(d,select.dataset.tac,select.value)};
      }
      for(const input of panel.querySelectorAll('input[data-tac]')){
        input.required=true;
        input.oninput=()=>{
          const saveButton=dialog.querySelector('[data-act="tac:save"]');
          if(saveButton)saveButton.disabled=true;
          const output=panel.querySelector('.tc-output');
          output.textContent=tr('参数已修改，点击「重新计算」查看新结果。','Settings changed. Recalculate for updated results.','設定変更後は再計算してください。');
          d.result=null;
        };
        input.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();act(d,'run')}};
      }
    }
    return {head:tr('战术评估','Tactics','戦術評価'),body,foot,after};
  }
  root.Tactics={start,render,act,optimize,evaluate,comparePlan,launches,inWindow};
})(window);
