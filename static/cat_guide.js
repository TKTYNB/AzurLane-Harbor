/* A starter guide from the user's snapshot. These examples are independent,
   so two examples can use the same copy. Multi-fleet allocation lives in Sortie. */
(function(root){
 'use strict';
 const roles={
   gun:{title:['战列队','Battleships','戦艦'],types:[4,5,10],attrs:[2,6,8],focus:['炮击、命中','FP and accuracy','火力・命中']},
   air:{title:['航母队','Carriers','空母'],types:[6,7],attrs:[5,6,8],focus:['航空、装填','AVI and reload','航空・装填']},
   cruiser:{title:['巡洋队','Cruisers','巡洋艦'],types:[2,3,18],attrs:[2,3,6],focus:['炮击、装填','FP and reload','火力・装填']},
   dd:{title:['驱逐队','Destroyers','駆逐艦'],types:[1,20,21],attrs:[3,6,9],focus:['雷击、机动','TRP and evasion','雷装・回避']},
   sub:{title:['潜艇队','Submarines','潜水艦'],types:[8,17],attrs:[3,6,8],focus:['雷击、命中','TRP and accuracy','雷装・命中']}
 };
 // Skill families from the first level of each template. Do not infer a
 // conditional faction bonus from the cat's nationality.
 const families={
   gun:[1002,2001,2002,2201,3202,4002,4101,96001,96006],
   air:[1102,1201,2103,3001,3101],cruiser:[2101,2202,3002,3201,4201,96002,96008],
   dd:[1001,1101,2102,3102,4202],sub:[4001,4102,4103,96003,96005]
 };
 const profile=c=>catsData.cats?.[c.template_id];
 const base=c=>catsData.skills?.[profile(c)?.skill_id];
 const skill=c=>catsData.skills?.[c.skills?.[0]?.id];
 const talents=c=>(c.abilities||[]).map(id=>catsData.talents?.[id]).filter(Boolean);
 const family=c=>Object.keys(families).find(k=>families[k].includes(profile(c)?.group_type));
 const station=c=>{
   const desc=base(c)?.desc?.cn||'';
   return desc.includes('司令位')?0:desc.includes('参谋位')?1:-1;
 };
 const seat=i=>i===0?tr('司令','Command','指揮'):i===1?tr('参谋','Staff','参謀'):tr('两个位置均可','Either slot','どちらでも可');
 function title(c){
   const names=profile(c)?.name;
   if(!names)return '#'+c.template_id+' #'+c.id+' · Lv.'+c.level;
   const local=names[Profiles.region().toLowerCase()];
   return `${nm(names)}${local&&local!==nm(names)?' / '+local:''} #${c.id} · Lv.${c.level}`;
 }
 const maxed=c=>c.level>=profile(c).max_level;
 let selected='gun';
 function roleOf(c){
   const k=family(c);
   return k?tr(...roles[k].title):tr('按技能条件搭配','Check skill conditions','発動条件を確認');
 }
 function nextStep(c){
   const s=skill(c);
   if(!s||!profile(c))return '';
   if(!maxed(c)){
     const level=Math.min(profile(c).max_level,(Math.floor(c.level/5)+1)*5);
     return tr(`放进喵窝或随队出击，先练到 Lv.${level}。`,`Use the Cattery or sorties to reach Lv.${level}.`,`ネコハウスや出撃でまずLv.${level}へ。`);
   }
   if(s.next_id)return tr('等级已满，可以直接上场。技能还能升，不急着消耗同名猫。','Ready at max level. Skill levels can wait.','レベル最大。まずはそのまま配属し、スキル強化は後で。');
   return tr('等级和技能已满，直接上场。','Level and skill maxed. Ready to use.','レベルとスキルは最大。すぐ配属できます。');
 }
 function matches(t,role){
   // Faction-specific talents can include one unrestricted line. Do not
   // credit the entire talent when the example has no faction selected.
   if(t.add?.some(a=>a[1].length))return false;
   return t.add?.some(([kind,nations,hulls,stat,val])=>kind===1&&!nations.length&&val>0&&
     role.attrs.includes(stat)&&(!hulls.length||hulls.some(n=>role.types.includes(n))));
 }
 function example(rows,key){
   const role=roles[key],candidates=[];
   for(const {c,kind} of rows){
     if(kind!=='keep'||!base(c)||!skill(c))continue;
     const useful=talents(c).filter(t=>matches(t,role));
     const trait=useful[0];
     const direct=family(c)===key;
     if(!direct&&!trait)continue;
     // Prefer a useful fixed skill over a generic stat. With the same skill
     // family, reward each relevant talent and a fleet-wide damage reduction.
     const defense=c.abilities.includes(5111)?6:0;
     const score=(direct?100:0)+c.level+useful.length*10+defense+skill(c).lv*3;
     candidates.push({c,score,trait,direct});
   }
   const valid=(r,i)=>!r||station(r.c)===-1||station(r.c)===i;
   let best=[null,null],value=0;
   for(const command of [...candidates,null]){
     if(!valid(command,0))continue;
     for(const staff of [...candidates,null]){
       if(!valid(staff,1)||command&&staff&&profile(command.c).group_type===profile(staff.c).group_type)continue;
       const total=(command?.score||0)+(staff?.score||0);
       if(total>value){value=total;best=[command,staff]}
     }
   }
   return best;
 }
 function pairCard(row,i){
   const h=`<b>${seat(i)}</b>`;
   if(!row)return `<div>${h}<p>${tr('先空着，等合适的猫。','Leave open for now.','今は空けておきましょう。')}</p></div>`;
   const {c,trait,direct}=row;
   const simple={
     2002:tr('让战列、战巡和航战打得更疼，也更能防空。','Adds firepower and AA for BBs, BCs and BBVs.','戦艦・巡戦・航戦の火力と対空を強化。'),
     4002:tr('让战列、战巡和航战炮击更强，也更容易打中。','Adds firepower and accuracy for BBs, BCs and BBVs.','戦艦・巡戦・航戦の火力と命中を強化。'),
     4001:tr('提高潜艇和潜母的鱼雷伤害。','Raises submarine torpedo power.','潜水艦・潜水空母の雷装を強化。'),
     3002:tr('给轻巡、重巡和超巡加炮击与雷击。','Boosts cruiser guns and torpedoes.','軽巡・重巡・超巡の火力と雷装を強化。'),
     2103:tr('让轻航和航母更容易命中。','Helps carriers land hits.','軽母・空母の命中を強化。')
   };
   const why=direct?(simple[profile(c).group_type]||nm(base(c).desc)):tr('先用这项天赋过渡','Temporary talent match','能力で代用')+' · '+nm(trait.desc);
   return `<div>${h}<button class="plain" data-act="so:find:${c.id}">${esc(title(c))} ${ic('ChevronRight',14)}</button>
    <p>${esc(why)}${direct&&trait?' '+esc(nm(trait.desc)):''}</p><small>${nextStep(c)}</small></div>`;
 }
 function beginner(rows){
   if(!rows.length)return '';
   const pair=example(rows,selected);
   const focus=tr(...roles[selected].focus);
   const tips=[
    [tr('先放对位置','Assign the right slot','配置する'),tr('在游戏编队里找「オフニャ」。司令是「指揮」，参谋是「参謀」。同一队不能放两只同名猫，放反可能用不上技能。','In fleet setup, open Meowfficers. Check Command and Staff. Use different names. Some skills require a specific slot.','編成でオフニャを開き、指揮・参謀を確認。同じ名前は同時に使えず、配置指定のスキルがあります。')],
    [tr('再练等级和天赋','Levels and talents','育成と能力'),tr('猫箱先训练，拿到猫后放喵窝或随队出击。普通猫每 5 级有 1 点天赋点。优先选你队里能用的属性，不用一开始就花物资重置。','Train Cat Boxes. Level cats through sorties or the Cattery. Normal cats get a talent point every 5 levels. Start with useful stats and skip rerolls.','ネコハコを訓練し、出撃やネコハウスで育成。通常は5レベルごとに能力Ptを獲得。まず必要な能力を選び、リセットは後で。')],
    [tr('同名猫最后处理','Duplicates come last','同名は最後に'),tr('技能和等级分开算。普通猫技能从 1 到 2 需 1 只同名猫，2 到 3 再需 3 只。陪玩会消耗对方。先在游戏里锁好要留的猫，特殊猫另看说明。','Level and skill are separate. Normal skills take one duplicate for level 2 and three more for level 3. Enhancement consumes the copy. Lock your keeper in game first. Special cats can differ.','スキルとレベルは別です。通常はLv.2に同名1体、Lv.3にさらに3体必要。強化素材は消えます。先に残す個体をゲームでロック。特殊個体は例外です。')]
   ];
   return `<section class="soGuide">
    <h2>${tr('第一次带猫','Your first pair','初めてのオフニャ')}</h2>
    <p>${tr('指挥喵是舰队的两个辅助位。选你常用的队伍，先按下面的位置放。点猫名就能找到它。','Two cats support a fleet. Choose a team type and follow the slots below. Select a cat to find it.','オフニャは艦隊を支える2枠です。艦隊の種類を選び、下の配置を試しましょう。名前で個体を表示できます。')}</p>
    <div class="row wrap">${Object.entries(roles).map(([k,r])=>`<button data-act="so:learn:${k}" aria-pressed="${k===selected}">${tr(...r.title)}</button>`).join('')}</div>
    <div class="soPair">${pair.map(pairCard).join('')}</div>
    <div class="line wrap"><span>${tr('选天赋先看','Talent focus','優先する能力')}　<strong>${focus}</strong></span>
    <small>${tr('各队示例独立，优先看技能，再看等级和天赋。','Independent examples by skill fit, level and talents.','各例は独立。スキル相性・レベル・能力で選択。')}</small></div>
    <details><summary>${tr('怎么获得、升级、处理重复猫？','How do I train and handle duplicates?','入手・育成・重複の扱い')}</summary>
    <ol>${tips.map(([t,p])=>`<li><strong>${t}</strong><p>${p}</p></li>`).join('')}</ol>
    <div class="row wrap">${link('https://www.azurlane.jp/news/325',tr('日服官方入门','JP introduction','日本版公式'))}
     ${link('https://wiki.biligame.com/blhx/指挥喵',tr('天赋与升级规则','Talent reference','能力一覧'))}</div>
    </details></section>`;
 }

 function describe(row){
   const {c,better,kind}=row;
   if(kind==='retire'){
     const next=catsData.skills?.[skill(better)?.next_id];
     return next?`<p>${esc(tr(`先锁好 #${better.id}。若确定不需要第二只，可在游戏内考虑用 #${c.id} 给它陪玩。下一技能等级的效果是`,
       `Lock #${better.id} first. If you do not need a spare, #${c.id} could help train it. Next skill effect`,
       `先に #${better.id} をロック。予備が不要なら #${c.id} を強化素材として検討。次のスキル効果`))}　${esc(nm(next.desc))}</p>`:'';
   }
   if(!profile(c)||!skill(c))return '';
   return `<div class="soUse">${esc(roleOf(c))} · ${seat(station(c))} · ${tr('技能','Skill','スキル')} Lv.${skill(c).lv}</div>`;
 }
 root.CatGuide={title,beginner,describe,example,station,family,roles,choose:k=>{if(roles[k])selected=k}};
})(window);
