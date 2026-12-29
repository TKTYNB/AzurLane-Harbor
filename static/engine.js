/* Local dock planner. No browser storage, network requests or game actions.
 * JP rules: https://github.com/AzurLaneTools/AzurLaneLuaScripts/tree/main/JP/model
 * const/shiptype.lua (formation), vo/ship.lua (canEquipAtPos, IsSpWeaponForbidden).
 * Scores are mixed-use PvE preferences, not a damage simulator or a tier list.
 */
(function (root) {
  'use strict';
  const MAIN = new Set([4,5,6,7,10,12,13,21,24]);
  const FRONT = new Set([1,2,3,9,11,18,19,20,23]);
  const carrier = t => t===6 || t===7;
  const gunboat = t => [4,5,10,13].includes(t);
  const groups = {
    sustain: [20603,20606,30605,30607,70701],
    frontTank: [19903,49905,11802,89903,71801,10151,10314],
    aa: [10208,11802,10151,10126,30184],
    bossSupport: [10205,29905,970201,30186],
    salvo: [20516,40505,30510,10517,80503,20513,40503,19904],
    burst: [30708,30715,30716,39905,20707,10710,10706],
    fast: [80503,40503,60701,20606,30716],
    dps: [30319,30129,30114,119901,10151,69903,30105,29905],
    protection: [10126,80202,10314,10208,30184]
  };
  let cat, ships, byId, stock, definitions, compatible;
  const six = fn => Array.from({length:6}, (_,i)=>fn(i));
  const five = fn => Array.from({length:5}, (_,i)=>fn(i));
  const base = (id, sp) => Number((sp ? cat.spweapon_base : cat.equip_base)?.[id] ?? id) || 0;
  const key = (id, sp) => (sp ? 's' : 'e') + id;
  const worn = (s,i) => i===5 ? s.spweapon?.[0] : s.equip?.[i];
  const gid = (s,i) => base(i===5 ? worn(s,i)?.template_id : worn(s,i)?.id, i===5);
  const itemAt = (s,i) => Number(i===5 ? s?.sp : s?.gear?.[i]) || 0;
  const setAt = (s,i,n) => { if (i===5) s.sp=n; else s.gear[i]=n; };
  const lookup = (id,sp) => (sp?cat.spweapons:cat.equips)[id];

  // Only trust per-copy augment rolls if every template reconciles with stock.
  function hasCompleteAugments(instances,totals) {
    if (!instances?.length) return false;
    const idle=totals.reduce((sum,row)=>sum+row.idle,0);
    if (instances.length!==idle) return false;
    return totals.every(row=>{
      const copies=instances.filter(v=>v.template_id===row.template_id);
      return copies.length===row.idle;
    });
  }

  function init(catalog, dock, warehouse) {
    cat=catalog;
    ships=(Array.isArray(dock)?dock:dock?.ships||[]).filter(s=>!s.npc && !s.activity_npc && s.id);
    byId=new Map(ships.map(s=>[Number(s.id),s]));
    compatible=new Map();
    definitions=[Object.values(cat.equips),Object.values(cat.spweapons)];
    stock=new Map();
    function add(id,sp,level,owner,pos,n,instance=null) {
      if (!id || !lookup(id,sp) || !(n>0)) return;
      const k=key(id,sp);
      if (!stock.has(k)) stock.set(k,[]);
      stock.get(k).push({id,level:Number(level)||0,owner,pos,n,instance});
    }
    for (const s of ships) {
      for (let i=0;i<6;i++) {
        const equipped=worn(s,i);
        add(gid(s,i),i===5,equipped?.enhancement,+s.id,i,1,i===5?equipped:null);
      }
    }
    // Count each physical item once, from its ship or the warehouse idle count.
    for (const row of warehouse?.equipment||[]) {
      add(base(row.template_id,false),false,row.level,0,-1,Number(row.idle));
    }
    const instances=warehouse?.augment_instances;
    const totals=warehouse?.augments||[];
    if (hasCompleteAugments(instances,totals)) {
      const levels=new Map(totals.map(row=>[row.template_id,row.level]));
      for (const v of instances) {
        add(base(v.template_id,true),true,levels.get(v.template_id),0,-1,1,v);
      }
    } else {
      for (const row of totals) {
        add(base(row.template_id,true),true,row.level,0,-1,Number(row.idle));
      }
    }
    return api;
  }
  function hull(s) {
    const d=cat.ships[s?.group];
    if (!d) return null;
    const source=byId.get(+s.id);
    const template=cat.templates?.[source?.template_id];
    const retro=Boolean(source?.modernized || (!source && s.modernized));
    return {d,retro,type:Number(template?.type||(retro && d.retro_type)||d.type),
      template:template?source.template_id:0,sp:template?.sp!==false,
      slots:template?.slots||(retro && d.retro_slots?.length===5 && d.retro_slots)||d.slots,
      rarity:Number((retro && d.retro_rarity)||d.rarity)||0};
  }
  const spUnlocked = s => !!hull(s)?.sp;
  function side(s,index) {
    return (index<3 ? MAIN : FRONT).has(hull(s)?.type);
  }
  function pool(index) {
    return ships.filter(s=>![10000,10001,10002].includes(+s.group) && side(s,index));
  }
  function make(s) {
    if (!s) return null;
    return {id:+s.id||0,group:+s.group||0,gear:five(i=>gid(s,i)),sp:gid(s,5)};
  }
  function choices(s,i) {
    const h=hull(s);
    if (!h || !Number.isInteger(i) || i<0 || i>5 || (i===5 && !h.sp)) return [];
    const k=[s.group,h.template,h.type,+h.retro,i].join('/');
    if (!compatible.has(k)) {
      const types=h.slots?.[i]||[];
      compatible.set(k, definitions[+(i===5)].filter(d=>i===5 ?
        (!+d.unique || +d.unique===+s.group) && d.usability?.includes(h.type)
        : types.includes(+d.type) && !d.forbidden?.includes(h.type)));
    }
    return compatible.get(k);
  }
  const limit = d => Number(d?.equip_limit)||0;
  function allowed(s,i) {
    const all=choices(s,i);
    if (i===5) return all.slice();
    const taken=new Set(five(j=>i===j?0:limit(cat.equips[itemAt(s,j)])).filter(Boolean));
    return all.filter(d=>!taken.has(limit(d)));
  }
  function canEquip(s,i,id) {
    if (!hull(s) || !Number.isInteger(i) || i<0 || i>5) return false;
    return +id===0 || allowed(s,i).some(d=>+d.id===+id);
  }
  function valid(slots) {
    if (!Array.isArray(slots) || slots.length>6) return false;
    const used=new Set();
    for (let r=0;r<slots.length;r++) {
      const s=slots[r];
      if (!s) continue;
      if (used.has(+s.group) || !side(s,r) || (+s.id && +byId.get(+s.id)?.group!==+s.group)) return false;
      if (!Array.isArray(s.gear) || s.gear.length!==5) return false;
      used.add(+s.group);
      for (let i=0;i<6;i++) if (!canEquip(s,i,i===5?s.sp??0:s.gear[i])) return false;
    }
    return true;
  }

  // Each inventory row has its own counter, even when two items share a base ID.
  function inventory() {
    const used=new Map();
    return {
      list(id,sp) { return (stock.get(key(id,sp))||[]).filter(v=>(used.get(v)||0)<v.n); },
      consume(v) { used.set(v,(used.get(v)||0)+1); }
    };
  }
  function allocate(slots,inv=inventory()) {
    return allocateMany(six(i=>slots[i]),inv)
  }
  function allocateMany(slots,inv=inventory()){
    const needs=[];
    const out=slots.map((_,r)=>six(i=>{
      const s=slots[r], id=itemAt(s,i);
      if (id) needs.push({r,i,id,owner:+s.id||0});
      return {status:id?'missing':'empty',from:0,level:0};
    }));
    // Reserve current pieces before a borrower can claim anyone's own gear.
    for (let phase=0;phase<3;phase++) {
      for (const {r,i,id,owner} of needs) {
        if (out[r][i].status!=='missing') continue;
        const matches=inv.list(id,i===5).filter(v=>phase===2 ||
          (owner && v.owner===owner && (phase===1 || v.pos===i)));
        matches.sort((a,b)=>b.level-a.level || Number(!!a.owner)-Number(!!b.owner) || a.owner-b.owner);
        const v=matches[0];
        if (!v) continue;
        inv.consume(v);
        let status='borrow';
        if (!v.owner) status='warehouse';
        else if (v.owner===owner) status='equipped';
        out[r][i]={status,from:v.owner,level:v.level};
        if (v.instance) out[r][i].instance=v.instance;
      }
    }
    return out;
  }

  function readiness(s,h) {
    const trainable=(s.skills||[]).filter(k=>k.max_level!==1);
    const skills=trainable.reduce((sum,k)=>sum+k.level/(k.max_level||10),0)/(trainable.length||1);
    return s.level*1.4+skills*16+(s.breakout??0)*7+h.rarity*2.5+
      Math.min(s.affinity_display||0,200)/45+(h.retro?3:0);
  }
  function shipScore(s,r,mode,picks) {
    const h=hull(s), t=h.type, g=+s.group, mob=mode==='mob', boss=mode==='boss';
    const has=k=>groups[k].includes(g);
    let value=readiness(s,h);
    if (r<3) {
      const cv=picks.slice(0,3).filter(x=>x && carrier(hull(x)?.type)).length;
      if (r===0) {
        value+=gunboat(t)?24:0;
        if (g===40503) value-=32;
        if (g===30510 && boss) value+=7;
      } else if (g===40503) value+=5;
      if (has('sustain')) {
        value+=r===1 && !boss ? (mob?47:28)+(g===20603 && h.retro?12:0) : -18;
      }
      if (has('fast') && mob) value+=15;
      if (has('salvo')) value+=boss?14:9;
      if (has('burst')) value+=boss?8:12;
      if (r===2 && !boss && carrier(t)) value+=mob?5:9;
      if (r===2 && boss && gunboat(t) && !cv) value+=6;
      if (boss && g===40505 && picks.some(x=>x && +x.group===40503)) value+=5;
      if (t===12) value-=25;
    } else if (r===3) {
      value+=t===18?22:t===3?15:0;
      if (has('frontTank')) value+=16;
      if (g===49905 && boss) value+=8;
      if (g===11802 && !boss) value+=6;
    } else if (r===4) {
      if (boss && has('bossSupport')) value+=25;
      if (boss && g===10205 && h.retro) value+=8;
      if (mob && has('protection')) value+=21;
      if (mob && g===10126 && h.retro) value+=10;
      if (!mob && !boss && has('aa')) value+=17;
      if (g===30186 && !picks.some(x=>x && carrier(hull(x)?.type))) value-=28;
      if (t===2) value+=5;
    } else {
      if (has('dps')) value+=16;
      if (has('aa') && !boss) value+=9;
      if (t===3 || t===18) value+=boss?8:3;
    }
    return value;
  }
  function roles(group) {
    return Object.keys(groups).filter(key=>groups[key].includes(+group));
  }
  // Projection is used only to rank an unowned hull. No simulated attributes
  // or equipment are written into the dock, the DPS model, or exported plans.
  function candidates(r,mode,picks=[],includeAbsent=false,includeUsed=false) {
    const used=new Set(picks.filter(Boolean).map(s=>s.group));
    const rows=pool(r);
    if(includeAbsent) {
      const present=new Set(ships.map(s=>s.group));
      for(const o of Object.values(cat.ships)){
        if(present.has(o.group)||[10000,10001,10002].includes(o.group)||!side({id:0,group:o.group},r))continue;
        rows.push({id:0,group:o.group,level:125,breakout:3,affinity_display:100,
          skills:[{level:10,max_level:10}]});
      }
    }
    const ranked=rows.filter(s=>!root.FleetPrefs?.excluded(s.group)&&(includeUsed||!used.has(s.group))).map(s=>({
      s,score:shipScore(s,r,mode,picks),
      gear:(s.equip||[]).reduce((n,g)=>n+(+g.enhancement||0),0)
    }));
    ranked.sort((a,b)=>b.score-a.score||Number(!a.s.id)-Number(!b.s.id)||b.gear-a.gear||
      (b.s.energy||0)-(a.s.energy||0)||a.s.group-b.s.group||a.s.id-b.s.id);
    return ranked;
  }
  function bestPerGroup(rows) {
    const best=new Map();
    for(const row of rows){
      if(!row)continue;
      const current=best.get(row.s.group);
      if(!current||row.score>current.score)best.set(row.s.group,row);
    }
    return best;
  }

  // Start with full fleets so even the flagship sees its potential recipients.
  // Revisit each position once, keeping the original positional scores fixed.
  function tuneFactions(initial,options,weight) {
    const evaluate=root.HarborFactions?.evaluate;
    if(typeof evaluate!=='function')return initial;
    const selected=initial.slice(),used=new Map();
    selected.forEach((row,i)=>{if(row)used.set(row.s.group,i)});
    const choices=options.map(bestPerGroup);
    const fleet=i=>Math.floor(i/6);
    const teams=Array.from({length:selected.length/6},(_,k)=>
      selected.slice(k*6,k*6+6).map(row=>row?.s||null));
    const bonus=team=>weight*evaluate(team).score;
    const points=teams.map(bonus);
    // Check replacements on copies. Only the winning move updates both teams.
    function trial(i,current,next,minGain) {
      if(next.s.group===current.s.group||current.match&&!next.match)return;
      // A ship already in use needs a legal exchange. Locked positions have
      // no choices, and a matched role must remain matched on both sides.
      const j=used.get(next.s.group);
      const swap=j!==undefined;
      const back=swap&&choices[j].get(current.s.group);
      if(swap&&(!back||selected[j].match&&!back.match))return;

      const a=fleet(i),b=swap?fleet(j):a;
      const sameTeam=a===b;
      const baseGain=next.score-current.score+(swap?back.score-selected[j].score:0);
      const before=points[a]+(sameTeam?0:points[b]);
      const cap=weight*10*(sameTeam?1:2);
      if(before>=cap||baseGain+cap-before<=minGain)return;

      const left=teams[a].slice(),right=sameTeam?left:teams[b].slice();
      left[i%6]=next.s;
      if(swap)right[j%6]=back.s;
      const leftScore=bonus(left),rightScore=sameTeam?leftScore:bonus(right);
      const bonusGain=leftScore+(sameTeam?0:rightScore)-before;
      if(bonusGain<=0||baseGain+bonusGain<=minGain+1e-9)return;
      return {gain:baseGain+bonusGain,next,j,back,b,left,right,leftScore,rightScore};
    }

    for(let i=0;i<selected.length;i++){
      const current=selected[i],a=fleet(i);
      if(!current||!choices[i].size)continue;
      let best=null;
      for(const next of choices[i].values()){
        const move=trial(i,current,next,best?.gain??0);
        if(move)best=move;
      }
      if(!best)continue;
      used.delete(current.s.group);
      selected[i]=best.next;
      used.set(best.next.s.group,i);
      if(best.back){
        selected[best.j]=best.back;
        used.set(current.s.group,best.j);
      }
      teams[a]=best.left;
      teams[best.b]=best.right;
      points[a]=best.leftScore;
      points[best.b]=best.rightScore;
    }
    return selected;
  }
  function recommend(mode='balanced',includeAbsent=false,{skip=[],reserved,adjust,keep=[]}={}) {
    const picks=reserved?.slice()||[],selected=[],options=[];
    for(let r=0;r<6;r++){
      if(picks[r]){
        selected.push({s:byId.get(picks[r].id)||picks[r],score:0});
        options.push([]);
        continue;
      }
      const rows=candidates(r,mode,picks,includeAbsent,true);
      if(adjust){
        for(const row of rows)row.score+=adjust(r,row.s);
        rows.sort((a,b)=>b.score-a.score);
      }
      const allowed=rows.filter(row=>!skip.includes(row.s.group));
      const free=row=>!picks.some(s=>s?.group===row.s.group);
      let choice=allowed.find(free);
      if(!choice&&!reserved)choice=rows.find(free);
      selected.push(choice||null);
      options.push(allowed);
      picks[r]=make(choice?.s);
    }
    const result=tuneFactions(selected,options,1.5);
    return optimize(result.map((row,i)=>reserved?.[i]||make(row?.s)),mode,keep);
  }

  function preference(d,s,h,r,i,mode) {
    if (i===5) return d.unique?60:0;
    const name=d.cn || d.jp || '', t=h.type, g=+s.group;
    let v=0;
    if (d.type===10) {
      if (carrier(t)) {
        if (/液压弹射|油圧カタパルト/.test(name)) v+=43;
        if (/归航信标|ホーミングビーコン/.test(name)) v+=mode==='mob'?44:32;
        if (/航空副油箱|航空燃料/.test(name)) v+=20;
      } else if (gunboat(t)) {
        if (/一式穿甲弹|一式徹甲弾|超级重弹|超重弹|九一式穿甲/.test(name)) v+=42;
        if (/火控|火器管制|高性能火器|高性能火控/.test(name)) v+=46;
        if (/装弹机|装填機構/.test(name)) v+=18;
      } else if (FRONT.has(t)) {
        if (/维修工具|応急修理|损害管制|小王冠/.test(name)) v+=40;
        if (/高性能舵机|強化動力舵|海军部火控/.test(name)) v+=t===1?26:45;
        if (/防鱼雷隔舱|バルジ|灭火器/.test(name)) v+=24;
        if (/九三式纯氧鱼雷/.test(name) && h.slots.some(a=>a.includes(5))) v+=r===3?10:39;
        if (/对空雷达|对空搜索/.test(name)) v+=mode==='mob'?33:20;
        if (/SG雷达/.test(name)) v+=g===10205?41:19;
        if (/珍珠之泪/.test(name)) v+=25;
      }
      if (s.gear.includes(+d.id) && !carrier(t)) v-=14;
      if (/声呐|深弹|刺猬弹|照明弹|反潜/.test(name)) v-=22;
    } else if ([14,15,17,18].includes(+d.type)) v-=20;
    if (t===18 && d.type===11) v+=15;
    if (t===20 && d.type===20) v+=35;
    if (g===30510 && i===0 && +d.nation===3) v+=18;
    if (gunboat(t) && i===2 && /STAAG/.test(name)) v+=9;
    if (carrier(t) && i===0 && d.type===7 && mode!=='boss') v+=15;
    if (d.type===8 && /流星|彩云|Ju-87/.test(name)) v+=mode==='mob'?-7:7;
    return v;
  }
  // JP equip_data_statistics.weapon_id -> weapon_property.type 11. A fighter
  // slot alone does not establish interception (notably La-9 and HVAR).
  const interceptors=new Set([
    17000,17020,17040,17060,17080,17100,17120,17140,17200,17220,17240,17260,17300,17320,17340,17360,17380,17400,17420,
    27000,27020,27040,27060,27100,27120,27140,27200,27220,27240,27260,27300,27320,
    37000,37020,37040,37100,37120,37140,37160,37200,37220,37240,37300,37320,37340,37400,37460,
    47000,47020,47040,47060,47080,47100,47120,47140,47200,85820,85840,85860,90820,91220,91380,
    95720,95740,95760,95800,95820,95840,95860,
    28400,91240,17460,37420,37440
  ]);
  const intercepts=id=>interceptors.has(Number(cat?.equip_base?.[id]??id));
  const radar=id=>[1100,1120,1140,1160].includes(id);
  const asw=id=>[14,15].includes(cat.equips[id]?.type);
  const longAA=new Set([16480,26440,26460,26520,26540,26560,26640,36560,36640,36660,46320,46340,46360,85280,85400,90640,90660]);
  function campaignRules(stage) {
    if(!stage)return null;
    if(root.Campaign?.describe)return root.Campaign.describe(stage);
    // The standalone engine can also be used without the campaign view.
    const match=String(stage.stage||'').match(/(\d+)-(\d+)/);
    const chapter=+(stage.chapter||match?.[1]),node=+match?.[2];
    if(!Number.isInteger(chapter)||chapter<1||chapter>16)return null;
    const air=[12,13,15].includes(chapter)||chapter===16&&node>=3;
    return {aa:air?3:chapter===16?2:chapter>=10?1:0,
      asw:chapter===16||[14,15].includes(chapter)&&node>=3,
      boats:[10,11,14].includes(chapter)||chapter===16&&node<=2,
      fire:[10,11,13,14,16].includes(chapter),hard:!!stage.hard};
  }
  function campaignFit(d,task,mode,rules) {
    const {s,h,r,i}=task,id=+d.id,type=+d.type,front=r%6>=3;
    if(i===5)return 0;
    const heavy=rules.aa===3;
    if(type===14)return id===25800?90:id===4140?44:25;
    if(type===15)return 20;
    if(rules.aa>=2){
      if(interceptors.has(id)){
        const dual=[17420,17260,17360,27320,28400,91240].includes(id);
        return (heavy?38:20)+(dual?14:0);
      }
      if(type===6){
        if([16480,26560,90620].includes(id))return heavy?32:23;
        if(longAA.has(id))return heavy?23:15;
        return [16080,26600,26660,46420].includes(id)?15:8;
      }
    }
    if(rules.boats&&gunboat(h.type)&&i===1){
      if(type===2)return 16;
      if(type===1&&[11240,11260,11280,41160,90160].includes(id))return 10;
    }
    if(type!==10)return 0;
    if(radar(id)){
      if(s.gear.some(radar)||s.gear.some(asw))return -60;
      if(!heavy)return rules.aa===2?8:-22;
      return front?23:gunboat(h.type)?42:10;
    }
    if([2400,2420,2440].includes(id)&&front){
      if(s.gear.some(x=>[2400,2420,2440].includes(x)))return -65;
      return mode==='boss'?12:23;
    }
    if(id===1760&&front)return (r%6===3?24:13)+(rules.hard?6:0);
    if(rules.fire&&[2500,2520,2540].includes(id)){
      if(s.gear.some(x=>[2500,2520,2540].includes(x)))return -45;
      if(!heavy&&id===2540&&r%6===0&&gunboat(h.type))return 73;
      return front?10:37;
    }
    if(carrier(h.type)&&[1400,1420,1440].includes(id))return heavy?18:3;
    if(gunboat(h.type)&&[1260,3580,600,620].includes(id))return 9;
    return 0;
  }
  function campaignOpening(tasks,out,modes,rules,equip) {
    const fleets=Array.from({length:Math.ceil(out.length/6)},(_,k)=>({
      slots:out.slice(k*6,k*6+6),tasks:tasks.filter(t=>Math.floor(t.r/6)===k),
      mob:modes[k]==='mob'||(!modes[k]&&k===0)
    }));
    const accepts=(t,type)=>t.h.slots[t.i].includes(type);
    const auxiliary=t=>t.i>=3&&t.i<5;
    // Two separate ASW mounts on the clearing fleet, with one defensive
    // auxiliary left on each hull. Locked gear counts towards coverage.
    for(const fleet of fleets){
      if(!rules.asw||!fleet.mob)continue;
      let need=2-fleet.slots.filter(s=>s?.gear.some(asw)).length;
      const priority=t=>(accepts(t,14)?20:0)+(t.h.type===1?6:0)+(t.r%6===3?0:3);
      const slots=fleet.tasks.filter(t=>auxiliary(t)&&(accepts(t,14)||accepts(t,15)));
      slots.sort((a,b)=>priority(b)-priority(a));
      for(const task of slots){
        if(need<=0)break;
        if(!task.s.gear.some(asw)&&equip(task,d=>asw(+d.id)))need--;
      }
    }
    if(rules.aa<2)return;
    // Alternate scarce interceptors and AA guns between fleets. Prioritize
    // high-output mounts, leaving mixed mounts until fixed ones are covered.
    function strength(t){
      const stats=typeof combatData!=='undefined'&&combatData?.ships?.[t.h.template];
      return (stats?.eff?.[t.i]||1)*(stats?.mounts?.[t.i]||1);
    }
    function alternate(eligible,match){
      const queues=fleets.map(f=>f.tasks.filter(t=>t.i<3&&eligible(t)).sort((a,b)=>strength(b)-strength(a)));
      const rows=Math.max(0,...queues.map(q=>q.length));
      for(let i=0;i<rows;i++)for(const q of queues)if(q[i])equip(q[i],match);
    }
    for(const type of [7,8,12]){
      alternate(t=>accepts(t,type)&&t.h.slots[t.i].length===1,d=>interceptors.has(+d.id)&&d.rarity>=4);
    }
    alternate(t=>accepts(t,6)&&t.h.slots[t.i].every(x=>x===6||x===21),d=>d.type===6&&d.rarity>=4);
    if(rules.aa!==3)return;
    // Secure one radar per fleet if available, without displacing ASW or
    // using both auxiliary slots on the same fragile vanguard.
    for(const fleet of fleets){
      if(fleet.slots.some(s=>s?.gear.some(radar)))continue;
      const order=[3,6,6,4,1,2];
      const free=fleet.tasks.filter(t=>auxiliary(t)&&!t.s.gear.some(asw)&&accepts(t,10));
      free.sort((a,b)=>order[a.r%6]-order[b.r%6]);
      for(const task of free)if(equip(task,d=>radar(+d.id)&&d.rarity>=4))break;
    }
  }

  function optimize(slots,mode='balanced',keep=[]) {
    return optimizeMany(six(i=>slots[i]),[mode],keep);
  }
  function optimizeMany(slots,modes=[],keep=[],campaign=null) {
    const inv=inventory();
    const reserved=slots.map((s,r)=>keep[r]?s:null);
    if(keep.some(Boolean))allocateMany(reserved,inv);
    const out=slots.map((s,r)=>{
      if (reserved[r]) return structuredClone(reserved[r]);
      if (!s) return null;
      return {...s,gear:five(()=>0),sp:0};
    });
    const tasks=[];
    out.forEach((s,r)=>{
      if(keep[r])return;
      const h=hull(s);
      if (!h) return;
      for (let i=0;i<6;i++) {
        const count=choices(s,i).filter(d=>stock.has(key(d.id,i===5))).length;
        if (count) tasks.push({s,h,r,i,count});
      }
    });
    // Fill restrictive mounts first; each selection constrains later mounts.
    tasks.sort((a,b)=>a.count-b.count || a.i-b.i || a.r-b.r);
    const rules=campaignRules(campaign);
    function equip(task,match) {
      const {s,h,r,i}=task;
      if(itemAt(s,i))return false;
      let best=null, score=-Infinity;
      for (const d of allowed(s,i)) {
        if(match&&!match(d))continue;
        if(rules&&!match&&i!==5&&[14,15].includes(d.type))continue;
        const copies=inv.list(d.id,i===5);
        if (!copies.length) continue;
        // Each group of six shares one mode. All groups draw from one inventory.
        const mode=modes[Math.floor(r/6)]||"balanced";
        let fit=preference(d,s,h,r%6,i,mode)+(+d.rarity||0)*5+(+d.tech||0);
        if(rules)fit+=campaignFit(d,task,mode,rules);
        for (const v of copies) {
          const sameShip=v.owner && v.owner===+s.id;
          let ownerBonus=v.owner?0:3;
          if (sameShip) ownerBonus=6;
          const sameSlot=sameShip && v.pos===i;
          const next=fit+v.level*2.7+ownerBonus+(sameSlot?1:0);
          if (next>score) { score=next; best=v; }
        }
      }
      if (best) { inv.consume(best); setAt(s,i,best.id); }
      return !!best;
    }
    if(rules)campaignOpening(tasks,out,modes,rules,equip);
    for(const task of tasks)equip(task);
    return out;
  }

  const api={init,pool,make,allowed,canEquip,valid,recommend,tuneFactions,allocate,allocateMany,optimize,optimizeMany,intercepts,spUnlocked,candidates,roles};
  root.Engine=api;
})(window);
