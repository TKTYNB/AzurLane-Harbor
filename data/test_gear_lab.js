'use strict';
const fs=require('node:fs'),vm=require('node:vm'),path=require('node:path'),assert=require('node:assert/strict');
const read=file=>fs.readFileSync(path.join(__dirname,file),'utf8');
const gearLabData=JSON.parse(read('gear_lab.json')),cat=JSON.parse(read('catalog.json')),itemNames=JSON.parse(read('items.json'));
const ctx={window:{},gearLabData,cat,itemNames,esc:String,ic:k=>k,iconItem:e=>e.icon,
 stock:{equips:{17240:{idle:3,worn:5}}},extra:{items:[{id:18126,count:17}],player:{gold:105}}};
vm.runInNewContext(read('../static/gear_lab.js'),ctx);
const lab=ctx.window.GearLab;
assert.equal(gearLabData.region,'JP');
assert.deepEqual(gearLabData.routes[17420],[{id:17420,from:17240,coins:2000,items:[[18126,6],[18123,2],[18106,20]]}]);
assert.equal(gearLabData.routes[17240][0].from,17040);
assert.equal(gearLabData.blueprints[17420],undefined);
assert.deepEqual(gearLabData.blueprints[17240],{item:10029,count:10,coins:120,series:[]});
assert.deepEqual(gearLabData.routes[16440].map(r=>r.from),[16160,16240,16340]);
assert.deepEqual(gearLabData.blueprints[95900].series,[4]);
const langs=['cn','en','jp'];
for(const lang of langs){
 ctx.nm=o=>o?.[lang]||o?.jp||o?.cn||'?';
 ctx.tr=(...x)=>x[langs.indexOf(lang)];
 for(const [id,rows] of Object.entries(gearLabData.routes)){
  const html=lab.render(id);assert(lab.has(id));assert(!/undefined|NaN/.test(html));
  for(const row of rows){
   assert(html.includes('data-act="eq:equips:'+row.from+'"'));
   for(const [i,count] of row.items){assert(html.includes(gearLabData.icons[i]||'BookOpen'));assert(html.includes(ctx.nm(itemNames[i])));assert(html.includes('× '+count))}
  }
 }
 for(const [id,b] of Object.entries(gearLabData.blueprints)){
  assert(lab.render(id).includes(ctx.nm(itemNames[b.item])));
 }
 const xf=lab.render(17420);
 assert(xf.includes('eq:equips:17040'));assert(xf.includes('× 2000'));assert(xf.includes('× 120'));assert(xf.includes(' 17</small>'));
 if(lang==='cn'){assert(xf.includes('仓库 3'));assert(xf.includes('装备中 5'));assert(lab.render(95900).includes('科研项目第 4 期'))}
}
assert.deepEqual({...lab.cleanSources({'整装获取':'|所属阵营=白鹰','所属科技箱':'|稀有度=金色','设计图掉落':'[[关卡|6-4]]'})},{'设计图掉落':'6-4'});
ctx.gearLabData={...gearLabData,icons:{}};
assert(lab.render(17420).includes('BookOpen'));
assert(lab.render(17420).includes(ctx.nm(itemNames[18126])));
ctx.extra=undefined;ctx.stock=undefined;
assert(!lab.render(17420).includes('gl-low'));assert.equal(lab.render(0),'');
ctx.gearLabData=undefined;assert.equal(lab.render(17420),'');
console.log('Gear Lab passed in CN, EN and JP:',Object.values(gearLabData.routes).flat().length,'lab recipes,',Object.keys(gearLabData.blueprints).length,'craft recipes');
