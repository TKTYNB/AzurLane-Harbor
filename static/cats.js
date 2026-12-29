/* JP Meowfficers. Static panel modifiers only. See data/CATS.md. */
(function(root){
  'use strict';
  const catalog=()=>typeof catsData!=='undefined'?catsData||{}:{};
  const account=()=>typeof extra!=='undefined'?extra||{}:{};
  const pos=n=>Number.isSafeInteger(n)&&n>0;
  const rows=a=>Array.isArray(a)?a:[];
  const attr=['cannon','torpedo','air','reload','hit','luck'];
  const indexes=[2,3,5,6,8,11];
  const profile=(c,data=catalog())=>data.cats?.[c?.template_id];
  const talents=(c,data=catalog())=>rows(c?.abilities).map(id=>data.talents?.[id]);
  const stats=(c,data=catalog())=>{
    const t=profile(c,data),f=data.formula;
    if (!t||!f||!pos(c.level)||c.level>t.max_level||!pos(f.grow_form_b)) return null;
    const list=[t.command_value,t.tactic_value,t.support_value].map(start=>
      Math.floor(start+start*(c.level-1)*f.grow_form_a/f.grow_form_b));
    return list.every(Number.isSafeInteger)?list:null;
  };
  function support(c,data=catalog()) {
    const values=stats(c,data),f=data.formula;
    if (!values||!data.rates?.[101]||!data.rates[102]||!data.rates[103]) return null;
    return attr.map(k=>{
      const x=values.reduce((sum,v,i)=>sum+v*(data.rates[101+i][k]||0)/10000,0);
      return Number(((f.form_a-f.form_b/(x+f.form_c))*f.form_n).toFixed(3));
    });
  }
  function resolve(slots,pair='auto',snapshot=account(),data=catalog()) {
    const result={status:'unmatched',fleetId:null,cats:[],ids:[0,0],manual:Array.isArray(pair)};
    const stop=status=>({...result,status});
    if (pair==='off') return stop('empty');
    if (result.manual) {
      if (pair.length!==2||pair.some(i=>i!==0&&!pos(i))) return stop('incomplete');
      result.ids=pair.slice();
    } else {
      if (pair!=='auto'&&pair!=null) return stop('incomplete');
      const ids=rows(slots).filter(Boolean).map(s=>s.id);
      if (!ids.length||!ids.every(pos)||new Set(ids).size!==ids.length) return result;
      const matches=rows(snapshot.fleets).filter(f=>{
        const fromGame=rows(f.ship_ids);
        return fromGame.length===ids.length&&ids.every(id=>fromGame.includes(id));
      });
      if (!matches.length) return result;
      if (matches.length!==1) return stop('ambiguous');
      result.fleetId=matches[0].id;
      if (!Array.isArray(matches[0].commanders)) return stop('incomplete');
      for (const a of matches[0].commanders) {
        if (![1,2].includes(a?.pos)||!pos(a.id)||result.ids[a.pos-1]) return stop('incomplete');
        result.ids[a.pos-1]=a.id;
      }
    }
    if (!result.ids.some(Boolean)) return stop('empty');
    const used=new Set();
    for (const id of result.ids) {
      if (!id) continue;
      const matches=rows(snapshot.commanders).filter(c=>c?.id===id);
      if (matches.length!==1) return stop('incomplete');
      const c=matches[0], t=profile(c,data);
      result.cats.push(c);
      if (!t||used.has(t.group_type)||!stats(c,data)||!Array.isArray(c.abilities)||
          new Set(c.abilities).size!==c.abilities.length||talents(c,data).some(t=>!Array.isArray(t?.add))) {
        return stop('incomplete');
      }
      used.add(t.group_type);
    }
    return stop('match');
  }

  function bonus(resolved,nation,hullType,data=catalog()) {
    if (resolved?.status!=='match'||!rows(resolved.cats).length||!pos(nation)||!pos(hullType)) return null;
    const ratio=attr.map(()=>0),flat=attr.map(()=>0);
    for (const c of resolved.cats) {
      const pct=support(c,data);
      if (!pct||!pct.every(Number.isFinite)) return null;
      pct.forEach((v,i)=>{ratio[i]+=v/100});
      for (const talent of talents(c,data)) {
        if (!talent?.add) return null;
        for (const [kind,factions,hulls,property,amount] of talent.add) {
          const i=indexes.indexOf(property);
          if (i<0||(factions.length&&!factions.includes(nation))||(hulls.length&&!hulls.includes(hullType))) continue;
          if (kind===1) flat[i]+=amount;
          if (kind===2) ratio[i]+=amount/10000;
        }
      }
    }
    return {ratio,flat};
  }

  const localized=v=>v?tr(v.cn,v.en,v.jp)||v.jp||v.cn||v.en||'':'';
  const label=c=>`${localized(profile(c)?.name)||'#'+c.template_id}  Lv.${c.level}  #${c.id}`;
  const role=i=>i===0?tr('指挥喵','Command Cat','指揮ニャ'):tr('参谋喵','Staff Cat','参謀ニャ');
  const msg=k=>({
    unmatched:tr('舰船 ID 与已保存的游戏编队不一致。','No saved fleet has exactly these ship IDs.','保存済み実艦隊と艦船IDが一致しません。'),
    ambiguous:tr('有多支游戏编队匹配，需手动选择。','Multiple fleets match. Select cats manually.','複数の編成が一致しました。手動で選択してください。'),
    incomplete:tr('派遣或属性数据不足，未计加成。','Incomplete assignment or stat data. No bonus applied.','編成または能力データが不足し、補正は未適用です。'),
    empty:tr('未派遣','None assigned','未配属'),
    off:tr('不计指挥喵','Exclude cats','オフニャを除外'),
    manual:tr('手动预览','Manual preview','手動で試算'),
    auto:tr('匹配游戏编队','Match saved fleet','実艦隊と照合'),
    fleet:tr('游戏编队','Saved fleet','実艦隊'),
    noData:tr('快照中没有指挥喵记录。','No Meowfficers in this snapshot.','保存データにオフニャの記録がありません。'),
    missing:tr('资料缺失','Data missing','情報なし')
  })[k];
  function skillDetail(skill) {
    const table=catalog().skills, row=table?.[skill.id];
    if (!row) return `<div class="hcUnknown">${msg('missing')} #${esc(skill.id)}</div>`;
    const lines=[],seen=new Set();
    let next=skill.id;
    while (next&&table[next]&&!seen.has(next)) {
      const rec=table[next];
      seen.add(next);
      lines.unshift(`<p><b>Lv.${rec.lv}</b> ${esc(localized(rec.desc))}</p>`);
      next=rec.prev_id;
    }
    const progress=row.next_id?`${Number.isInteger(skill.exp)?skill.exp:'—'} / ${row.exp} EXP`:'MAX';
    return `<details class="hcSkill"><summary>${esc(localized(row.name))} Lv.${row.lv} <span>${progress}</span></summary>
      ${lines.join('')}</details>`;
  }
  function catInfo(c,position) {
    const base=stats(c),addition=support(c);
    const supportText=base?`${tr('指挥 / 战术 / 后勤','Command / Tactics / Logistics','指揮 / 戦術 / 兵站')} ${base.join(' / ')}`:msg('missing');
    const pct=addition?[tr('炮击','FP','火力'),tr('雷击','TRP','雷装'),tr('航空','AVI','航空')]
      .map((attr,i)=>`<span>${attr} +${addition[i].toFixed(3)}%</span>`).join(''):'';
    const ids=rows(c.abilities);
    const chips=ids.map(id=>{
      const item=catalog().talents?.[id];
      const name=item?localized(item.name):'#'+id;
      return `<li><b>${esc(name)}</b> ${esc(localized(item?.desc)||msg('missing'))}</li>`;
    }).join('');
    const skills=rows(c.skills).map(skillDetail).join('');
    return `<article class="hcCat">
      <h4>${position==null?'':role(position)+'　'}${esc(label(c))}</h4>
      <div class="hcValues">${supportText}</div><div class="hcRatios">${pct}</div>
      ${skills||`<span class="hcUnknown">${tr('技能未知','Skill unknown','スキル不明')}</span>`}
      ${chips?`<ul>${chips}</ul>`:`<span>${tr('无已记录天赋','No recorded talents','記録済みアビリティなし')}</span>`}
    </article>`;
  }
  const option=(key,text,selected,disabled=false)=>`<option value="${key}"${selected?' selected':''}${disabled?' disabled':''}>${esc(text)}</option>`;
  function select(cats,position,selected,other) {
    const otherGroup=profile(cats.find(c=>c.id===other))?.group_type;
    const prompt=position===null?tr('查看其他指挥喵','Inspect another cat','他のオフニャを確認'):role(position);
    return `<label><span>${prompt}</span><select data-cat-choice="${position??'inspect'}">
      ${option(0,position===null?tr('选择一只','Select one','選択してください'):tr('空位','Empty','未設定'),!selected)}
      ${cats.map(c=>option(c.id,label(c),c.id===selected,other===c.id||
        (otherGroup!=null&&profile(c)?.group_type===otherGroup))).join('')}
      ${selected&&!cats.some(c=>c.id===selected)?option(selected,`${msg('missing')} #${selected}`,true):''}
    </select></label>`;
  }
  let expandNext=false;
  function render(slots,pair='auto') {
    const cats=rows(account().commanders).filter(c=>pos(c?.id)).slice().sort((a,b)=>b.level-a.level||a.template_id-b.template_id||a.id-b.id);
    const current=resolve(slots,pair);
    const mode=Array.isArray(pair)?'manual':pair||'auto';
    const brief=mode==='off'?msg('off'):current.status==='match'?
      `${current.manual?msg('manual'):msg('fleet')+' '+current.fleetId}　${current.cats.map(c=>localized(profile(c)?.name)).join(' / ')}`:
      !cats.length?msg('noData'):msg(current.status);
    const open=expandNext||(typeof document!=='undefined'&&document.querySelector?.('.hcPanel')?.open);
    expandNext=false;
    const actions=`<div class="hcActions"><label><span>${tr('加成来源','Bonus source','補正の選択')}</span>
      <select data-cat-choice="mode">${['auto','manual','off'].map(k=>option(k,msg(k),k===mode)).join('')}</select></label>
      ${[0,1].map(i=>select(cats,i,current.ids[i],current.ids[1-i])).join('')}</div>`;
    const cards=current.ids.map((id,i)=>{
      const cat=cats.find(c=>c.id===id);
      return cat?catInfo(cat,i):'';
    }).join('');
    return `<details class="hcPanel"${open?' open':''}>
      <summary>${tr('指挥喵','Meowfficers','オフニャ')} <span>${esc(brief)}</span></summary>
      ${cats.length?`${actions}<p>${tr(
        '调整任一位置会切换到手动预览。对比时，两队共用手选组合。自动匹配则按各队的舰船 ID 单独核对。',
        'Changing either slot selects a manual pair for both fleets in a comparison. Automatic mode matches each fleet by ship ID.',
        '枠を変更すると手動に切り替わり、比較時は両艦隊に同じ組み合わせを適用します。自動では各艦隊の艦船IDを照合します。')}</p>
      ${cards?`<div class="hcCards">${cards}</div>`:''}
      <p>${tr('仅计基础属性补正和符合阵营、舰种条件的固定天赋。战斗技能与触发效果仅供查看。',
        'Includes base stat bonuses and static talents matching faction and hull. Combat skills and triggered effects are shown for reference.',
        '基礎補正と陣営・艦種に合う固定アビリティのみ計算。戦闘スキルと発動効果は表示のみです。')}</p>
      <div class="hcInspect">${select(cats,null,0,0)}<div class="hcViewer"></div></div>`:''}
    </details>`;
  }
  function handle(e) {
    const field=e.target, which=field.dataset?.catChoice;
    if (!which) return;
    const panel=field.closest('.hcPanel');
    if (!panel) return;
    if (which==='inspect') {
      const cat=rows(account().commanders).find(c=>c.id===Number(field.value));
      panel.querySelector('.hcViewer').innerHTML=cat?catInfo(cat):'';
      return;
    }
    if (!root.Damage?.setCats) return;
    const pair=[0,1].map(i=>Number(panel.querySelector(`[data-cat-choice="${i}"]`).value));
    expandNext=true;
    root.Damage.setCats(which==='mode'&&field.value!=='manual'?field.value:pair);
  }
  if (typeof document!=='undefined') document.addEventListener('change',handle);
  const api={render,resolve,bonus,stats,support,catInfo};
  root.HarborCats=api;
  if (typeof module!=='undefined'&&module.exports) module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
