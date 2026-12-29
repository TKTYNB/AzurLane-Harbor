// Synthetic cats only. No profile files or snapshots are opened.
'use strict';
const assert=require('node:assert/strict');
const fs=require('fs'),vm=require('vm');
const read=name=>fs.readFileSync('static/'+name+'.js','utf8');
const table=JSON.parse(fs.readFileSync('data/cats.json','utf8'));
const copy=(id,template_id,level,abilities)=>({id,template_id,level,abilities,skills:[{id:template_id,exp:0}]});
const main=copy(1,40011,30,[802,2143]);
const duplicate=copy(2,40011,1,[802,2142]);
const command=copy(3,20021,30,[633,123,2023]);
const staff=copy(4,40021,30,[2023,5111,733,123]);
const second=copy(5,10021,30,[822,2113]);
const cats=[main,duplicate,command,staff,second];
const ctx={
 catsData:table,extra:{commanders:cats,fleets:[{commanders:[{pos:1,id:1}]}]},
 localStorage:{},Profiles:{key:k=>k,region:()=>'JP'},tr:(...a)=>a[0],
 nm:v=>v?.cn||'?',esc:String,ic:()=>'',link:()=>'',htype:()=>5,def:()=>({nation:4}),
 Combat:{estimate:()=>({dps:10})},structuredClone
};
ctx.window=ctx;
vm.createContext(ctx);
for(const file of ['cats','cat_guide','sortie'])vm.runInContext(read(file),ctx);
const {Sortie,CatGuide}=ctx;
const analyze=id=>Sortie.analyze().find(r=>r.c.id===id);
assert.equal(analyze(1).reason,'assigned');
assert.equal(analyze(2).kind,'retire');
assert.equal(analyze(2).better.id,1);
assert.match(CatGuide.describe(analyze(2)),/陪玩/);
ctx.localStorage.catPins='[2]';
assert.equal(analyze(2).reason,'pin');
ctx.localStorage.catPins='[]';
ctx.extra.fleets.push({});
assert.equal(analyze(2).kind,'review');
ctx.extra.fleets.pop();
for(const [key,v,expected] of [
 ['skills',[{id:40011,exp:1}],'keep'],['level',2,'keep'],['abilities',[5111],'keep'],
 ['abilities',[999999],'review'],['abilities',[802,601],'keep'],['abilities',[],'review']
]){
 const prior=duplicate[key];duplicate[key]=v;
 assert.equal(analyze(2).kind,expected);
 duplicate[key]=prior;
}
const [a,b]=CatGuide.example(Sortie.analyze(),'gun');
assert.equal(a.c.id,command.id);
assert.equal(b.c.id,staff.id);
assert.match(CatGuide.beginner(Sortie.analyze()),/司令/);
const teams=Sortie.recommend([[{id:88}],[{id:89}]]);
const ids=teams.flatMap(t=>Array.from(t.ids)).filter(Boolean);
assert.equal(ids.length,3);
assert.equal(new Set(ids).size,3);
assert.ok(!ids.includes(2)&&!ids.includes(1));
for(const team of teams)team.picks.forEach((p,i)=>{
 if(p)assert.ok([-1,i].includes(CatGuide.station(p.c)));
});
ctx.extra.commanders=[];
assert.equal(Sortie.analyze().length,0);
assert.equal(CatGuide.beginner([]),'');
console.log('Sortie OK. Duplicates, skill investment, pins, missing data, seats, guide and multi-fleet allocation.');
