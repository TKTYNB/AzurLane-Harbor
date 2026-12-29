/* One enemy template against one selected ship. See data/INCOMING.md. */
(function(root){
  'use strict';
  const finite=Number.isFinite;
  const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
  const bounded=(x,fallback,lo,hi)=>finite(x)?clamp(x,lo,hi):fallback;
  const armors=['light','medium','heavy'];
  const attrs={1:'fp',2:'trp',4:'avi'};
  const floor=n=>Math.floor(n+1e-9);

  function defender(slot,copies,options){
    const panel=options.panel||{};
    const s=typeof byId==='undefined'?slot:byId.get(slot?.id);
    const hull=typeof combatData==='undefined'?null:combatData?.ships?.[s?.template_id];
    const armor=armors.includes(options.armor)?options.armor:armors[hull?.armor-1];
    let luck=panel.luck;
    if(!finite(luck)&&s&&copies){
      luck=root.Combat.evaluator([],{pair:'off'})(slot,0,copies)?.stats?.luck;
    }
    const dodge=finite(panel.dodge)?panel.dodge*(1+bounded(options.dodgePercent,0,-100,100)/100):null;
    return {level:panel.level??s?.level,hp:panel.durability,dodge,aa:panel.antiaircraft,
      luck:finite(luck)?luck:0,assumedLuck:!finite(luck),armor:armor||'medium',assumedArmor:!armor};
  }

  // Phase 0 is the base loadout. Positive values select a prefix of the
  // phase list. Keep duplicate physical weapons. Never union all phases.
  function weaponsAt(enemy,phase,duration){
    const mounts=(enemy.weapons||[]).map(id=>({id,start:0,end:duration,temporary:false}));
    const phases=enemy.phases||[];
    if(phase!=='auto'){
      const active=phases.slice(0,phase).reduce((list,step)=>
        list.filter(w=>!step.remove?.includes(w.id)).concat(
          (step.add||[]).map(id=>({id,start:0,end:duration,temporary:true}))),mounts);
      return active;
    }
    // A timed switch changes only the explicitly listed weapons. Preserve
    // cooldowns for untouched mounts and restart them on reattachment.
    const steps=new Map(phases.map(p=>[p.index,p]));
    let step=steps.get(0),time=0;
    for(let n=0;step&&time<duration&&n<2000;n++){
      for(const w of mounts){
        if(w.end>time&&step.remove?.includes(w.id))w.end=time;
      }
      for(const id of step.add||[])mounts.push({id,start:time,end:duration,temporary:true});
      if(step.switchType!==1||!(step.switchParam>0))break;
      time+=step.switchParam;
      step=steps.get(step.switchTo);
    }
    return mounts.filter(w=>w.end>w.start);
  }

  function context(enemy,target,options){
    const level=Math.max(1,enemy.level-bounded(options.safe,0,0,100));
    const delta=level-target.level;
    const attacker={level,hit:enemy.hit,luck:enemy.luck};
    const rates=root.Combat.rates(attacker,delta,{luck:target.luck,evasion:target.dodge});
    const contact=bounded(options.contact,40,0,100);
    const chance=key=>bounded(options[key],contact,0,100)/100;
    return {attacker,target,hit:rates.hit,crit:clamp(rates.crit,0,1),delta,
      levelFactor:1+clamp(delta,-25,25)*.02,
      defense:1-bounded(options.defense,0,0,100)/100,
      sea:1-bounded(options.mitigation,0,0,100)/100,
      air:150/(150+target.aa)*(1+bounded(options.enemyAirPercent,0,-100,200)/100),
      contact,gun:contact/100,arcing:chance('arcingContact'),
      torpedo:chance('torpedoContact'),airHit:chance('airContact'),
      duration:bounded(options.duration,60,1,600),
      armorIndex:armors.indexOf(target.armor)};
  }

  // Random damage is applied after map mitigation, before final rounding.
  // Use nine deterministic midpoints only for bullets with an extra spread.
  function projectile(power,multiplier,ctx,random){
    const range=bounded(random,0,0,1);
    const samples=range?9:1;
    let sum=0;
    for(let i=0;i<samples;i++){
      const final=ctx.sea*(1+range*((2*i+1)/samples-1));
      sum+=root.Combat.projectile(power,multiplier,ctx.crit,1.5,1,final).mean;
    }
    return sum/samples;
  }

  function salvo(w,enemy,ctx){
    const attr=attrs[w.attr],stat=enemy[attr];
    if(!attr||!finite(stat)||!w.shots?.length)return null;
    const efficiency=w.efficiency??1;
    const air=attr==='avi';
    const multiplier=ctx.levelFactor*ctx.defense*(air?ctx.air:1);
    const parts=[];
    for(const [j,part] of w.shots.entries()){
      if(!Array.isArray(part))return null;
      const [base,count,corrected,ratio]=part,armor=part[4+ctx.armorIndex];
      if(![base,count,corrected,ratio,armor,efficiency].every(finite)||count<1||base<=0)return null;
      const bullet=w.bullets?.[j]||{};
      const fixed=base*corrected/100*efficiency;
      const power=fixed*(1+stat*ratio/10000);
      let contact=ctx.gun;
      if(air)contact=ctx.airHit;
      else if(w.type===3||bullet.type===3)contact=ctx.torpedo;
      else if(bullet.type===2)contact=ctx.arcing;
      const impact=contact*ctx.hit;
      const hit=projectile(power,multiplier*armor,ctx,bullet.random);
      const emit=bullet.emit||[w.first||0,0,1,0,1];
      const packets=emit[2]*emit[4];
      if(!(packets>0)||packets>5000||count%packets!==0)return null;
      const packet={emit,impact,damage:hit*impact*count/packets,arcing:!air&&bullet.type===2};
      if(bullet.ignite>0&&finite(enemy.fp)){
        const chance=1-(1-impact*clamp(bullet.ignite/10000,0,1))**(count/packets);
        const tick=floor((fixed*(1+enemy.fp/100)*.6+5)*ctx.sea);
        packet.burn={chance,tick};
      }
      parts.push(packet);
    }
    return parts;
  }

  function launcher(mount,w,enemy,ctx,events,automatic){
    if(!w||!(w.reload>0)||!finite(enemy.rld)||enemy.rld<0)return null;
    const reload=w.reload/(6*Math.sqrt(3.14*(100+enemy.rld)));
    const cycle=reload+(w.delay??0);
    const ready=mount.start+(w.preload?0:reload);
    const first=ready+(w.first??0);
    if(!finite(cycle)||!finite(first)||cycle<=0||first<0)return null;
    const cutoff=mount.end<ctx.duration?mount.end-1e-6:ctx.duration;
    let count=Math.max(0,1+floor((cutoff-first)/cycle));
    if(mount.temporary&&!automatic)count=Math.min(1,count);
    if(count>5000)return null;
    const parts=salvo(w,enemy,ctx);
    if(!parts)return null;
    const kind=w.attr===4?'air':w.type===3?'torpedo':'gun';
    const volley=parts.reduce((sum,p)=>sum+p.damage*p.emit[2]*p.emit[4],0);
    if(!finite(volley))return null;
    let damage=0;
    // Long barrages can keep firing for minutes. Count only the projectiles
    // actually released by the end of the window, not the entire pattern.
    for(let n=0;n<count;n++)for(const {emit,damage:amount,arcing,burn,impact} of parts){
      const [start,step,width,period,groups]=emit;
      for(let g=0;g<groups;g++){
        const base=ready+n*cycle+start+g*period;
        if(base>cutoff+1e-9)break;
        for(let j=0;j<width;j++){
          const time=base+j*step;
          if(time>cutoff+1e-9)break;
          damage+=amount;
          events.push({time,id:mount.id,kind,arcing,damage:amount,burn,hit:impact});
        }
      }
    }
    return {...mount,kind,cycle,first,count,volley,damage,dps:damage/ctx.duration};
  }

  // Separate conditional loss for one aircraft that actually reaches the
  // back line. The engine does not predict interception or targeting.
  function leak(plane,id,enemy,ctx){
    if(!finite(plane.crash)||!finite(enemy.avi)||!(plane.count>0))return null;
    const raw=plane.crash*(1+enemy.avi/100)+ctx.attacker.level*.5;
    const base=raw*(1+ctx.delta*.005)*ctx.defense*ctx.air;
    return {id:plane.id,weapon:id,count:plane.count,damage:floor(Math.max(1,floor(base))*ctx.sea)};
  }

  // Only the first proc of the standard 311 burn. Model neither refresh nor
  // stacking, and keep it separate from direct projectile damage.
  function timeline(events,duration){
    events.sort((a,b)=>a.time-b.time);
    const burn={chance:0,damage:0};
    let total=0;
    for(const event of events){
      total+=event.damage;
      event.total=total;
      if(event.burn){
        const {chance,tick}=event.burn;
        const first=(1-burn.chance)*chance;
        burn.chance+=first;
        burn.damage+=first*tick*clamp(floor((duration-event.time)/3),0,5);
      }
    }
    return {burn,total};
  }

  function estimate(enemy,weapons,slot,copies,options={}){
    const target=defender(slot,copies,options);
    const ctx=context(enemy,target,options);
    const phase=options.phase==='auto'?'auto':Math.trunc(bounded(options.phase,0,0,enemy.phases?.length||0));
    const rows=[],skipped=[],crash=[],events=[];
    const available=[target.level,target.dodge,target.aa,enemy.level,enemy.hit,enemy.luck].every(finite);
    for(const mount of weaponsAt(enemy,phase,ctx.duration)){
      const w=weapons?.[mount.id];
      const row=available&&launcher(mount,w,enemy,ctx,events,phase==='auto');
      if(!row){skipped.push(mount.id);continue}
      rows.push(row);
      for(const plane of w.planes||[]){
        const loss=leak(plane,mount.id,enemy,ctx);
        if(loss)crash.push(loss);
      }
    }
    const {burn,total}=timeline(events,ctx.duration);
    return {target,attacker:ctx.attacker,hit:available?ctx.hit:null,crit:available?ctx.crit:null,
      duration:ctx.duration,contact:ctx.contact,phase,phaseWeapons:enemy.phaseWeapons||[],
      weapons:rows,skipped:[...new Set(skipped)],events,burn,crash,
      total:rows.length?total:null,dps:rows.length?total/ctx.duration:null};
  }

  root.Incoming={estimate};
})(window);
