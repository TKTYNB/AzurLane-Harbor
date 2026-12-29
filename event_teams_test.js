/* Only synthetic ships and stock. Run with node event_teams_test.js. */
'use strict';
const assert=require('node:assert/strict');
global.window=global;
global.cat=require('./data/catalog.json');
global.combatData=require('./data/combat.json');
global.eventRules=require('./data/event_rules.json');
global.session={region:'JP'};
global.tr=(a,b,c)=>[a,b,c][language];
let language=0;
global.L=global.esc=global.hull=String;
global.img=global.btn=global.iconItem=global.ic=global.link=()=>'';
global.def=s=>cat.ships[s.group];
global.nm=s=>s.cn||s.jp||'';
global.shipName=s=>def(s).cn;
global.item=(s,j)=>j===5?cat.spweapons[s.sp]:cat.equips[s.gear[j]];
global.slots=()=>Array(6).fill(null);
global.htype=s=>cat.templates[byId.get(s.id).template_id].type;
global.showModal=global.toast=()=>{};
global.dialog={scrollTop:0,querySelector:()=>null};
global.qty=()=>({total:1});
global.research={active:1,ships:[{group:1}]};
global.Research={expTasks:()=>[{status:'in_progress',cn:'训练'}],qualifies:(s,t,i)=>i<3};
require('./static/engine.js');
require('./static/combat.js');
require('./static/fuel.js');
require('./static/event_teams.js');
const rows=[];
for(const [key,h] of Object.entries(combatData.ships)){
  if(!key.endsWith('4')||!cat.ships[h.group]||!cat.templates[key]||rows.some(s=>s.group===h.group))continue;
  rows.push({id:rows.length+1,group:h.group,template_id:+key,level:combatData.blueprints[h.group]?110:125,
    max_level:125,affinity_display:100,breakout:3,strength:combatData.blueprints[h.group]?[{id:30}]:[],
    equip:[],skills:[]});
}
global.byId=new Map(rows.map(s=>[s.id,s]));
const equipment=Object.values(cat.equips).filter(e=>combatData.equipment[e.id]?.[0])
  .map(e=>({template_id:e.id,level:0,idle:2}));
Engine.init(cat,rows,{equipment});
HarborFuel.init(require('./data/fuel.json'),rows);
const E=EventTeams;
const d3=eventRules.regions.JP.find(s=>s.id===2080026);
assert(d3);
assert.deepEqual(d3.caps,[35,47,16]);
assert.deepEqual(d3.limits[10],[1,20]);
assert.equal(E.compare(['level',1,100],[{level:100}]).gap,1);
assert.equal(E.compare(['level',1,100],[{level:100},{level:101}]).value,101);
assert.equal(E.compare(['dodge',1,800],[{dodge:800}]).gap,1);
assert.equal(E.compare(['dodge',1,800],[{}]).gap,null);
assert.equal(E.compare(['dodge',2,800],[{dodge:800}]).gap,0);
const lock=rows.find(s=>htype(s)===2);
const disallow=rows.find(s=>htype(s)===5);
global.FleetPrefs={goal:()=> 'auto',excluded:g=>g===disallow.group,locked:()=>[lock],
  check:flat=>flat.some(s=>s?.id===lock.id)?'':'lock missing'};
global.CrossFleet={summary:()=>'',score:(s,i)=>s.group===lock.group?4:0};
global.Sortie={reminder:lists=>{assert.equal(lists.length,2);return 'reminder'}};
for(const goal of ['power','auto','oil','train']){
  for(const solo of [false,true]){
    const d={...E.start(),goal,solo,stage:d3.id};
    d.current=E.build(d);
    const state=d.current;
    assert(state.valid,JSON.stringify([goal,solo,state.props,state.errors]));
    const picked=state.flat.filter(Boolean);
    assert.equal(new Set(picked.map(s=>s.id)).size,picked.length);
    assert(!picked.some(s=>s.group===disallow.group));
    assert(picked.some(s=>s.id===lock.id));
    const raw=[0,1].map(k=>HarborFuel.fleet(state.teams[k].team).cost);
    assert.equal(state.oil.total,10+6*Math.min(raw[0],35)+Math.min(raw[+!solo],47));
    assert.equal(E.oil(d3,state.flat,solo,false).total,10+6*raw[0]+raw[+!solo]);
    if(goal==='train')assert(state.flat.slice(0,6).some(s=>s&&combatData.blueprints[s.group]));
    for(language=0;language<3;language++){
      const view=E.render(d);
      assert(view.body.includes('reminder'));
      assert(!view.body.includes('undefined'));
      assert.equal(d.sortieLists.length,2);
    }
    language=0;
    const conflict=structuredClone(state.flat);
    conflict[6]=conflict[0];
    assert(!E.verify(d,conflict).valid);
    if(goal==='auto'){
      const i=state.flat.findIndex(s=>s?.gear[0]&&s.id!==lock.id);
      assert(i>=0);
      E.act(d,'gear',i*6);
      E.act(d,'equip',0);
      assert.equal(d.current.flat[i].gear[0],0);
      E.act(d,'ship',i);
      E.act(d,'swap',0);
      assert.equal(d.current.flat[i],null);
      assert(d.current.props.some((p,j)=>p.value!==state.props[j].value));
    }
  }
}
// Daily dual and event fleets can mix task EXP into any goal, never farming on a support fleet.
const nonMatching=E.build({...E.start(),goal:'auto',solo:true});
const used=new Set(nonMatching.flat.slice(0,6).map(s=>s?.id));
const targets=new Set(rows.filter(s=>htype(s)===5&&!used.has(s.id)&&s.group!==disallow.group&&s.level===125).map(s=>s.id));
const expGoal={ship:{group:lock.group},task:{cn:'Sample EXP'},active:true};
Research.expGoal=()=>expGoal;
Research.qualifies=(s,t,i)=>t===expGoal.task&&targets.has(s.id)&&i<3;
for(const mode of ['dual','event']){
  const d={...E.start(),mode,solo:true};
  assert.equal(d.expBonus,false);
  E.act(d,'expBonus',1);
  d.current=E.build(d);
  assert(d.current.valid);
  assert(d.current.flat.slice(0,3).some(s=>targets.has(s?.id)));
  assert(E.render(d).body.includes('任务经验'));
  assert(!E.expSummary(d,d.current.flat).includes('跨队支援'));
  expGoal.active=false;
  assert(E.render(d).body.includes('预规划'));
  expGoal.active=true;
  E.act(d,'expBonus',0);
  assert(!d.expBonus);
}
Research.expGoal=()=>null;
const empty=E.start();
E.act(empty,'expBonus',1);
assert.equal(empty.expBonus,false);
session.region='EN';
assert(!E.start().stage);
assert(E.render(E.start()).body);
console.log('Event teams OK',rows.length,'synthetic ships, both modes, four goals, three languages');
