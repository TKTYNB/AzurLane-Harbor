'use strict';
(function(root){
 const stops=[1,1.25,1.5,2,2.5,3,4,5,6];
 const limit=stops.at(-1);
 const centered={x:0,y:0};
 const fit={...centered,scale:1};
 const clamp=(n,min,max)=>Math.max(min,Math.min(n,max));

 // All coordinates are relative to the centre of the viewing area.
 // Keep the point under the cursor (or pinch midpoint) fixed where possible.
 function transform(pose,view,requested,from=centered,to=from){
  const scale=clamp(requested,1,limit);
  if(scale===1)return fit;
  const ratio=scale/pose.scale;
  const fitScale=Math.min(view.width/view.artWidth,view.height/view.artHeight);
  function axis(key,image,frame){
   const edge=Math.max(0,(image*fitScale*scale-frame)/2);
   if(!edge)return 0;
   return clamp(to[key]+(pose[key]-from[key])*ratio,-edge,edge);
  }
  return {scale,x:axis('x',view.artWidth,view.width),y:axis('y',view.artHeight,view.height)};
 }

 function render(ship,retro){
  const help=tr('滚轮或双指缩放 · 拖动平移 · 双击放大或复位',
    'Scroll or pinch to zoom · Drag to pan · Double-click to zoom or fit',
    'ホイール・ピンチで拡大縮小 · ドラッグで移動 · ダブルクリックで拡大・解除');
  const keys=tr('＋ / − 缩放，方向键移动，0 复位','+ / − to zoom, arrow keys to move, 0 to fit','＋ / − で拡大縮小、矢印で移動、0 でリセット');
  function control(action,icon,title){
   return `<button type="button" class="square" data-av="${action}" aria-label="${title}" title="${title}" disabled>${ic(icon)}</button>`;
  }
  return `<div class="avPanel">
   <div class="fullart" tabindex="0" role="group" aria-label="${esc(nm(ship))} · ${keys}" aria-describedby="avHelp">
    ${img(ship,true,retro,'artimg')}
    <span class="avState" role="status">${L('wait')}</span>
   </div>
   <div class="avBar">
    <div class="avControls" role="group" aria-label="${L('art')}">
     ${control('out','CircleMinus',tr('缩小','Zoom out','縮小')+' (−)')}
     <input type="range" min="100" max="${limit*100}" step="1" value="100" disabled aria-label="${tr('立绘缩放','Zoom level','表示倍率')}">
     ${control('in','CirclePlus',tr('放大','Zoom in','拡大')+' (+)')}
     <output>100%</output>
     ${control('reset','RotateCcw',tr('完整显示','Fit to view','全体表示')+' (0)')}
    </div>
    <span id="avHelp">${help}</span>
    <div class="avLinks">${ship.retro_art?btn('retro','ArrowRightLeft',L(retro?'normal':'retro')):''}${link(ship.wiki,'Wiki')}</div>
   </div>
  </div>`;
 }

 function bind(){
  const panel=dialog.querySelector('.avPanel');
  const stage=panel.querySelector('.fullart'),image=stage.querySelector('img');
  const message=stage.querySelector('.avState');
  const range=panel.querySelector('input'),readout=panel.querySelector('output');
  const zoomIn=panel.querySelector('[data-av=in]'),zoomOut=panel.querySelector('[data-av=out]');
  const reset=panel.querySelector('[data-av=reset]');
  let pose=fit;
  stage.focus({preventScroll:true});
  function unavailable(){
   message.textContent=L('artFail');
   stage.classList.add('avMissing');
  }
  if(!image)return unavailable();
  image.alt=dialog.querySelector('h2').textContent;
  image.addEventListener('error',()=>{
   // The document's capture handler retries data-alt before replacing a failed image.
   if(!stage.contains(image))unavailable();
  });
  function ready(){
   if(!stage.isConnected)return;
   if(image.classList.contains('fallback')){
    message.textContent=tr('当前为备用图片','Fallback image','代替画像を表示中');
    message.classList.add('avFallback');
   }else message.hidden=true;
   range.disabled=false;
   stage.classList.add('avReady');
   update(1);
   const observer=new ResizeObserver(()=>{
    if(!stage.isConnected){observer.disconnect();return}
    if(stage.clientWidth)update(pose.scale);
   });
   observer.observe(stage);
  }
  if(image.complete&&image.naturalWidth)ready();
  else image.addEventListener('load',ready,{once:true});

  function update(scale,from,to){
   if(range.disabled)return;
   const view={width:stage.clientWidth,height:stage.clientHeight,artWidth:image.naturalWidth,artHeight:image.naturalHeight};
   pose=transform(pose,view,scale,from,to);
   image.style.transform=`translate(${pose.x}px,${pose.y}px) scale(${pose.scale})`;
   const percent=Math.round(pose.scale*100);
   if(range.valueAsNumber!==percent)range.value=percent;
   if(readout.value!==percent+'%')readout.value=percent+'%';
   // Disabling the focused button would send the next key to the page.
   const active=document.activeElement;
   if((active===zoomIn&&pose.scale===limit)||((active===zoomOut||active===reset)&&pose.scale===1)){
    stage.focus({preventScroll:true});
   }
   zoomIn.disabled=pose.scale===limit;
   zoomOut.disabled=reset.disabled=pose.scale===1;
   stage.classList.toggle('avZoomed',pose.scale>1);
  }
  function step(inward){
   const n=Math.round(pose.scale*100)/100;
   update(inward?stops.find(s=>s>n)??limit:stops.findLast(s=>s<n)??1);
  }
  function point(e){
   const box=stage.getBoundingClientRect();
   return {x:e.clientX-box.left-box.width/2,y:e.clientY-box.top-box.height/2};
  }
  function toggle(at){update(pose.scale>1?1:2,at)}
  zoomIn.onclick=()=>step(true);
  zoomOut.onclick=()=>step(false);
  reset.onclick=()=>update(1);
  range.oninput=()=>update(range.valueAsNumber/100);
  panel.onkeydown=e=>{
   if(e.ctrlKey||e.metaKey||e.altKey||e.isComposing)return;
   const arrows={ArrowUp:[0,48],ArrowDown:[0,-48],ArrowLeft:[48,0],ArrowRight:[-48,0]};
   if(e.key==='+'||e.key==='=')step(true);
   else if(e.key==='-')step(false);
   else if(e.key==='0')update(1);
   else if(e.target!==range&&arrows[e.key]){
    const [x,y]=arrows[e.key];
    update(pose.scale,centered,{x,y});
   }else return;
   e.preventDefault();
  };
  stage.addEventListener('wheel',e=>{
   if(!e.deltaY||range.disabled)return;
   e.preventDefault();
   const unit=e.deltaMode===1?16:e.deltaMode===2?stage.clientHeight:1;
   const factor=Math.exp(clamp(-e.deltaY*unit/450,-.5,.5));
   update(pose.scale*factor,point(e));
  },{passive:false});

  bindPointers(stage,point,toggle,(before,after)=>update(pose.scale*after.span/before.span,before,after));
 }

 function bindPointers(stage,point,toggle,move){
  const pointers=new Map();
  const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
  function gesture(){
   const [a,b]=pointers.values();
   if(!b)return {...a,span:1};
   return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,span:Math.max(1,distance(a,b))};
  }
  let tap,lastTap;
  stage.onpointerdown=e=>{
   if(e.button!==0||!stage.classList.contains('avReady')||pointers.size>=2)return;
   const at=point(e);
   pointers.set(e.pointerId,at);
   stage.setPointerCapture(e.pointerId);
   tap=pointers.size===1?{...at,time:e.timeStamp}:null;
   stage.classList.add('avDragging');
  };
  stage.onpointermove=e=>{
   if(!pointers.has(e.pointerId))return;
   const before=gesture(),at=point(e);
   if(tap&&distance(at,tap)>6)tap=null;
   pointers.set(e.pointerId,at);
   move(before,gesture());
  };
  // Recognise both mouse double clicks and double taps without synthesized clicks.
  stage.onpointerup=stage.onpointercancel=stage.onlostpointercapture=e=>{
   if(!pointers.delete(e.pointerId))return;
   if(!pointers.size)stage.classList.remove('avDragging');
   if(e.type!=='pointerup'||!tap||e.timeStamp-tap.time>350)lastTap=null;
   else if(lastTap&&tap.time-lastTap.time<350&&distance(tap,lastTap)<20){
    toggle(tap);
    lastTap=null;
   }else lastTap=tap;
   tap=null;
  };
 }

 root.ArtViewer={render,bind,transform};
})(window);
