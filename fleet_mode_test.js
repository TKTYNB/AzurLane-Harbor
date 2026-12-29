/* VM-only regression tests against the real planner, importer and inventory allocator.
 * The dock, stages, inventory, browser storage and file picker are all synthetic. */
'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=name=>fs.readFileSync(path.join(__dirname,'static',name+'.js'),'utf8');
const plain=value=>JSON.parse(JSON.stringify(value));
const six=fn=>Array.from({length:6},(_,i)=>fn(i));
const blank=()=>six(()=>null);
const catalog={ships:{},equips:{},spweapons:{},templates:{}};
const dock=Array.from({length:24},(_,n)=>{
 const id=n+1,group=20000+id,type=[5,7,6,1,2,3][n%6];
 catalog.ships[group]={id:group,group,type,rarity:5,slots:[[4],[],[],[],[]]};
 return {id,group,level:120,modernized:n===2,equip:[],spweapon:[]}
});
// A second copy of the first ship must not bypass group uniqueness.
dock.push({...dock[0],id:401});
const byId=new Map(dock.map(row=>[row.id,row]));
const byGroup=new Map();
for(const row of dock){
 if(!byGroup.has(row.group))byGroup.set(row.group,[]);
 byGroup.get(row.group).push(row)
}
const equipment=[801,802,803,804].map((id,i)=>{
 catalog.equips[id]={id,type:4,rarity:6-i,tech:3,cn:'Gun '+id};
 return {template_id:id,idle:1,level:10}
});
function stage(id,code,first,second){
 const limits=Array.from({length:12},()=>[]);
 limits[0]=[first];limits[6]=[second];
 return {id,stage:code,name:'Fixture '+code,limits,props:[],mobs:5,caps:[32,42,15],entry:10,
  start:'2026-05-01T00:00:00+09:00',end:'2026-06-01T00:00:00+09:00'}
}
const d1=stage(9001,'D1',5,7),d3=stage(9003,'D3',7,5);
const expired={...stage(9004,'B1',5,5),start:'2025-01-01T00:00:00+09:00',end:'2025-01-20T00:00:00+09:00'};
let region='JP';
const file={},log=[];
const ctx={
 cat:catalog,dock,byId,byGroup,structuredClone,clone:structuredClone,
 Date:class extends Date{static now(){return Date.parse('2026-05-05T00:00:00Z')}},
 eventRules:{regions:{JP:[d1,d3,expired],CN:[{...d1,limits:d3.limits}]},stats:{ships:{}}},
 Profiles:{region:()=>region,key:k=>region+'-'+k},
 localStorage:{},plans:[],pi:0,si:0,tab:'edit',page:'fleet',historyStack:[],
 Combat:{evaluator:()=>()=>({stats:{},dps:10})},HarborFuel:{fleet:()=>({base:40,cost:40})},
 Sortie:{recommend:teams=>teams.map(()=>({ids:[0,0]}))},
 plan:()=>ctx.plans[ctx.pi],slots:()=>ctx.plan().slots,
 ship:s=>byId.get(s?.id),looks:s=>byId.get(s.id)?.modernized??s.modernized,
 htype:s=>catalog.ships[s.group].type,hull:String,ic:String,btn:k=>k,esc:String,
 select:(name,choices,id)=>name+'='+id,toast:text=>log.push(text),push:(view,d)=>{ctx.modal={view,d}},
 $:name=>{assert.equal(name,'file');return file},
 fleet(){},render(){},scrollTo(){},closeAll(){ctx.modal=null}
};
ctx.window=ctx;
vm.createContext(ctx);
for(const name of ['strings','engine','event_teams','siren','fleet_mode']){
 vm.runInContext(source(name),ctx,{filename:name+'.js'})
}
// Include only the application's data adapters, without executing its boot path.
function adapter(start,end){
 const ui=source('ui'),from=ui.indexOf(start),to=ui.indexOf(end,from+1);
 assert(from>=0&&to>from,'Missing UI adapter: '+start);
 vm.runInContext(ui.slice(from,to),ctx,{filename:'ui.js'})
}
adapter('function normalizePlan(', 'function waitForUpgrade(');
adapter("$('file').onchange=", 'function pickFilter(');
const {Engine,FleetMode:fm}=ctx;
Engine.init(catalog,dock,{equipment});
const team=k=>six(i=>Engine.make(dock[6*k+i]));
const teams=n=>Array.from({length:n},(_,k)=>team(k));
const options={
 dual:{team:1,goal:'train',target:115,solo:true,expBonus:true},
 event:{team:1,goal:'oil',target:125,solo:false,expBonus:false,stage:d1.id,clear:true},
 siren:{team:2,preset:1,battle:5,cleanup:true}
};
function addBundles(){
 ctx.newPlan(ctx.normalizePlan({name:'solo',slots:team(0)}));
 for(const mode of ['dual','event','siren']){
  const original=teams(mode==='siren'?4:2);
  fm.saveBundle(mode,original,options[mode]);
  assert.notEqual(ctx.slots(),original[ctx.plan().team]);
  assert.equal(ctx.slots(),ctx.plan().teams[ctx.plan().team]);
  assert.equal(ctx.plan().mode,mode)
 }
}
function reload(){
 const saved=JSON.parse(ctx.localStorage[region+'-harborPlans']);
 ctx.plans=saved.plans.map(p=>ctx.normalizePlan(p));ctx.pi=saved.pi;
 return saved
}
async function importFile(data,accept){
 const size=ctx.plans.length;
 const f={size:100,text:async()=>'\uFEFF'+JSON.stringify(data)};
 await file.onchange({target:{files:[f],value:'picked'}});
 assert.equal(ctx.plans.length,size+Number(accept));
 if(!accept)assert.equal(log.at(-1),vm.runInContext("L('invalid')",ctx))
}
async function persistence(){
 addBundles();
 const saved=reload();
 assert.equal(saved.pi,3);
 assert.equal(saved.plans.length,4);
 assert(saved.plans[0].slots&&!saved.plans[0].teams);
 assert(saved.plans.slice(1).every(row=>!Object.hasOwn(row,'slots')));
 const modes=['single','dual','event','siren'];
 const files=[];
 for(const [k,mode] of modes.entries()){
  fm.action('mode',mode);
  const p=ctx.plan();
  assert.equal(fm.modeOf(p),mode);
  assert.equal(fm.lists(p).length,[1,2,2,4][k]);
  assert.equal(fm.offset(),(options[mode]?.team||0)*6);
  assert.equal(fm.all().length,[6,12,12,24][k]);
  if(p.teams){
   for(const [field,value] of Object.entries(options[mode]))assert.equal(p[field],value,mode+' '+field);
   assert.strictEqual(p.slots,p.teams[p.team])
  }
  const fresh=fm.blank('new');
  assert.equal(fm.modeOf(fresh),mode);
  assert.equal(fm.lists(fresh).flat().filter(Boolean).length,0);
  assert.equal(new Set(fm.lists(fresh)).size,fm.lists(fresh).length);
  const data=plain(fm.exportPlan(p));
  assert.equal(data.version,k?2:1);
  assert.equal(data.format,'harbor.fleet');
  assert.equal(data.region,'JP');
  assert.equal(Object.hasOwn(data,'slots'),!k);
  assert.equal((data.teams?.[0]||data.slots)[2].modernized,true);
  files.push(data)
 }
 for(const data of files){
  await importFile(data,true);
  assert.deepEqual(plain(fm.exportPlan(ctx.plan())),data)
 }
 const event=files[2];
 for(const flag of [true,false]){
  for(const data of [files[1],event]){
   const p=ctx.normalizePlan({...data,expBonus:flag});
   assert.equal(p.expBonus,flag);
   assert.equal(fm.exportPlan(p).expBonus,flag)
  }
 }
 const duplicate=structuredClone(event);
 duplicate.teams[1][0]={...duplicate.teams[0][0],id:401};
 assert.equal(fm.distinct(duplicate.teams),false);
 assert.equal(fm.distinct([[{id:2,group:3}],[{id:2,group:4}]]),false);
 assert.equal(fm.distinct([[{id:0,group:3}],[{id:0,group:4}]]),true);
 for(const invalid of [duplicate,{...event,version:1},{...files[0],version:2},
  {...event,version:3},{...event,format:'other'},{...event,teams:[team(0)]},
  {...event,mode:'unknown'},{...event,mode:'siren'},{...event,mode:'single'}]){
  await importFile(invalid,false)
 }
 const count=ctx.plans.length;
 fm.saveBundle('event',duplicate.teams,options.event);
 assert.equal(ctx.plans.length,count);
 const fallback=ctx.normalizePlan({...files[3],team:99,preset:-1,battle:9});
 assert.deepEqual([fallback.team,fallback.preset,fallback.battle],[0,3,1]);
 return event
}

