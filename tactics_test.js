/* Synthetic plans and public tables only. Run node tactics_test.js. */
'use strict';
const assert=require('node:assert/strict');
global.window=global;
global.cat=require('./data/catalog.json');
global.combatData=require('./data/combat.json');
global.eventRules=require('./data/event_rules.json');
let language=0;
global.tr=(a,b,c)=>[a,b,c][language];
global.L=global.esc=String;
global.btn=global.img=global.toast=global.scrollTo=()=> '';
global.def=s=>cat.ships[s.group];
global.nm=s=>s.cn||s.jp||'';
global.shipName=s=>def(s).cn;
global.item=(s,j)=>j===5?cat.spweapons[s.sp]:cat.equips[s.gear[j]];
global.htype=s=>cat.templates[byId.get(s.id).template_id].type;
global.pi=0;
global.changePlan=i=>{pi=i};
for(const name of ['engine','combat','fuel','crossfleet','tactics'])require('./static/'+name+'.js');
const rows=[];
for(const [key,h] of Object.entries(combatData.ships)){
  if(!key.endsWith('4')||!cat.ships[h.group]||!cat.templates[key]||rows.some(s=>s.group===h.group))continue;
  rows.push({id:rows.length+1,group:h.group,template_id:+key,level:125,max_level:125,
    affinity_display:100,breakout:3,strength:combatData.blueprints[h.group]?[{id:30}]:[],
    equip:[],skills:h.group===10517?[{id:14520,level:10}]:[]});
}
global.byId=new Map(rows.map(s=>[s.id,s]));
const equipment=Object.values(cat.equips).filter(e=>combatData.equipment[e.id]?.[0])
  .map(e=>({template_id:e.id,level:0,idle:4}));
global.stock={equips:Object.fromEntries(equipment.map(e=>[e.template_id,{total:4,levels:{0:4}}]))};
Engine.init(cat,rows,{equipment});
HarborFuel.init(require('./data/fuel.json'),rows);
const T=Tactics;
const primary=Engine.recommend('boss',false,{skip:[10517]});
const alternative=Engine.recommend('mob',false,{skip:[10517]});
const support=Array(6).fill(null);
support[0]=Engine.make(rows.find(s=>s.group===10517));
assert(support[0]);
global.plans=[{name:'A',slots:primary},{name:'B',slots:alternative},{name:'C',slots:support}];
const original=structuredClone(plans);
const timing=T.start();
assert(T.inWindow(20,timing));
assert(!T.inWindow(25,timing));
assert(!T.inWindow(0,timing));
assert(T.inWindow(60,timing));
assert.deepEqual(T.launches({damage:3,charges:1,first:18,cycle:20,launches:4}),[0,18,38,58]);
assert.deepEqual(T.launches({damage:null,charges:1,first:18,cycle:20,launches:4}),[]);
const base=T.evaluate(primary,{...timing,amp:0});
const boosted=T.evaluate(primary,{...timing,first:0,length:20});
assert(boosted.dps>base.dps);
assert.equal(boosted.aligned,boosted.timeline.length);
const current=T.optimize(timing);
assert(current.after?.dps>=current.before.dps);
assert(current.after.extra+1e-6>=current.before.extra);
assert.deepEqual(primary.map(s=>s?.id),current.after.list.map(s=>s?.id));
assert(!Engine.allocate(current.after.list).flat().some(c=>c.status==='missing'));
const boss={...timing,mode:'boss',kind:'air',resist:100,gun:0};
const mitigated=T.evaluate(primary,boss);
assert.equal(mitigated.parts.air,0);
assert.equal(mitigated.parts.gun,0);
assert.equal(T.evaluate(primary,{...boss,kind:'all'}).dps,0);
assert(Math.abs(T.evaluate(primary,{...timing,mode:'boss',resist:50}).dps-base.dps/2)<1e-6);
const blank={name:'blank',slots:Array(6).fill(null)};
plans.push(blank);
assert(T.optimize({...timing,left:3}).error);
assert(T.comparePlan(3,{...timing,mode:'compare'}).error);
plans.pop();
const held=rows.find(s=>s.group===10517);
const skip=primary[0].group;
global.FleetPrefs={locked:()=>[held],excluded:g=>g===skip,
  check:list=>list.some(s=>s?.id===held.id)&&!list.some(s=>s?.group===skip)?'':'rules'};
const picked=T.optimize(boss);
assert(picked.after?.list.some(s=>s?.id===held.id));
assert(!picked.after?.list.some(s=>s?.group===skip));
assert(!Engine.allocate(picked.after.list).flat().some(c=>c.status==='missing'));
delete global.FleetPrefs;
const compare={...timing,mode:'compare',support:2};
const result=T.comparePlan(0,compare);
assert(result.total>=result.base);
assert(result.hp>0);
assert(result.oil>0);
assert(result.active>0);
assert(T.comparePlan(0,{...compare,support:0}).error);
const prepared={...timing,result:current};
for(language=0;language<3;language++){
  for(const state of [prepared,{...boss,result:picked},compare]){
    const ui=T.render(state);
    assert(ui.body.length>400);
    assert(!ui.body.includes('undefined'));
    assert(!ui.body.includes('NaN'));
  }
}
language=0;
assert.deepEqual(plans,original);
T.act(prepared,'save');
assert.equal(pi,3);
assert.equal(plans.length,4);
assert.deepEqual(plans[3].slots,current.after.list);
assert.deepEqual(plans.slice(0,3),original);

// Exercise the real bundle API only after confirming the legacy single-plan path.
require('./static/siren.js');
require('./static/fleet_mode.js');
global.dialog={scrollTop:0};
global.showModal=()=>{};
const pair=i=>[primary[i],null,null,primary[i+3],null,null];
const event=FleetMode.bind({name:'Event',mode:'event',team:1,teams:[pair(0),pair(1)]});
const world=FleetMode.bind({name:'World',mode:'siren',preset:3,team:2,teams:[pair(0),pair(1),pair(2),support]});
global.plans=[event,world,{name:'Single',slots:primary}];
global.pi=0;
const snapshot=structuredClone(plans);
const multi={...T.start(),mode:'compare'};
assert.equal(multi.left,'0/1');
assert.equal(multi.right,'0/0');
assert.equal(T.comparePlan(multi.left,multi).list,event.teams[1]);
assert.equal(T.comparePlan(0,multi).list,event.teams[1]);
assert.equal(T.comparePlan(multi.right,multi).list,event.teams[0]);
T.act(multi,'support','1/3');
assert(T.comparePlan(multi.left,multi).active>0);
for(language=0;language<3;language++){
  const html=T.render(multi).body;
  assert(html.includes('Event · '+FleetMode.role(event,1)));
  assert(html.includes('World · '+FleetMode.role(world,3)));
  assert(html.includes('value="1/3" selected'));
  assert(html.includes('class="tc-table"'));
  assert(!html.includes('undefined'));
}
language=0;
T.act(multi,'left','1/2');
assert.equal(T.comparePlan(multi.left,multi).list,world.teams[2]);
T.act(multi,'support','1/2');
assert(T.comparePlan(multi.left,multi).error);
T.act(multi,'support','-1');
T.act(multi,'right','2');
assert.equal(multi.right,2);
assert.equal(T.comparePlan(multi.right,multi).list,primary);
assert.equal(T.optimize({...multi,mode:'timing'}).before.list,world.teams[2]);
assert.deepEqual(plans,snapshot);
console.log('Tactics OK: timing, boss, support, 3 languages, save and multi-team selectors');
