/* Harbor JP development XP. Public source fields and assumptions: data/FARMING.md. */
(function(root){
  'use strict';

  // JP chapter_template and expedition_data_template. Normal campaign only.
  // ID, enemy Lv, mobs, small/medium/large base XP, boss base XP, mob/boss caps.
  const records = [
    [101,1,1,80,80,80,150],
    [104,8,3,130,140,150,210],
    [204,20,3,195,215,234,290],
    [304,32,3,255,281,306,377],
    [404,44,4,315,347,378,464],
    [504,56,4,375,413,450,551],
    [604,68,5,435,479,522,638],
    [702,73,5,455,501,546,667],
    [704,77,5,475,523,570,696],
    [801,79,4,460,506,552,674],
    [804,85,4,490,539,588,711],
    [901,88,5,500,550,600,727,27,37],
    [902,90,5,510,561,612,742,28,38],
    [903,92,5,520,572,624,756,29,39],
    [904,94,5,530,583,636,770,30,40],
    [1001,95,6,540,594,648,790,31,42],
    [1002,97,6,545,600,654,798,32,43],
    [1003,99,6,555,610,666,812,33,44],
    [1004,101,6,565,621,678,826,34,45],
    [1101,103,6,718,790,862,1051,35,47],
    [1102,104,6,725,797,870,1060,36,48],
    [1103,105,6,731,803,877,1068,37,49],
    [1104,106,6,737,811,885,1078,38,50],
    [1201,107,6,750,825,900,1096,39,52],
    [1202,109,6,756,831,907,1105,40,53],
    [1203,111,6,762,838,915,1115,41,54],
    [1204,113,6,768,845,922,1123,42,55],
    [1301,115,6,780,858,936,1141,43,57],
    [1302,117,6,786,864,943,1150,44,58],
    [1303,119,6,792,871,950,1159,45,59],
    [1304,121,7,798,878,957,1168,46,60]
  ];
  const stages=records.map(([id,level,mobs,low,mid,high,bossXP,mob=null,boss=null])=>({
    id,stage:`${Math.trunc(id/100)}-${id%100}`,level,bossLevel:level+(id===104?2:1),
    mobs,low,mid,high,bossXP,mob,boss,entry:10
  }));
  const autoRoute=[1204,1101,901,804,801,704,702,604,504,404,304,204,104,101].map(id=>stages.find(m=>m.id===id));
  const positive=n=>Number.isSafeInteger(n)&&n>0;
  const natural=n=>Number.isSafeInteger(n)&&n>=0;
  const n=x=>natural(x)?x.toLocaleString('en-US'):'—';

  // Conservative heuristic, not an in-game access requirement.
  function recommend(level) {
    if (!positive(level)) return null;
    return autoRoute.find(m=>m.bossLevel<=level)||autoRoute.at(-1);
  }
  function selectMap(id,table) {
    const record=stages.find(m=>m.id===id);
    if (!record) return null;
    const configured=table?.find?.(m=>m.id===id&&!m.event);
    if (!configured || !positive(configured.mob)||!positive(configured.boss)||
        !natural(configured.entry)||!positive(configured.battles)) return record;
    return {...record,entry:configured.entry,mobs:configured.battles-1,mob:configured.mob,boss:configured.boss};
  }
  // Every surviving qualifying ship earns S-rank XP. Flagship is slot 0.
  // No guessed MVP, mood, experience skills, event effects or 2x plans.
  function xpFor(base,eligible) {
    const normal=Math.floor(base*12/10), flagship=Math.floor(base*18/10);
    return eligible.reduce((sum,index)=>sum+(index===0?flagship:normal),0);
  }
  function estimate({map,task,active,valid,eligible=[],base,mode='all',clearing=true,measured=''}) {
    if (!map) return {reason:'noMap'};
    const all=mode!=='mobs', capped=clearing&&positive(map.mob)&&positive(map.boss);
    const perFight=limit=>positive(base)&&valid?(capped?Math.min(base,limit):base):null;
    const mob=perFight(map.mob), boss=all?perFight(map.boss):0;
    const oil=mob==null||boss==null?null:map.entry+map.mobs*mob+boss;
    const remaining=positive(task?.target)&&natural(task?.progress)?Math.max(0,task.target-task.progress):null;
    const out={all,capped,remaining,oil,mob,boss,gain:null,runs:null,total:null};
    if (!task) return {...out,reason:'noTask'};
    if (task.status==='claimed'||task.status==='ready'||remaining===0)
      return {...out,reason:'done',remaining:0,runs:0,total:0};
    if (!active||task.status!=='in_progress') return {...out,reason:'inactive'};
    if (remaining===null) return {...out,reason:'unknown'};
    if (!valid) return {...out,reason:'invalid'};
    if (!eligible.length) return {...out,reason:'none'};
    const xp=mobXP=>map.mobs*xpFor(mobXP,eligible)+(all?xpFor(map.bossXP,eligible):0);
    const entered=String(measured??'').trim();
    const manual=entered.length>0;
    if (manual&&(!/^\d+$/.test(entered)||!positive(Number(entered)))) return {...out,reason:'badValue'};
    const gain=manual?Number(entered):xp(map.mid);
    const runs=Math.ceil(remaining/gain);
    return {...out,reason:'ok',manual,gain,runs,total:oil==null?null:oil*runs,
      lowGain:xp(map.low),highGain:xp(map.high)};
  }

  const help={
    noTask:['仅带练。选择阵营经验任务后可估算所需轮数。','Leveling only. Choose an EXP task to estimate runs.','育成のみ。戦術データ収集を選ぶと周回数を試算します。'],
    inactive:['该任务尚未进行，暂不估算轮数。','Runs are unavailable while the task is inactive.','進行中の任務のみ周回数を試算できます。'],
    unknown:['任务进度未知，无法计算剩余轮数。','Missing task progress. Remaining runs are unknown.','進捗不明のため残り周回数を計算できません。'],
    done:['任务经验已达标。','The EXP target has been met.','必要経験値に到達済みです。'],
    invalid:['请先补齐可出击的持有舰船。','Complete the fleet with owned ships first.','所持艦で出撃可能な編成を作成してください。'],
    none:['本队没有可计入任务的成员，请调整编队。','No members qualify for this task. Change the fleet.','任務の対象艦がいません。編成を調整してください。'],
    noMap:['舰船等级未知，请手动选择海域。','Level unknown. Choose a map manually.','レベル不明のため海域を選んでください。'],
    badValue:['请输入大于 0 的整数，或清空恢复估算。','Enter a positive whole number or clear to reset.','正の整数を入力するか、空欄に戻してください。']
  };

  function context(d,s) {
    const state=d.farming ||= {stage:0,mode:'all',clearing:true,measured:''};
    const list=s.list||[], eligible=[], lv=[];
    const key=[s.t?.id,s.m?.v?.group,s.t?.progress,d.batch];
    let owned=true;
    list.forEach((slot,i)=>{
      if (!slot) {key.push('-');return}
      const ship=byId.get(slot.id);
      if (!ship||ship.group!==slot.group||ship.npc||ship.activity_npc) owned=false;
      if (positive(ship?.level)) lv.push(ship.level);
      key.push([slot.id,slot.group,ship?.template_id,ship?.level].join('.'));
      if (ship&&s.t&&Research.qualifies(ship,s.t,i)) eligible.push(i);
    });
    const minLevel=lv.length?Math.min(...lv):null;
    const auto=recommend(minLevel);
    const map=selectMap(state.stage||auto?.id,fuelData?.stages);
    key.push(map?.id,state.mode);
    const stamp=key.join('/');
    if (state.stamp!==stamp) {state.measured='';state.stamp=stamp}
    const valid=!!s.valid&&owned&&!!list[0]&&!!list[3];
    const base=valid?root.HarborFuel?.fleet(list)?.base:null;
    const result=estimate({map,task:s.t,active:s.m?.v?.state==='active',eligible,valid,base,
      mode:state.mode,clearing:state.clearing,measured:state.measured});
    let cheaper=null;
    if(result.reason==='ok'&&!result.manual&&result.total>0){
      const available=stages.filter(m=>m.bossLevel<=minLevel&&m.id!==map.id);
      for(const candidate of available){
        const other=selectMap(candidate.id,fuelData?.stages);
        const v=estimate({map:other,task:s.t,active:true,eligible,valid,base,mode:state.mode,clearing:state.clearing});
        if(v.total>0&&v.total<(cheaper?.total??result.total))cheaper={map:other,total:v.total,runs:v.runs};
      }
    }
    return {auto,map,minLevel,state,result,cheaper};
  }

  function output({map,state,minLevel,result:r,cheaper}) {
    const text=x=>esc(tr(...x));
    if (!map) return `<p>${text(help.noMap)}</p>`;
    const warning=minLevel&&minLevel<map.bossLevel;
    const label=r.all?tr('每轮油耗','Oil per run','1周の燃料'):tr('本队及入场油耗','This fleet + entry','道中艦隊＋入場料');
    const totalLabel=r.all?tr('预计总油耗','Est. total oil','推定総燃料'):tr('本队及入场合计','Fleet + entry total','道中艦隊＋入場料の合計');
    const oil=r.oil==null?tr('油耗未知','Oil unknown','燃料不明'):
      `${map.entry} + ${map.mobs} × ${r.mob}${r.all?` + ${r.boss}`:''} = ${n(r.oil)}`;
    const facts=r.reason==='ok'?`<div class="fmStats">
      <span>${r.manual?tr('实测任务增量','Measured gain','実測値'):tr('预计每轮任务经验','Task EXP per run','1周の任務経験値')} <b>${n(r.gain)}</b></span>
      <span>${tr('预计剩余轮数','Est. runs left','推定残り周回数')} <strong>${n(r.runs)}</strong></span>
      <span>${totalLabel} <b>${n(r.total)}</b></span>
    </div>`:`<p class="${r.reason==='badValue'||r.reason==='none'?'fmWarn':''}">${text(help[r.reason])}</p>`;
    const levelNote=map.id===101?tr('1-1 只适合起步。建议先补经验，或切到「只刷任务」重排。','Use 1-1 for the first levels only. Level up or select Task only.','1-1は導入用です。経験値を補うか「任務のみ」に切り替えてください。'):warning?tr('最低等级低于敌方旗舰，建议先用更低关卡试跑。','Your lowest level is below the boss. Try an easier map first.','最低練度がボスより低いため、低難度の海域で様子を見てください。'):'';
    const detail=r.reason!=='ok'?'':r.manual?tr(
      '按输入的单轮任务增量外推，剩余经验仍取自快照。清空输入可恢复估算。',
      'Runs use your measured gain and the remaining EXP in the snapshot. Clear the field to reset.',
      '入力した1周の実測値と保存時の残り経験値で計算。空欄で推定に戻ります。'):
      tr('按中型道中、全员存活、S 胜和旗舰加成估算。MVP、心情和技能未计入。',
         'Assumes medium mobs, all ships surviving, S ranks and the flagship bonus. Excludes MVP, morale and skills.',
         '中型艦隊、全員生存、S勝利、旗艦補正で試算。MVP・コンディション・スキルは除きます。');
    return `${facts}<div class="fmCost"><span>${label} <b>${oil}</b></span><span>${r.capped?tr('已计周回上限','Clearing cap applied','周回上限を適用'):tr('未计上限','Uncapped','上限なし')}</span></div>
    ${r.all?'':`<p class="fmWarn">${tr('仅计本队道中与入场费，另一队的 Boss 油耗和经验均未计入。','Includes entry and mob fights. The other fleet’s boss oil and EXP are excluded.','入場料と道中戦のみ。別艦隊のボス戦の燃料・経験値は除きます。')}</p>`}
    ${levelNote?`<p class="fmWarn">${levelNote}</p>`:''}
    ${detail?`<p>${detail}</p>`:''}
    ${cheaper?`<button class="fmAlt" data-estimate-stage="${cheaper.map.id}">${tr("更省油","Save oil","省燃料候補")}　${cheaper.map.stage}　${n(cheaper.runs)} ${tr("轮","runs","周")}　${n(cheaper.total)} ${tr("油","oil","燃料")} ›</button>`:""}`;
  }

  function panel(d,s) {
    const ctx=context(d,s);
    const {auto,map,minLevel,state,result:r}=ctx;
    const option=(id,label,chosen)=>`<option value="${id}"${chosen?' selected':''}>${esc(label)}</option>`;
    const role=(key,label)=>option(key,label,state.mode===key);
    const canMeasure=['ok','badValue'].includes(r.reason);
    return `<div class="fmHeading"><h3>${tr('周回估算','Farming estimate','周回の試算')}</h3>
      <span>${tr('全队最低','Lowest','最低練度')} Lv.${n(minLevel)}${map?` / ${tr('敌方','Enemy','敵')} Lv.${map.level}–${map.bossLevel}`:''}</span></div>
      <div class="fmControls">
       <label class="plField"><span>${tr('主线普通','Normal campaign','通常海域')}</span>
        <select data-farm="stage">${option(0,tr('推荐','Suggested','推奨')+(auto?' '+auto.stage:''),!state.stage)}
        ${stages.map(m=>option(m.id,`${m.stage}  Lv.${m.level}–${m.bossLevel}`,state.stage===m.id)).join('')}</select></label>
       <label class="plField"><span>${tr('本队负责','This fleet','担当戦闘')}</span>
        <select data-farm="mode">${role('all',tr('道中和 Boss','Mobs and boss','道中とボス'))}${role('mobs',tr('仅道中','Mobs only','道中のみ'))}</select></label>
       ${canMeasure?`<label class="plField"><span>${tr('实测每轮任务增量','Task gain per run','1周の任務増加量')}</span>
        <input data-farm="measured" inputmode="numeric" type="text" maxlength="10" autocomplete="off" value="${esc(state.measured)}"
         aria-invalid="${r.reason==='badValue'}" placeholder="${tr('选填，留空估算','Optional override','空欄なら推定')}"></label>`:''}
      </div>
      ${map?.mob?`<label class="fmCheck"><input type="checkbox" data-farm="clearing"${state.clearing?' checked':''}>
      ${tr('使用周回模式上限','Use Clearing Mode caps','周回モードの上限を適用')} (${map.mob}${r.all?' / '+map.boss:''})</label>`:''}
      <div class="fmOutput" aria-live="polite">${output(ctx)}</div>
      <details class="fmNotes"><summary>${tr('计算条件与来源','Assumptions and sources','試算条件と出典')}</summary>
      ${canMeasure&&r.lowGain<r.highGain?`<p>${tr('按小型或大型道中分别试算，每轮任务经验为','EXP per run if all mobs are small or large, respectively','道中がすべて小型または大型の場合の1周の任務経験値')} ${n(r.lowGain)} / ${n(r.highGain)}</p>`:''}
      <p>${tr('按全队最低等级推荐起步关卡，未检查解锁和通关能力。按最短路线计算，每轮收一次入场费，不含潜艇、额外战斗或双倍道具。',
      'Suggested by the lowest fleet level. Availability and clearability are unchecked. Shortest route, one entry fee, no subs, extra fights or double rewards.',
      '最低練度を基に候補を選択。解放・攻略可否は未確認。最短経路で入場料は1回分。潜水艦・追加戦闘・倍増アイテムは除外。')}</p>
      <p>${tr('校准时填同队同图跑一轮后任务增加的经验值，勿填百分比或累计进度。切换地图、队伍、分工或任务会清空实测值。',
      'For calibration, enter the task EXP gained in one run, not a percentage or cumulative progress. Changing map, fleet, role or task resets it.',
      '同じ艦隊・海域で1周した際の任務経験値の増分を入力。割合・累計は使えません。海域・編成・分担・任務の変更でリセット。')}</p>
      <a href="https://azurlane.wikiru.jp/?%E9%96%8B%E7%99%BA%E3%83%89%E3%83%83%E3%82%AF" target="_blank" rel="noreferrer noopener">${tr('科研任务规则','Combat data rules','戦術データ収集')}</a>
      <a href="https://azurlane.wikiru.jp/?%E7%B5%8C%E9%A8%93%E5%80%A4%E8%A1%A8" target="_blank" rel="noreferrer noopener">${tr('经验加成','EXP bonuses','経験値補正')}</a>
      </details>`;
  }
  function render(d,s) {
    if (!s?.list?.some(Boolean)) return '';
    return `<section class="fmPanel">${panel(d,s)}</section>`;
  }
  function handle(e) {
    const el=e.target, key=el?.dataset?.farm;
    if (!key||(key==='measured'?'input':'change')!==e.type) return;
    const section=el.closest('.fmPanel');
    const d=modalStack.at(-1);
    if (!section||!d?.farming||!d.current) return;
    const state=d.farming;
    if (key==='measured') {
      state.measured=el.value;
      const ctx=context(d,d.current);
      el.setAttribute('aria-invalid',String(ctx.result.reason==='badValue'));
      section.querySelector('.fmOutput').innerHTML=output(ctx);
      return;
    }
    if (key==='mode') state.mode=el.value;
    else if (key==='stage') {state.stage=Number(el.value);state.measured=''}
    else if (key==='clearing') state.clearing=el.checked;
    else return;
    const wasOpen=section.querySelector('.fmNotes')?.open;
    section.innerHTML=panel(d,d.current);
    if (wasOpen) section.querySelector('.fmNotes').open=true;
    section.querySelector(`[data-farm="${key}"]`)?.focus({preventScroll:true});
  }
  if (typeof document!=='undefined') {
    document.addEventListener('click',e=>{
      const button=e.target.closest('[data-estimate-stage]');
      if(!button)return;
      const select=button.closest('.fmPanel').querySelector('[data-farm="stage"]');
      select.value=button.dataset.estimateStage;
      select.dispatchEvent(new Event('change',{bubbles:true}));
    });
    document.addEventListener('change',handle);
    document.addEventListener('input',handle);
  }
  const api={render,estimate,recommend,stages};
  root.HarborFarming=api;
  if (typeof module!=='undefined'&&module.exports) module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