function inventory(){
 for(const selected of [0,1,2,3]){
  const group=teams(4);
  let id=801;
  group.forEach((list,i)=>{if(i!==selected)list[0].gear[0]=id++});
  fm.saveBundle('siren',group,{...options.siren,team:selected});
  const before=plain(ctx.plan()),preview=fm.optimize('boss');
  assert.equal(preview.length,6);
  assert.deepEqual(plain(ctx.plan()),before,'Preview mutated the active plan');
  assert.deepEqual(plain(preview.flatMap(s=>s.gear).filter(Boolean)),[804]);
  assert.equal(fm.copies(preview)[0][0].status,'warehouse');
  const payload=fm.damage(preview);
  assert.equal(payload.offset,selected*6);
  assert.equal(payload.groupSlots.length,24);
  assert.notStrictEqual(payload.slots,preview);
  assert.equal(payload.groupSlots[payload.offset].gear[0],804);
  assert.equal(ctx.change(preview),true);
  assert.strictEqual(ctx.slots(),ctx.plan().teams[selected]);
  for(let k=0;k<4;k++){
   if(k!==selected)assert.deepEqual(plain(ctx.plan().teams[k]),before.teams[k])
  }
  const next=structuredClone(preview);
  next[0]=group[(selected+1)%4][0];
  assert.equal(ctx.change(next),false,'A duplicate group overwrote another fleet');
  assert.equal(ctx.historyStack.length,1);
  const restored=fm.bind(ctx.historyStack.pop());
  assert.deepEqual(plain(restored),before);
  assert.strictEqual(restored.slots,restored.teams[selected])
 }
}

