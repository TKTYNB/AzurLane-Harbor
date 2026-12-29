/* Run from Harbor with node data/test_farming.cjs. Static data and synthetic fleets only. */
'use strict';
const assert=require('node:assert/strict');
const fuel=require('../static/fuel.js');
const fuelData=require('./fuel.json');
const listeners={};
global.document={addEventListener(k,v){listeners[k]=v}};
const farm=require('../static/farming.js');
const {estimate,recommend,stages}=farm;
const map=stages.find(m=>m.id===1204);
assert.equal(stages.length,new Set(stages.map(m=>m.id)).size);
assert.equal(stages.length,31);
for (const m of stages) {
  assert(m.low<=m.mid&&m.mid<=m.high&&m.high<m.bossXP);
  assert(m.level<m.bossLevel);
  const row=fuelData.stages.find(q=>q.id===m.id);
  if (!row) {assert(m.id<900 && m.mob===null && m.boss===null);continue}
  assert.deepEqual([m.mobs+1,m.mob,m.boss,m.entry,m.stage],[row.battles,row.mob,row.boss,row.entry,row.stage]);
}
for (const [level,id] of [[1,101],[20,104],[33,304],[69,604],[89,901],[104,1101],[114,1204],[125,1204]]) {
  assert.equal(recommend(level).id,id);
}
assert.equal(recommend(null),null);
const task={id:10,progress:50000,target:1000000,status:'in_progress'};
const args={map,task,active:true,valid:true,eligible:[0,1],base:60};
const run=(opts={})=>estimate({...args,...opts});
const a=run();
// Single Lv.113 medium mob: floor(845*1.8)+floor(845*1.2)=2535.
// Boss: floor(1123*1.8)+floor(1123*1.2)=3368.
assert.deepEqual([a.gain,a.oil,a.runs,a.total,a.remaining],[18578,317,52,16484,950000]);
assert(a.lowGain<a.gain&&a.highGain>a.gain);
const b=run({mode:'mobs'});
assert.deepEqual([b.gain,b.oil,b.runs,b.total],[15210,262,63,16506]);
assert.equal(run({eligible:[3]}).gain,7431);
assert.equal(run({clearing:false}).oil,430);
assert.equal(run({mode:'mobs',clearing:false}).oil,370);
assert.equal(run({base:16}).oil,122);
assert.equal(run({map:recommend(33)}).oil,250);
assert.equal(run({base:null}).total,null);
assert.equal(run({task:null}).reason,'noTask');
assert.equal(run({task:{...task,progress:null}}).reason,'unknown');
assert.equal(run({eligible:[],measured:100}).reason,'none');
assert.equal(run({active:false}).reason,'inactive');
assert.equal(run({valid:false}).runs,null);
assert.equal(run({task:{...task,status:'claimed',progress:null}}).runs,0);
assert.equal(run({task:{...task,progress:1000000}}).total,0);
assert.equal(run({measured:25000}).runs,38);
assert.equal(run({measured:'1000001'}).runs,1);
assert.equal(run({measured:''}).gain,a.gain);
for (const v of ['0','-50','abc','2%','2.5','9e4','99,999']) {
  assert.equal(run({measured:v}).reason,'badValue');
}
global.fuelData=fuelData;
global.esc=s=>String(s).replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;');
let lang=0;
global.tr=(...labels)=>labels[lang];
global.Research={qualifies:(ship,t,i)=>i===0||i===1};
const roster=[
  {id:1001,group:10704,template_id:107044,level:125},
  {id:1002,group:20603,template_id:206134,level:125},
  {id:1003,group:10103,template_id:101034,level:120}
];
global.byId=new Map(roster.map(s=>[s.id,s]));
fuel.init(fuelData,roster);
const slots=[roster[0],roster[1],null,roster[2],null,null].map(s=>s&&({id:s.id,group:s.group}));
const s={valid:true,list:slots,t:task,m:{v:{state:'active',group:19903}}};
const d={current:s,batch:0};
global.modalStack=[d];
for (lang=0;lang<3;lang++) {
  const html=farm.render(d,s);
  assert.match(html,/12-4/);
  assert(html.includes('18,578'));
  assert(html.includes('199'));
  assert(!/undefined|NaN|Infinity/.test(html));
}
lang=0;
const zone={innerHTML:'',querySelector(){return {focus(){}}}};
function trigger(key,value,checked) {
  listeners[key==='measured'?'input':'change']({
    type:key==='measured'?'input':'change',
    target:{dataset:{farm:key},value,checked,closest:()=>zone,setAttribute(){}}
  });
  return farm.render(d,s);
}
assert(trigger('measured','25000').includes('25,000'));
assert(trigger('mode','mobs').includes('15,210'));
assert.equal(d.farming.measured,'');
trigger('measured','4200');
assert(trigger('stage','901').includes('9-1'));
assert.equal(d.farming.measured,'');
trigger('clearing','',false);
assert.equal(d.farming.clearing,false);
trigger('measured','5100');
s.list=[slots[1],slots[0],null,slots[3],null,null];
farm.render(d,s);
assert.equal(d.farming.measured,'');
trigger('measured','4100');
s.t={...task,id:22};
farm.render(d,s);
assert.equal(d.farming.measured,'');
assert(!trigger('measured','"><script>').includes('<script>'));
assert(farm.render(d,{...s,t:null}).includes('仅带练'));
assert.equal(farm.render(d,{list:[]}), '');
console.log('Farming checks passed: 31 maps, oil, XP, 3 languages and calibration resets.');
