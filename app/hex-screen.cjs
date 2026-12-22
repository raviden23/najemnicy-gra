'use strict';
const tableView=require('./hex-table.cjs');

const {create,distance,weapons}=require('./hex-core.cjs');
const legacyScene=require('./hex-scene.cjs');
const {interruptionLine,magicFinishLine,groupIdentity,magicJournal,ownMagic,preparingMagic,preparationRange,spellLines,spellName}=require('./hex-magic-readout.cjs');
const {variantScenario,comboFactory,cellMarker,unitMarker,comboReadout,comboEvent}=require('./hex-variant-index.cjs');
const {weaponText}=require('./hex-readout.cjs');
const {moraleText,enemyOrders,finalGroupHistory,numbersText,breakdownLines,nearBreakText,exitLines}=require('./hex-morale-readout.cjs');

const pct=odds=>'Trafienie '+odds.hit+'% · draśnięcie '+odds.graze+'% · pudło '+odds.miss+'%'+(odds.protection?' · ochrona po pudłach: +'+odds.protection+' pkt proc. trafienia':'');
const poolText=ap=>ap?.mode==='split'?'Ruch: '+ap.move+' PA · działania: '+ap.act+' PA':(ap?.shared??0)+' PA na ruch i działania';
const coord=id=>{
 const [q,r]=String(id).split(',').map(Number);
 return Number.isInteger(q)&&Number.isInteger(r)?String.fromCharCode(65+q)+(r+1):String(id);
};

const specials={push:'Odepchnij',pull:'Przyciągnij',swap:'Zamień miejsca'};
function characterLines(person){
 const equipped=(person.equipment??[]).map(id=>specials[id]??id);
 if(person.weapon==='pike')equipped.push('Nastaw włócznię');
 const skills=(person.skills??[]).map(id=>id==='swap'?'Zamiana miejsc':id);
 return ['Ruchy wyposażenia: '+(equipped.join(', ')||'brak'),'Umiejętności postaci: '+(skills.join(', ')||'brak')];
}
function responseEvents(events,start){
 return Number.isInteger(start)&&start>=0&&start<events.length?events.slice(start):events.slice(-7);
}
function positionLines(d){
 const c=d.action, rows=[];
   if(d.effect&&specials[c.type]){
    const effect=d.effect, origin=coord(effect.from), landing=coord(effect.to);
    rows.push(c.type==='swap'?'Umiejętność postaci.':'Ruch wyposażenia.');
    rows.push(c.target+': '+(effect.from===effect.to?'pozostaje na '+origin:origin+' → '+landing)+'.');
    if(c.type==='swap'&&effect.actorTo)rows.push(c.actor+' → '+coord(effect.actorTo)+'.');
    if(effect.blockedBy){
     const x=effect.blockedBy;
     rows.push('Zderzenie na '+coord(x.at)+': '+(x.type==='unit'?x.id:'przeszkoda')+'.');
    }
    for(const impact of effect.impact??[]){
     const changes=[impact.armorLoss?'pancerz −'+impact.armorLoss:null,impact.hpLoss?'PŻ −'+impact.hpLoss:null].filter(Boolean);
     if(changes.length)rows.push(impact.id+': '+changes.join(' · ')+'.');
    }
    if(c.type!=='swap'&&effect.alliesInRange)
     rows.push(effect.alliesInRange.length?'Po tym ustawieniu w zasięgu broni: '+effect.alliesInRange.join(', ')+'. Zasięg nie gwarantuje kolejki ani ataku.':'Po tym ustawieniu żaden inny sojusznik nie ma celu w zasięgu broni.');
   }
 return rows;
}

