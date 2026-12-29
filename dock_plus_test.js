'use strict';
// Synthetic roster only. Use real slot and group rules, including enhanced items.
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const assert=require('node:assert/strict');
const catalog=require('./data/catalog.json');
const source=name=>fs.readFileSync(path.join(__dirname,'static',name),'utf8');
let stock={},roster=[],language=0;
const app=vm.createContext({
 cat:catalog,ship:s=>roster.find(v=>v.id===s.id),qty:(kind,id)=>{assert.equal(kind,'spweapons');return stock[id]||{total:0,idle:0}},
 nm:e=>[e.cn,e.en,e.jp][language],tr:(...args)=>args[language],ic:()=>'',iconItem:()=>'<img>',
 esc:t=>t.replaceAll('&','&amp;').replaceAll('"','&quot;').replaceAll('<','&lt;')
});
app.window=app;
vm.runInContext(source('engine.js'),app);
vm.runInContext(source('dock_plus.js'),app);
const {Engine,DockPlus:D}=app;
const laffey=(template_id=101174,worn=1010130)=>({
 group:10117,id:10,template_id,spweapon:worn?[{template_id:worn}]:[]
});
function setup(copy,cat=catalog){
 roster=[copy];
 app.cat=cat;
 Engine.init(cat,roster,{});
}
const old={...catalog.ships[80105],art:'https://raw.githubusercontent.com/iujab/azurlane-images/main/paintings/dadan_rw.webp'};
const art='https://patchwiki.biligame.com/images/blhx/c/cd/ggqyactla86zkkzsydv5yjm34qm1zu8.jpg';
assert.equal(D.art(old),art);
assert.equal(D.art({...old,art}),art);
assert.equal(decodeURIComponent(D.alt(old)),art.replace('/blhx/','/blhx/thumb/')+'/700px-大胆立绘.jpg');
assert.notEqual(old.art,art);
assert.equal(D.art({...old,art:'other'}),'other');
const unicorn=catalog.ships[20603];
assert.equal(D.art(unicorn,true),unicorn.retro_art);
assert.equal(D.alt(unicorn,false),unicorn.icon_alt||unicorn.icon);
const builder=fs.readFileSync(path.join(__dirname,'data/build_catalog.py'),'utf8');
assert(builder.includes('80105:"'+art.split('blhx/')[1]+'"'));

const s=laffey();
setup(s);
const before=JSON.stringify(s);
assert.equal(D.inspect(s)[0].item.id,10000);
assert.equal(D.inspect(s)[0].availability,'missing');
assert.match(D.notice(s),/尚未持有/);
assert.match(D.notice(s),/data-act="eq:spweapons:10000"/);
assert.match(D.badge(s),/dp-missing/);
stock={10000:{idle:1,total:1}};
assert.match(D.badge(s),/dp-idle/);
assert.match(D.notice(s),/仓库有闲置/);
stock={10000:{idle:0,total:1}};
assert.match(D.notice(s),/其他舰船装备中/);
assert.match(D.badge(s),/dp-busy/);
const planned=Engine.make(s);
assert.match(D.notice(planned,true),/方案使用紫色通用兵装/);
planned.sp=10000;
assert.equal(D.notice(planned,true),'');
assert.equal(JSON.stringify(s),before);
for(const copy of [null,{...s,id:0},{...s,npc:true},{...s,activity_npc:1},laffey(101174,0),
                   laffey(101174,1010110),laffey(101174,10010),laffey(101174,999999999)]){
 assert.equal(D.badge(copy),'');
 assert.equal(D.notice(copy),'');
}
assert.equal(D.notice({...planned,id:0,sp:1010120},true),'');
const equipped=laffey(101174,10010);
setup(equipped);
assert.match(D.notice({...planned,sp:1010120},true),/本舰实际已装备/);
for(const [template,restriction] of [[101171,'locked'],[0,'unknown']]){
 const copy=laffey(template);
 setup(copy);
 assert.equal(D.inspect(copy)[0].restriction,restriction);
 assert.equal(D.badge(copy),'');
}
const incompatible={...catalog.spweapons[10000],usability:[2],cn:'<test>"'};
setup(s,{...catalog,spweapons:{...catalog.spweapons,10000:incompatible}});
assert.equal(D.inspect(s)[0].restriction,'incompatible');
assert.equal(D.badge(s),'');
assert.match(D.notice(s),/当前舰种不可用/);
assert(!D.notice(s).includes('<test>'));
setup(s,{...catalog,spweapons:{1010120:catalog.spweapons[1010120]}});
assert.equal(D.notice(s),'');
setup(s);
language=1;
assert.match(D.notice(s),/Equipped elsewhere/);
language=2;
assert.match(D.notice(s),/他の艦船が装備中/);
language=0;
const gear=Object.values(catalog.spweapons);
let tested=0;
for(const item of gear.filter(x=>x.unique)){
 const group=item.unique;
 const template_id=catalog.templates[group*10+4]?group*10+4:catalog.ships[group].template_id;
 const template=catalog.templates[template_id];
 if(!template?.sp||!item.usability.includes(template.type))continue;
 const generic=gear.find(x=>!x.unique&&x.rarity===3&&x.usability.includes(template.type));
 if(!generic){
  const ship={id:1,group,template_id,spweapon:[{template_id:1010120}]};
  setup(ship);
  assert.equal(D.badge(ship),'');
  continue;
 }
 const ship={id:1,group,template_id,spweapon:[{template_id:generic.id}]};
 setup(ship);
 const choice=D.inspect(ship).find(row=>row.item===item);
 assert(choice&&!choice.restriction&&D.badge(ship),String(item.id));
 tested++;
}
assert(tested>200);
console.log(`Dock Plus passed. ${tested} catalog matches, enhanced augments, plans, stock, eligibility and portrait URLs.`);
