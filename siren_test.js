/* Local public catalogs and a synthetic dock. No account, network or UI access. */
'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
const cat=JSON.parse(read('data/catalog.json')),combatData=JSON.parse(read('data/combat.json'));
const groups=[20603,20606,10205,30186,19903,49905,11802,89903,71801,10151,10314,10208,10126,30184,29905,30319,30129,30114,20516,40505,30510,10517,80503,20513,40503,19904,30708,30715,30716,39905,20707,10710,10706,60701];
const ships=groups.map((g,i)=>({
 id:i+1,group:g,template_id:cat.templates[g*10+4]?g*10+4:cat.ships[g].template_id,
 level:125-i%3,breakout:3,skills:[{level:9,max_level:10}],equip:[],spweapon:[],affinity_display:100
}));
const equipment=[];
for(const type of [1,2,3,4,5,6,7,8,9,10,11]){
 const e=Object.values(cat.equips).find(x=>x.type===type&&combatData.equipment[x.id]?.[0]&&x.rarity>=4&&!x.equip_limit);
 assert(e);equipment.push({template_id:e.id,level:0,idle:50});
}
// The second Unicorn is weaker. Neither it nor a trial ship may appear.
const weak={...ships[0],id:55555,level:40,breakout:0,skills:[]};
const trial={...ships[5],id:88888,npc:true};
const dock=[...ships,weak,trial],byId=new Map(dock.map(s=>[s.id,s]));
const ctx={cat,combatData,byId,structuredClone,localStorage:{},console,assert,
 def:s=>cat.ships[s?.group],htype:s=>cat.templates[s.template_id]?.type||cat.ships[s.group].type,
 clone:structuredClone,slots:()=>Array(6).fill(null),shipName:s=>cat.ships[s.group].cn,
 item:(s,i)=>i===5?cat.spweapons[s.sp]:cat.equips[s.gear[i]],nm:e=>e.cn,ic:x=>x,esc:String,
 iconItem:e=>e.cn,img:()=>'',hull:n=>n,btn:k=>k,link:u=>u,plans:[],changePlan:n=>{ctx.index=n},
 scrollTo(){},toast(){},push:(page,d)=>{ctx.last={page,d}},dialog:{scrollTop:0,querySelector:()=>null},
 showModal:()=>ctx.Siren.render(ctx.d)
};
ctx.window=ctx;
vm.createContext(ctx);
for(const mod of ['strings','engine','combat','siren','fleet_mode'])vm.runInContext(read('static/'+mod+'.js'),ctx,{filename:mod+'.js'});
const {Engine,Siren}=ctx;
Engine.init(cat,dock,{equipment});
const before=JSON.stringify(dock);
for(const i of [0,1,2]){
 const d=ctx.d={...Siren.start(),preset:i};
 for(const code of ['cn','jp','en']){
  vm.runInContext('lang="'+code+'"',ctx);
  for(const t of [0,1,2,3]){
   d.team=t;
   const {body,foot}=Siren.render(d);
   assert(!body.includes('undefined'));assert(!body.includes('NaN'));
   assert(foot.includes('siren:save'));assert(!foot.includes('disabled'));
  }
 }
 const v=d.current;
 assert(v.valid);assert.equal(v.flat.length,24);
 assert.equal(new Set(v.flat.map(s=>s.group)).size,24);
 assert(!v.flat.some(s=>!s.id||[weak.id,trial.id].includes(s.id)));
 assert(Engine.roles(v.flat[1].group).includes('sustain'));
 assert(v.flat.slice(6,9).every(s=>[4,5].includes(ctx.htype(s))));
 assert(v.flat.slice(12,15).every(s=>[6,7].includes(ctx.htype(s))));
 assert(v.teams.every(t=>t.count===6&&Object.values(t.dps).every(r=>r.dps>0&&r.count<=r.total)));
 assert(!v.allocation.flat().some(g=>g.status==='missing'));
 Siren.act(d,'team','2');Siren.act(d,'dps');
 assert.equal(ctx.last.page,'damage');assert.equal(ctx.last.d.offset,12);
 assert.equal(ctx.last.d.groupSlots.length,24);assert.equal(ctx.last.d.slots.length,6);
 assert.equal(ctx.last.d.baseline.length,6);
 const n=ctx.plans.length;Siren.act(d,'save');
 assert.equal(ctx.plans.length,n+1);assert.equal(ctx.index,n);
 assert.equal(ctx.plans[n].team,2);assert.equal(ctx.plans[n].teams.length,4);assert(ctx.plans[n].teams.every(t=>Engine.valid(t)));
 assert(ctx.plans.slice(n).every(p=>Engine.valid(p.slots)));assert.notEqual(ctx.plans[n].slots,v.teams[0].list);
 if(i===2){Siren.act(d,'save');assert.equal(new Set(ctx.plans.map(p=>p.name)).size,ctx.plans.length)}
 Siren.act(d,'preset',String((i+1)%3));
 assert.notEqual(d.current,v);assert.equal(d.team,3)
}
assert.equal(JSON.stringify(dock),before);
// A single auxiliary on a non-selected instance must never be borrowed twice.
const lender={...weak,equip:[null,null,null,{id:equipment[9].template_id,enhancement:0}]};
Engine.init(cat,[...ships,lender],{});
const scarce=Siren.build(0);assert(scarce.valid);
assert.equal(scarce.allocation.flat().filter(g=>g.status==='borrow'&&g.from===lender.id).length,1);
assert.equal(scarce.flat.flatMap(s=>s.gear).filter(Boolean).length,1);
for(const few of [[],[ships[0],weak,ships[3],trial]]){
 Engine.init(cat,few,{});
 const d=Siren.start();const ui=Siren.render(d);
 assert(!d.current.valid);assert(ui.foot.includes('disabled'));
 assert.equal(d.current.flat.filter(Boolean).length,few.length?2:0);
 const n=ctx.plans.length;Siren.act(d,'save');assert.equal(ctx.plans.length,n)
}
console.log('Siren passed: 3 presets, 4 fleets, CN/EN/JP, 3 armor types, saved plans, scarce inventory, duplicate group and empty dock.');
