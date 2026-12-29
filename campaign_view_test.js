/* Public campaign data and a synthetic dock. No app, network or account files. */
'use strict';
const assert=require('node:assert/strict');
global.window=global;
global.cat=require('./data/catalog.json');
global.campaignData=require('./data/campaign.json');
const tables=campaignData;
const map=(stage,hard=false)=>tables.stages.find(m=>m.stage===stage&&m.hard===hard);
const foreign=tables.region==='JP'?'CN':'JP';
global.Profiles={region:()=>tables.region};
global.tr=(cn,en)=>en;
global.esc=global.L=String;
global.ic=global.btn=global.img=()=> '';
global.looks=()=>false;
global.def=s=>cat.ships[s.group];
global.htype=s=>def(s).type;
global.shipName=s=>def(s).en;
const banned=new Set([10803]);
global.FleetPrefs={excluded:g=>banned.has(g),check:()=>''};
const vessel=(id,group,level,extras={})=>({
 id,group,template_id:group*10+4,level,energy:120,breakout:3,skills:[],equip:[],...extras
});
global.owned=[
 vessel(1,10801,125,{equip:[{id:0},{id:0},{id:0},{id:680,enhancement:0}]}),vessel(2,10801,124),vessel(3,31701,123),vessel(4,960001,122),
 vessel(5,10802,121),vessel(6,10803,125),vessel(7,10804,125,{npc:true}),
 vessel(8,10805,125,{activity_npc:1}),vessel(9,10806,125,{energy:20}),
 vessel(11,10517,125),vessel(12,10117,125),vessel(13,30708,125),vessel(14,10126,125)
];
global.byId=new Map(owned.map(s=>[s.id,s]));
global.byGroup=new Map(owned.map(s=>[s.group,owned.filter(r=>r.group===s.group)]));
global.eventRules={};
global.extra={player:{level:125}};
global.Combat={evaluator:()=>()=>({stats:{},dps:1})};
// Different ship costs make the order and type of each battle observable.
global.HarborFuel={fleet:(slots,cap)=>{
 const base=({11:53,13:81})[slots[0]?.id]??null;
 const cost=base!=null&&cap>0?Math.min(base,cap):base;
 return {cost,base,cap};
}};
for(const name of ['engine','campaign_view','event_teams','fleet_mode'])require('./static/'+name+'.js');
Engine.init(cat,owned,{});
const V=CampaignView;
const ids=d=>V.picks(d).map(s=>s.id);
const ident=id=>({id,group:byId.get(id).group});
const fleet=(a,b)=>[a,null,null,b,null,null].map(id=>Engine.make(byId.get(id)));
const teams=[fleet(11,12),fleet(13,14)],flat=teams.flat(),empty=Array(6).fill(null);
const snapshot=structuredClone({owned,teams});
const d={mode:'dual',team:1,clear:true,current:{},editor:{},showSubs:true};
V.choose(d,'campaign','normal');
assert(V.enabled(d));
assert.equal(V.stage(d),map('13-4'));
assert.equal(d.goal,'push');
assert.equal(d.mapRegion,tables.region);
assert.equal(d.team,0);
assert(!d.clear&&!d.showSubs&&!d.editor&&!d.current);
assert.deepEqual(ids(d),[1,3,4]);
// The only copy of this auxiliary belongs to the recommended sub.
const need=structuredClone(flat);
need[3].gear[3]=680;
assert.equal(Engine.allocateMany(need)[3][3].status,'borrow');
assert.equal(EventTeams.verify(d,need).copies[3][3].status,'missing');
assert(!V.optimize(d,flat,['mob','boss'],[]).some(s=>s?.gear.includes(680)));
assert.equal(EventTeams.verify({...d,subs:[]},need).copies[3][3].status,'borrow');
assert.equal(V.stage({...d,mode:'event'}),undefined);
assert.equal(V.stage({...d,mapRegion:foreign}),undefined);
assert.equal(V.stage({...d,campaign:'hard'}),undefined);
V.choose(d,'chapter','14');
assert.equal(V.stage(d),map('14-1'));
V.choose(d,'stage',String(map('14-3').id));
assert.equal(V.stage(d),map('14-3'));
V.choose(d,'campaign','hard');
assert.equal(V.stage(d),map('14-3',true));
assert(!V.stage(d).submarines);
assert.deepEqual(ids(d),[]);
V.swap(d,0,5);
assert.deepEqual(d.subs,[]);
assert.deepEqual(V.metadata({...d,subs:[ident(1)]}).subs,[]);
assert.equal(V.subTab(d,V.stage(d)),'');
const menu={};
V.fields(d,(key,title,entries)=>{menu[key]=entries;return ''});
assert.deepEqual(menu.stage.map(([id])=>id),tables.stages.filter(m=>m.hard&&m.chapter===14).map(m=>m.id));
assert(!menu.chapter.some(([n])=>n===16));
V.choose(d,'campaign','normal');
assert.equal(V.stage(d),map('14-3'));
V.swap(d,0,4);
assert.deepEqual(ids(d),[4,3,1]);
V.swap(d,2,2);
assert.deepEqual(ids(d),[4,3,2]);
V.swap(d,1,5);
assert.deepEqual(ids(d),[4,5,2]);
for(const bad of [6,7,8,11,999])V.swap(d,0,bad);
for(const pos of [-1,1.5,3])V.swap(d,pos,1);
assert.deepEqual(ids(d),[4,5,2]);
assert.deepEqual(ids({...d,subs:[ident(1),ident(2),ident(3)]}),[1,3]);
assert.deepEqual(ids({...d,subs:[ident(6),ident(11),null]}),[]);
assert.deepEqual(ids({...d,subs:[{id:11,group:10801}]}),[1]);
assert.deepEqual(ids({...d,subs:undefined}),[1,3,4]);
assert.deepEqual(ids({...d,subs:[]}),[]);
assert.deepEqual(V.metadata({...d,region:foreign}).subs.map(x=>x.id),[4,5,1]);
const saved=FleetMode.normalize({...d,stageName:'14-3',name:'Campaign',teams},x=>x);
assert.equal(saved.goal,'push');
assert.deepEqual(saved.subs,[ident(4),ident(5),ident(2)]);
assert.equal(saved.slots,saved.teams[0]);
const wire=FleetMode.exportPlan(saved);
const restored=FleetMode.normalize(JSON.parse(JSON.stringify(wire)),x=>x);
assert.equal(V.stage(restored),map('14-3'));
assert.deepEqual(ids(restored),[4,5,2]);
assert.match(V.saved(restored),/14-3/);
banned.add(10802);
assert.deepEqual(ids(restored),[4,2]);
banned.delete(10802);
V.swap(d,0,0);
assert.deepEqual(ids(d),[1,3,4]);
assert.deepEqual(ids(restored),[4,5,2]);

