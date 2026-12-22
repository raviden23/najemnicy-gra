'use strict';
const icons=require('./hex-art-lorc.cjs');
const {paintTerrain,decorationNames}=require('./hex-table-terrain.cjs');
const iconKeys={sword:'broadsword',bow:'bowman',pike:'spears',dagger:'plain-dagger',hammer:'hammer-drop',hook:'spear-hook'};
const live=u=>u&&u.hp>0&&!u.escaped&&!u.retreated;
const directions=['w prawo','w górę i w prawo','w górę i w lewo','w lewo','w dół i w lewo','w dół i w prawo'];
const pos=s=>String(s).split(',').map(Number);
const hexDistance=(a,b)=>{const [q,r]=pos(a),[x,y]=pos(b);return Math.max(Math.abs(q-x),Math.abs(r-y),Math.abs(q-x+r-y));};
function mapChoices(f,legal,armed){
 const targets=new Map(),self=[];
 if(!armed||f.finish)return {targets,self};
 const units=new Map(f.units.map(u=>[u.id,u]));
 for(const c of legal){
  const at=c.type==='move'?c.to:c.target?units.get(c.target)?.at:c.to;
  if(!at){self.push(c);continue;}
  if(!targets.has(at))targets.set(at,[]);
  targets.get(at).push(c);
 }
 return {targets,self};
}
function mount({root,g,scenes,open,ui,shot,shotReplay,tableDecorations=true}){
 const {coord,label,summary,marker,unitMarker,prep,spellLines,positionLines,groupOrders}=ui;
 const document=root.ownerDocument??globalThis.document;
 const health=new Map(g.fact().units.map(u=>[u.id,u.hp]));
 let armed=null,selection=null,previous=null,events=[],lastFocus=null,returnFocus=null;
 const css=(el,style)=>{Object.assign(el.style,style);return el;};
 const add=(parent,tag,text='',cls='')=>{const e=document.createElement(tag);e.className=cls;e.textContent=text;parent.append(e);return e;};
 const btn=(parent,text,fn,cls='')=>{const b=add(parent,'button',text,cls);b.type='button';b.addEventListener('click',fn);return b;};
 const icon=(parent,unit,key)=>{const wrap=add(parent,'span','','piece-icon');wrap.setAttribute('aria-hidden','true');const d=icons[key??(unit?.magic?'wizard-staff':iconKeys[unit?.weapon])]??icons.broadsword;wrap.innerHTML='<svg viewBox="0 0 512 512" focusable="false"><path fill="currentColor" d="'+d+'"></path></svg>';return wrap;};
 const choose=c=>{const f=g.fact();returnFocus=c.type==='move'?c.to:c.target?f.units.find(u=>u.id===c.target)?.at:c.to??f.units.find(u=>u.id===f.active)?.at;selection=c;render();root.querySelector('[data-table-preview]')?.focus();};
 const commit=c=>{const old=g.fact();previous=old;g.order(c);events=g.fact().events.slice(old.events.length);selection=null;armed=g.fact().active;lastFocus=g.fact().units.find(u=>u.id===armed)?.at;render();};
 const caption=(f,c)=>{const d=g.preview(c);const damage=d.directDamage;
  const losses=damage?['Pełny cios: pancerz −'+damage.hit.armorLoss+' / PŻ −'+damage.hit.hpLoss+'; draśnięcie: pancerz −'+damage.graze.armorLoss+' / PŻ −'+damage.graze.hpLoss+' (przed efektami specjalnymi).']:[];
  return [summary(f,d),...losses,...(d.effect?positionLines(d):[]),...(d.route.length?['Trasa: '+d.route.map(coord).join(' → ')]:[])].filter(Boolean);};
 function render(){
  const f=g.fact(), legal=g.actions(), units=new Map(f.units.map(u=>[u.id,u])), occupancy=new Map(f.units.filter(live).map(u=>[u.at,u]));
  if(armed!==f.active)armed=null;
  root.replaceChildren();root.className='hex-mockup';root.dataset.gameMode='table';
  const head=add(root,'header','','table-head');
  add(head,'h1',f.name);
  const chooseBattle=add(head,'details','','battle-select');add(chooseBattle,'summary','Bitwy');
  for(const s of scenes)btn(chooseBattle,'Rozpocznij osobno: '+s.name,()=>open(s));
  const order=add(root,'section','','table-queue');
  order.setAttribute('aria-label','Kolejka obu stron');
  const active=units.get(f.active);
  if(active)add(order,'span',active.id+' · '+ui.pool(f.ap),'queue-current').dataset.ap='true';
  let firstActive=true;for(const x of f.queue){const u=units.get(x.id);const q=add(order,'span','','queue-piece '+u.side);icon(q,u);q.title=x.id+' · '+x.tick;q.setAttribute('aria-label',q.title);if(x.id===f.active&&firstActive){q.setAttribute('aria-current','step');firstActive=false;}}
  const groupFor=new Map();
  const publicGroups=(f.enemyGroups??[]).filter(gr=>typeof gr.movement==='string'&&gr.movement);
  if(publicGroups.length&&!f.finish){
   const legend=add(root,'section','','table-group-legend');legend.setAttribute('aria-label','Jawne rozkazy oddziałów wroga');
   publicGroups.forEach((gr,index)=>{
    const nr=String(index+1),row=add(legend,'div','','table-group-row');
    add(row,'span',nr,'table-group-symbol').setAttribute('aria-hidden','true');
    add(row,'strong',gr.name+' — '+gr.order);
    add(row,'small',gr.movement);
    for(const id of gr.members??[])groupFor.set(id,{nr,name:gr.name});
   });
  }
  const painted=tableDecorations?paintTerrain(f):new Map();
  const legendRows=[f.cells.some(c=>c.obstacle)?'skała blokuje zwykłe wejście':null,f.cells.some(c=>c.lowWall)?'murek osłabia strzał':null,f.cells.some(c=>c.elevation)?'wzniesienie wpływa na strzał':null].filter(Boolean);
  if(painted.size||legendRows.length){
   const legend=add(root,'section','','table-terrain-legend');legend.setAttribute('aria-label','Legenda terenu');
   if(painted.size){
    add(legend,'strong','Dekoracja:');
    for(const key of ['puddle','gravel']){
     add(legend,'span','','table-terrain-swatch table-decor-'+key).setAttribute('aria-hidden','true');
     add(legend,'span',decorationNames[key]);
    }
    add(legend,'span','· bez wpływu na ruch i strzał.');
   }
   if(legendRows.length)add(legend,'span','Zasady: '+legendRows.join('; ')+'.');
  }
  const play=add(root,'section','','table-play');
  const shell=add(play,'div','','table-field');
  const side=add(play,'aside','','table-side');
  const hud=add(side,'section','','table-hud');hud.setAttribute('aria-live','polite');
  const personal=add(side,'div','','table-actions');personal.setAttribute('aria-label','Rozkazy własnej postaci');
  const fields=add(shell,'div','','table-board');fields.setAttribute('aria-label','Plansza sześciokątów');
  const maxX=Math.max(...f.cells.map(p=>p.q+p.r/2)),maxR=Math.max(...f.cells.map(p=>p.r));
  const wide=maxX+1, tall=maxR*.75+1;fields.style.aspectRatio=wide+'/'+tall;
  fields.style.setProperty?.('--fit',String(wide/tall));
  const indexed=mapChoices(f,legal,armed===f.active&&armed!==null), {targets}=indexed;
  const prepTiles=new Set();
  const mag=f.units.filter(u=>live(u)&&u.magic?.preparing);
  for(const u of mag)for(const p of f.cells){
   const prepare=u.magic.preparing,d=hexDistance(u.at,p.id);
   const high=f.cells.find(x=>x.id===u.at)?.elevation??0,low=p.elevation??0;
   if(d<=(prepare.baseRange??prepare.range)||(prepare.baseRange!=null&&high>low&&d<=prepare.range))prepTiles.add(p.id);
  }
  const selectedView=selection?g.preview(selection):null,route=new Set(selectedView?.route??[]);
  const ray=new Set(selectedView?.projectileLine??[]), intercepts=new Map((selectedView?.position?.intercepts??[]).filter(x=>Number.isFinite(x.chancePct)&&x.chancePct>0&&x.chancePct<=100).map(x=>[x.at,x]));
  if(selectedView?.effect?.to)route.add(selectedView.effect.to);
  const oldBy=new Map(previous?.units.map(u=>[u.id,u])??[]);
  const hitAt=new Map();
  for(const e of events){
   const u=units.get(e.target??e.actor),old=oldBy.get(e.target??e.actor),at=e.at??e.to??(live(u)?u.at:old?.at);
   if(!at)continue;
   const text=e.type==='attack'?(e.outcome==='miss'?'Pudło':e.hpLoss?'−'+e.hpLoss+' PŻ':e.armorLoss?'−'+e.armorLoss+' panc.':'Trafienie'):e.type==='broken'||e.type==='flee'?'Odwrót':e.type==='spellPrepare'?'Skupienie':e.type==='spellCast'?'Czar':e.type==='comboDamage'||e.type==='collision'?(e.hpLoss?'−'+e.hpLoss+' PŻ':'Zderzenie'):null;
   if(text){if(!hitAt.has(at))hitAt.set(at,[]);hitAt.get(at).push(text);}
  }
  function detail(c){const title=add(hud,'strong',label(c));for(const row of caption(f,c))add(hud,'p',row);return title;}
  const terrainCost=p=>p.obstacle?'Przeszkoda dla zwykłego kroku.':Number.isFinite(p.moveCost)?'Koszt podłoża: '+p.moveCost+' PA.':'';
  const decorationNote=p=>painted.has(p.id)?decorationNames[painted.get(p.id)]+' · dekoracja, bez wpływu na ruch i strzał.':'';
  function inspect(u,p){hud.replaceChildren();add(hud,'strong',u.id+' · '+(u.side==='player'?'nasi':'wróg'));if(armed&&active&&!f.finish&&u.id!==active.id&&!(targets.get(u.at)?.length)){add(hud,'p','Brak legalnego rozkazu na tę postać.');if(u.side!==active.side&&!g.reach(active.id).includes(u.at))add(hud,'p','Poza zasięgiem zwykłego ciosu '+active.id+'.');}for(const row of [decorationNote(p),terrainCost(p),...ui.character(u)])if(row)add(hud,'p',row);}
  function focusCell(p,u,choices){
   if(selection)return;
   if(u&&choices.length===0){inspect(u,p);return;}
   hud.replaceChildren();const footing=ui.ground(p);add(hud,'small',coord(p.id)+' · '+footing.label);
   for(const row of [decorationNote(p),terrainCost(p)])if(row)add(hud,'p',row);
   for(const c of choices)detail(c);
  }
  for(const p of f.cells){
   const u=occupancy.get(p.id),cs=targets.get(p.id)??[],ground=ui.ground(p),mk=marker(p,f.tick)??(u?unitMarker(u):null);
   const stray=intercepts.get(p.id);
   const group=u?.side==='enemy'?groupFor.get(u.id):null;
   const direction=directions[u?.facing];
   const terrainFacts=[p.lowWall?'niski murek':null,Number.isFinite(p.elevation)&&p.elevation!==0?'poziom '+p.elevation:null].filter(Boolean);
   const self=u?.side==='player'&&u.id===f.active;
   const canClick=cs.length>0||self||Boolean(u);
   const el=canClick?btn(fields,'',()=>{if(self){armed=u.id;selection=null;lastFocus=p.id;render();return;}if(cs.length===1){choose(cs[0]);return;}if(cs.length>1){hud.replaceChildren();add(hud,'strong',u?.id??coord(p.id));let first=null;for(const c of cs){detail(c);const option=btn(hud,'Wybierz: '+label(c),()=>choose(c));first??=option;}first?.focus?.();return;}if(u)inspect(u,p);}):add(fields,'div');
   const weaponClass=cs.some(c=>c.type!=='move')?'targetable':cs.length?'walkable':'';
   el.className=['table-hex','ground-'+ground.kind,weaponClass,prepTiles.has(p.id)?'spell-area':'',route.has(p.id)?'table-route':'',mk?'effect-field':'',ray.has(p.id)?'projectile-ray':'',stray?'projectile-intercept':'',self?'table-active':''].filter(Boolean).join(' ');
   el.dataset.hex=p.id;
   if(painted.has(p.id)){el.dataset.decor=painted.get(p.id);el.className+=' table-decor-'+painted.get(p.id);}
   if(cs.length){el.dataset.legalOrders=cs.map(c=>String(g.idFor(c))).join(' ');add(el,'span',weaponClass==='targetable'?'⊕':'·','table-choice-mark').setAttribute('aria-hidden','true');}
   if(self)el.dataset.selectUnit=u.id;
   el.title=[coord(p.id),ground.label,decorationNote(p),terrainCost(p)].filter(Boolean).join(' · ');
   el.setAttribute('aria-label',[self?'Wybierz '+u.id:u?u.id:null,coord(p.id),ground.label,decorationNote(p),terrainCost(p),...terrainFacts.filter(t=>t!==ground.label),group?.name,ray.has(p.id)?'Tor własnego strzału':null,stray?'Może przechwycić strzał: '+stray.chancePct+'%':null,direction?'Zwrot: '+direction:null,cs.length?'legalne: '+cs.map(label).join(', '):null,prepTiles.has(p.id)?'w zasięgu przygotowywanego czaru':null,mk?.text,u?prep(u):null].filter(Boolean).join(' · '));
   css(el,{left:((p.q+p.r/2)/wide*100)+'%',top:(p.r*.75/tall*100)+'%',width:(100/wide)+'%',height:(100/tall)+'%'});
   el.addEventListener?.('pointerenter',()=>focusCell(p,u,cs));el.addEventListener?.('focus',()=>focusCell(p,u,cs));
   if(ray.has(p.id))add(el,'span','•','table-ray-marker').setAttribute('aria-hidden','true');
   if(stray)add(el,'span',stray.chancePct+'%','table-intercept-marker').setAttribute('aria-hidden','true');
   if(p.lowWall)add(el,'span','▰','table-wall-glyph').setAttribute('aria-hidden','true');
   if(Number.isFinite(p.elevation)&&p.elevation!==0)add(el,'span',(p.elevation>0?'+':'')+p.elevation,'table-level').setAttribute('aria-hidden','true');
   if(u){
    const piece=add(el,'span','','table-piece '+u.side);icon(piece,u);
    const hp=add(piece,'span','','piece-hp');css(add(hp,'span'),{width:Math.min(100,100*u.hp/(health.get(u.id)||u.hp))+'%'});
    if(Number.isInteger(u.morale)){const morale=add(piece,'span','','piece-morale');css(add(morale,'span'),{width:u.morale+'%'});}
    if(ui.hasShield(u))icon(piece,u,'arrows-shield').className+=' piece-state';
    if(u.braceUntil>f.tick)icon(piece,u,'spears').className+=' piece-state piece-brace';
    if(u.magic?.preparing)icon(piece,u,'wizard-staff').className+=' piece-state piece-spell';
    if(direction){const arrow=add(piece,'span','▸','piece-facing');arrow.title='Zwrot: '+direction;arrow.setAttribute('aria-hidden','true');css(arrow,{transform:'rotate('+ui.facing(u.facing)+'deg)'});}
    if(group){const b=add(piece,'span',group.nr,'table-group-symbol table-piece-group');b.title=group.name;b.setAttribute('aria-hidden','true');}
    if(mk)add(piece,'span',mk.mark,'piece-combo');
    const old=oldBy.get(u.id);
    if(old&&old.at!==u.at&&piece.animate){const [q0,r0]=pos(old.at),[q1,r1]=pos(u.at),w=fields.clientWidth,h=fields.clientHeight;piece.animate([{transform:'translate('+((q0+r0/2-q1-r1/2)/wide*w)+'px,'+((r0-r1)*.75/tall*h)+'px)'},{transform:'translate(0,0)'}],{duration:220,easing:'ease-out'});}
   }else if(mk)add(el,'span',mk.mark,'piece-combo');
   const effects=(hitAt.get(p.id)??[]).slice(-3);
   if(effects.length){
    const stack=add(el,'span','','table-float-stack');
    for(const str of effects){
     const chip=add(stack,'span','','table-float');chip.title=str;chip.setAttribute('aria-label',str);
     add(chip,'span',str,'table-float-full');
     const short=str.replace(' PŻ','♥').replace(' panc.','◈');
     add(chip,'span',({'Pudło':'Pud.','Trafienie':'Cios','Odwrót':'Odw.','Skupienie':'Skup.','Zderzenie':'Zdr.'})[short]??short,'table-float-compact').setAttribute('aria-hidden','true');
    }
   }
   if(!selection&&p.id===(lastFocus??active?.at)&&legal.some(c=>c.type==='end')){
    const jump=btn(fields,'Przejdź do „Zakończ kolej”',()=>root.querySelector('[data-end-activation]')?.focus(),'table-turn-jump');
    jump.dataset.turnJump='true';
   }
  }
  if(f.finish){
   add(hud,'h2',f.finish==='win'?'Wygrana':'Przegrana');for(const item of ui.recaps(f))add(hud,'p',item);
   const history=ui.groupHistory(f);
   if(history.length){
    const section=add(hud,'section','','table-group-history');add(section,'h3','Zmiany rozkazów oddziałów');
    const list=add(section,'ol');for(const item of history)add(list,'li',item);
   }
  }
  else if(selection){
   const title=detail(selection);title.dataset.tablePreview='true';title.tabIndex=-1;
   add(hud,'p','Koszt: '+(selectedView.cost??0)+' PA.');
   btn(hud,'Zatwierdź: '+label(selection),()=>commit(selection),'table-confirm').dataset.confirm='true';
   btn(hud,'Anuluj',()=>{selection=null;lastFocus=returnFocus;render();});
  }else{add(hud,'h2',armed?'Wybierz pole albo cel':'Wybierz aktywną postać na planszy');if(armed)add(hud,'small','· pole ruchu   ⊕ legalny cel');if(mag.length)add(hud,'p','Obrys wskazuje zasięg przygotowanego czaru, nie jego cel.');}
  if(!f.finish){
   for(const c of legal.filter(x=>['end','undo','special'].includes(x.type))){const control=btn(personal,label(c),()=>choose(c));if(c.type==='end')control.dataset.endActivation='true';}
  }
  const notes=add(side,'details','','table-log');add(notes,'summary','Dziennik i informacje');
  const orders=groupOrders(f);
  if(orders.length)add(notes,'h3','Rozkazy oddziałów wroga');
  for(const row of orders)add(notes,'p',row);
  for(const u of f.units.filter(live))for(const row of ui.records(u))add(notes,'p',u.id+' · '+row);
  for(const e of (events.length?events:f.events.slice(-12)))if(!f.finish||e.type!=='groupOrder')add(notes,'p',ui.explain(e));
  const foot=add(root,'details','','table-credits');add(foot,'summary','Autorzy grafik');
  add(foot,'p','Ikony: Lorc, Game-icons.net, Creative Commons Uznanie autorstwa 3.0. Wyodrębniono jasne kontury z oryginalnych SVG.');
  for(const id of Object.keys(icons)){const a=add(foot,'a',id);a.href='https://game-icons.net/1x1/lorc/'+id+'.html';}
  const license=add(foot,'a','CC BY 3.0');license.href='https://creativecommons.org/licenses/by/3.0/';
  if(lastFocus){fields.querySelector?.('[data-hex="'+lastFocus+'"]')?.focus?.({preventScroll:true});lastFocus=null;}
 }
 const find=(game,id)=>game.actions().find(c=>game.idFor(c)===id);
 function preparePhoto(prefix,verify){
  if(!shotReplay)return false;
  const clone=shotReplay();
  for(const id of prefix){const c=find(clone,id);if(!c)return false;clone.order(c);}
  if(!verify(clone))return false;
  for(const id of prefix)g.order(find(g,id));
  return true;
 }
 if(shot==='wybor'){
  preparePhoto([4,8],test=>test.actions().some(c=>c.type==='move')&&test.actions().some(c=>c.target));
  armed=g.fact().active;
 }
 if(shot==='atak'&&shotReplay){
  const clone=shotReplay();
  // Walidowany prefiks legalnych wyborów; nie zatwierdza strzału z kadru.
  const witness=[5,10,13,20,22,29,29,23,30,32,38,38,35,42,5,42,5,42,5,53,53,11,13,42,5,20,22];
  if(witness.every(id=>{const c=find(clone,id);if(!c)return false;clone.order(c);return true;})){
   const c=find(clone,62),d=c?clone.preview(c):null;
   if(c?.type==='attack'&&d?.action?.actor==='Miran'&&d?.projectileLine?.length&&d.position?.intercepts?.length===2){
    for(const id of witness)g.order(find(g,id));selection=find(g,62);armed=g.fact().active;
   }
  }
 }
 if(shot==='atak'&&!selection){
  for(let i=0;i<36&&!g.fact().finish;i++){
   const list=g.actions();selection=list.find(c=>c.type==='attack')??null;
   if(selection){armed=g.fact().active;break;}
   const move=list.find(c=>c.type==='move'),end=list.find(c=>c.type==='end');
   // Zwykłe legalne rozkazy, neutralny najbliższy krok albo koniec.
   const dest=g.fact().units.filter(u=>u.side==='enemy'&&live(u));
   const closer=c=>Math.min(...dest.map(u=>hexDistance(c.to,u.at)));
   const me=g.fact().units.find(u=>u.id===g.fact().active);
   const step=move&&list.filter(c=>c.type==='move'&&closer(c)<closer({to:me.at})).sort((a,b)=>closer(a)-closer(b))[0];
   if(!step&&!end)break;g.order(step||end);
  }
 }
 if(shot==='czar'){
  if(!g.actions().some(c=>c.type==='prepare')){
   preparePhoto([4,8],test=>{
    const c=test.actions().find(c=>c.type==='prepare');
    if(!c)return false;
    test.order(c);return test.fact().units.some(u=>u.magic?.preparing);
   });
  }
  const c=g.actions().find(c=>c.type==='prepare');
  if(c){const a=g.fact();g.order(c);previous=a;events=g.fact().events.slice(a.events.length);armed=g.fact().active;}
 }
 if(shot==='koniec'){
  for(let i=0;i<110&&!g.fact().finish;i++){
   const a=g.fact();const c=g.actions().find(c=>c.type==='end');if(!c)break;
   g.order(c);previous=a;events=g.fact().events.slice(a.events.length);
  }
 }
 render();return g;
}
module.exports={mount,mapChoices};
