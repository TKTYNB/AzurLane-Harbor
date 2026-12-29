'use strict';
// Offline contract check for AzurPilot DockImportShip, using only synthetic
// instances and Harbor's public catalog. No recipient app or account required.
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const cat=require('./data/catalog.json');
const source=fs.readFileSync(path.join(__dirname,'static/pilot_export.js'),'utf8');
const marker='PRIVATE__NOT_FOR_EXPORT';
let serial=987654320;
function vessel(group,overrides={}){
 const d=cat.ships[group];
 return {id:++serial,name:marker,name_cn:marker,name_jp:marker,account:marker,skills:[{id:serial}],
  group,template_id:d?.template_id,level:75,modernized:false,stars:d?.star,
  affinity_display:95,npc:false,activity_npc:0,...overrides};
}

function contract(row){
 const allowed=new Set(['name','group_type','level','form','rarity','base_rarity','stars','max_stars','full_star','affinity','review']);
 for(const key of Object.keys(row))assert(allowed.has(key),key);
 assert(typeof row.name==='string'&&row.name.length>=1&&row.name.length<=100);
 assert(Number.isInteger(row.level)&&row.level>=0&&row.level<=125);
 assert.equal(typeof row.review,'boolean');
 if(row.group_type!==undefined)assert(Number.isInteger(row.group_type)&&row.group_type>0);
 else assert(row.review);
 if(row.form!==undefined)assert(['base','retrofit'].includes(row.form));
 if(row.form==='retrofit')assert(cat.ships[row.group_type].retrofit);
 for(const key of ['rarity','base_rarity']){
  if(key in row)assert(['N','R','SR','SSR','UR'].includes(row[key]));
 }
 if('affinity' in row)assert(Number.isInteger(row.affinity)&&row.affinity>=0&&row.affinity<=200);
 if('stars' in row){
  assert(Number.isInteger(row.stars)&&Number.isInteger(row.max_stars)&&row.stars>0&&row.stars<=row.max_stars);
  assert.equal(row.full_star,row.stars===row.max_stars);
 }
}

async function exportRows(roster,catalog=cat){
 const snapshot=JSON.stringify(roster);
 const link={click(){assert.equal(this.href,'blob:test');clicks++}};
 let blob,clicks=0,revoked=false,notice='';
 const context={
  window:{},cat:catalog,owned:[],def:s=>catalog.ships[s.group],htype:s=>catalog.templates[s.template_id].type,
  document:{createElement(tag){assert.equal(tag,'a');return link}},
  Blob,URL:{createObjectURL(b){blob=b;return 'blob:test'},revokeObjectURL(u){assert.equal(u,'blob:test');revoked=true}},
  setTimeout(handler){assert.equal(clicks,1);handler()},
  tr:cn=>cn,toast:msg=>{notice=msg}
 };
 vm.runInNewContext(source,context);
 assert(!blob&&!notice&&!clicks);
 context.owned=roster;
 const result=context.window.PilotExport.download();
 assert.equal(snapshot,JSON.stringify(roster));
 assert(notice);
 if(!result.count){
  assert(!clicks&&!blob&&!revoked);
  return [];
 }
 assert.equal(clicks,1);
 assert(revoked);
 assert.equal(link.download,'Harbor-AzurPilot-ships.json');
 assert.match(blob.type,/^application\/json/);
 const json=await blob.text();
 assert(!json.includes(marker)&&!json.includes('987654'));
 const payload=JSON.parse(json);
 assert.deepEqual(Object.keys(payload),['ships']);
 const {ships}=payload;
 assert.equal(ships.length,result.count);
 assert.equal(ships.filter(s=>s.review).length,result.review);
 assert(ships.length>=1&&ships.length<=5000);
 ships.forEach(contract);
 return ships;
}