function moraleEventLine(g,e){
 if((e.type==='push'||e.type==='pull')&&e.blockedBy){
  const by=e.blockedBy;
  return e.actor+' przesuwa: '+e.target+'. Zderzenie na '+coord(by.at)+': '+(by.type==='unit'?'postać '+by.id:'przeszkoda')+'.';
 }
 if(e.type==='collision'){
  const losses=[e.armorLoss?'pancerz −'+e.armorLoss:null,e.hpLoss?'PŻ −'+e.hpLoss:null].filter(Boolean);
  return e.target+' · zderzenie na '+coord(e.at)+(losses.length?' · '+losses.join(' · '):'')+(e.fallen?' · poległ(a)':'')+'.';
 }
 return g.explain(e);
}
function positionalSummary(d){
 const e=d.effect,c=d.action;if(!e)return '';
 const s=[];
 if(e.blockedBy){const b=e.blockedBy;s.push('zderzenie: '+(b.type==='unit'?b.id:'przeszkoda')+' na '+coord(b.at));
  const hits=e.impact?.filter(i=>i.armorLoss||i.hpLoss).map(i=>i.id+' ('+[i.armorLoss?'pancerz −'+i.armorLoss:null,i.hpLoss?'PŻ −'+i.hpLoss:null].filter(Boolean).join(', ')+')');
  if(hits?.length)s.push(hits.join(', '));}
 if(c.type==='pull'||c.type==='push')s.push(e.alliesInRange?.length?'po ruchu dosięgną: '+e.alliesInRange.join(', '):'po ruchu brak innych w zasięgu');
 return s.join(' · ');
}
function moveRiskLine(r){
 return (r.kind==='entry'?'Cios przy wejściu: ':'Cios przy odejściu: ')+r.actor+' · pełne trafienie może zatrzymać krok';
}
// One public, read-only decision summary for the numbered list and the screen.
const {vantageLines,facingText,terrainText}=require('./hex-position-readout.cjs');
function decisionSummary(f,d,{counterattack=false,magic=false,combo}={}){
 const c=d?.action;if(!c)return '';
 const target=f.units?.find(u=>u.id===c.target);
 const rows=[];
 if(d.effect&&specials[c.type]){
  rows.push('Pole celu: '+coord(d.effect.to));
  if(c.type==='swap'&&d.effect.actorTo)rows.push(c.actor+' → '+coord(d.effect.actorTo));
  rows.push(positionalSummary(d));
 }
 if(c.odds)rows.push(pct(c.odds));
 rows.push(...vantageLines(f,d.position,coord,d.action.odds));
 rows.push(numbersText(d.numbers??d.effect?.numbers));
 for(const risk of d.moraleRisk??[])rows.push(nearBreakText({id:risk.actor,nearBreak:risk}));
 if(counterattack&&c.type==='attack')rows.push(d.counterattack?'Kontratak: '+d.counterattack.actor+' (jeśli przeżyje) · '+pct(d.counterattack.odds):'Bez kontrataku');
 if(magic){
  rows.push(interruptionLine(d,target));
  const actor=f.units?.find(u=>u.id===c.actor);
  if(combo==='fracture'&&c.type==='end'&&actor?.magic?.preparing)rows.push('Nie możesz teraz działać: '+actor.id+' nadal przygotowuje czar. '+preparingMagic(actor,combo));
  if(d.spell){
   rows.push(...spellLines(d));
   if(d.spell.aftereffect&&!d.spell.beneficiaries?.length)rows.push('Może wykorzystać: nikt w obecnym ustawieniu');
  }
 }
 if(combo&&['attack','push','pull'].includes(c.type))rows.push(...comboReadout(f,d));
 for(const r of c.reactions??[])rows.push(moveRiskLine(r));
 return rows.filter(Boolean).join(' · ');
}
function boot({root=document.getElementById('gra'),pool='shared',seed=36,legacy=false,counterattack=false,variant,mockup=false,tableDecorations=true,shot,scenario=variantScenario(variant)??(legacy?legacyScene:counterattack?legacyScene.formationsScene:require('./hex-scene-riders.cjs'))}={}){
 const scene=scenario;
 const isNew=Boolean(scene.formations), moraleMode=Boolean(scene.morale), magicMode=Boolean(scene.magic), comboMode=scene.magicCombo;
 const preparation=u=>preparingMagic(u,comboMode);
 const g=create({seed,name:scene.name,scenario:scene,pool,counterattack:isNew&&counterattack,comboFactory});
 let selected=null, threat=null, inspected=null, latestStart=null;
 const add=(parent,tag,txt='',cls='')=>{const el=document.createElement(tag);el.className=cls;el.textContent=txt;parent.append(el);return el;};
 const control=(parent,txt,fn)=>{const b=add(parent,'button',txt);b.type='button';b.addEventListener('click',fn);return b;};
 const aim=(c)=>{selected=g.preview(c);render('[data-preview-heading]');};
 const actionName=c=>c.type==='cast'||c.type==='prepare'?(c.type==='cast'?'Rzuć: ':'Przygotuj: ')+spellName(c.spell,comboMode)+(c.target?' · '+c.target:c.to?' · '+coord(c.to):''):specials[c.type]?specials[c.type]+': '+c.target+' ('+coord(c.to)+')':c.type==='attack'?'Atak: '+c.target:c.type==='move'?'Krok na '+coord(c.to):c.type==='undo'?'Cofnij próbny krok i działania od niego':c.type==='end'?'Zakończ kolej':'Nastaw włócznię (ruch broni)';
 if(mockup){
  const scenes=[require('./hex-scene-riders.cjs'),variantScenario('fracture'),variantScenario('bridge'),legacyScene.moraleScene,legacyScene.formationsScene,legacyScene].filter(Boolean);
  return tableView.mount({root,g,scenes,tableDecorations,shotReplay:seed===36&&scene===scenes[0]?()=>create({seed,name:scene.name,scenario:scene,pool,counterattack:isNew&&counterattack,comboFactory}):null,open:other=>boot({root,seed,pool,scenario:other,mockup,tableDecorations}),shot:shot??document.location?.hash.match(/^#zrzut=(wybor|atak|czar|koniec)$/)?.[1],ui:{
   coord,label:actionName,pool:poolText,summary:(f,d)=>decisionSummary(f,d,{counterattack,magic:magicMode,combo:comboMode}),marker:cellMarker,unitMarker,prep:preparation,spellLines,positionLines,groupOrders:enemyOrders,
   ground:p=>p.obstacle?{kind:'rock',label:'skała, pole niedostępne'}:p.lowWall?{kind:'wall',label:'niski murek'}:p.elevation>0?{kind:'hill',label:'wzniesienie'}:p.terrain==='water'?{kind:'water',label:'woda'}:p.terrain==='stone'?{kind:'stone',label:'kamień'}:p.moveCost>1?{kind:'stone',label:'trudny teren · '+p.moveCost+' PA wejścia'}:{kind:'grass',label:'zwykłe pole'},
   hasShield:u=>scenario.equipment?.[u.id]?.shield===true,
   facing:n=>[0,-60,-120,180,120,60][n]??0,
   character:u=>[weaponText(weapons[u.weapon]),u.hp+' PŻ · '+u.armor+' pancerza',moraleText(u),...ownMagic(u),preparation(u)],
   records:u=>[moraleText(u),...ownMagic(u),preparation(u)].filter(Boolean),
   groupHistory:f=>finalGroupHistory(g,f),
   recaps:f=>[magicMode?magicFinishLine(f):null,...breakdownLines(f.breakdown),...exitLines(f.units)].filter(Boolean),
   explain:e=>comboMode&&/^(bridge|embers|fracture|combo)/.test(e.type)?comboEvent(g,e):moraleMode?moraleEventLine(g,e):g.explain(e)
  }});
 }
 const live=v=>v.hp>0&&!v.escaped&&!v.retreated;
 const render=focus=>{
  const f=g.fact(),actions=g.actions(),byId=new Map(f.units.map(u=>[u.id,u])), field=new Map(f.units.filter(live).map(u=>[u.at,u]));
  if(threat&&!live(byId.get(threat)??{}))threat=null;
  const reach=new Set(threat?g.reach(threat):[]);
  const available=new Map(actions.filter(c=>c.type==='move').map(c=>[c.to,c]));
  root.replaceChildren();
  add(root,'h1',f.name);
  if(isNew&&counterattack)add(root,'p','Kontrataki włączone.');
  const sceneSwitch=add(root,'nav');
  sceneSwitch.setAttribute('aria-label','Wybór bitwy');
   const alternatives=counterattack?[legacyScene,legacyScene.formationsScene]:[require('./hex-scene-riders.cjs'),legacyScene.moraleScene,variantScenario('fracture'),legacyScene,legacyScene.formationsScene];
  for(const other of alternatives.filter(x=>x!==scene))control(sceneSwitch,'Rozpocznij osobno: '+other.name,()=>boot({root,pool,seed,scenario:other,counterattack}));
  add(root,'p','Wygrywa strona, która zostanie na polu.');
  const queue=add(root,'section','','queue');queue.setAttribute('aria-label','Kolejka obu stron');
  add(queue,'h2','Kolejka');
  if(f.finish){
   add(queue,'p',f.finish==='win'?'Wygrana.':'Przegrana.');
   if(f.escaped)add(queue,'p',f.escaped+' ucieka z pola.');
   if(moraleMode)for(const row of [...(magicMode?[magicFinishLine(f)].filter(Boolean):breakdownLines(f.breakdown)),...exitLines(f.units)])add(queue,'p',row);
  }else{
   add(queue,'p','Kolej: '+f.active+' · '+poolText(f.ap)).dataset.ap='true';
   const ol=add(queue,'ol');
   for(const [i,x] of f.queue.entries()){
    const side=byId.get(x.id)?.side;
    const li=add(ol,'li',x.id+' · '+(side==='player'?'nasi':'wróg')+' · '+x.tick,side);
    if(magicMode) { const prep=preparation(byId.get(x.id)); if(prep)add(li,'div',prep); }
    if(i===0)li.setAttribute('aria-current','step');
   }
   if(magicMode)for(const u of f.units.filter(u=>u.magic?.preparing&&!f.queue.some(q=>q.id===u.id))){
    add(queue,'p',u.id+' · '+preparation(u)).dataset.offQueuePreparation=u.id;
   }
  }
  if(moraleMode&&!f.finish){
   const orders=add(root,'section');orders.setAttribute('aria-label','Rozkazy oddziałów wroga');
   add(orders,'h2','Rozkazy oddziałów wroga');
   for(const [i,row] of enemyOrders(f).entries())add(orders,'p',(magicMode?'G'+(i+1)+' · ':'')+row);
  }
  if(comboMode&&!f.finish){
   const active=f.cells.flatMap(p=>{const m=cellMarker(p,f.tick);return m?[coord(p.id)+' · '+m.text]:[];});
   if(active.length)add(root,'p','Aktywne pola: '+active.join('; ')+'.').dataset.comboFields='true';
   const named=f.units.filter(live).filter(unitMarker).map(u=>u.id+' · '+unitMarker(u).text);
   if(named.length)add(root,'p','Znaki na postaciach: '+named.join('; ')+'.').dataset.comboUnits='true';
  }
  const previewSlot=add(root,'div');
  if(magicMode&&!f.finish){
   const panel=add(root,'section');panel.setAttribute('aria-label','Magowie i przygotowanie');
   add(panel,'h2','Magowie');
   for(const u of f.units.filter(u=>live(u)&&u.magic)){
    const details=[...ownMagic(u),preparation(u)].filter(Boolean);
    if(details.length)add(panel,'p',u.id+' · '+details.join(' '));
   }
   add(panel,'p','Tarcza między magiem a celem zatrzymuje pocisk także po własnej stronie. Hak lub pchnięcie przerywa przygotowanie, jeśli przesunie maga.');
  }
  const person=byId.get(inspected);
  if(person&&live(person)){
   const card=add(root,'section','','preview');
   card.setAttribute('aria-label','Wyposażenie postaci');
   add(card,'h2','Wyposażenie: '+person.id).dataset.weaponHeading='true';
   add(card,'p',weaponText(weapons[person.weapon]));
   if(moraleMode){
    add(card,'p',person.hp+' PŻ · '+person.armor+' pancerza');
    if(moraleText(person))add(card,'p',moraleText(person));
   }
   if(magicMode) {
    const group=groupIdentity(f,person);
    if(group)add(card,'p',group.mark+' · '+group.name);
    for(const line of [...ownMagic(person),preparation(person)].filter(Boolean))add(card,'p',line);
   }
   if(isNew)for(const line of characterLines(person))add(card,'p',line);
  }
  const threatBar=add(root,'section','','threats');
  threatBar.setAttribute('aria-label','Podgląd zasięgu');
  add(threatBar,'p',threat?'Podświetlony zasięg broni: '+threat+'. To nie zapowiedź celu.':'Możesz pokazać zasięg wybranego przeciwnika.');
  if(threat)control(threatBar,'Ukryj zasięg',()=>{threat=null;render('[data-range]');});
  if(!f.finish)for(const u of f.units.filter(u=>live(u)&&u.side==='enemy')){
   const b=control(threatBar,(magicMode&&u.magic?'Zasięg broni: ':'Zasięg: ')+u.id,()=>{threat=threat===u.id?null:u.id;render('[data-range="'+u.id+'"]');});
   b.dataset.range=u.id;b.setAttribute('aria-pressed',String(threat===u.id));
  }
  const boardViewport=add(root,'div','','board-viewport');
  const board=add(boardViewport,'section','','board');
  board.setAttribute('aria-label','Plansza sześciokątów');
  const maxX=Math.max(...f.cells.map(p=>p.q+p.r/2)), maxR=Math.max(...f.cells.map(p=>p.r));
  board.style.width=(maxX*94+92)+'px';board.style.height=(maxR*68+91)+'px';
  const route=new Set([...(selected?.route??[]),selected?.effect?.to,selected?.effect?.actorTo].filter(Boolean));
  for(const p of f.cells){
   const u=field.get(p.id),move=available.get(p.id), classes=['hex',u?.side,reach.has(p.id)?'reach':'',route.has(p.id)?'route':'',u?.id===f.active?'active':''].filter(Boolean).join(' ');
   const el=move?control(board,'',()=>aim(move)):u?control(board,'',()=>{inspected=u.id;render('[data-weapon-heading]');}):add(board,'div');
   const marker=comboMode?(cellMarker(p,f.tick)??unitMarker(u)):null, wall=p.obstacle&&marker?.mark!=='K';
   el.className=classes+(wall?' obstacle':'');
   if(marker){el.style.boxShadow='inset 0 0 0 3px #f1ac62';if(!u)el.style.background='#543925';}
   if(wall){el.style.border='2px dashed currentColor';el.style.fontWeight='700';}el.dataset.hex=p.id;el.style.left=((p.q+p.r/2)*94)+'px';el.style.top=(p.r*68)+'px';
   const group=magicMode?groupIdentity(f,u):null;
   const state=u?[u.id,(u.side==='player'?'nasi':'wróg'),u.hp+' PŻ',u.armor+' pancerza',weapons[u.weapon]?.name??u.weapon].filter(Boolean):[];
   el.setAttribute('aria-label',[move?'Podgląd kroku':u?'Wyposażenie '+u.id:null,coord(p.id),marker?marker.text:null,wall?'przeszkoda, pole niedostępne':null,...state,u&&facingText(u.facing)?'zwrot '+facingText(u.facing):null,terrainText(p),group?group.mark+' · '+group.name:null,moraleMode&&u?moraleText(u):null,magicMode&&u?preparation(u):null,reach.has(p.id)?'w zasięgu '+threat:null].filter(Boolean).join(' · '));
   add(el,'span',coord(p.id)+(u&&facingText(u.facing)?' '+facingText(u.facing):'')+(group?' · '+group.mark:'')+(marker?' · '+(u?marker.mark:marker.label):wall?' · skała':'')+(reach.has(p.id)?' · zasięg':'')+(p.moveCost>1?' · '+p.moveCost+' PA':''),'coord');
   if(terrainText(p))add(el,'span',terrainText(p));
   if(u){
    add(el,'strong',u.id);
    const preparing=magicMode&&u.magic?.preparing;
    if(preparing){
     const badge=add(el,'span','Skupia '+preparing.turnsRemaining+' · zas. '+preparationRange(preparing,{compact:true}));
     badge.dataset.preparationBadge='true';badge.title='Zasięg: '+preparationRange(preparing)+'.';badge.style.whiteSpace='nowrap';badge.style.fontSize='10px';
    }
    if(moraleMode){
     el.style.padding='12px 5px';
     el.style.gap='1px';
     const morale=add(el,'span',moraleText(u));
     morale.dataset.moraleLabel='true';
     morale.style.whiteSpace='nowrap';
     const vitals=add(el,'span',u.hp+' PŻ · '+u.armor+' panc.');
     vitals.style.whiteSpace='nowrap';
    }else add(el,'span',u.hp+' PŻ · '+u.armor+' pancerza');
    if(!preparing)add(el,'span',weapons[u.weapon]?.name??u.weapon);
   }
  }
  const choices=add(root,'section','','choices');choices.setAttribute('aria-label','Rozkazy');
  add(choices,'h2','Rozkazy');
  const active=byId.get(f.active);
  if(active?.cooldownAt>f.tick)add(choices,'p','Włócznię można nastawić od czasu '+active.cooldownAt+'.');
  if(active?.braceUntil>f.tick)add(choices,'p','Włócznia nastawiona do czasu '+active.braceUntil+'.');
  for(const c of actions){
   const d=g.preview(c);
   const position=vantageLines(f,d.position,coord,d.action.odds);
   const summary=isNew?decisionSummary(f,d,{counterattack,magic:magicMode,combo:comboMode}):[...(position.length&&c.odds?[pct(c.odds)]:[]),...position].join(' · ');
   const b=control(choices,'Podgląd: '+actionName(c)+(c.cost?' · '+c.cost+' PA':'')+(summary?' · '+summary:''),()=>aim(c));b.dataset.order=String(g.idFor(c));b.dataset.kind=c.type;
  }
  if(selected){
   const preview=add(previewSlot,'section','','preview');preview.setAttribute('aria-label','Podgląd rozkazu');preview.setAttribute('aria-live','polite');
   const d=selected,c=d.action;
   add(preview,'h2','Podgląd: '+actionName(c)).dataset.previewHeading='true';
   if(d.route.length)add(preview,'p','Trasa: '+d.route.map(coord).join(' → '));
   if(c.type==='undo')add(preview,'p','Wrócisz do stanu sprzed ostatniego próbnego kroku.');
   else if(c.type==='end')add(preview,'p','Niewydane PA przepadają. Kolej przechodzi dalej.');
   else add(preview,'p','Koszt: '+d.cost+' PA. Po zatwierdzeniu: '+poolText(d.remaining)+'.');
   if(c.type==='attack'){
    const a=byId.get(c.actor),target=byId.get(c.target);
    if(a&&target){const at=id=>f.cells.find(cell=>cell.id===id);const span=distance(at(a.at),at(target.at));add(preview,'p','Odległość do celu w polach: '+span+'.');}
   }
   if(magicMode)for(const line of spellLines(d))add(preview,'p',line);
   if(comboMode)for(const line of comboReadout(f,d))add(preview,'p',line);
   for(const line of positionLines(d))add(preview,'p',line);
   const interruption=magicMode&&interruptionLine(d,byId.get(c.target));if(interruption)add(preview,'p',interruption);
   if(c.odds)add(preview,'p',pct(c.odds));
   if(moraleMode){const n=numbersText(d.numbers??d.effect?.numbers);if(n)add(preview,'p',n);for(const risk of d.moraleRisk??[]){const line=nearBreakText({id:risk.actor,nearBreak:risk});if(line)add(preview,'p',line);}}
   if(isNew&&counterattack&&c.type==='attack')add(preview,'p',d.counterattack?'Kontratak: '+d.counterattack.actor+' (jeśli przeżyje) · '+pct(d.counterattack.odds)+'.':'Bez kontrataku.');
   for(const r of c.reactions??[])add(preview,'p',isNew?moveRiskLine(r):(r.kind==='entry'?'Cios przy wejściu w zasięg włóczni — ':'Cios przy odejściu — ')+r.actor+': '+pct(r.odds)+'. Pełne trafienie zatrzyma ruch. Draśnięcie nie zatrzyma.');
   if(d.irreversible||c.type==='end'||c.type==='special'){
    add(preview,'p',c.reactions?.length?'Po zatwierdzeniu i ujawnieniu odpowiedzi wroga nie cofniesz tego kroku.':'Po zatwierdzeniu nie wrócisz do wcześniejszych kroków.').className='warning';
   }else if(c.type==='move'){
    add(preview,'p','Tego kroku jeszcze nie wykonano. Po wykonaniu możesz go cofnąć, o ile gra nadal pokazuje Cofnij próbny krok i działania od niego.');
   }
   control(preview,'Anuluj podgląd',()=>{selected=null;render('[data-order]');});
   control(preview,'Zatwierdź: '+actionName(c),()=>{const before=g.fact().events.length;g.order(c);latestStart=c.type==='undo'?null:before;selected=null;render('[data-ap]');}).dataset.confirm='true';
  }
  const log=add(root,'section');log.setAttribute('aria-label','Dziennik walki');
  add(log,'h2',isNew&&latestStart!==null?'Ostatni rozkaz i odpowiedzi':'Dziennik walki');
  const recent=isNew?responseEvents(f.events,latestStart):f.events.slice(-12);
  for(const event of recent.filter(e=>!f.finish||e.type!=='groupOrder'))add(log,'p',comboMode&&/^(bridge|embers|fracture|combo)/.test(event.type)?comboEvent(g,event):moraleMode?moraleEventLine(g,event):g.explain(event));
  const history=finalGroupHistory(g,f);
  if(history.length){
   const recap=add(root,'section');recap.setAttribute('aria-label','Zmiany rozkazów oddziałów');
   add(recap,'h2','Zmiany rozkazów oddziałów');
   for(const row of history)add(recap,'p',row);
  }
  if(magicMode&&f.finish){
   const recap=add(root,'section');recap.setAttribute('aria-label','Przebieg czarów');
   add(recap,'h2','Przebieg czarów');
   const rows=magicJournal(g,f.events,comboMode?comboEvent:undefined);
   for(const row of rows.length?rows:['Nie użyto czarów.'])add(recap,'p',row);
  }
  const toFocus=focus&&root.querySelector(focus);
  if(toFocus){if(!toFocus.matches('button'))toFocus.tabIndex=-1;toFocus.focus({preventScroll:!toFocus.dataset.previewHeading&&!toFocus.dataset.weaponHeading});}
 };
 render();
 return g;
}
module.exports={boot,decisionSummary,moveRiskLine,pct,poolText,coord,positionLines,characterLines,responseEvents,positionalSummary,moraleEventLine};