function eventStages(event){
 ctx.newPlan(ctx.normalizePlan(event));
 assert.equal(fm.allowed(ctx.slots()[0],0),false);
 fm.action('team','0');
 assert.strictEqual(ctx.slots(),ctx.plan().teams[0]);
 assert.equal(fm.allowed(ctx.slots()[0],0),true);
 assert.equal(fm.allowed(ctx.slots()[1],0),false);
 assert.equal(fm.allowed(null,0),true);
 const snapshot=plain(ctx.plan());
 fm.setStage(-1);
 assert.deepEqual(plain(ctx.plan()),snapshot);
 fm.setStage(d3.id);
 assert.equal(ctx.plan().eventStart,d3.start);
 assert.equal(ctx.plan().stageName,'D3 · Fixture D3');
 assert.equal(fm.allowed(ctx.slots()[0],0),false);
 assert(fm.panel(ctx.plan()).includes('fmStage='+d3.id));
 assert.equal(reload().plans[ctx.pi].stage,d3.id);
 fm.action('team','1');
 assert.equal(fm.offset(),6);
 assert.equal(fm.allowed(ctx.slots()[0],0),true);
 assert.equal(fm.allowed(ctx.slots()[1],0),false);
 fm.setStage(expired.id);
 assert(fm.panel(ctx.plan()).includes('非开放期'));
 const verifyMismatch=()=>{
  const html=fm.panel(ctx.plan());
  assert(html.includes('fmLimit ev-issue')&&html.includes('events'));
  assert(!html.includes('fmStage='));
  assert.equal(fm.allowed(ctx.slots()[0],0),true,'Stale restrictions still applied');
  assert.equal(fm.allowed(ctx.slots()[1],0),true)
 };
 for(const invalid of [{...event,stage:999999},{...event,eventStart:'2001-01-01T00:00:00Z'}]){
  ctx.newPlan(ctx.normalizePlan(invalid));verifyMismatch()
 }
 const archived={...d1,id:8999,start:expired.start,end:expired.end};
 ctx.eventRules.archive={JP:[archived]};
 ctx.newPlan(ctx.normalizePlan({...event,stage:archived.id,eventStart:archived.start}));
 verifyMismatch();
 assert(fm.panel(ctx.plan()).includes('已归档'));
 region='CN';
 const incoming=structuredClone(event);
 incoming.teams[0][0].id=401;
 ctx.newPlan(ctx.normalizePlan(incoming));
 assert.equal(ctx.plan().teams[0][0].id,1,'A foreign instance ID leaked into this account');
 assert.equal(ctx.plan().eventRegion,'JP');
 verifyMismatch();
 reload();
 verifyMismatch();
 assert.equal(fm.exportPlan(ctx.plan()).eventRegion,'JP');
 assert.equal(fm.exportPlan(ctx.plan()).region,'CN');
 region='JP'
}

function training(event){
 const task={id:111};
 let goal={task,ship:dock[0],active:true};
 ctx.Research={expGoal:()=>goal,qualifies:(s,t,i)=>i===0&&t===task};
 for(const mode of ['dual','event']){
  const data={...event,mode,solo:true,team:0};
  for(const value of [undefined,'true',1,null])assert.equal(ctx.normalizePlan({...data,expBonus:value}).expBonus,false);
  ctx.newPlan(ctx.normalizePlan({...data,expBonus:true}));
  fm.action('recommend');
  assert.equal(ctx.modal.d.expBonus,true);
  assert(fm.marks(ctx.slots()[0],0).includes('任务经验'));
  assert(!fm.marks(ctx.slots()[1],1).includes('任务经验'));
  goal.active=false;
  assert(fm.marks(ctx.slots()[0],0).includes('符合预设'));
  fm.action('team','1');
  assert(!fm.marks(ctx.slots()[0],0).includes('符合预设'),'Support fleet is not fighting');
  const previous=goal;goal=null;
  fm.action('recommend');
  assert.equal(ctx.modal.d.expBonus,false,'A missing EXP goal must not enter the recommender');
  goal=previous;goal.active=true
 }
}

(async()=>{
 const event=await persistence();
 inventory();
 eventStages(event);
 training(event);
 console.log('Fleet modes passed: four-mode storage, versioned imports, uniqueness, reserved gear, stage and region guards.')
})().catch(error=>{console.error(error);process.exitCode=1});
