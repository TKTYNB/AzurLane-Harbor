/* Synthetic development dock and in-memory profile storage. */
'use strict';
const assert=require('node:assert/strict');
const stamp={capture_end_local:'sample',region:'JP'};
const phase=(id,status,side='main',nation=1)=>({
  id,status,cn:'任务'+id,desc:{cn:'条件'+id},pairs:[[nation,side==='main'?5:1]],
  target:100,progress:status==='locked'?null:10,side
});
const ships=[
  {group:11,series:9,state:'active',tasks:[phase(1,'in_progress'),phase(2,'locked','vanguard',2)]},
  {group:12,series:8,state:'unstarted',tasks:[phase(3,'locked'),phase(4,'locked','vanguard',3)]},
  {group:13,series:8,state:'built',tasks:[phase(5,'unknown')]},
  {group:14,series:7,state:'paused',tasks:[phase(6,'in_progress')]}
].map(s=>({...s,rarity:'PR',gap_dev:60,gap_fate:0,stock:0,level:0,max_level:30}));
const main={contains:()=>true,querySelector:()=>null};
const events={},nodes={};
const $=id=>nodes[id]??={querySelector:()=>null,scrollIntoView:()=>{}};
let profile='sampleA',language=0;
const cat={ships:Object.fromEntries(ships.map(s=>[s.group,{cn:'ship'+s.group}])),equips:{}};
Object.assign(global,{
  research:{...stamp,active:11,available:true,ships},dock:{...stamp},extra:{...stamp,items:[]},
  ware:{...stamp},stock:{equips:{}},gearLabData:{blueprints:{}},plans:[],cat,
  window:global,document:{addEventListener:(type,fn)=>events[type]=fn},main,$,
  localStorage:{},Profiles:{key:k=>profile+k},lang:'cn',tr:(...a)=>a[language],L:x=>x,
  esc:x=>String(x),nm:s=>s.cn,nation:x=>x,hull:x=>x,def:s=>cat.ships[s.group]||s,htype:s=>s.type,
  six:fn=>Array.from({length:6},(_,i)=>fn(i)),Engine:{recommend:()=>[],pool:()=>[],optimize:x=>x},
  btn:()=>'',ic:()=>'',img:()=>'',formatNum:x=>String(x),toast:()=>{},scrollTo:()=>{}
});
require('./static/research.js');
require('./static/research_plan.js');
const g=()=>Research.expGoal();
const click=action=>events.click({target:{closest:()=>({dataset:{r:action}})}});
const pick=(exp,value)=>$('rs-exp').onchange({target:{value:String(value),dataset:{exp}}});
const key=()=>Profiles.key('harborResearchExpGoal');
const original=JSON.stringify(research);
assert.deepEqual(g(),{ship:ships[0],task:ships[0].tasks[0],active:true});
for(language=0;language<3;language++){
  Research.render();
  assert.match(main.innerHTML,/data-exp="ship"/);
  assert.match(main.innerHTML,/data-exp="task"/);
  assert.match(main.innerHTML,/data-r="exp-pin:11:1"/);
}
language=0;
pick('ship',12);
assert.equal(g().task.id,3);
assert.equal(g().active,false);
assert.match($('rs-exp').innerHTML,/预规划/);
pick('task',4);
assert.equal(g().task.id,4);
assert.equal(Research.qualifies({type:1,nation:3},g().task,3),true);
assert.equal(Research.qualifies({type:1,nation:3},g().task,0),false);
assert.equal(Research.qualifies({type:1,nation:2},g().task,3),false);
click('exp-view');
assert.match(main.innerHTML,/data-r="exp-pin:12:4"/);
assert.equal(g().task.id,4);
profile='sampleB';
assert.equal(g().task.id,1);
profile='sampleA';
assert.equal(g().task.id,4);
click('exp-pin:14');
assert.equal(g().task.id,6);
assert.equal(g().active,false);
pick('ship',13);
assert.equal(g(),null);
assert.match($('rs-exp').innerHTML,/已完成/);
pick('ship',0);
assert.equal(g().active,true);
localStorage[Profiles.key('harborResearchPlan')]=JSON.stringify({group:12,series:8});
assert.match(ResearchPlan.panel(),/data-r="exp-pin:12"/);
assert.doesNotMatch(ResearchPlan.panel(undefined,true),/exp-pin:12/);
assert.equal(g().task.id,1);
click('exp-pin:12');
assert.equal(g().task.id,3);
pick('ship',0);
click('ship:11');
click('stage:2');
assert.equal(g().task.id,1);
click('exp-pin:11:2');
assert.equal(g().task.id,2);
assert.equal(g().active,false);
assert.equal(JSON.stringify(research),original);
pick('task',1);
ships[0].tasks[0].status='ready';
assert.equal(g(),null);
ships[0].tasks[0].status='claimed';
assert.equal(g(),null);
pick('task',0);
assert.equal(g().task.id,2);
assert.equal(g().active,false);
ships[0].tasks[1].status='in_progress';
assert.equal(g().active,true);
ships[0].tasks[1].progress=100;
assert.equal(g(),null);
ships[0].tasks[1].progress=44;
dock.capture_end_local='stale';
assert.equal(g(),null);
Object.assign(dock,stamp);
localStorage[key()]=JSON.stringify({group:12,taskId:123});
assert.equal(g(),null);
localStorage[key()]=JSON.stringify({group:99,taskId:0});
assert.equal(g(),null);
localStorage[key()]='bad data';
assert.equal(g().task.id,2);
research.available=false;
assert.equal(g(),null);
console.log('EXP goal passed: active, planned, fixed phase, completed, stale snapshots, lab independence, profiles and 3 locales.');
