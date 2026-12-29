/* Two surface fleets, one inventory. See data/EVENT_RULES.md for validation scope. */
(function(root){
  'use strict';
  const goals={
    power:['极限输出','Max damage','火力重視'],auto:['稳定自律','Safe auto','安定周回'],
    oil:['省油','Save oil','低燃費'],train:['科研带练','PR training','開発艦育成']
  };
  const labels={
    level:['平均等级','Average level','平均レベル'],cannon:['炮击','FP','火力'],
    dodge:['机动','EVA','回避'],air:['航空','AVI','航空'],torpedo:['雷击','TRP','雷装'],
    reload:['装填','RLD','装填'],durability:['耐久','HP','耐久'],
    antiaircraft:['防空','AA','対空'],antisub:['反潜','ASW','対潜']
  };
  const operators={1:'>',2:'≥',0:'=','-1':'<','-2':'≤'};
  const sides=['main','main','main','front','front','front'];
  const region=()=>root.Profiles?.region?.()||(typeof session!=='undefined'&&session?.region)||'JP';
  const stages=()=>typeof eventRules==='undefined'?[]:eventRules?.regions?.[region()]||[];
  const group=(flat,k)=>flat.slice(k*6,k*6+6);
  const round=(n,places=0)=>Number.isFinite(n)?n.toFixed(places):'—';
  // Generic dual fleets share the selection algorithm but have no stage limits.
  const unrestricted={props:[],limits:Array.from({length:12},()=>[]),caps:[null,null,null],mobs:1,entry:0};
  const campaign=d=>root.CampaignView?.enabled(d);
  function stageOf(d){
    if(campaign(d))return root.CampaignView.stage(d);
    return d.mode==='dual'?unrestricted:stages().find(m=>m.id===d.stage);
  }
  function equip(d,flat,keep=[]){
    if(campaign(d))return root.CampaignView.optimize(d,flat,engineModes(d),keep);
    return Engine.optimizeMany(flat,engineModes(d),keep);
  }
  const inventorySlots=(d,flat)=>campaign(d)?root.CampaignView.withSubs(d,flat):flat;
  const registered=s=>s&&byId.get(s.id)?.group===s.group;
  const excluded=s=>root.FleetPrefs?.excluded(s.group);
  const locked=()=>root.FleetPrefs?.locked()||[];
  const engineModes=d=>[d.goal==='power'?'boss':'mob',d.solo?'balanced':'boss'];
  const isActive=m=>Date.parse(m.start)<=Date.now()&&Date.now()<Date.parse(m.end);
  const accepts=(stage,i,s)=>!stage.limits[i].length||stage.limits[i].includes(htype(s));
  const role=(d,k)=>d.solo?(k?tr('跨队支援','Support','支援'):tr('全清','All fights','全戦担当')):
    (k?tr('Boss 队','Boss','ボス'):tr('道中队','Mobs','道中'));
  const engaged=(d,i)=>!d.solo||i<6;
  const goal=()=>root.Research?.expGoal?.();
  const task=d=>d.expBonus?goal()?.task:null;
  const trains=(s,target)=>s.level<target&&(!s.max_level||s.level<s.max_level)&&!!combatData?.blueprints?.[s.group];
  const qualifies=(s,t,i)=>!!t&&root.Research.qualifies(s,t,i%6);

  function start(){
    const open=stages().filter(isActive);
    const list=open.length?open:stages().filter(m=>m.start===stages().at(-1)?.start);
    const selected=list.find(m=>m.stage==='D3')||list[0];
    return {stage:selected?.id,goal:root.FleetPrefs?.goal()||'auto',solo:false,clear:true,
      target:120,expBonus:false,team:0,editor:null,current:null,baseline:structuredClone(slots()),
      baselineContext:root.FleetMode?.damage?.(slots())};
  }

  // Only the two surface fleets count toward the stat check. No cat or combat buffs.
  function extras(ship,slot,copies){
    const data=eventRules?.stats, source=data?.ships?.[ship.template_id];
    if(!source)return {};
    const n=ship.affinity_display??Math.floor(ship.intimacy/100);
    const affinity=ship.married?(n>=200?1.12:1.09):n>=100?1.06:n>=81?1.03:n>=61?1.01:1;
    const out={};
    data.keys.forEach((key,i)=>{
      const [base,gain,extra]=source[i],level=ship.level;
      const earned=(gain*(level-1)+extra*Math.max(0,level-100))/1000;
      let total=Math.floor((base+earned)*affinity+1e-8);
      for(const node of ship.transform||[]){
        for(const step of data.retro[node.id]?.slice(0,node.level)||[])total+=step[i];
      }
      slot.gear.forEach((id,j)=>{
        const c=copies[j];
        if(id&&c.status!=='missing')total+=data.equipment[id]?.[c.level]?.[i]||0;
      });
      const sp=copies[5];
      if(slot.sp&&sp.status!=='missing'){
        const row=data.augments[slot.sp]?.[sp.level];
        total+=row?.[i]||0;
        for(let j=0;j<2;j++){
          if(row?.[data.keys.length+j]===i)total+=sp.instance?.['attr_'+(j+1)]||0;
        }
      }
      out[key]=Math.floor(total);
    });
    return out;
  }

  function panel(slot,i,copies,evaluate){
    if(!registered(slot))return {};
    const ship=byId.get(slot.id);
    const result=evaluate(slot,i%6,copies),stats=result?.stats;
    return {level:ship.level,cannon:stats?.fp,torpedo:stats?.trp,air:stats?.avi,reload:stats?.rld,
      mounts:result?.mounts,dps:result?.dps,...extras(ship,slot,copies)};
  }

  // Include selected submarines only for air control, outside the search loop.
  function airSupport(d,flat){
    const slots=inventorySlots(d,flat),team=slots.slice(flat.length);
    if(!team.length)return null;
    const copies=Engine.allocateMany(slots).slice(flat.length);
    const evaluate=Combat.evaluator(team,{pair:'off'});
    const panels=team.map((s,i)=>panel(s,i,copies[i],evaluate));
    return {team,panels,copies};
  }

  function compare([key,operator,need],rows){
    const known=rows.length&&rows.every(row=>Number.isFinite(row[key]));
    const total=known?rows.reduce((n,row)=>n+row[key],0):null;
    const value=known&&key==='level'?Math.ceil(total/rows.length):total;
    let gap=null;
    if(known&&operator in operators){
      if(operator>0)gap=Math.max(0,need+(operator===1?1:0)-value);
      if(operator<0)gap=Math.max(0,value-need+(operator===-1?1:0));
      if(operator===0)gap=Math.abs(need-value);
    }
    return {key,operator,need,value,gap};
  }

  function oil(stage,flat,solo,clear){
    const soloRun=solo||stage.fleets===1;
    const mob=HarborFuel.fleet(group(flat,0),clear?stage.caps[0]:null);
    const bossRuns=stage.bossCount||1;
    // Alternate multi-wave flagships so the boss fleet fights the final wave.
    const bosses=Array.from({length:bossRuns},(_,i)=>{
      const k=soloRun?0:(bossRuns-i)%2;
      return {...HarborFuel.fleet(group(flat,k),clear?stage.caps[1]:null),team:k};
    });
    const total=mob.cost==null||bosses.some(b=>b.cost==null)?null:
      stage.entry+stage.mobs*mob.cost+bosses.reduce((sum,b)=>sum+b.cost,0);
    return {mob,boss:bosses.at(-1),bosses,total};
  }

  // A short row may omit a restricted ship if it fills another restricted
  // position. A full row must occupy all restrictions. Slots are displayed in
  // template order so a partial row has no ambiguous free position.
  function enemyLevel(d,stage,team){
    if(!campaign(d))return 125;
    return (team===1||d.solo?stage.bossLevel:stage.mobLevel)||125;
  }

  function verify(d,flat){
    const stage=stageOf(d),errors=[],seen=new Set();
    const copies=Engine.allocateMany(inventorySlots(d,flat)).slice(0,flat.length);
    const rows=[],teams=[];
    const fleetCount=stage.fleets===1?1:2;
    if(fleetCount===1&&flat.slice(6).some(Boolean))errors.push(tr('本关只允许一支水面队','One surface fleet allowed','水上艦隊は1隊まで'));
    for(let k=0;k<fleetCount;k++){
      const team=group(flat,k),label=role(d,k);
      const healthy=Engine.valid(team)&&team.slice(0,3).some(Boolean)&&team.slice(3).some(Boolean);
      let valid=healthy;
      if(!healthy)errors.push(label+' · '+tr('需要有效的主力与先锋','Needs valid main and vanguard ships','有効な主力と前衛が必要'));
      const evaluate=Combat.evaluator(team,{pair:'off',enemyLevel:enemyLevel(d,stage,k)});
      const own=[],panels=Array(6).fill(null);
      for(let r=0;r<6;r++){
        const i=k*6+r,s=flat[i];
        if(!s)continue;
        if(!registered(s)||seen.has(s.id)||!accepts(stage,i,s)){
          valid=false;
          errors.push(label+' #'+(r+1)+' · '+tr('实舰重复、缺失或舰种不符','Duplicate, missing or wrong class','艦の重複・不在・艦種違い'));
        }
        seen.add(s.id);
        if(copies[i].some(c=>c.status==='missing'))errors.push(label+' #'+(r+1)+' · '+tr('装备库存不足','Gear unavailable','装備不足'));
        panels[r]=panel(s,i,copies[i],evaluate);
        own.push(panels[r]);
      }
      for(const start of [0,3]){
        const limits=stage.limits.slice(k*6+start,k*6+start+3);
        const row=team.slice(start,start+3);
        if(limits.some(a=>a.length)&&!row.some((s,j)=>s&&limits[j].length)){
          valid=false;
          errors.push(label+' · '+L(sides[start])+' · '+tr('需使用限定位置','Fill a restricted slot','指定枠に配置'));
        }
      }
      if(valid)rows.push(...own);
      teams.push({team,panels,dps:own.reduce((n,r)=>n+(r.dps||0),0)});
    }
    const conflict=root.FleetPrefs?.check(flat);
    if(conflict)errors.push(conflict);
    const props=stage.props.map(rule=>compare(rule,rows));
    return {flat,teams,copies,errors,props,valid:!errors.length&&props.every(p=>p.gap===0),
      oil:oil(stage,flat,d.solo,!campaign(d)&&d.clear)};
  }

  // Maximise assignment value across both fleets. Each ship group has one
  // column, so a flexible role cannot reserve another position's only fit.
  function assign(options){
    const columns=[...new Set(options.flatMap(map=>[...map.keys()]))];
    const n=options.length,m=columns.length+n;
    const u=Array(n+1).fill(0),v=Array(m+1).fill(0),taken=Array(m+1).fill(0);
    for(let row=1;row<=n;row++){
      taken[0]=row;
      const dist=Array(m+1).fill(Infinity),seen=Array(m+1).fill(false),via=Array(m+1).fill(0);
      let j=0;
      do{
        seen[j]=true;
        const r=taken[j],cells=options[r-1];
        let next=0,delta=Infinity;
        for(let k=1;k<=m;k++){
          if(seen[k])continue;
          const cost=-(cells.get(columns[k-1])?.score||0)-u[r]-v[k];
          if(cost<dist[k]){dist[k]=cost;via[k]=j}
          if(dist[k]<delta){delta=dist[k];next=k}
        }
        for(let k=0;k<=m;k++){
          if(seen[k]){u[taken[k]]+=delta;v[k]-=delta}
          else dist[k]-=delta;
        }
        j=next;
      }while(taken[j]);
      do{const k=via[j];taken[j]=taken[k];j=k}while(j);
    }
    const result=Array(n).fill(null);
    for(let j=1;j<=m;j++){
      const row=taken[j]-1;
      if(row>=0)result[row]=Engine.make(options[row].get(columns[j-1])?.ship);
    }
    return result;
  }

  function candidates(d){
    const stage=stageOf(d),exp=task(d),modes=engineModes(d);
    const profile=campaign(d)?root.Campaign.describe(stage):null;
    const locks=new Map(locked().map(s=>[s.group,s.id]));
    const measures=new Map(),estimate=Combat.evaluator([],{pair:'off'});
    const minimum=stage.props.find(p=>p[0]==='level')?.[2]||55;
    function measured(s,r){
      if(!measures.has(s.id)){
        const slot=Engine.make(s);
        measures.set(s.id,panel(slot,r,Engine.allocate([slot])[0],estimate));
      }
      return measures.get(s.id);
    }
    return Array.from({length:12},(_,i)=>{
      const r=i%6,active=engaged(d,i),choices=[];
      if(stage.fleets===1&&i>=6)return choices;
      for(const {s,score} of Engine.candidates(r,modes[Math.floor(i/6)])){
        if(excluded(s)||!accepts(stage,i,s)||(locks.has(s.group)&&locks.get(s.group)!==s.id))continue;
        const values=measured(s,r);
        const tags=Engine.roles(s.group);
        const sustain=(tags.includes('sustain')&&r<3?35:0)+(tags.includes('frontTank')&&r===3?25:0);
        let rank=score;
        if(!active)rank*=.65;
        else if(d.goal==='power')rank+=Math.min(170,Math.sqrt(values.dps||0)*3);
        else if(d.goal==='auto')rank+=sustain+(values.durability||0)/360+(values.dodge||0)/12;
        else if(d.goal==='oil'){
          const cost=HarborFuel.ship(s);
          rank-=cost==null?300:cost*(i<6?13:7);
          rank-=Math.max(0,minimum+1-s.level)*6;
        }else if(d.goal==='train'){
          if(trains(s,d.target))rank+=((r===0||r===3)?25:150)+s.level/3;
          if(i<6)rank+=sustain;
        }
        if(active&&profile)rank+=root.Campaign.bonus(profile,s,i,values,tags,d);
        // Only fighting fleets earn experience. Prefer the more frequent mob battles.
        const earnsExp=active&&qualifies(s,exp,i);
        if(earnsExp)rank+=d.goal==='push'?(i<6?32:14):(i<6?100:60);
        if(locks.has(s.group))rank+=1e7;
        if(stage.limits[i].length||r===0||r===3)rank+=1e5;
        choices.push({ship:s,rank,values,task:earnsExp});
      }
      return choices;
    });
  }

  function selectTeams(d,options,weights,targetTeam){
    const cells=options.map((rows,i)=>{
      const best=new Map();
      for(const {ship,rank,values} of rows){
        let score=10000+rank;
        for(const [key,weight] of weights)score+=weight*(values[key]||0);
        if(i>=6&&d.solo&&targetTeam){
          const bonus=root.CrossFleet?.score?.(ship,i%6,targetTeam,'event');
          if(Number.isFinite(bonus))score+=bonus*15;
        }
        if(!best.has(ship.group)||score>best.get(ship.group).score)best.set(ship.group,{ship,score});
      }
      return best;
    });
    return assign(cells);
  }

  function improve(d,options){
    const weights=new Map();
    let best=null,penalty=Infinity;
    for(let pass=0;pass<5;pass++){
      const initial=selectTeams(d,options,weights);
      const picks=d.solo&&root.CrossFleet?selectTeams(d,options,weights,group(initial,0)):initial;
      const next=verify(d,equip(d,picks));
      if(next.valid){
        if(!campaign(d)||d.goal!=='push'||!root.Squad)return next;
        return root.Squad.optimize(stageOf(d),d,options,next,ships=>verify(d,equip(d,ships)));
      }
      let gap=next.errors.length*100;
      for(const rule of next.props){
        gap+=rule.gap==null?5:rule.gap/Math.max(1,rule.need);
        if(rule.gap>0){
          // Start small on campaign maps so a narrow stat gap doesn't displace healers or AA ships.
          const need=Math.max(1,rule.need);
          const amount=d.goal==='push'?(rule.key==='level'?1.5:250/need)*2**pass:
            (rule.key==='level'?2:1300/need)*(1+pass);
          weights.set(rule.key,(weights.get(rule.key)||0)+amount*Math.sign(rule.operator));
        }
      }
      if(gap<penalty){best=next;penalty=gap}
      if(!weights.size||next.errors.length)break;
    }
    return best;
  }

  function trimOil(d,state){
    if(!state.valid||state.oil.total==null)return state;
    const preserve=new Set(locked().map(s=>s.id));
    const exp=task(d);
    // Keep at least one qualifying ship per participating fleet when trimming oil.
    if(exp)for(let k=0;k<(d.solo?1:2);k++){
      const match=group(state.flat,k).find((s,i)=>s&&qualifies(s,exp,i));
      if(match)preserve.add(match.id);
    }
    // Work from uncapped cost when both alternatives saturate the same cap.
    // Removing more than one ship may be needed before actual oil drops.
    let trial=state,best=state;
    for(let n=0;n<8;n++){
      let next=null,saving=-1;
      for(let i=0;i<12;i++){
        if(!trial.flat[i]||preserve.has(trial.flat[i].id)||!engaged(d,i)||i%3===0)continue;
        const fewer=trial.flat.slice();
        fewer[i]=null;
        const checked=verify(d,fewer);
        if(!checked.valid||checked.oil.total==null)continue;
        const cost=HarborFuel.ship(trial.flat[i])*(i<6?stageOf(d).mobs+Number(d.solo):1);
        const priority=(trial.oil.total-checked.oil.total)*1000+cost;
        if(priority>saving){saving=priority;next=checked}
      }
      if(!next)break;
      trial=next;
      if(trial.oil.total<best.oil.total)best=trial;
    }
    if(best===state)return state;
    const equipped=verify(d,equip(d,best.flat));
    return equipped.valid?equipped:best;
  }

  function build(d){
    let solution=improve(d,candidates(d));
    if(!solution.valid&&task(d)){
      const fallback=improve(d,candidates({...d,expBonus:false}));
      if(fallback.valid)solution=fallback;
    }
    return d.goal==='oil'?trimOil(d,solution):solution;
  }


  function menu(key,title,values,current){
    const options=values.map(([v,t])=>`<option value="${esc(v)}" ${String(v)===String(current)?'selected':''}>${esc(t)}</option>`);
    return `<label>${esc(title)}<select data-ev="${key}">${options.join('')}</select></label>`;
  }

  function toolbar(d,m){
    const items=stages().map(row=>[row.id,row.stage+' · '+row.name]);
    const names=Object.keys(goals).map(k=>[k,tr(...goals[k])]);
    if(d.mode==='dual')names.unshift(['push',tr('自律开荒','Auto progression','オート攻略')]);
    const modes=[[0,tr('道中 + Boss','Mobs + boss','道中 + ボス')],[1,tr('全清 + 跨队支援','Solo + support','全戦 + 別艦隊支援')]];
    const status=Date.now()<Date.parse(m?.start)?tr('尚未开放','Upcoming','開催前'):
      m&&isActive(m)?tr('配置期间内','Scheduled','設定期間内'):tr('已过期 · 仅供参考','Ended · reference only','終了・参考用');
    const target=d.goal==='train'?menu('target',tr('目标等级','Target Lv.','目標Lv.'),[100,105,110,115,120,125].map(n=>[n,n]),d.target):'';
    const prefs=btn('prefs','Settings',tr('锁定与排除','Ship rules','固定・除外'));
    if(d.mode==='dual')return `<div class="ev-choices ${m&&campaign(d)?'cpChoices':''}">
       ${root.CampaignView?.fields(d,menu)||''}
       ${m?.fleets===1?`<span class="ev-note">${tr('本关限单队','One surface fleet','水上艦隊は1隊まで')}</span>`:menu('solo',tr('舰队分工','Assignment','役割'),modes,+d.solo)}
       ${menu('goal',tr('优化目标','Priority','目標'),names,d.goal)}${target}${prefs}
      </div>`;
    return `<div class="ev-choices">
       ${menu('stage',region()+' · '+tr('活动关卡','Stage','イベント海域'),items,d.stage)}
       ${menu('solo',tr('舰队分工','Assignment','役割'),modes,+d.solo)}
       ${menu('goal',tr('优化目标','Priority','目標'),names,d.goal)}${target}${prefs}
      </div><div class="ev-note">${status} · ${m.start.slice(0,10)} – ${m.end.slice(0,10)} · ${tr('实际开放以维护公告为准','Check maintenance notices for actual hours','実際の開放時間は告知を確認')}</div>`;
  }

  function conditions(state){
    if(!state.props.length&&!state.errors.length)return '';
    const props=state.props.map(({key,operator,need,value,gap})=>{
      const label=labels[key]?tr(...labels[key]):key;
      let suffix=ic('Check',14);
      if(gap===null)suffix=tr('未核实','Unknown','要確認');
      else if(gap>0)suffix=(value>need?tr('超出 ','Over ','超過 '):tr('缺 ','Need ','不足 '))+gap;
      return `<span class="${gap===0?'ev-pass':'ev-issue'}">${esc(label)} <b>${round(value)}</b> ${esc(operators[operator]||'?')} ${need} · ${suffix}</span>`;
    });
    if(!props.length)props.push(`<span>${tr('无合计属性门槛','No stat requirements','合計能力制限なし')}</span>`);
    const rule=tr('水面队合计，平均等级向上取整。面板为估算，未计舰队科技及部分强化加成，临界值请在游戏内确认。',
      'Surface fleets only. Average level rounds up. Estimates omit fleet tech and some enhancements. Verify close margins in game.',
      '水上艦隊の合計、平均Lv.は切り上げ。艦船技術や一部強化を含まない推定値です。境界付近はゲーム内で確認してください。');
    return `<div class="ev-checks">${props.join('')}</div>${state.props.length?`<div class="ev-note">${rule}</div>`:'' }
      ${state.errors.map(message=>`<div class="ev-issue">${esc(message)}</div>`).join('')}`;
  }

  function costRow(d,m,{mob,boss,bosses,total}){
    const value=(v)=>v.cap&&v.base!==v.cost?`<s>${round(v.base)}</s> ${round(v.cost)}`:round(v.cost);
    if(campaign(d)){
      const order=bosses.length>1?' · '+tr('旗舰顺序','Boss order','ボス順')+' '+bosses.map(b=>b.team+1).join(' → '):'';
      const detail=tr('开荒未锁油，按最低接战数估算，不含潜艇与额外战斗。','Uncapped minimum route, excluding subs and extra battles.','攻略時の最少戦闘数。燃料上限なし、潜水・追加戦闘は除外。');
      return `<section class="ev-cost"><div><div class="ev-equation">
       <b>${tr('水面油耗','Surface oil','水上燃料')} ${round(total)}</b>
       <span>${tr('入场','Entry','入場')} ${m.entry} + ${tr('道中','Mobs','道中')} ${m.mobs} × ${value(mob)} + Boss ${bosses.map(value).join(' + ')}${order}</span></div>
       <div class="ev-note">${detail}</div></div></section>`;
    }
    const limits=m.caps.map(n=>n||'—').join(' / ');
    const toggle=menu('clear',tr('油耗模式','Oil mode','燃料計算'),[
      [0,tr('普通出击','Regular sortie','通常出撃')],[1,tr('周回模式','Clearing Mode','周回モード')]],+d.clear);
    const note=tr('上限依次为道中、Boss、潜艇。只在周回模式生效，整轮不含潜艇与额外接战。',
      'Caps apply to mob, boss and submarine battles in Clearing Mode only. Submarines and extra battles excluded.',
      '上限は道中・ボス・潜水艦の順で周回モード限定。潜水艦と追加戦闘の消費は別計算。');
    return `<section class="ev-cost">${toggle}<div><div class="ev-equation">
      <b>${tr('整轮油耗','Oil / run','1周の燃料')} ${round(total)}</b>
      <span>${tr('入场','Entry','入場')} ${m.entry} + ${tr('道中','Mobs','道中')} ${m.mobs} × ${value(mob)} + Boss ${value(boss)}</span>
      <span>${tr('限油','Caps','上限')} ${limits}</span></div>
      <div class="ev-note">${note} ${d.solo?tr('支援队不接战。','Support fleet costs zero.','支援艦隊は非戦闘。'):''}</div></div></section>`;
  }

  function member(d,m,i,exp){
    const state=d.current,s=state.flat[i],source=byId.get(s?.id),r=i%6;
    const position=r===0?L('flag'):r===3?L('lead'):L(sides[r]);
    const types=m.limits[i].map(hull).join(' / ')||tr('不限','Any','自由');
    const header=`<div class="ev-pos">${position} ${r%3+1} · ${esc(types)}</div>`;
    const replace=`<button data-act="ev:ship:${i}" class="ev-ship" title="${tr('更换舰船','Change ship','艦を変更')}">`;
    if(!source)return `<article>${header}${replace}${ic('Plus')}${tr('选择舰船','Pick a ship','艦を選択')}</button></article>`;
    const tags=[];
    if(locked().some(x=>x.id===s.id))tags.push(ic('Lock',13));
    if(engaged(d,i)){
      if(d.goal==='train'&&trains(source,d.target))tags.push(tr('科研带练','PR trainee','育成'));
      if(qualifies(source,exp,i))tags.push(goal()?.active?tr('任务经验','Task EXP','任務経験値'):tr('符合预设','Planned EXP','計画対象'));
    }
    const gear=state.copies[i].map((copy,j)=>{
      const equip=item(s,j);
      if(j===5&&!Engine.spUnlocked(s))return '';
      const title=equip?nm(equip):tr('选择装备','Pick gear','装備を選択');
      return `<button data-act="ev:gear:${i*6+j}" class="ev-piece ${copy.status}" title="${esc(title)}" aria-label="${esc(title)}">${iconItem(equip,copy.level)}</button>`;
    });
    return `<article>${header}${replace}${img(def(s),false,!!source.modernized)}<span>
      <b>${esc(shipName(s))}</b><small>Lv.${source.level} · ${esc(hull(htype(s)))} · ${tr('油','Oil','燃料')} ${round(HarborFuel.ship(s))}</small>
      </span></button><div class="ev-gear">${gear.join('')}</div>
      ${tags.length?`<small class="ev-tag">${tags.join(' · ')}</small>`:''}</article>`;
  }

  function eligible(d,i,s){
    if(!s)return true;
    const match=locked().find(l=>l.group===s.group);
    return (!match||match.id===s.id)&&!excluded(s)&&accepts(stageOf(d),i,s)&&
      !d.current.flat.some((other,r)=>r!==i&&(other?.group===s.group||other?.id===s.id));
  }

  function editor(d){
    if(!d.editor)return '';
    const {i,j}=d.editor,s=d.current.flat[i];
    const unset=[0,tr('移除','Remove','外す')];
    let field;
    if(j===null){
      const choices=Engine.pool(i%6).filter(x=>eligible(d,i,x)).sort((a,b)=>b.level-a.level)
        .map(x=>[x.id,`${shipName(x)} · Lv.${x.level} · ${hull(htype(x))} #${x.id}`]);
      field=menu('swap',tr('更换舰船','Replace ship','艦を変更'),[unset,...choices],s?.id||0);
    }else{
      const rows=Engine.allowed(s,j).filter(x=>qty(j===5?'spweapons':'equips',x.id).total)
        .sort((a,b)=>b.rarity-a.rarity).map(x=>[x.id,`${nm(x)} · #${x.id}`]);
      field=menu('equip',shipName(s)+' · '+tr('装备','Gear','装備')+' '+(j+1),[unset,...rows],item(s,j)?.id||0);
    }
    return `<div class="ev-editor">${field}${btn('ev:close','X',tr('收起','Close','閉じる'))}</div>`;
  }

  function expSummary(d,flat){
    const g=goal();
    if(!g)return tr('请先在科研中心选择经验任务','Set an EXP target in Research','開発ドックで経験値任務を選択');
    const target=cat.ships[g.ship.group];
    const label=[target&&nm(target),nm(g.task)].filter(Boolean).map(esc).join(' · ');
    const status=g.active?'':tr('预规划，任务未开启','Planned, task inactive','計画・任務開始前');
    if(!d.expBonus)return [label,status].filter(Boolean).join(' · ');
    const counts=[];
    for(let k=0;k<(d.solo?1:2);k++){
      const n=group(flat,k).filter((s,i)=>registered(s)&&qualifies(s,g.task,i)).length;
      counts.push(role(d,k)+' '+n+tr(' 艘符合',' eligible','隻が対象'));
    }
    return [label,status,...counts].filter(Boolean).join(' · ');
  }

  function training(d){
    const g=goal(),flat=d.current.flat;
    const toggle=`<label class="ev-xp"><input type="checkbox" data-ev="expBonus" ${g&&d.expBonus?'checked':''} ${g?'':'disabled'}>
      ${tr('顺带刷任务经验','Include EXP targets','任務経験値も稼ぐ')}</label>`;
    const count=flat.filter((s,i)=>s&&engaged(d,i)&&trains(byId.get(s.id),d.target)).length;
    const trainees=d.goal==='train'?`<span>${tr('接战队科研带练','Fighting PR trainees','戦闘参加の開発艦')} ${count} · Lv. &lt; ${d.target}</span>`:'';
    return `<div class="ev-training">${toggle}<span>${expSummary(d,flat)}</span>${trainees}
      ${btn('researchFocus:'+(g?.ship.group||0),'Radar',tr('科研中心','Research','開発ドック'),'plain')}</div>`;
  }

  function render(d){
    const m=stageOf(d);
    if(d.editSubs&&m?.submarines)return {
      head:tr('潜艇队','Submarines','潜水艦隊')+' · '+esc(m.stage),
      body:'<div class="ev-board">'+root.CampaignView.subCards(d,true)+'</div>',
      foot:btn('back','',L('cancel'))+btn('ev:saveSubs','Save',L('save'),'primary'),after:bindControls
    };
    const head=campaign(d)?tr('主线推荐','Campaign fleets','メイン海域編成'):
      d.mode==='dual'?tr('双队推荐','Dual fleets','2艦隊提案'):tr('活动编队','Event fleets','イベント編成');
    if(!m&&campaign(d))return {head,body:'<div class="ev-board">'+toolbar(d,m)+'<p>'+root.CampaignView.missing()+'</p></div>',
      foot:btn('updates','RefreshCw',tr('更新中心','Updates','更新センター')),after:bindControls};
    if(!m)return {head,body:tr('当前区服无可核验的双队关卡，请更新活动。','No verified two-fleet stages for this region. Refresh events.','このサーバーの2艦隊海域情報がありません。イベントを更新してください。'),foot:btn('events','RefreshCw',tr('更新活动','Refresh events','イベント更新')),after:null};
    if(!d.current){d.editor=null;d.current=build(d)}
    const state=d.current,exp=task(d),lists=state.teams.map(t=>t.team);
    if(!lists[d.team])d.team=0;
    d.sortieLists=lists;
    const tabs=state.teams.map(({team,dps},k)=>{
      const detail=engaged(d,k*6)?' · DPS '+(dps?round(dps):'—'):'';
      return `<button data-act="ev:team:${k}" aria-pressed="${!d.showSubs&&d.team===k}">${k+1} · ${role(d,k)} · ${team.filter(Boolean).length}/6${detail}</button>`;
    });
    const members=lists[d.team].map((s,r)=>member(d,m,d.team*6+r,exp));
    const cross=lists[1]&&root.CrossFleet?.summary?.(lists[1],lists[0],'event')||'';
    const other=d.solo||!lists[1]?'':root.CrossFleet?.summary?.(lists[0],lists[1],'event')||'';
    const info=campaign(d)?tr(
      '点头像或装备调整。橙色表示调拨。武器 DPS 按本关敌方等级上限和中甲估算，不含指挥喵。',
      'Select portraits or gear to edit. Orange indicates transfers. Weapon DPS uses the stage level cap and medium armor without cats.',
      '艦と装備を押して変更。橙は移動。武器DPSは海域の敵最高レベル・中装甲・オフニャなしで試算。'):tr('点头像换舰，点装备换装。橙色标记需调拨。共用库存，整套保存。DPS 按中甲 Lv.125 参考估算，省油时请确认战力与弹药。',
      'Select a portrait or gear to edit. Orange marks borrowed gear. Inventory is shared. Save as one plan. DPS uses medium armor at Lv.125. Check strength and ammo on low-oil runs.',
      '顔を押して艦を、装備を押して装備を変更します。橙は移動が必要な装備です。在庫を共有し、一括保存します。DPSは中装甲Lv.125基準。省燃費時は戦力と弾薬を確認してください。');
    const source=d.mode!=='dual'&&eventRules.sources?.checks?link(eventRules.sources.checks,tr('判定依据','Rules','判定資料')):'';
    const checks=d.mode==='dual'&&!campaign(d)?
      `<div class="ev-note">${tr('单战油耗','Oil per battle','1戦の燃料')} · ${lists.map((t,i)=>role(d,i)+' '+(engaged(d,i*6)?HarborFuel.fleet(t).base??'—':0)).join(' / ')}</div>`+
      state.errors.map(message=>`<div class="ev-issue">${esc(message)}</div>`).join(''):
      conditions(state)+costRow(d,m,state.oil);
    const subTab=campaign(d)?root.CampaignView.subTab(d,m):'';
    const cards=d.showSubs&&subTab?root.CampaignView.subCards(d,true):
      `${editor(d)}<div class="ev-members">${members.join('')}</div><div class="ev-note">${info}</div>`;
    const body=`<div class="ev-board">${toolbar(d,m)}${checks}
      ${campaign(d)?root.CampaignView.summary(d,m,state):''}
      ${training(d)}<div class="ev-tabs">${tabs.join('')}${subTab}</div>${cards}
      ${root.Sortie?.reminder(lists)||''}${cross}${other}${source}</div>`;
    const foot=btn('ev:rebuild','RefreshCw',tr('重新推荐','Rebuild','再提案'))+
      (d.showSubs?'':btn('ev:optimize','Settings',m.fleets===1?L('opt'):tr('两队配装','Equip both','両艦隊に装備'))+
      btn('ev:dps','ChartNoAxesCombined','DPS'))+
      `<button class="primary" data-act="ev:save" ${state.valid?'':'disabled'}>${ic('Save')}${campaign(d)?tr('保存整套方案','Save plan','編成を一括保存'):tr('保存整套双队','Save both fleets','2艦隊を一括保存')}</button>`;
    return {head,body,foot,after:bindControls};
    function bindControls(){
      for(const select of dialog.querySelectorAll('[data-ev]')){
        select.onchange=()=>act(d,select.dataset.ev,select.type==='checkbox'?+select.checked:select.value);
      }
    }
  }

  function edit(d,action,value){
    const flat=structuredClone(d.current.flat),{i,j}=d.editor,s=flat[i];
    if(action==='swap'){
      const ship=byId.get(value);
      if((value&&!ship)||!eligible(d,i,ship)||locked().some(x=>x.id===s?.id)){
        toast(tr('请先检查锁定与位置限制','Check locked ships and slot restrictions','固定と艦種制限を確認してください'));
        return;
      }
      flat[i]=Engine.make(ship);
      const keep=flat.map((_,pos)=>pos!==i);
      d.current=verify(d,equip(d,flat,keep));
    }else{
      if(!Engine.canEquip(s,j,value))return;
      if(j===5)s.sp=value;
      else s.gear[j]=value;
      const updated=verify(d,flat);
      if(updated.copies.some(row=>row.some(c=>c.status==='missing'))){
        toast(tr('两队已用完这种装备','No spare copies across both fleets','両艦隊で在庫を使い切っています'));
        return;
      }
      d.current=updated;
    }
    d.editor=null;
  }

  function save(d){
    const state=verify(d,d.current.flat);
    if(!state.valid){toast(L('invalid'));return}
    const teams=state.teams.map(t=>t.team);
    if(teams.length===1)teams.push(Array(6).fill(null));
    root.FleetMode.saveBundle(d.mode==='dual'?'dual':'event',teams,d);
  }

  function act(d,x,y){
    const n=Number(y);
    if(x==='save')return save(d);
    if(x==='saveSubs'&&d.editSubs){
      const p=plan();
      if(stageOf(p)?.submarines&&p.stage===d.stage&&root.FleetMode.replace({...p,subs:d.subs})){
        closeAll();fleet();toast(L('saved'));
      }
      return;
    }
    if(x==='dps'){
      const level=enemyLevel(d,stageOf(d),d.team);
      return push('damage',{slots:structuredClone(d.current.teams[d.team].team),
        baseline:d.baseline,baselineContext:d.baselineContext,groupSlots:structuredClone(inventorySlots(d,d.current.flat)),
        offset:d.team*6,enemyLevel:level||125});
    }
    if(x==='swap'||x==='equip')edit(d,x,n);
    else if(x==='team'){d.team=n;d.showSubs=false;d.editor=null}
    else if(x==='subs'){d.showSubs=true;d.editor=null}
    else if(x==='subReset'||/^sub[0-2]$/.test(x)){
      root.CampaignView.swap(d,x==='subReset'?0:Number(x[3]),x==='subReset'?0:n);
      if(d.current)d.current=verify(d,d.current.flat);
    }
    else if(d.mode==='dual'&&['campaign','chapter','stage'].includes(x)){
      root.CampaignView.choose(d,x,y);
    }
    else if(d.mode==='dual'&&x==='goal'&&y==='push'&&!campaign(d)){
      root.CampaignView.choose(d,'campaign','normal');
    }
    else if(x==='ship')d.editor={i:n,j:null};
    else if(x==='gear')d.editor={i:Math.floor(n/6),j:n%6};
    else if(x==='close')d.editor=null;
    else if(x==='optimize')d.current=verify(d,equip(d,d.current.flat));
    else if(x==='clear'){
      d.clear=!!n;
      d.current=verify(d,d.current.flat);
    }else{
      if(x==='expBonus')d.expBonus=!!n&&!!goal();
      if(x==='stage')d.stage=n;
      if(x==='goal')d.goal=y;
      if(x==='solo')d.solo=!!n;
      if(x==='target')d.target=n;
      d.current=null;
    }
    d.scroll=dialog.scrollTop;
    showModal();
    if(d.editor)dialog.querySelector('.ev-editor select')?.focus();
  }

  root.EventTeams={expSummary,stageOf,stages,isActive,conditions,start,render,act,build,verify,compare,oil,airSupport};
})(window);