async function test(){
 const rows=await exportRows([
  vessel(20603,{template_id:206134,modernized:true,stars:5,level:125,affinity_display:200}),
  vessel(20603),vessel(20603),vessel(30405),vessel(30715),
  vessel(50101,{template_id:521014,modernized:true,stars:5}),
  vessel(20603,{npc:true}),vessel(20603,{activity_npc:1})
 ]);
 assert.equal(rows.length,6);
 assert.deepEqual(rows[0],{name:'独角兽.改',level:125,review:false,affinity:200,group_type:20603,
  base_rarity:'SR',form:'retrofit',rarity:'SSR',stars:5,max_stars:5,full_star:true});
 assert.equal(rows[1].form,'base');
 assert.equal(rows[1].full_star,false);
 assert.deepEqual(rows[1],rows[2]);
 assert.equal(rows[3].name,rows[4].name);
 assert.notEqual(rows[3].group_type,rows[4].group_type);
 assert.equal(rows[5].form,'retrofit');
 assert(rows.every(s=>!s.review));

 const uncertain=await exportRows([
  vessel(null),vessel(10118,{template_id:101181}),vessel(20603,{template_id:304051}),
  vessel(20603,{modernized:null}),vessel(20603,{template_id:206134}),
  vessel(20603,{stars:7,affinity_display:-1,level:126}),vessel(30405,{modernized:true})
 ],{...cat,ships:{...cat.ships,10118:{...cat.ships[20603],group:10118}},
             templates:{...cat.templates,101181:cat.templates[206031]}});
 assert.equal(uncertain.length,7);
 assert(uncertain.every(s=>s.review));
 assert(uncertain.slice(0,3).every(s=>!s.group_type));
 for(const index of [3,4,6])assert(!uncertain[index].form);
 assert.equal(uncertain[5].level,0);
 assert(!('stars' in uncertain[5])&&!('affinity' in uncertain[5]));
 assert.deepEqual(await exportRows([]),[]);
 assert.deepEqual(await exportRows(Array(5001).fill(vessel(20603))),[]);
 assert.equal((await exportRows(Array(5000).fill(vessel(20603)))).length,5000);

 const groups=Object.values(cat.ships);
 const base=await exportRows(groups.map(d=>vessel(d.group)));
 const refits=await exportRows(groups.filter(d=>d.retrofit).map(d=>
  vessel(d.group,{modernized:true,stars:d.star_max,level:110,template_id:d.group*10+4})));
 assert.equal(base.length,groups.length);
 for(const row of base)assert(!row.review&&row.form==='base',row.name);
 for(const row of refits)assert(!row.review&&row.form==='retrofit',row.name);
 // Actual group/template pairs in AzurPilot's static ship_data.json. These
 // cannot be derived by truncating the template ID, even after a hull change.
 const alternate=[
  [10126,101994], [10208,102174], [10205,102284], [10207,102304], [10509,105214], [10510,105224],
  [10511,105234], [10709,107974], [10722,107984], [20101,201514], [20114,201524], [20116,201534],
  [20212,202994], [20301,203114], [20302,203124], [20502,205124], [20503,205154], [20603,206134],
  [30181,301534], [30114,301874], [30113,301934], [30210,303154], [30501,310014], [30502,310024],
  [30503,310034], [30504,310044], [40203,402134], [40301,403994], [50201,502114], [50204,502984],
  [50205,502994], [50601,506114], [50602,506124], [50101,520014], [50102,520024], [50103,520034],
  [50104,520044], [50101,521014], [50102,521024], [50103,521034], [50104,521044], [70202,702124],
 ];
 const variants=await exportRows(alternate.map(([group,template_id])=>
  vessel(group,{template_id,modernized:true,stars:cat.ships[group].star_max,level:120})));
 assert.deepEqual(variants.map(row=>row.group_type),alternate.map(pair=>pair[0]));
 for(const row of variants)assert(!row.review&&row.form==='retrofit',row.name);
 console.log(`Pilot export passed. ${base.length} base groups, ${refits.length} refits, ${variants.length} alternate templates, synthetic imports only.`);
}
test().catch(err=>{console.error(err);process.exitCode=1});
