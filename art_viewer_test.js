'use strict';
// Offline. Geometry, sharing the existing portrait sources and the gesture controls.
const assert=require('node:assert/strict');
global.window=global;
require('./static/art_viewer.js');
const {transform}=ArtViewer;
const view={width:600,height:400,artWidth:900,artHeight:600};
const origin={x:0,y:0,scale:1};
assert.deepEqual(transform(origin,view,9),{x:0,y:0,scale:6});
assert.deepEqual(transform(origin,view,-1),origin);
const cursor={x:126,y:-45};
const zoomed=transform(origin,view,2,cursor);
assert.deepEqual(zoomed,{x:-126,y:45,scale:2});
assert.deepEqual(transform(zoomed,view,1,cursor),origin);
assert.deepEqual(transform(zoomed,view,2,cursor,{x:150,y:20}),{x:-102,y:110,scale:2});
assert.deepEqual(transform(origin,view,3,cursor,{x:130,y:-44}),{x:-248,y:91,scale:3});
// A narrow portrait stays centred until it fills the frame horizontally.
const tall={...view,artWidth:300};
const outside={x:9999,y:9999};
assert.deepEqual(transform(origin,tall,2,outside),{x:0,y:-200,scale:2});
assert.deepEqual(transform(origin,tall,4,outside),{x:-100,y:-600,scale:4});
assert.deepEqual(transform(zoomed,tall,2),{x:0,y:45,scale:2});

let language=0;
global.tr=(...texts)=>texts[language];
global.esc=global.L=global.ic=s=>s;
global.nm=s=>s.name;
global.btn=action=>'button-'+action;
global.link=url=>'link-'+url;
global.img=(ship,art,retro)=>art&&(retro?ship.retro_art:ship.art);
const ship={name:'Ship',art:'test-art',retro_art:'test-retro',wiki:'test-wiki'};
for(const label of ['立绘缩放','Zoom level','表示倍率']){
 const body=ArtViewer.render(ship,true);
 assert(body.includes(label)&&body.includes('button-retro'));
 assert(body.includes('test-retro')&&body.includes('link-test-wiki'));
 language++;
}
const normal=ArtViewer.render({...ship,retro_art:null},false);
assert(normal.includes('test-art')&&!normal.includes('button-retro'));

const events={},controls={input:{disabled:true},output:{},'[data-av=in]':{},'[data-av=out]':{},'[data-av=reset]':{}};
const image={complete:true,naturalWidth:900,naturalHeight:600,style:{},classList:{contains:()=>false},addEventListener(){}};
const stage={
 isConnected:true,clientWidth:600,clientHeight:400,focus(){document.activeElement=this},setPointerCapture(){},
 classList:{add(){},remove(){},toggle(){},contains:key=>key==='avReady'},
 querySelector:key=>key==='img'?image:{},
 getBoundingClientRect:()=>({left:0,top:0,width:600,height:400}),
 addEventListener:(type,fn)=>events[type]=fn
};
const panel={querySelector:key=>key==='.fullart'?stage:controls[key]};
global.document={};
global.dialog={querySelector:key=>key==='.avPanel'?panel:{textContent:ship.name}};
global.ResizeObserver=class{observe(){}};
ArtViewer.bind();
const percent=()=>controls.output.value;
assert.equal(percent(),'100%');
assert(controls['[data-av=out]'].disabled);
controls['[data-av=in]'].onclick();
assert.equal(percent(),'125%');
controls.input.valueAsNumber=250;
controls.input.oninput();
assert.equal(percent(),'250%');
panel.onkeydown({key:'0',preventDefault(){}});
assert.equal(percent(),'100%');
events.wheel({deltaY:-100,clientX:300,clientY:200,preventDefault(){}});
assert.equal(percent(),'125%');
document.activeElement=controls['[data-av=reset]'];
document.activeElement.onclick();
assert.equal(document.activeElement,stage);
const pointer=(kind,id,x,y=200,timeStamp=0)=>stage['onpointer'+kind]({
 type:'pointer'+kind,pointerId:id,button:0,clientX:x,clientY:y,timeStamp
});
pointer('down',1,250);
pointer('down',2,350);
pointer('move',2,450);
assert.equal(percent(),'200%');
assert.equal(image.style.transform,'translate(50px,0px) scale(2)');
pointer('cancel',2,450);
pointer('move',1,230,240);
pointer('up',1,230,240);
assert.equal(image.style.transform,'translate(30px,40px) scale(2)');
for(const t of [500,620]){
 pointer('down',1,300,200,t);
 pointer('up',1,300,200,t+40);
}
assert.equal(percent(),'100%');
assert.equal(image.style.transform,'translate(0px,0px) scale(1)');
console.log('Artwork zoom, pan, pinch and reset OK');
