/* Campaign fleets. Scores describe preparation, not a probability. See data/SQUAD.md. */
(function(root){
  'use strict';
  const cap=x=>Math.max(0,Math.min(1,x));
  const positive=x=>Number.isFinite(x)&&x>0?x:0;
  const tenth=x=>Math.round(x*10)/10;
  const roles=s=>root.Engine?.roles?.(s.group)||[];
  const source=slot=>typeof byId==='undefined'?slot:byId.get(slot.id);
  const template=s=>typeof cat==='undefined'?null:cat.templates?.[s?.template_id];
  const cannon=t=>[4,5,10,13].includes(t);
  function gearType(slot,copies,i){
    const status=copies?.[i]?.status;
    if(status==='missing'||status==='empty')return 0;
    return cat.equips[slot.gear?.[i]]?.type||0;
  }

  // One hull contributes at most one recovery role. Do not assume the second
  // slot of Aquila is carrying a fighter, or that San Francisco is mid-line.
  const recurring=new Set([3031,12860,13410,13430,15330,15670,17620,17910,106380,106390,118010]);
  const conditional=new Set([11290,14760,15570,18760,19760,109060]);
  function healing(s,pos,slot,copies){
    const skills=(s.skills||[]).filter(k=>k?.level>0);
    if(roles(s).includes('sustain')||skills.some(k=>recurring.has(k.id)))return 1;
    if(skills.some(k=>k.id===14380)&&gearType(slot,copies,1)===7)return 1;
    if(skills.some(k=>conditional.has(k.id)||(k.id===14580&&pos===4)))return .5;
    return 0;
  }

  // Planning targets, not the game's air-control calculations. Columns are
  // AA index, AA emphasis, intercept slots and interception emphasis.
  const airThreat={
    aviation:[18,16,1,10], command:[23,22,2,14], night:[10,4,0,0],
    raid:[29,27,3,18], ambush:[16,10,1,6], fog:[27,24,3,17]
  };
  function goals(profile,index,solo){
    const mob=index===0,boss=solo||!mob;
    const level=Math.min(125,positive(boss?profile.bossLevel:profile.mobLevel));
    const high=profile.chapter>=13;
    const goals=[];
    function add(key,target,weight){
      if(target>0)goals.push({key,target,weight});
    }
    if(airThreat[profile.key]){
      const [aa,weight,planes,airWeight]=airThreat[profile.key];
      add('aa',aa+(profile.hard&&planes?4:0),weight);
      add('intercept',planes,airWeight);
    }
    if(mob&&profile.asw)add('asw',2,profile.hard?24:20);
    if(profile.boats||profile.key==='raid'&&mob)add('guard',1,profile.boats?16:7);
    if(profile.key==='command')add('surface',1,boss?12:8);
    if(mob)add('sustain',high?1.5:1,high?24:18);
    add('lead',high?75:Math.max(30,Math.round(level*.58)),high?16:12);
    add('level',level,profile.hard?22:18);
    const reference=Math.max(200,Math.round((boss?6200:4800)*(level/125)**1.5));
    add('dps',reference,boss?36:18);
    add('faction',10,5);
    const total=goals.reduce((sum,g)=>sum+g.weight,0);
    return goals.map(g=>({...g,weight:100*g.weight/total}));
  }

  function member(s,values,pos,slot,copies){
    const hull=template(s),type=hull?.type||s.type;
    const stats=typeof combatData!=='undefined'&&combatData?.ships?.[s.template_id];
    const aaPanel=positive(values.antiaircraft);
    let aa=0,intercept=0,asw=0,guard=0,surface=0;
    for(let j=0;j<5;j++){
      // Without a slot, estimate only which jobs the hull could fill. All
      // shortlisted moves are re-equipped and verified before acceptance.
      const types=slot?[gearType(slot,copies,j)]:(hull?.slots?.[j]||[]);
      if(types.includes(6)||types.includes(21)){
        const efficiency=stats?.eff?.[j]??1,mounts=stats?.mounts?.[j]??1;
        const quality=slot?.gear?.[j] ? .65+.35*cap(positive(copies?.[j]?.level)/10) : 1;
        aa+=(1+aaPanel/100)*efficiency*mounts*quality;
      }
      if(types.includes(14)||types.includes(15))asw=1;
      if(cannon(type)&&types.includes(4))surface=1;
      if(cannon(type)&&j>0&&(types.includes(1)||types.includes(2)))guard=1;
      if(slot){
        if(types[0]&&root.Engine?.intercepts?.(slot.gear[j]))intercept++;
      }else if(types.includes(7))intercept++;
    }
    let sustain=healing(s,pos,slot||{},copies);
    if(!slot&&hull?.slots?.[1]?.includes(7)&&s.skills?.some(k=>k.id===14380&&k.level>0))sustain=1;
    const lead=60*cap(positive(values.durability)/7000)+25*cap(positive(values.dodge)/130)
      +(roles(s).includes('frontTank')?15:0);
    return {aa,intercept,guard,surface,asw,sustain,lead,level:positive(values.level||s.level),dps:positive(values.dps)};
  }

  function evaluate(targets,team,members,index){
    const totals={aa:0,intercept:0,guard:0,surface:0,asw:0,sustain:0,dps:0,level:Infinity,
      lead:members[3]?.lead||0,faction:root.HarborFactions?.evaluate(team)?.score||0};
    for(const m of members){
      if(!m)continue;
      totals.level=Math.min(totals.level,m.level);
      for(const key of ['aa','intercept','guard','surface','asw','sustain','dps'])totals[key]+=m[key];
    }
    if(!Number.isFinite(totals.level))totals.level=0;
    let score=0;
    const metrics=targets.map(({key,target,weight})=>{
      const value=tenth(totals[key]);
      // A weak link matters even in a fleet with a high average level.
      // Saturation prevents excess AA from masking a recovery gap.
      const ratio=cap(value/target);
      let credit=ratio;
      if(key==='level')credit=cap(1-(target-value)/25);
      else if(['aa','intercept','asw','sustain'].includes(key))credit=ratio*(2-ratio);
      score+=weight*credit;
      return {key,value,target,weight:tenth(weight),credit:tenth(100*credit)};
    });
    return {index,metrics,score:tenth(score)};
  }

  function assess(stage,d,state){
    const profile=root.Campaign?.describe(stage);
    if(!profile||!state?.teams)return [];
    const solo=d.solo||profile.single;
    return state.teams.slice(0,solo?1:2).map(({team,panels},index)=>{
      const members=team.map((slot,r)=>{
        const s=slot&&source(slot);
        if(!s||s.group!==slot.group)return null;
        return member(s,panels?.[r]||{},r,slot,state.copies?.[index*6+r]);
      });
      return evaluate(goals(profile,index,solo),team,members,index);
    });
  }

  // Keep a small shortlist per position, including specialist alternatives
  // whose individual rank is lower than an all-rounder's.
  function shortlist(rows,targets){
    const top=new Map();
    const ranked=rows.slice().sort((a,b)=>b.rank-a.rank);
    for(const row of ranked)if(!top.has(row.ship.group))top.set(row.ship.group,row);
    const all=[...top.values()];
    const selected=new Set(all.slice(0,10));
    for(const {key} of targets){
      if(key==='faction'||key==='level')continue;
      const strong=all.slice().sort((a,b)=>b.stats[key]-a.stats[key]);
      for(const choice of strong.slice(0,3))if(choice.stats[key]>0)selected.add(choice);
    }
    return [...selected];
  }

  function quality(fleets){
    if(fleets.length===1)return fleets[0].score;
    return fleets[0].score+fleets[1].score+.25*Math.min(fleets[0].score,fleets[1].score);
  }
  function protectedCoverage(before,after){
    return before.every((fleet,k)=>fleet.metrics.every(({key,value,target},i)=>{
      const next=after[k].metrics[i].value;
      if(key==='level')return next>=Math.min(value,target-5);
      if(key==='sustain')return next>=Math.min(value,1);
      if(key==='asw')return next>=Math.min(value,target);
      if(key==='dps')return next>=value*.85;
      if(['guard','surface','intercept','aa'].includes(key))return !value||next>0;
      return true;
    }));
  }

  // Recheck existing cross-fleet skills when their recipients change.
  function supportScore(state){
    if(!root.CrossFleet?.score)return 0;
    return state.flat.slice(6,12).reduce((total,s,j)=>
      s?total+positive(root.CrossFleet.score(s,j,state.teams[0].team,'event')):total,0);
  }

  function proposals(current,choices,pools,targets,locked,reserved,seen){
    const used=new Map();
    const picked=current.flat.slice(0,choices.length).map((s,i)=>{
      if(!s)return null;
      used.set(s.group,i);
      return choices[i].get(s.id);
    });
    const projected=(k,list)=>{
      const row=list.slice(k*6,k*6+6);
      return evaluate(targets[k],row.map(v=>v?.ship),row.map(v=>v?.stats),k);
    };
    const baseline=targets.map((_,k)=>projected(k,picked));
    const output=[];
    for(const [i,previous] of picked.entries()){
      if(!previous||locked.has(previous.ship.id))continue;
      for(const next of pools[i]){
        const j=used.get(next.ship.group);
        if(j===i||reserved.has(next.ship.group)||previous.task&&!next.task)continue;
        const move=picked.slice(),k=Math.floor(i/6);
        move[i]=next;
        let delta=next.rank-previous.rank;
        const trial=baseline.slice();
        if(j!=null){
          const other=picked[j],swap=choices[j].get(previous.ship.id);
          if(!other||!swap||other.ship.id!==next.ship.id||locked.has(other.ship.id)||other.task&&!swap.task)continue;
          move[j]=swap;
          delta+=swap.rank-other.rank;
          if(Math.floor(j/6)!==k)trial[1-k]=projected(1-k,move);
        }
        trial[k]=projected(k,move);
        const id=move.map(row=>row?.ship.id||0).join(',');
        if(seen.has(id))continue;
        const merit=quality(trial)-quality(baseline)+delta*.018;
        output.push({id,merit,i,move});
      }
    }
    return output.sort((a,b)=>b.merit-a.merit);
  }

  function optimize(stage,d,options,initial,check){
    const profile=root.Campaign?.describe(stage);
    if(!profile||d.goal!=='push'||!initial?.valid)return initial;
    const solo=d.solo||profile.single;
    const targets=Array.from({length:solo?1:2},(_,i)=>goals(profile,i,solo));
    const choices=options.slice(0,targets.length*6).map((rows,i)=>{
      const index=new Map();
      for(const row of rows){
        const s=row.ship;
        if(s.npc||s.activity_npc||root.FleetPrefs?.excluded?.(s.group))continue;
        index.set(s.id,{...row,stats:member(s,row.values,i%6)});
      }
      return index;
    });
    if(choices.some((map,i)=>initial.flat[i]&&!map.has(initial.flat[i].id)))return initial;
    const pools=choices.map((map,i)=>shortlist([...map.values()],targets[Math.floor(i/6)]));
    const locked=new Set((root.FleetPrefs?.locked?.()||[]).map(s=>s.id));
    // A support fleet keeps its ships, but shares the same physical gear pool.
    const support=initial.flat.slice(choices.length);
    const reserved=new Set(support.filter(Boolean).map(s=>s.group));
    let best=initial,ratings=assess(stage,d,best);
    const seen=new Set([initial.flat.slice(0,choices.length).map(s=>s?.id||0).join(',')]);
    for(let pass=0;pass<2;pass++){
      const trials=proposals(best,choices,pools,targets,locked,reserved,seen);
      const preserve=solo?supportScore(best):0;
      let winner=null,gain=0,attempts=0;
      const tested=new Set();
      // Try different positions first. A narrow fleet may have alternatives
      // for just one position, so leave its runner-up available as a fallback.
      const first=[],rest=[];
      for(const trial of trials){
        const group=tested.has(trial.i)?rest:first;
        group.push(trial);
        tested.add(trial.i);
      }
      for(const {id,move} of first.concat(rest)){
        if(attempts===3)break;
        if(seen.has(id))continue;
        seen.add(id);
        attempts++;
        const picks=move.map(m=>m?root.Engine.make(m.ship):null).concat(support);
        const state=check(picks);
        if(!state.valid)continue;
        if(solo&&supportScore(state)<preserve)continue;
        const scores=assess(stage,d,state);
        const improvement=quality(scores)-quality(ratings);
        if(improvement<=gain||!protectedCoverage(ratings,scores))continue;
        gain=improvement;
        winner={state,scores};
      }
      if(!winner)break;
      best=winner.state;
      ratings=winner.scores;
    }
    return best;
  }
  root.Squad={assess,optimize,healing};
})(window);