V.choose(d,'chapter',1);
assert(d.solo&&V.stage(d).fleets===1);
assert.equal(V.metadata({...d,solo:false,team:1}).team,0);
assert.equal(V.metadata({...d,solo:false,team:1}).solo,true);
assert.throws(()=>FleetMode.normalize({...d,teams},x=>x),/fleet count/);
const first=FleetMode.normalize({...d,solo:false,team:1,teams:[teams[0],empty]},x=>x);
assert(first.solo&&first.team===0);
assert(!EventTeams.verify(d,flat).valid);
assert(EventTeams.verify(d,first.teams.flat()).valid);
assert.deepEqual(EventTeams.oil(V.stage(d),flat,false,false).bosses.map(b=>b.team),[0]);
V.choose(d,'chapter',2);
assert(!d.solo);
V.choose(d,'campaign','');
assert(!V.enabled(d)&&d.goal==='auto'&&d.stage===null);
global.campaignData={region:foreign,stages:tables.stages};
assert.equal(V.stage(restored),undefined);
assert.deepEqual(ids(restored),[]);
assert.match(V.saved(restored),/No matching regional map/);
delete global.campaignData;
V.choose(d,'campaign','normal');
assert.equal(d.stage,null);
assert.deepEqual(d.subs,[]);
assert.equal(V.stage(d),undefined);
assert.match(V.missing(),/No matching campaign data/);
global.campaignData=tables;

for(const [node,sequence] of [['15-2',[1]],['15-3',[0,1]],['15-4',[1,0,1]]]){
 const m=map(node);
 assert.equal(m.bossCount,sequence.length);
 const result=EventTeams.oil(m,flat,false,false);
 assert.deepEqual(result.bosses.map(b=>b.team),sequence);
 assert.equal(result.boss.team,1);
 assert.equal(result.total,m.entry+m.mobs*53+sequence.reduce((sum,k)=>sum+(k?81:53),0));
 const clearing=EventTeams.oil(m,flat,false,true);
 assert.equal(clearing.total,m.entry+m.mobs*Math.min(53,m.caps[0])+
  sequence.reduce((sum,k)=>sum+Math.min(k?81:53,m.caps[1]),0));
 const solo=EventTeams.oil(m,flat,true,false);
 assert(solo.bosses.every(b=>b.team===0));
 assert.equal(solo.total,m.entry+m.battles*53);
 assert.equal(EventTeams.oil(m,[...teams[0],...empty],false,false).total,null);
}
assert.deepEqual({owned,teams},snapshot);
console.log('CampaignView OK: chapter, difficulty, submarine selection, region, save, single fleet, missing data and multi-boss oil.');
