/* Offline, synthetic account and AzurPilot instance. No real account or network. */
'use strict';
const assert=require('node:assert/strict');
const PRESET='Research.Research.PresetFilter';
const CUBE='Research.Research.UseCube';
const OFF='Research.Scheduler.Enable';
const old='series_8_blueprint_only',mixed='series_9_blueprint_ta152';
const copy=structuredClone;
const stamp={capture_end_local:'test',region:'JP'};
const s=(group,series,dev,fate,coin=false)=>({group,series,gap_dev:dev,gap_fate:fate,coin_enabled:coin,
  max_level:fate?35:30,stock:7,coin_price:1500,state:'built'});
const fleet=(...gear)=>[{group:99,id:0,gear},null,null,null,null,null];
const source={
  research:{...stamp,available:true,ships:[s(10,9,100,0),s(11,8,0,0),s(12,2,200,20,true)]},
  dock:{...stamp},ware:{...stamp},extra:{...stamp,player:{gold:3000},items:[{id:117,count:50}]},
  stock:{equips:{44320:{idle:0,worn:1,total:1}}},plans:[],
  cat:{ships:{10:{cn:'A<script>'},11:{cn:'B'},12:{cn:'C'}},equips:{49080:{cn:'Ta152'},44320:{cn:'305'},1234:{cn:'Gear'}},equip_base:{49081:49080}},
  recipes:{49080:{item:116,count:50,series:[9],coins:1500},44320:{item:117,count:50,series:[8],coins:1500},1234:{item:110,count:25,series:[8,9],coins:500},777:{series:[],item:98,count:25}}
};
const active={name:'test',revision:'fake-before',
  values:{[PRESET]:old,[CUBE]:'always_use',[OFF]:false},
  options:{[PRESET]:[old,mixed,'series_9_ta152_only','series_9_blueprint_only'],[CUBE]:['always_use','do_not_use'],[OFF]:[true,false]}};
