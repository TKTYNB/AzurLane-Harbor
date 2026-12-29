/* Pure campaign planning. A sample represents an expedition, not a specific route. */
(function(root){
 'use strict';
 const clamp=(n,a,b)=>Math.max(a,Math.min(n,b));
 const sum=(rows,key)=>rows.reduce((n,x)=>n+(x?.[key]||0),0);
 const skies={
  free:[0,0,0,0,0],secure:[20,-10,10,0,8],advantage:[12,-6,5,0,5],
  parity:[-6,-3,0,0,0],disadvantage:[-12,6,-3,-3,0],lost:[-20,10,-8,-8,0]
 };
 function sky(ours,theirs){
  if(ours<150&&theirs<150)return 'free';
  const ratio=theirs?ours/theirs:Infinity;
  if(ratio>2&&ours>450)return 'secure';
  if(ratio>1.3)return 'advantage';
  if(ratio>.75)return 'parity';
  return ratio>.5||theirs<=450?'disadvantage':'lost';
 }

 const planeWeights={7:10,8:5,9:6,12:4};
 function airPower({team,panels},copies){
  let power=0,incomplete=false;
  team.forEach((slot,i)=>{
   if(!slot)return;
   const s=byId.get(slot.id),p=panels[i];
   if(!s||!Number.isFinite(p?.antiaircraft))incomplete=true;
   if(!s||!p)return;
   const mounts=p.mounts||combatData.ships?.[s.template_id]?.mounts||[];
   slot.gear.forEach((id,j)=>{
    if(!id)return;
    const multiplier=planeWeights[cat.equips[id]?.type];
    if(!multiplier)return;
    const copy=copies[i]?.[j];
    if(!copy||['missing','empty'].includes(copy.status)||!Number.isFinite(p.air)||!mounts[j]){
     incomplete=true;
     return;
    }
    power+=multiplier*mounts[j]*p.air/100*(.8+s.level/100);
   });
  });
  return {power,aa:sum(panels,'antiaircraft'),incomplete};
 }
 function nextTier(ours,theirs,status){
  if(status==='secure'||status==='free')return null;
  const ratio={lost:.5,disadvantage:.75,parity:1.3,advantage:2}[status];
  const threshold=Math.max(theirs*ratio,status==='advantage'?450:0);
  const gap=Math.max(1,Math.floor(threshold-ours+1e-8)+1);
  return {gap,status:sky(ours+gap,theirs)};
 }
 function conditions(stage,state,d){
  let recon=0;
  const fleetEva=[];
  const fleets=state.teams.map((fleet,i)=>airPower(fleet,state.copies.slice(i*6,i*6+6)));
  if(state.submarines)fleets.push(airPower(state.submarines,state.submarines.copies));
  const aa=sum(fleets,'aa'),aviation=sum(fleets,'power');
  for(const {panels} of state.teams){
   const dodge=sum(panels,'dodge');
   fleetEva.push(dodge**(2/3));
   recon=Math.max(recon,(sum(panels,'air')+dodge)**(2/3));
  }
  const theirs=(stage.air||0)*8000/(8000+aa);
  const estimate=sky(aviation,theirs),status=skies[d.sky]?d.sky:estimate;
  const [airControl,enemyAirPercent,mapHit,dodgePercent,avoid]=skies[status];
  const risk=stage.risk;
  const passes=risk?clamp(d.passes||0,0,risk.max):0;
  const safe=passes&&passes===risk.max?risk.level:0;
  const mitigation=passes*(risk?.rate||0);
  const exposed=stage.ambush&&stage.recon>0&&recon<stage.recon;
  const base=stage.investigation||0;
  const chance=exposed?clamp(base*Math.max(0,d.steps-1)/Math.max(1,(base+recon)*4)-avoid/100,0,1):0;
  const evade=fleetEva[0]/Math.max(1,fleetEva[0]+(stage.avoid||0));
  return {status,estimate,fleets,aa,next:nextTier(aviation,theirs,estimate),
    ours:Math.floor(aviation),theirs:Math.round(theirs),recon:Math.floor(recon),
    exposed,chance,evade,passes,safe,mitigation,airControl,enemyAirPercent,mapHit,dodgePercent};
 }

 function schedule(stage,d,oil){
  const waves=stage.bossWaves||[stage.mobs];
  const ammo=[d.startAmmo??stage.ammo,d.startAmmo??stage.ammo],battles=[0,0],rows=[];
  let mob=0;
  function add(team,boss,ordinal,extra=false){
   const n=rows.length;
   if(n+1===d.resupply)ammo[team]=Math.min(6,ammo[team]+3);
   const before=ammo[team];
   ammo[team]=Math.max(0,before-1);
   const ammoBuff=before>=4?10:before===0?-50:0;
   const cost=boss?oil.bosses[ordinal-1].cost:oil.mob.cost;
   rows.push({index:n,team,boss,extra,ordinal,ammo:before,ammoBuff,cost,battle:++battles[team]});
  }
  if(d.incident==='ambush')add(0,false,0,true);
  waves.forEach((mobs,i)=>{
   for(let j=0;j<mobs;j++)add(0,false,++mob);
   add(oil.bosses[i].team,true,i+1);
  });
  return rows;
 }
 const groupHP=list=>list.reduce((n,e)=>n+e.hp*(e.count||1),0);
 function groupMobs(list){
  const groups=new Map();
  for(const e of list||[]){
   if(!groups.has(e.expedition))groups.set(e.expedition,[]);
   groups.get(e.expedition).push(e);
  }
  return Array.from(groups.values()).sort((a,b)=>groupHP(a)-groupHP(b));
 }
 function details(d){
  const {stage:m,state,record}=d;
  const data=record?.stages?.[m.id];
  const mobs=groupMobs(data?.mob);
  const environment=conditions(m,state,d);
  const lead=mobs.find(list=>list[0].expedition===d.expedition)||mobs[Math.floor(mobs.length/2)]||[];
  const rows=schedule(m,d,state.oil).map(row=>{
   const enemies=row.boss?uniqueBosses(data?.boss||[],row.ordinal):lead;
   const {team,panels}=state.teams[row.team];
   const off=row.team*6;
   const target=enemies.reduce((best,e)=>!best||best.hp<e.hp?e:best,null);
   const enemyLevel=(target?.level||(row.boss?m.bossLevel:m.mobLevel)||125)+d.bonusLevel;
   const duration=row.boss?d.bossSeconds:d.mobSeconds;
   const options={enemyLevel,armor:target?.armor||'medium',evasion:target?.eva??50,
     aa:target?.aa??150,luck:target?.luck??0,safe:environment.safe,
     ammoBuff:row.ammoBuff,mapHit:environment.mapHit,airControl:environment.airControl,
     duration,groupSlots:d.groupSlots,offset:off,pair:'off',battle:row.battle,crossMode:'event'};
   const report=Contribution.estimate(team,options);
   const phase=row.index===d.selected?d.phase:0;
   return {...row,side:row.team,team,panels,environment,options,report,phase,duration,
    bonusLevel:d.bonusLevel,copies:state.copies.slice(off,off+6),enemies,target,
    weapons:record?.weapons||{},hp:groupHP(enemies)};
  });
  const oil=rows.some(r=>r.cost==null)?null:m.entry+sum(rows,'cost');
  return {rows,oil,mobs,environment};
 }

 function uniqueBosses(bosses,battle){
  const found=new Map();
  for(const s of bosses){
   const key=s.id+'/'+s.level;
   if(s.battle===battle&&!found.has(key))found.set(key,s);
  }
  return [...found.values()];
 }

 // Group templates by their public stage/wave indices. Distribute the encounter
 // window by HP when actual spawn times or movement scripts are unavailable.
 function packets(row,d){
  const waves=new Map(),events=[];
  for(const e of row.enemies){
   const key=e.stageIndex+'/'+e.wave;
   if(!waves.has(key))waves.set(key,[]);
   waves.get(key).push(e);
  }
  let from=0,omitted=0,assumed=false;
  for(const wave of waves.values()){
   const duration=row.duration*groupHP(wave)/row.hp;
   for(const enemy of wave){
    const options={...row.environment,contact:d.contact,arcingContact:d.arcing,duration:Math.max(1,duration)};
    const src={...enemy,level:enemy.level+row.bonusLevel};
    // Per-attacker and defender overrides in Pressure are inspection-only.
    const phase=d.autoPhase?'auto':0;
    const sample=(i,phase)=>Incoming.estimate(src,row.weapons,row.team[i],row.copies[i],
      {...options,phase,panel:row.panels[i],armor:'auto'});
    const present=row.team.findIndex(Boolean);
    if(present<0)continue;
    const tests=row.team.map((s,i)=>s?sample(i,phase):null);
    const ref=tests.find(t=>t?.total!=null)||tests[present];
    omitted+=Math.max(ref.skipped.length,Number(ref.total==null));
    assumed ||= tests.some(t=>t?.target.assumedArmor);
    for(const [j,event] of ref.events.entries()){
     if(event.time>duration)continue;
     const targets=tests.map(t=>t&&t.events[j]?{damage:t.events[j].damage,hit:t.events[j].hit??t.hit,crit:t.crit}:null);
     for(let n=0;n<(enemy.count||1);n++){
      events.push({t:from+event.time,back:event.arcing||event.kind==='air',targets});
     }
    }
   }
   from+=duration;
  }
  return {events,omitted,assumed};
 }

 function trials(rows,d){
  let omitted=0,assumed=false;
  const fights=rows.map((row,i)=>{
   if(!row.hp||!row.report.count)throw Error('data');
   const exposure=d.exposure;
   const packetsIn=packets(row,d);
   omitted+=packetsIn.omitted;
   assumed ||= packetsIn.assumed;
   const outgoing=row.report.events.map(({t,ship,kind,damage,hit,crit,critScale})=>({t,ship,kind,damage,hit,crit,critScale}));
   const med=Heals.plan(row.team,row.copies,row.report.events,row.duration);
   const ships=row.team.map((s,j)=>s?{...med.ships[j],hp:row.panels[j]?.durability,carrier:[6,7].includes(htype(s))}:null);
   return {team:row.side,duration:row.duration,boss:row.boss,hp:row.hp,ships,heals:med.heals,
      outgoing,incoming:packetsIn.events,exposeStart:d.exposeStart,exposeEnd:d.exposeStart+exposure,
      raidMax:i===0&&d.incident==='raid'?d.raid/100:0};
  });
  const payload={trials:d.trials,seed:d.seed,loss:d.loss/100,effective:d.effective/100,
    torpedoLow:d.torpedoLow/100,torpedoHigh:d.torpedoHigh/100,frontWeights:[d.front,d.middle,d.rear],fights};
  const gaps=fights.filter(f=>!f.incoming.length).length;
  return {payload,omitted,assumed,gaps};
 }
 root.CampaignRun={conditions,schedule,details,packets,trials,sky};
})(window);
