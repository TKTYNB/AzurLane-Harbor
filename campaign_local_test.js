/* Optional offline regression. Only aggregate results leave the process. */
'use strict';
const assert=require('node:assert/strict');
global.window=global;
global.cat=require('./data/catalog.json');
global.campaignData=require('./data/campaign.json');
global.combatData=require('./data/combat.json');
global.catsData=require('./data/cats.json');
global.extra=require('./account/extra.json');
global.eventRules=require('./data/event_rules.json');
global.dock=require('./account/dock.json');
global.owned=dock.ships.filter(s=>!s.npc&&!s.activity_npc);
global.byId=new Map(owned.map(s=>[s.id,s]));
global.Profiles={region:()=>dock.region};
global.tr=global.L=global.esc=String;
global.htype=s=>cat.templates[byId.get(s.id)?.template_id]?.type||cat.ships[s.group]?.type;
global.FleetPrefs={locked:()=>[],excluded:()=>false,check:()=>''};
for(const name of ['engine','combat','fuel','factions','campaign','campaign_view','event_teams','squad',
                   'cats','crossfleet','contribution','campaign_run']){
  require('./static/'+name+'.js');
}
Engine.init(cat,dock,require('./account/warehouse.json'));
HarborFuel.init(require('./data/fuel.json'),dock);
assert.equal(campaignData.region,dock.region);
let valid=0,improved=0,checked=0,slowest=0,runs=0;
const solve=Squad.optimize;
function quality(scores){
  const sum=scores.reduce((n,s)=>n+s.score,0);
  return scores.length===2 ? sum+.25*Math.min(...scores.map(s=>s.score)) : sum;
}
Squad.optimize=(m,d,options,seed,check)=>{
  const result=solve(m,d,options,seed,check);
  const a=quality(Squad.assess(m,d,seed)),b=quality(Squad.assess(m,d,result));
  assert.ok(b>=a,'Regression in combined readiness');
  if(b>a)improved++;
  checked++;
  return result;
};
for(const m of campaignData.stages){
  const d={mode:'dual',campaign:m.hard?'hard':'normal',goal:'push',stage:m.id,solo:m.fleets===1};
  const start=performance.now();
  const state=EventTeams.build(d);
  slowest=Math.max(slowest,performance.now()-start);
  if(!state.valid)continue; // Availability is specific to this dock.
  valid++;
  const groups=state.flat.filter(Boolean).map(s=>s.group);
  assert.equal(groups.length,new Set(groups).size);
  assert.ok(EventTeams.verify(d,state.flat).valid);
  const submarines=EventTeams.airSupport(d,state.flat);
  const air=CampaignRun.conditions(m,{...state,submarines},{steps:4});
  assert.equal(air.status,air.estimate);
  assert.ok([air.ours,air.theirs,air.recon,air.aa].every(Number.isFinite));
  assert.equal(air.fleets.length,state.teams.length+Number(!!submarines));
  assert.ok(!air.next||air.next.gap>0&&air.next.status!==air.status);
  for(const team of Squad.assess(m,d,state)){
    assert.ok(team.score>=0&&team.score<=100);
    for(const item of team.metrics)assert.ok(Number.isFinite(item.value));
    const groupSlots=CampaignView.withSubs(d,state.flat);
    const enemyLevel=team.index||d.solo?m.bossLevel:m.mobLevel;
    for(const [armor,duration] of [['light',30],['medium',90],['heavy',180]]){
      const options={groupSlots,offset:team.index*6,enemyLevel,armor,duration};
      const report=Contribution.estimate(state.teams[team.index].team,options);
      if(!report.count)continue;
      assert.ok(Math.abs(report.delta)<1e-6);
      assert.ok(Math.abs(report.dps*duration-report.damage)<1e-5);
      assert.ok(report.events.every((e,i)=>e.t<=(duration+1e-8)&&e.t>=(report.events[i-1]?.t||0)));
      runs++;
    }
  }
}
assert.equal(valid,checked);
console.log({stages:campaignData.stages.length,valid,improved,runs,slowestMs:Math.round(slowest)});