let language=0,profile='first',confirm=false;
const posts=[];
Object.assign(global,source,{
  window:global,gearLabData:{blueprints:source.recipes},FleetMode:{lists:p=>p.teams||[p.slots]},
  Profiles:{key:k=>profile+k,id:()=>profile,region:()=>'JP'},session:{token:'test'},localStorage:{},
  tr:(...a)=>a[language],lang:'cn',nm:x=>x?.cn||'?',formatNum:x=>String(x??'—'),
  esc:x=>String(x).replaceAll('<','&lt;').replaceAll('>','&gt;'),btn:(a,icon,title)=>`<button data-act="${a}">${title}</button>`,
  ic:()=>'',modalStack:[],showModal:()=>{},$:id=>id==='apConfirm'?{checked:confirm}:null,
  fetch:async(url,o)=>{
    assert.equal(url,'/api/pilot');
    assert.equal(o.method,'POST');
    posts.push(JSON.parse(o.body));
    const item=copy(active);
    item.values[PRESET]=mixed;item.revision='fake-after';
    return {ok:true,json:async()=>({instances:[item]})};
  }
});
require('./static/research_plan.js');
require('./static/pilot.js');
const {analyze,propose}=ResearchPlan;
const a=analyze(source);
assert.equal(a.best.preset,mixed);
assert.deepEqual(propose(a,active).draft,{[PRESET]:mixed});
assert.equal(analyze(source,{strategy:'ships'}).best.preset,'series_9_blueprint_only');
assert.equal(analyze(source,{strategy:'gear'}).best.preset,'series_9_ta152_only');
assert.equal(analyze(source,{strategy:'custom',custom:{dev:0,fate:0,gear:0}}).best,undefined);
assert.equal(analyze(source,{strategy:'custom',custom:{gear:0,coin:100}}).best.series,2);
assert.equal(analyze(source,{series:2,includeFate:false}).best.coin,200);
assert.equal(analyze(source,{series:2}).best.coin,220);
assert.equal(analyze(source,{group:12,series:2}).best.fate,20);
assert.equal(analyze(source,{group:9999}).error,'target');
assert.equal(analyze(source,{series:1}).error,'target');
assert.equal(analyze({...source,extra:{...source.extra,region:'CN'}}).error,'gear');
assert.equal(analyze({...source,ware:{}}).error,'gear');
assert.equal(analyze({...source,dock:{}}).error,'sync');
assert.equal(analyze({...source,recipes:undefined}).error,'gear');
assert.equal(analyze({...source,recipes:undefined},{firstUR:false,usePlans:false}).best.series,9);
const near=copy(source);
near.research.ships.push(s(13,8,1,80));
assert.equal(analyze(near,{strategy:'finish'}).best.series,8);
assert.equal(analyze(near,{strategy:'finish'}).best.preset,old);
const data=copy(source);
data.plans=[{name:'A',teams:[fleet(49080,49080,1234),fleet(49081,777)]},{name:'B',slots:fleet(49080,49080)}];
data.stock.equips[49080]={total:1,worn:1,idle:0};
data.extra.items.push({id:116,count:71});
const b=analyze(data),row=b.gear.find(x=>x.id===49080);
assert.equal(row.plan.name,'A');
assert.equal(row.target,3);
assert.equal(row.missing,2);
assert.equal(row.need,29);
assert.equal(row.ready,1);
assert.equal(b.gear.some(x=>x.id===777),false);
assert.equal(analyze(data,{manual:{49080:4}}).gear.find(x=>x.id===49080).need,79);
assert.equal(analyze(data,{manual:{49080:1}}).gear.find(x=>x.id===49080).need,29);
assert.equal(analyze(data,{usePlans:false,manual:{49080:2}}).gear.find(x=>x.id===49080).need,0);
assert.equal(analyze(data,{firstUR:false,usePlans:false,manual:{1234:1},strategy:'gear'}).best.kind,'general');
assert.equal(propose(a,{...active,values:{[PRESET]:'custom'}}).reason,'custom');
assert.equal(propose(a,{...active,options:{}}).reason,'unsupported');
assert.equal(propose(a,{...active,values:{[PRESET]:mixed}}).reason,'match');
assert.equal(propose(a).reason,'offline');
const liveRecipes=require('./data/gear_lab.json').blueprints;
for(const [series,id,key] of [[2,14500,'457'],[3,23120,'234'],[4,39340,'tenrai'],[5,22280,'152'],
    [6,43160,'203'],[7,85600,'la9'],[8,44320,'305'],[9,49080,'ta152']]){
  const fixture={...source,research:{...source.research,ships:[s(10,series,0,0)]},
    stock:{equips:{}},extra:{...stamp,items:[]},recipes:liveRecipes};
  const ranked=analyze(fixture,{series});
  assert.equal(ranked.best.preset,'series_'+series+'_'+key+'_only');
  assert.equal(ranked.best.gear[0].id,id);
  assert.equal(ranked.best.prints,liveRecipes[id].count);
}
const customConfig={...active,values:{...active.values,[PRESET]:'custom'}};
assert.doesNotMatch(ResearchPlan.panel(customConfig,true),/ap:smart/);
assert.equal(ResearchPlan.proposal(customConfig).draft,undefined);
const many=analyze(source,{strategy:'gear',manual:{1234:20}});
assert.equal(many.best.kind,'general');
assert.equal(propose(many,active).reason,'general');
localStorage.firstharborResearchPlan=JSON.stringify({strategy:'ships'});
assert.equal(ResearchPlan.proposal(active).draft[PRESET],'series_9_blueprint_only');
profile='second';
assert.equal(ResearchPlan.proposal(active).draft[PRESET],mixed);
for(language=0;language<3;language++){
  const html=ResearchPlan.panel(active,true);
  assert.match(html,/ap:smart/);
  assert.match(html,/&lt;script&gt;/);
  assert.doesNotMatch(html,/<script>|undefined|NaN/);
  assert.match(ResearchPlan.summary(),/pilot:research/);
}
language=0;
async function testConfirmation(){
  const d=Pilot.start('research');
  d.instances=[copy(active)];
  d.draft={[OFF]:true};
  Pilot.act(d,'smart');
  assert.deepEqual(d.draft,{[OFF]:true});
  assert.equal(d.review,false);
  d.draft={};
  Pilot.act(d,'smart');
  assert.equal(d.review,true);
  assert.deepEqual(d.draft,{[PRESET]:mixed});
  assert.match(Pilot.render(d).body,/apConfirm/);
  assert.match(Pilot.render(d).foot,/apWrite.*disabled/);
  await Pilot.act(d,'write');
  assert.equal(posts.length,0);
  Pilot.act(d,'edit');
  assert.equal(d.review,false);
  assert.deepEqual(d.draft,{});
  Pilot.act(d,'smart');
  confirm=true;
  await Pilot.act(d,'write');
  assert.deepEqual(posts,[{name:'test',revision:'fake-before',changes:[{path:PRESET,expected:old,value:mixed}]}]);
  assert.deepEqual(d.undo,{[PRESET]:old});
  assert.equal(d.review,false);
  Pilot.act(d,'undo');
  confirm=false;
  await Pilot.act(d,'write');
  assert.equal(posts.length,1);
  assert.equal(d.review,true);
  assert.deepEqual(d.draft,{[PRESET]:old});
  console.log('Research planner: 5 strategies, inventory, multi-fleet demand, profiles, 3 languages, preset guard and confirmation passed.');
}
testConfirmation().catch(error=>{console.error(error);process.exitCode=1});
