'use strict';
const core=require('./core.cjs');
const fld=require('./field.cjs');
const convoy=require('./convoy.cjs');
const lanes=require('./escort-view.cjs');
const hands=require('./busy-hands.cjs');
const pl=require('./pl.json');
const g4Pl=require('../app/pl.json').g4Battle;
const screen=require('./ford-screen.cjs');
const g4=(id,vars={})=>g4Pl[id].replace(/\{(\w+)\}/g,(_,k)=>String(vars[k]??''));
const trails=require('./trails.cjs');
const condition=require('./condition.cjs');
const {maxHp}=require('../shared/rules.cjs');
const t=(id,vars={})=>pl[id].replace(/\{(\w+)\}/g,(_,k)=>String(vars[k]??''));
const bar=(id,x,y,w,max,val,color)=>`<rect class="bt-bar-bg" x="${x}" y="${y}" width="${w}" height="4" rx="1"/><rect data-value="${id}" fill="${color}" x="${x}" y="${y}" width="${w*val/max}" height="4" rx="1"/>`;
const center=cell=>{const [x,y]=fld.coords[cell];return [52+(x+.5*(y&1))*86.6025,58+y*75];};
const poly='0,-48 41.55,-24 41.55,24 0,48 -41.55,24 -41.55,-24';
function stateLabel(u){
  return u.saved?t('saved'):u.hp<=0?t('down'):u.guarding?t('guarded'):u.ready?t('ready'):t('spent');
}
const firstMill=b=>b.offerId==='first-recover'&&b.missionId==='recover';
function cargoPurpose(b,at,u){
  if(!firstMill(b))return '';
  const carried=u&&fld.carried(b,u);
  return [...b.parcels.filter(p=>p.at===at),...(carried?[carried]:[])]
    .map(p=>p.id==='ledger'?t('millLedgerPurpose'):p.id==='seal'?t('millSealPurpose'):'').filter(Boolean).join(' · ');
}
function tip(u){const c=condition.status(u);return t('unitTip',{name:u.name,hp:u.hp,armor:u.equipment.durability,state:stateLabel(u),...c})+(c.shaken?' · '+t('frightTip'):'');}
function afterHit(e,u,b){
 const {hp,armor}=kit.afterHit(e,u);
 return localFord(b)?screen.say('cardAfterHit',{hp,armor}):t('cardAfterHit',{hp,armor});
}
function injury(e,b){
  const words=[];
  if(e.armor)words.push(localFord(b)?screen.say('attackArmor',{armor:screen.points(e.armor)}):t('lossArmor',{n:e.armor}));
  if(e.hp)words.push(localFord(b)?screen.say('attackHp',{hp:screen.points(e.hp)}):t('lossHp',{n:e.hp}));
  if(e.massShift)words.push(t('shellShift',e.massShift));
  if(e.down)words.push(t('drop'));else if(e.wound&&e.hp)words.push(t('riskWound'));
  if(e.stress)words.push(localFord(b)?screen.say('stressLost',{n:screen.points(e.stress)}):t('lossSpirit',{n:e.stress}));
  if(e.shaken?.length)words.push(t('rattled',{names:e.shaken.map(id=>core.unit(b,id).name).join(', ')}));
  if(e.stopped)words.push(t('impactGuard',{n:e.stopped}));
  return words.join(' · ')||t('none');
}
const hitKey={full:'hit',graze:'graze',miss:'miss'};
// Visible reach, not a prediction of the computer's next choice.
function threatsTo(b,foes,position){
  const direct=[],via=[];
  for(const x of foes){
    if(fld.reach(x,x.at,position)){direct.push(x);continue;}
    if(Object.entries(fld.routes(b,x)).some(([to,route])=>!route.breakAway&&fld.reach(x,to,position)))via.push(x);
  }
  return {direct,via};
}
// Public-only action availability: reason and UI both use the same legal order list.
function actionReason(b,id,type='attack',target=null,legal=core.legal(b)){
  const u=core.unit(b,id), p={name:u?.name};
  if(b.side!=='player')return g4('noActionEnemy');
  if(!u)return g4('cannotInspect');
  if(!fld.alive(u)||!u.ready)return g4('noActionSpent',p);
  if(b.active&&b.active!==id)return g4('noActionOther',{name:core.unit(b,b.active)?.name});
  if(type==='attack'&&b.active===id&&b.fordWithdrawal)return g4('noHitWithdraw',p);
  const available=legal.filter(c=>c.actor===id&&c.type===type);
  if(available.some(c=>!target||c.target===target))return null;
  if(type==='attack')return g4(target?'noHitDistance':'noHitAny',p);
  return g4('noGuard',p);
}
function attackChoices(b,id,legal=core.legal(b)){
 const why=actionReason(b,id,'attack',null,legal);
 const choices=legal.filter(x=>x.type==='attack'&&x.actor===id);
 if(why||!choices.length)return {text:why,targets:[]};
 const targets=choices.map(x=>core.unit(b,x.target));
 const names=targets.map(x=>screen.accusative(x.name)).join(', ');
 return {text:screen.say(targets.length===1?'attackOne':'attackMany',{names}),targets:targets.map(x=>x.id)};
}
function moveExplanation(b,cmd){
  const u=core.unit(b,cmd.actor), p=core.preview(b,cmd);
  const vars={name:u.name,to:cmd.to,cost:p.cost};
  const intro=g4('moveHeader',vars);
  if(cmd.type==='disengage')return intro+' '+t('release',vars)+' '+g4('moveEnds',vars);
  // A move preview is public. Re-evaluate only legal next orders; no draw, AI or dispatch.
  const snapshot=Object.fromEntries(Object.keys(b).filter(k=>k!=='seed').map(k=>[k,b[k]]));
  const ghost={...snapshot,active:u.id,fordWithdrawal:!!p.breakAway,
    units:b.units.map(x=>x.id===u.id?{...x,...p.after,at:cmd.to}:x)};
  const legal=core.legal(ghost);
  const names=k=>legal.filter(c=>c.actor===u.id&&c.type===k).map(c=>core.unit(ghost,c.target)?.name).filter(Boolean).join(', ');
  const targets=names('attack'),rescues=names('rescue');
  return [intro,targets?g4('moveAttack',{...vars,names:targets}):actionReason(ghost,u.id,'attack',null,legal),
    legal.some(c=>c.actor===u.id&&c.type==='guard')?g4('moveGuard',vars):'',
    rescues?g4('moveRescue',{...vars,names:rescues}):''].filter(Boolean).join(' ');
}
function roundStrip(b,api,risks){
  const {h}=api;
  const counts=Object.fromEntries(['player','enemy'].map(side=>[side,fld.standing(b,side).filter(u=>u.ready).length]));
  const next= b.side==='player'?(counts.enemy?'nextEnemy':counts.player>1?'nextSamePlayer':'nextRound'):
    counts.player?'nextPlayer':counts.enemy>1?'nextSameEnemy':'nextRound';
  const unit=b.active&&core.unit(b,b.active);
  const wave=convoy.reserve(b);
  const roster=(side)=>b.units.filter(u=>u.side===side).map(u=>{
    const ready=u.ready&&fld.alive(u),active=b.active===u.id;
    const label=g4(active?'inAction':ready?'ready':'unavailable',u),risk=risks.get(u.id);
    return '<span class="'+(active?'bt-g4-acting':ready?'bt-g4-ready':'bt-g4-spent')+'" title="'+h(label+(risk?' '+risk:''))+'" aria-label="'+h(label+(risk?' '+risk:''))+'" data-g4-ready="'+String(ready)+'">'+h(u.name)+
      (risk?' <small class="bt-g4-down-text">'+h(screen.say('possibleDownShort'))+'</small>':'')+'</span>';
  }).join('');
  const intents=b.hands?[]:localIntents(b).map(({v,aim})=>{
    const current=aim.target&&core.unit(b,aim.target),details=intentLine(b,v,aim),short=current?
      screen.say('intentPersonShort',{name:v.name,target:screen.accusative(current.name)}):
      aim.at?screen.say('intentCrossShort',{name:v.name,at:aim.at}):details;
    return '<span data-g4-intent="'+h(v.id)+'" title="'+h(details)+'" aria-label="'+h(details)+'">'+h(short)+'</span>';
  });
  return '<div class="bt-g4-round" data-g4-order><div class="bt-g4-turnline">'+
    '<strong data-g4-now>'+h(unit?g4('acting',unit):g4(b.side==='player'?'nowPlayer':'nowEnemy'))+'</strong><span>'+h(g4(next))+'</span></div>'+
    '<div class="bt-g4-rosters"><div data-g4-side="player" aria-label="'+h(g4('crew'))+'">'+roster('player')+'</div>'+
    '<div data-g4-side="enemy" aria-label="'+h(g4('foes'))+'">'+(roster('enemy')||'<span>'+h(g4('emptyFoes'))+'</span>')+'</div></div>'+
    '<p data-g4-round-sentence>'+h(g4('round',{r:b.round})+(wave?' '+g4('wave',{r:wave.round}):''))+'</p>'+
    (b.hands?'<p data-g4-plans>'+h('Rabusie polują na przewodników.')+'</p>':'')+(intents.length?'<div class="bt-g4-plan-row" data-g4-plans>'+intents.join('')+'</div>':'')+g4Pinned(b,h)+'</div>';
}
const g4MoveTypes=new Set(['move','disengage','pasteMove','return']);
const g4ActorTypes=new Set([...g4MoveTypes,'lead','coverAlly','guard','attack','rescue','relieve','pickup','deliver','handoff','relay']);
function g4EventText(b,e){
  const vars={...e,actor:core.unit(b,e.actor)?.name,target:core.unit(b,e.target)?.name,
    hp:e.effect?.hp??0,armor:e.effect?.armor??0,at:e.to||e.at,groups:e.escort?.join(', ')};
  if(b.hands&&e.type==='familyInterrupted')return eventLine(b,e).replace(/^Runda \d+: /,'');
  if(b.hands&&['familyPrepare','lead','coverAlly','familyWait'].includes(e.type))return eventLine(b,e);
  if(g4MoveTypes.has(e.type))return g4(e.type==='return'?'eventReturn':'eventMove',vars);
  if(e.type==='attack')return screen.attackSentence({...vars,hit:e.hit,escorts:e.ford?.targetEscort,wounded:e.ford?.targetWound,guiding:e.ford?.targetGuide})+(e.effect?.down?' '+g4('eventDown',vars):'');
  const id={familyStep:'eventFamily',familyCross:'eventCross',familyWait:'eventWait',fordReserve:'eventWave',
    guard:e.escort?.length?'eventGuardFamily':'eventGuard',rescue:'eventRescue'}[e.type];
  return id?g4(id,vars):eventLine(b,e);
}
function g4Pinned(b,h){
 const latest=new Map();
 for(const e of b.feed.slice().reverse()){
  if(e.round<b.round-1)break;
  if(core.unit(b,e.actor)?.side==='enemy'&&(g4ActorTypes.has(e.type)||e.type==='fordReserve')&&!latest.has(e.actor))latest.set(e.actor,e);
 }
 if(!latest.size)return '';
 return '<ul class="bt-g4-pinned" aria-label="'+h(screen.say('pinnedHeader'))+'">'+
   [...new Set([...screen.visibleHits(b),...latest.values()])].map(e=>{
     const fresh=screen.raiderFord(b)&&e.type==='attack',words=fresh?screen.hitDetails(b,e).line:g4EventText(b,e);
     return '<li data-g4-pinned="'+h(e.actor)+'" title="'+h(words)+'">'+h(words)+'</li>';
   }).join('')+'</ul>';
}
function g4Recent(b,api){
  const {h,icon}=api;
  const recent=b.feed.filter(e=>e.round>=b.round-1).slice().reverse();
  return '<aside class="bt-g4-events" aria-label="'+h(g4('recent'))+'" data-g4-events>'+
    '<div><strong>'+h(g4('recent'))+'</strong><button type="button" data-bt="log">'+icon('ScrollText',15)+' '+h(t('journal'))+'</button></div>'+
    (recent.length?'<ol>'+recent.map(e=>'<li data-g4-event="'+h(e.type)+'"'+(core.unit(b,e.actor)?.side==='enemy'?' class="bt-g4-foe-event"':'')+'><small>'+
      h(g4('eventRound',{r:e.round}))+'</small> '+h(g4EventText(b,e))+'</li>').join('')+'</ol>':'<p>'+h(g4('eventNone'))+'</p>')+'</aside>';
}
function g4LastResponse(b){
  const last=b.feed.findLastIndex(e=>g4ActorTypes.has(e.type)&&core.unit(b,e.actor)?.side==='player');
  return b.feed.slice(last+1).filter(e=>e.round>=b.round-1&&core.unit(b,e.actor)?.side==='enemy');
}
function placeImpact(x,y,w,busy,placed){
 // Fixed map coordinates; choose a low-overlap position without affecting hit testing.
 const height=60,choices=[[x,y-82],[x,y+29],[x+w/2+29,y-29],[x-w/2-29,y-29],[x-67,y-83],[x+67,y-83]];
 let best,score=Infinity;
 for(const [a,d] of choices){
   const left=Math.max(7,Math.min(833-w,a-w/2)),top=Math.max(7,Math.min(561-height,d));
   const box={left,top,right:left+w,bottom:top+height};
   const overlap=r=>Math.max(0,Math.min(box.right,r.right)-Math.max(box.left,r.left))*
     Math.max(0,Math.min(box.bottom,r.bottom)-Math.max(box.top,r.top));
   const cost=placed.reduce((a,r)=>a+overlap(r)*12,0)+busy.reduce((a,r)=>a+overlap(r)*3,0)+
     Math.hypot(left+w/2-x,top+height/2-y);
   if(cost<score){score=cost;best=box;}
 }
 placed.push(best);return best;
}
function g4Witnesses(b,h){
  const shown=g4LastResponse(b);
  const moves=new Map(),hits=new Map();
  for(const e of shown){
    if(g4MoveTypes.has(e.type)&&e.from&&e.to)moves.set(e.actor,e);
    if(e.type==='attack'&&e.to)hits.set(e.target,e);
  }
  const fresh=screen.visibleHits(b),showDetailed=screen.raiderFord(b);
  if(!moves.size&&!(showDetailed?fresh.length:hits.size))return '';
  const shape='<defs><marker id="bt-g4-event-arrow" markerWidth="7" markerHeight="7" refX="5" refY="3.5" orient="auto" markerUnits="strokeWidth"><path d="M0 0 L6 3.5 L0 7 z" fill="#ffd17a"/></marker></defs>';
  const arrows=[...moves.values()].map(e=>{
    const [x,y]=center(e.from),[u,v]=center(e.to),line=Math.hypot(u-x,v-y);
    if(!line)return '';
    const sx=x+(u-x)/line*21,sy=y+(v-y)/line*21,ex=u-(u-x)/line*26,ey=v-(v-y)/line*26;
    return '<g data-g4-enemy-move="'+h(e.actor)+'"><title>'+h(g4EventText(b,e))+'</title><path d="M'+sx+' '+sy+'L'+ex+' '+ey+'" class="bt-g4-arrow-edge"/>'+
      '<path d="M'+sx+' '+sy+'L'+ex+' '+ey+'" class="bt-g4-arrow-line" marker-end="url(#bt-g4-event-arrow)"/></g>';
  }).join('');
  const busy=b.units.filter(u=>u.at&&!u.saved).map(u=>{
    const [x,y]=center(u.at);return {left:x-25,right:x+25,top:y-23,bottom:y+23};
  }), placed=[];
  const impact=showDetailed?fresh.map(e=>{
    const [x,y]=center(core.unit(b,e.target).at||e.to),d=screen.hitDetails(b,e);
    const w=Math.ceil(Math.max(180,d.heading.length*13.4,d.effect.length*12.2)+20);
    const {left,top}=placeImpact(x,y,w,busy,placed),cx=left+w/2;
    const edgeX=Math.max(left+8,Math.min(left+w-8,x)),edgeY=y<top?top:top+60;
    return '<g class="bt-g4-hit bt-g4-hit-detailed" data-g4-enemy-hit="'+h(e.target)+'" data-g4-hit-round="'+e.round+'" aria-label="'+h(d.line)+'">'+
      '<title>'+h(d.line)+'</title><path d="M'+x+' '+y+' L'+edgeX+' '+edgeY+'"/>'+
      '<rect x="'+left+'" y="'+top+'" width="'+w+'" height="60" rx="8"/>'+
      '<text x="'+cx+'" y="'+(top+24)+'">'+h(d.heading)+'</text>'+
      '<text x="'+cx+'" y="'+(top+50)+'">'+h(d.effect)+'</text></g>';
  }).join(''):[...hits.values()].map(e=>{
    const face=core.unit(b,e.target),[x,y]=center(face?.at||e.to), label=g4(e.hit==='miss'?'markerMiss':'markerHit',{hp:e.effect?.hp??0});
    const w=e.hit==='miss'?70:44;
    return '<g class="bt-g4-hit" data-g4-enemy-hit="'+h(e.target)+'" transform="translate('+(x+3)+' '+(y-42)+')"><title>'+h(g4EventText(b,e))+'</title>'+
      '<rect x="'+(-w/2)+'" y="-15" width="'+w+'" height="25" rx="8"/><text y="3">'+h(label)+'</text></g>';
  }).join('');
  return '<g class="bt-g4-witness">'+shape+arrows+impact+'</g>';
}

function crossing(b,u){
  const mission=fld.mission(b),node=mission.objective;
  const next=mission.checkpoints.find(r=>r>=b.round);
  const holder=fld.standing(b,'player').find(x=>x.at===node);
  const front=fld.standing(b,'enemy');
  const blocking=front.find(x=>x.at===node);
  const held=holder?t('fordManned',{name:holder.name}):blocking?t('fordTaken',{name:blocking.name}):t('fordEmpty');
  const position=holder?.at||u?.at||node;
  const {direct,via}=threatsTo(b,front.filter(x=>x.ready),position);
  const near=front.slice().sort((a,z)=>fld.dist(a.at,node)-fld.dist(z.at,node))[0];
  const named=list=>list.map(x=>x.name+' '+x.at).join(', ');
  const risk=direct.length||via.length?
    t('fordThreatAt',{who:holder?.name||u?.name,hex:position})+
    (direct.length?' '+t('fordThreatDirect',{where:named(direct)}):'')+
    (via.length?' '+t('fordThreatVia',{where:named(via)}):''):
    near?t('fordThreatNear',{who:near.name,where:near.at,node,position}):t('fordThreatNone');
  if(convoy.active(b)){
    const moves=convoy.preview(b);
    if(localFord(b)){
      return {node,held,risk:'',next:localNext(b,moves),moves};
    }
    const road=convoy.explain(b),bins=new Map();
    for(const f of moves){
      const step=f.choices.find(x=>!x.reason)?.at;
      const uncovered=f.choices.filter(x=>x.reason==='escort').map(x=>x.at);
      const lost=!road[f.at].reachesBank?convoy.lastClosure(b,f.at):null;
      const why=step?'może ruszyć na '+step:
        lost?'poprzednia droga odcięta na '+lost.at+'; odcina '+lost.name+' ('+lost.position+')':
        !road[f.at].reachesBank?'brak ciągłej drogi do F (szczegóły na polach)':
        uncovered.length?'droga jest; brakuje eskorty przy '+uncovered.join(' lub '):'brak dostępnego kroku';
      const key=f.at+'|'+why,row=bins.get(key)||{at:f.at,why,nos:[]};
      row.nos.push(f.no);bins.set(key,row);
    }
    const text=[...bins.values()].map(({at,why,nos})=>(nos.length>1?'Grupy ':'Grupa ')+nos.join(', ')+(b.offerId==='first-ford'&&nos.includes(2)?' z Maryną':'')+' ('+at+'): '+why+'.');
    const intent=b.enemyId!=='swarm'?front.map(v=>{
      const aim=convoy.raidAim(b,v);return v.name+' → '+aim.at;
    }).join(', '):'';
    const clock='Przed zmrokiem: do R'+mission.limit+'.';
    return {node,held,risk:risk+(intent?' Kierunki odcięcia (nie kolejność). Wróg może odpowiedzieć po twojej czynności: '+intent+'.':''),next:clock+' '+text.join(' '),moves};
  }
  return {node,held,risk,next:next===undefined?'':t('fordNext',{round:next,node,held})};
}
function localFord(b){return !!convoy.moving?.(b);}
// The single objective sentence uses the same public choices as the family markers.
function localNext(b,moves){
  const guards=b.side==='player'?core.legal(b).filter(c=>c.type==='guard').map(c=>core.unit(b,c.actor)):[];
  const canCover=at=>guards.some(u=>u&&fld.dist(u.at,at)<=1);
  const best=f=>f.choices.find(x=>!x.reason)||f.choices.find(x=>x.reason==='escort'&&canCover(x.at))||
    f.choices.find(x=>x.reason==='escort')||f.choices.find(x=>x.reason==='enemy');
  const plans=moves.map(f=>({f,step:best(f)})).sort((a,z)=>a.f.no-z.f.no);
  const picked=plans.find(x=>x.step?.reason==='escort'&&canCover(x.step.at))||
    plans.find(x=>x.step?.reason==='escort')||plans.find(x=>x.step?.reason==='enemy')||plans.find(x=>x.step);
  if(!picked)return plans.length?'Rodziny nie mają teraz wolnego pola, na które mogą ruszyć.':'Wszystkie rodziny dotarły na drugi brzeg.';
  const {f,step}=picked;
  const ids=plans.filter(x=>x.f.at===f.at&&x.step?.at===step.at).map(x=>x.f.no);
  const list=ids.length>1?ids.slice(0,-1).join(', ')+' i '+ids.at(-1):String(ids[0]);
  const subject=(ids.length>1?'rodziny ':'rodzina ')+list;
  const subjectStart=subject[0].toUpperCase()+subject.slice(1);
  const route=' z pola '+f.at+' na pole '+step.at;
  if(step.reason==='escort'){
    const purpose='aby '+subject+(ids.length>1?' mogły':' mogła')+' ruszyć z pola '+f.at;
    if(!canCover(step.at))return 'Na polu '+step.at+' brakuje osłony, bez której '+subject+(ids.length>1?' nie ruszą':' nie ruszy')+' z pola '+f.at+'.';
    return 'Osłoń pole '+step.at+' rozkazem „Osłoń się”, '+purpose+'.';
  }
  if(step.reason==='enemy')return 'Rabuś na polu '+step.at+' blokuje przejście '+(ids.length>1?'rodzin ':'rodziny ')+list+' z pola '+f.at+'.';
  return subjectStart+(ids.length>1?' mogą':' może')+' ruszyć'+route+' pod koniec rundy, jeśli droga pozostanie wolna.';
}
function localIntents(b){
  return fld.standing(b,'enemy').map(v=>({v,aim:convoy.intent?.(b,v)})).filter(x=>x.aim);
}
function intentLine(b,v,aim){
  const target=aim.target&&core.unit(b,aim.target);
  const vars={name:v.name,target:target?screen.accusative(target.name):null,at:aim.at};
  const why=screen.targetReason(aim.escorts,aim.wounded);
  return target?screen.say(why?'intentWhy':'intentNoWhy',{...vars,why}):
    g4(aim.at?(aim.kind==='pressure'?'intentPosition':'intentCross'):'intentUnknown',vars);
}
function eventLine(b,e){
  if(!e)return t(b.enemyId==='swarm'?'beastWarning':({ford:'foePlan',recover:'recoverPlan',toll:'intercept',relief:'reliefWarning'})[b.missionId]);
  if(e.type==='familyInterrupted')return 'Runda '+e.round+': '+core.unit(b,e.foe)?.name+' przerwał prowadzenie rodziny '+e.no+' ('+core.unit(b,e.actor)?.name+').';
  if(e.type==='familyPrepare')return 'Rodzina '+e.no+' przygotowuje przejście przez nurt przy '+e.to+'.';
  if(e.type==='lead')return core.unit(b,e.actor)?.name+' prowadzi rodzinę '+e.group+' na '+e.to+'.';
  if(e.type==='coverAlly')return core.unit(b,e.actor)?.name+' osłania '+core.unit(b,e.target)?.name+'.';
  if(b.hands&&e.type==='familyWait')return 'Rodzina '+e.no+' czeka: '+(e.choices.some(c=>c.reason==='escort')?'potrzebuje przewodnika.':e.choices.some(c=>c.reason==='enemy')?'rabuś zagradza przejście.':'brak wolnej drogi do brzegu.');
  if(e.type==='familyDusk')return convoy.duskText(e);
  if(e.type==='familyWait'){
    const lost=e.round>=b.round-1?convoy.lastClosure(b,e.at,e.round):null;
    const former=e.choices.filter(c=>c.reason==='escort').slice(0,2).map(c=>c.at);
    const why=lost?'poprzednia droga odcięta na '+lost.at+'; odcina '+lost.name+' ('+lost.position+')':
      former.length?'brak eskorty przy '+former.join(', '):'brak ciągłej drogi do F';
    const group=b.feed.filter(x=>x.type==='familyWait'&&x.round===e.round&&x.at===e.at&&JSON.stringify(x.choices)===JSON.stringify(e.choices)).map(x=>x.no);
    return 'Runda '+e.round+': '+(group.length>1?'grupy '+group.join(', ')+' czekają':'grupa '+e.no+' czeka')+' na '+e.at+' ('+why+').';
  }
  if(e.type==='familyStep'||e.type==='familyCross')return 'Runda '+e.round+': grupa '+e.no+(e.type==='familyCross'?' weszła na drugi brzeg: ':' poszła ')+e.from+' → '+e.to+'.';
  if(e.type==='secured')return t('paidNow',{places:e.posts.join(', ')||t('noPosts'),best:e.best,total:b.progress.total});
  const name=core.unit(b,e.actor)?.name,target=core.unit(b,e.target)?.name;
  if(e.type==='attack'){
    const why=[e.ford?.targetEscort?.length?'osłona gr. '+e.ford.targetEscort.join(', '):'',e.ford?.targetWound?'rana':''].filter(Boolean).join(' / ');
    return t('eventHit',{name,target,kind:t(hitKey[e.hit]).toLowerCase(),damage:injury(e.effect,b)})+(why?' · cel: '+why:'');
  }
  if(e.type==='pasteMove')return t('pasteEvent',{name,from:e.from,to:e.to});
  if(e.type==='return')return t('eventReturn',{name,from:e.from,to:e.to});
  if(['pickup','relay','handoff','deliver'].includes(e.type)){
    const eventKey={pickup:'eventPickup',relay:'eventRelay',handoff:'eventPass',deliver:'eventDelivery'};
    return t(eventKey[e.type],{name,target,parcel:t(e.parcel)});
  }
  if(e.type==='relieve')return t('eventRelieve',{name,target,from:e.from,to:e.to});
  if(e.type==='guard')return t('eventGuard',{name})+(e.escort?.length?' Osłania gr. '+e.escort.join(', ')+'.':'');
  if(e.type==='rescue')return t('eventRescue',{name,target});
  if(e.type==='passed'||e.type==='blocked')return t(e.type==='passed'?'eventPassed':'eventBlocked',{name,node:fld.mission(b).objective,round:e.round});
  return t('eventMove',{name,from:e.from,to:e.to});
}
function journal(ctx){
  const {b,api}=ctx,{h,icon}=api;
  const items=b.feed.slice().reverse().filter((e,i,rows)=>e.type!=='familyWait'||!rows.slice(0,i).some(x=>x.type==='familyWait'&&x.round===e.round&&x.at===e.at&&JSON.stringify(x.choices)===JSON.stringify(e.choices))).map(e=>{
    const cmd=e.type==='attack'&&e.odds;
    const from=cmd?t('fromTo',e):'';
    const detail=cmd?t('roll',{...cmd,roll:e.roll+1})+(cmd.bonus?' '+t('atLeast',cmd):''):'';
    return `<li class="bt-log-row ${cmd?'bt-log-impact':''}"><small>${h(t('summaryRound',e))} ${h(from)}</small><span>${h(localFord(b)?g4EventText(b,e):eventLine(b,e))}</span>${detail?`<p>${h(detail)}</p>`:''}</li>`;
  }).join('');
  return `<aside class="bt-panel bt-ledger">
    <button type="button" data-bt="log">${icon('ArrowLeft',16)} ${t('backJournal')}</button>
    ${items?`<ol>${items}</ol>`:`<p>${t('journalEmpty')}</p>`}
  </aside>`;
}
function body(u,api){
  const p=condition.status(u),{h,icon}=api;
  const hint=t('bodyTip')+' '+t(condition.steady(u)?'heldShield':'endWarn')+(u.injury?' '+t('hurtTip'):'');
  return `<div class="bt-body" title="${h(hint)}" tabindex="0" aria-label="${h(hint)}">
    <span class="${p.shaken?'bt-warning':''}" data-morale="${p.morale}">${icon('HeartPulse',15)} ${h(t('heartLine',p))}</span>
    <span class="${p.tired?'bt-warning':''}" data-effort="${p.effort}">${icon('Wind',15)} ${h(t('effortLine',p))}</span>
    ${p.tired||p.shaken?`<small class="bt-warning">${p.tired?t('fatigueTip'):t('frightTip')}</small>`:''}
  </div>`;
}
function mathText(u,mod,after){
  const plus=x=>(x>=0?'+':'')+x;
  const parts=[];
  if(mod.keen)parts.push(t('shortMod',{name:t('modKeen'),points:plus(mod.keen)}));
  if(mod.exhaustion)parts.push(t('shortMod',{name:t('modTired'),points:plus(-mod.exhaustion)}));
  if(mod.stress)parts.push(t('shortMod',{name:t('modStress'),points:plus(-mod.stress)}));
  return t('formula',{hit:mod.hit,skill:plus(mod.skill),details:parts.length?', '+parts.join(', '):''})+
    (mod.limit!==null?' '+t('limit',{percent:mod.limit}):'')+' '+t('attackCost',{cost:after.effort-u.effort});
}
function effortLine(u,after,b){
  if(b&&localFord(b))return screen.say('attackTire',{old:u.effort,new:after.effort,threshold:condition.threshold(u)});
  return 'Wysiłek '+u.effort+' → '+after.effort+' · próg '+condition.threshold(u);
}
function effortAfterAttack(u,after,mod,b){
  const next=condition.focus({...u,effort:after.effort}).exhaustion;
  if(b&&localFord(b))return [mod.exhaustion?screen.say('tireImpact',{n:mod.exhaustion}):'',
    mod.stress?screen.say('nerveImpact',{n:mod.stress}):'',!mod.exhaustion&&next?screen.say('tireNext',{n:next}):''].filter(Boolean).join(' ');
  const now=[mod.exhaustion?'zadyszka −'+mod.exhaustion:'',mod.stress?'hart −'+mod.stress:''].filter(Boolean).join(' · ');
  const later=!mod.exhaustion&&next?'następny atak: zadyszka −'+next+' pp':'';
  return [now?'W tym rzucie: '+now+' pp':'',later].filter(Boolean).join('; ');
}
function nextAction(moves){
 const has=type=>moves.some(c=>c.type===type);
 if(has('rescue')&&has('pickup'))return 'Po ruchu: ratunek lub podniesienie. Możesz też się osłonić.';
 if(has('rescue')&&['deliver','relay','handoff'].some(has))return 'Ratunek albo ładunek: wybierz jedną czynność.';
 if(has('deliver'))return 'Po ruchu: oddaj ładunek lub osłoń się.';
 if(has('relay'))return 'Po ruchu: podnieś, podaj od razu lub osłoń się.';
 if(has('pickup'))return 'Po ruchu: podnieś ładunek lub osłoń się. Podasz w następnej aktywacji.';
 if(has('handoff'))return 'Po ruchu: przekaż ładunek lub osłoń się.';
 if(has('rescue'))return 'Po ruchu: ratuj sąsiada'+(has('attack')?', wybierz cel':'')+' lub osłoń się.';
 if(has('attack'))return 'Po ruchu: wybierz wroga lub osłoń się.';
 return 'Po ruchu: nie ma celu do ataku. Osłoń się.';
}
function card(u,api,selected,local){
  const {h,portrait}=api;
  return `<button type="button" class="bt-party-card ${selected?'bt-selected':''} ${u.ready?'':'bt-spent'}" data-pick="${h(u.id)}" aria-label="${h(tip(u))}" title="${h(tip(u))}" aria-pressed="${selected}">
    ${portrait(u,46)}<span><b>${h(u.name)}</b><small>${local?h(screen.say('shortHealth',{hp:u.hp,armor:u.equipment.durability})):`${api.icon('Heart',12)} ${u.hp} · ${api.icon('Shield',12)} ${u.equipment.durability}`}</small><em>${h(stateLabel(u))}</em></span>
  </button>`;
}
function token(u,api){
  const {h,portrait}=api;
  const portraitSvg=`<g transform="translate(${u.side==='enemy'?34:-34} -43) scale(${u.side==='enemy'?-1:1} 1)">${portrait(u,68)}</g>`;
  return `<g class="bt-token ${u.side==='enemy'?'bt-foe':'bt-ally'} ${u.hp?'':'bt-down'}">
    <ellipse cx="3" cy="21" rx="31" ry="9" fill="#12211f" opacity=".6"/>
    <path d="M-25 -9L-25 -22L0 -35L25 -22V-9" fill="none" stroke="currentColor" stroke-width="2.4"/>
    ${portraitSvg}
    <rect x="-33" y="12" width="66" height="23" rx="3" class="bt-bar-bg"/>
    <text class="bt-name" x="0" y="23">${h(u.name.slice(0,10))}</text>
    ${bar('hp',-29,26,44,maxHp(u.stats),u.hp,'currentColor')}
    ${bar('armor',-29,31,44,fld.armor(u).durability,u.equipment.durability,'#efca85')}
    <text x="23" y="34" class="bt-number">${u.hp}</text>
    ${!u.ready&&u.hp&&!u.guarding?'<path class="bt-used" d="M17 -26 l5 5 10 -12"/>':''}
    ${u.guarding?'<path class="bt-used" d="M18 -33h14v9q-1 6-7 9q-6-3-7-9z"/>':''}
    ${!u.hp?'<path class="bt-down-mark" d="M-9 -17h18M0 -26v18"/>':''}
  </g>`;
}
function moveAt(ctx,to){
  return ctx.moves.find(c=>c.to===to&&(ctx.paste?c.type==='pasteMove':c.type==='move'||c.type==='disengage'));
}
function pasteLine(b,c){
  const p=core.preview(b,c),u=core.unit(b,c.actor);
  return t('pasteForecast',{from:u.at,to:c.to,capacity:p.capacity,expires:p.expires})+
    (p.enemies.length?' '+t('pasteEnemies',{names:p.enemies.join(', ')}):' '+t('pasteShared'));
}
const kit=require('./podglad.cjs');
const nextReply=require('./reply.cjs');
function counted(n,one,few,many){
 return n+' '+(n===1?one:n%10>=2&&n%10<=4&&!(n%100>=12&&n%100<=14)?few:many);
}
function refusal(b,u,type,query,moves){
 const lookup={enemy:'noActionEnemy',spent:'noActionSpent',withdraw:'noHitWithdraw'};
 return kit.refusal(b,u,type,query,moves,localFord(b)?(k,vars)=>lookup[k]?g4(lookup[k],{name:u?.name,...vars}):undefined:undefined);
}
function cardMeasure(n,key){
 return counted(n,t(key+'One'),t(key+'Few'),t(key+'Many'));
}
function equipmentDetail(b,u,type,api){
 const x=kit.card(b,u),{h}=api;
 if(type==='weapon')return '<small class="bt-equipment-line" data-bt-weapon>'+h(t('cardWeapon',{
  damage:cardMeasure(x.damage,'cardDamage'),chip:cardMeasure(x.chip,'cardDamage'),effort:cardMeasure(x.effort,'cardEffort')}))+'</small>';
 const vars={stride:cardMeasure(x.baseStride,'cardMove'),mass:cardMeasure(x.mass,'cardWeight'),
   effort:cardMeasure(x.moveEffort,'cardPoint'),soft:cardMeasure(x.softExtra,'cardMovePoint')};
 const movement=t('cardArmorStride',vars).slice(0,-1);
 const heavy=x.moveEffort>0?t(x.softExtra?'cardArmorHeavy':'cardArmorEffort',vars).slice(0,-1):'';
 const trace=t('cardArmorTrace',vars);
 return '<small class="bt-equipment-line" data-bt-armor>'+h([movement,heavy,trace].filter(Boolean).join('; '))+ '</small>';
}
function missingWork(ctx){
 const {b,u,moves,api:{h}}=ctx;
 if(b.side!=='player')return '';
 const carrying=fld.carried(b,u), here=b.parcels.some(x=>x.at===u.at);
 const explain=(type,key)=>{const why=refusal(b,u,type,{},moves);return why?'<p data-bt-work-reason="'+type+'">'+h(t(key,{reason:why}))+'</p>':'';};
 return (carrying?explain('handoff','cardHandoff')+explain('deliver','cardDeliver'):
  here?explain('pickup','cardPickup')+explain('relay','cardRelay'):'')+
  (u.skills.includes('relieve')?explain('relieve','cardRelieve'):'');
}
function rescueHint(b,u,moves,dropped,api){
 if(!dropped.length)return '';
 const {h}=api,names=dropped.map(v=>v.name).join(', ');
 const first=localFord(b)?screen.say('urgent',{names}):t('cardRescueUrgent',{names});
 const why=refusal(b,u,'rescue',{},moves);
 return '<p class="bt-rescue-urgent" data-bt-rescue-urgent>'+h(why?t('cardRescueBlocked',{names,reason:why}):first)+'</p>';
}

const seedlessBoard=b=>Object.fromEntries(Object.keys(b).filter(k=>k!=='seed').map(k=>[k,b[k]]));
function replyPlan(state,u,moves,target){
  // The legacy hypothetical replies dispatch only non-roll commands on this snapshot.
  const b=seedlessBoard(state);
  const compact=b.parcels.length>0&&!moves.some(c=>c.type==='attack'&&c.target===target?.id);
  if(b.side!=='player'||(compact&&!moves.some(c=>c.to))||(!b.parcels.length&&b.missionId!=='ford'&&b.missionId!=='toll'&&!moves.some(c=>c.type==='attack'&&c.target===target?.id)))return null;
  const near=threatsTo(b,fld.standing(b,'enemy').filter(x=>x.ready),u.at);
  const reach=localFord(b)?'':'Zasięg na '+u.at+': '+near.direct.length+' teraz / '+near.via.length+' po ruchu.';
  const warning={prefix:'Przed atakiem',body:localFord(b)?screen.say('beforeAttack'):'Odpowiedź zależy od trafienia.',reach};
  const base=localFord(b)?null:lanes.steps(b);
  const known=c=>{
    if(b.parcels.length&&c?.to)return nextReply.exposure(b,c);
    if(compact)return {prefix:'',body:'',reach:''};
    const route=localFord(b)?null:lanes.project(b,u,c,base);
    const v=c&&nextReply.line(b,c);
    // The possible shot is the player's immediate alternative to guarding;
    // do not promise a response after that different choice.
    let when=reach;
    if(b.missionId==='toll'&&c?.to){
      const list=c.type==='disengage'?null:fld.opposed(b,u).filter(x=>fld.reach(u,c.to,x.at)).map(x=>x.at);
      when=list?list.length?t('fromHere',{cells:list.join(', ')}):t('outOfReach'):t('afterBreak');
    }
    if(v)return {...v,reach:when,route};
    if(localFord(b))return {prefix:nextReply.g4Prefix(c),body:screen.say('enemyQuiet'),reach:when,route};
    return {prefix:c?.type==='disengage'?'Po odejściu':c?.type==='return'?'Po powrocie i osłonie':c?.to?'Po ruchu i osłonie':'Po osłonie bez ruchu',
      body:'Brak natychmiastowej odpowiedzi.',reach:when,route};
  };
  const cell=new Map(), traces=new Map();
  for(const c of moves){
    if(c.to&&c.type!=='return')cell.set(c.to,known(c));
    if(c.trace)traces.set(c.trace,known(c));
    if(!compact&&c.type==='attack')cell.set(core.unit(b,c.target).at,{...nextReply.attackLine(b,c),reach:''});
  }
  return {compact,base,cell,traces,rest:known(moves.find(c=>c.type==='guard')),warning:target&&cell.get(target.at)?.attack?cell.get(target.at):warning};
}
function phrase(r){return r?r.prefix+': '+r.body:'';}
function familyArrow(h,key){
 const sentence=screen.say(key);
 return '<path class="bt-family-cut" d="M20 -22h11m-6-4l6 4-6 4" aria-label="'+h(sentence)+'" data-hint="'+h(sentence)+'"><title>'+h(sentence)+'</title></path>';
}
function mapHtml(ctx){
  const {b,api,u,moves,target,risks}=ctx,{h}=api;
  const terrain=fld.terrain(b),mission=fld.mission(b),objectives=fld.objectives(b),foes=fld.opposed(b,u).filter(x=>x.ready);
  const families=convoy.active(b)?convoy.preview(b):[];
  const local=localFord(b),intents=local&&!b.hands?localIntents(b):[];
  const witnesses=local?(screen.raiderFord(b)?
    [...g4LastResponse(b).filter(e=>e.type!=='attack'),...screen.visibleHits(b)]:g4LastResponse(b)):[];
  const road=b.convoy&&!local?convoy.explain(b):null;
  const paths=u&&!b.active?fld.routes(b,u):{};
  const html=fld.cells.map(c=>{
    const [x,y]=center(c);
    const actor=b.units.find(x=>x.at===c&&!x.saved&&x.hp>0)||b.units.find(x=>x.at===c&&!x.saved);
    const reach=actor&&moves.find(x=>x.target===actor.id&&x.type==='attack');
    const here=u?.at===c;
    const move=moveAt(ctx,c),bank=convoy.active(b)&&convoy.bank.includes(c),isGoal=bank||!b.convoy&&objectives.includes(c),wet=terrain.mud.includes(c),block=terrain.blocked.includes(c);
    const classes=['bt-hex',block&&'bt-water',wet&&'bt-mud',isGoal&&'bt-goal',bank&&'bt-bank',move&&'bt-open',reach&&'bt-danger',here&&'bt-current',target?.at===c&&'bt-focus'].filter(Boolean).join(' ');
    const baseTitle=actor?tip(actor):isGoal?t(b.missionId==='ford'?'objective':'atPost',{node:c}):block?t('river'):wet?t('mud'):t('free');
    const fordGate=b.missionId==='ford'&&isGoal&&!bank?crossing(b,u):null;
    const threats=intents.filter(({aim})=>aim.at===c||aim.target&&core.unit(b,aim.target)?.at===c);
    const approaches=!local&&b.enemyId!=='swarm'&&b.convoy?fld.standing(b,'enemy').filter(v=>convoy.raidAim(b,v).at===c):[];
    const group=families.filter(f=>f.at===c),follow=families.filter(f=>f.choices.find(x=>!x.reason)?.at===c);
    const gHint=local?(group.length?screen.say('groupAt',{at:c,groups:group.map(f=>f.no).join(', ')}):follow.length?(b.hands?'Krok rodziny nr '+follow.map(f=>f.no).join(', ')+' prowadzi na '+c+'.':screen.say('groupNext',{at:c,groups:follow.map(f=>f.no).join(', ')})):''):group.length?'Grupa '+group.map(f=>f.no).join(', ')+(b.offerId==='first-ford'&&group.some(f=>f.no===2)?' z Maryną':'')+' czeka tutaj.':follow.length?'Następny krok grupy '+follow.map(f=>f.no).join(', ')+'.':'';
    const cut=road?.[c];
    const adjacentCuts=cut&&!cut.reachesBank&&!cut.cuts.length&&!cut.water?fld.edges[c]
      .filter(at=>road[at].cuts.length).slice(0,3).map(at=>at+' — '+road[at].cuts.map(v=>v.name).join(', ')):[];
    const cutSuffix=adjacentCuts.length?' Obok odcięte: '+adjacentCuts.join('; ')+'.':'';
    const reason=cut?(cut.cuts.length?cut.cuts.map(v=>v.name+' ('+v.at+') '+(v.occupies?'zajmuje pole':'odcina sąsiednie pole (nie jest w zwarciu)')).join('; '):
       cut.water?'':!cut.reachesBank?'Stąd nie ma drogi do F.'+cutSuffix:!cut.covered?'Droga do F jest, ale tu brakuje eskorty.':'Droga do F jest; pole osłonięte.'):'';
    const answer=ctx.reply?.cell.get(c);
    const response=[phrase(answer),answer?.detail].filter(Boolean).join(' · ');
    const route=ctx.reply?.cell.get(c)?.route;
    const down=actor?.side==='enemy'&&!actor.hp?(local?screen.say('downEnemy'):'Leżący nie blokuje. Swoi mogą go uratować z sąsiedniego pola.'):'';
    const cutFirst=adjacentCuts.length?c+': brak drogi do F. Odcięte obok: '+adjacentCuts.join('; ')+'.':cut?.cuts.length?c+': '+reason:'';
    const situation=cutFirst||(move&&reason?'Teraz: '+reason:reason);
    const atGround=actor&&b.parcels.filter(p=>p.at===c).map(p=>t(p.id)).join(' + ');
    const purpose=cargoPurpose(b,c,actor);
    const homeGate=firstMill(b)&&mission.gates.player===c?t('millHomeGate',{at:c}):'';
    const title=[purpose,homeGate,atGround?atGround+' · na ziemi: '+c:'',...(down?[down,situation,baseTitle,response]:[baseTitle,response,situation]),bank?(local?screen.say('bankAt',{at:c}):'Brzeg docelowy F: '+c):'',gHint,...threats.map(({v,aim})=>intentLine(b,v,aim)),approaches.length?'Wrogowie kierują się tu: '+approaches.map(v=>v.name).join(', '):'',
    fordGate?.next,trails.extra(ctx,c,actor)].filter(Boolean).join(' · ');
    let info=move?(t(move.type==='disengage'?'release':'walk',{to:c,cost:paths[c]?.cost})+(paths[c]?.contact?' · '+t('walkTie'):'')):title;
    let fordRisk=false;
    const count=!local&&move&&answer?.sources?.length;
    if(move&&!local&&!answer?.sources){
      const simulated=b.missionId==='ford'||b.missionId==='toll'?{...b,units:b.units.map(x=>x.id===u.id?{...x,at:c}:x)}:null;
      const near=simulated?threatsTo(simulated,foes,c):null;
      fordRisk=!!(near&&(near.direct.length||near.via.length));
      const risk=near?near.direct.length:foes.filter(x=>fld.reach(x,x.at,c)).length;
      info+=(risk?' · '+t('readyRisk',{count:risk}):'')+
        (near?.via.length?' · '+t('readyRiskVia',{count:near.via.length}):'');
    }
    if(fordGate&&move)info=fordGate.next+' · '+info;
    if(move&&(bank||gHint))info=[bank?(local?screen.say('bankAt',{at:c}):'Brzeg docelowy F: '+c):'',gHint,info].filter(Boolean).join(' · ');
    if(move?.type==='pasteMove')info=pasteLine(b,move)+' · '+info;
    if(move&&paths[c]?.vein)info+=' · '+(b.parcels.length?'Ślad '+c+' → '+u.at+': nośność = ciężar w ruchu ('+fld.mass(b,u)+').':t('moveVein',{from:u.at,to:c,weight:fld.mass(b,u)}));
    if(move&&b.parcels.some(p=>p.at===c))info=trails.previewGround(b,c,u)+' · '+info;
    if(move&&reason&&!adjacentCuts.length&&!cut?.cuts.length)info+=' · Teraz: '+reason;
    if(move)info=[effortLine(u,core.preview(b,move).after,b),down,info].filter(Boolean).join(' · ');
    if(move&&answer&&b.missionId==='toll')info=answer.reach+' · '+info;
    if(move&&local){
      const publicBattle=seedlessBoard(b);
      const ghost={...publicBattle,units:b.units.map(x=>x.id===u.id?{...x,at:c}:x)};
      if(b.hands&&move.type!=='disengage'&&typeof u?.id==='string'){
        const lead=hands.options(ghost,core.unit(ghost,u.id),convoy.preview(ghost))
          .filter(x=>x.type==='lead').map(x=>x.group+' na '+x.to);
        if(lead.length)info+=' · Po tym ruchu można prowadzić rodziny: '+lead.join(', ')+'.';
      }
      if(!b.hands&&move.type!=='disengage'){
        const current=new Map(families.map(row=>[row.no,row.choices.find(x=>!x.reason)?.at]));
        const guarded={...ghost,units:ghost.units.map(x=>x.id===u.id?{...x,guarding:true,escortRound:b.round}:x)};
        const rows=convoy.preview(guarded).flatMap(row=>{
          const k=row.choices.find(x=>!x.reason);
          return k&&k.at!==current.get(row.no)?[screen.say('stepHypothetical',{no:row.no,step:k.at})]:[];
        });
        if(rows.length)info=rows.join(' ')+' '+info;
      }
      const by=new Map(intents.map(({v,aim})=>[v.id,intentLine(b,v,aim)]));
      const changed=b.hands?[]:localIntents(ghost).filter(({v,aim})=>by.get(v.id)!==intentLine(ghost,v,aim));
      if(changed.length)info+=' '+screen.say('statusBeforeReaction')+' '+changed.map(({v,aim})=>intentLine(ghost,v,aim)).join(' ');
    }
    if(move&&cutFirst)info=(route?'Przed ruchem: ':'')+cutFirst+' · '+info;
    else if(cutFirst)info=[cutFirst,...info.split(' · ').filter(s=>s!==cutFirst)].join(' · ');
    if(move&&(purpose||homeGate))info=[purpose,homeGate,info].filter(Boolean).join(' · ');
    // Przy zmianie drogi pierwszeństwo ma skutek ruchu, inaczej przyczyna postoju.
    if(route)info=route.detail+(route.opened?' · '+c+': już bez odcięcia.':'')+' · '+info;
    const risk=actor&&risks.get(actor.id);
    const legends=local?[
      risk||'',
      bank?g4('symbolBank'):'',
      move?g4('symbolOpen')+' '+g4('symbolDot'):'',here||target?.at===c?g4('symbolFocus'):'',
      reach?g4('symbolReach'):'',threats.length?screen.say('arrowThreat'):approaches.length?screen.say('arrowApproach'):'',
      group.length?g4('symbolStack',{n:group.length,at:c}):'',follow.length?g4('symbolFamily'):'',
      terrain.vein.includes(c)?g4('symbolStone'):'',
      terrain.soft?.includes(c)?g4('symbolSoft'):'',
      ...witnesses.filter(e=>g4MoveTypes.has(e.type)&&(e.from===c||e.to===c)||e.type==='attack'&&e.to===c)
        .map(e=>(e.type==='attack'&&screen.raiderFord(b)?screen.hitDetails(b,e).line:g4(e.type==='attack'?'symbolImpactNow':'symbolMoveNow')+' '+g4EventText(b,e))),
      actor&&!actor.hp?g4('symbolDown'):actor?.guarding?g4('symbolGuard'):actor&&!actor.ready?g4('symbolUsed'):''
    ].filter(Boolean):[];
    const occupancy=actor?screen.say(actor.hp?'unitOn':'unitDownOn',{at:c,name:actor.name}):'';
    const aims=threats.map(({v,aim})=>intentLine(b,v,aim));
    const surface=block?g4('symbolWater'):wet?g4('symbolMud'):!actor&&!bank&&!group.length&&!follow.length&&!threats.length&&!terrain.vein.includes(c)&&!terrain.soft?.includes(c)?g4('symbolGround'):'';
    const g4Label=[occupancy,...aims,down,gHint,move?moveExplanation(b,move):'',response,bank?screen.say('bankAt',{at:c}):'',...legends,surface].filter(Boolean).join(' ');
    const label=local?[occupancy||c,...aims,actor?tip(actor):'',gHint,down,move?moveExplanation(b,move):'',response,...legends,bank?screen.say('bankAt',{at:c}):'',trails.extra(ctx,c,actor),surface].filter(Boolean).join(' · '):
      [...new Set([c,...title.split(' · '),...info.split(' · '),...legends].filter(Boolean))].join(' · ');
    const hover=local?g4Label:info;
    const click=!!move||!!actor;
    return `<g transform="translate(${x} ${y})" class="${classes}" data-hex="${c}" data-hint="${h(hover)}" ${click?'role="button" tabindex="0"':purpose||homeGate||threats.length||group.length||follow.length?'tabindex="0"':''} aria-label="${h(label)}">
      <title>${h(label)}</title>
      <polygon class="bt-shape" points="${poly}"/>
      ${block?'<path class="bt-water-line" d="M-19 -4 q6-6 12 0t12 0t12 0M-12 5q6-5 12 0t12 0"/>':''}
      ${wet?'<path class="bt-reeds" d="M-8 9q3-10-4-17M-3 9q-1-16 4-23M2 9Q4-2 10-7M-14 10h29"/>':''}
      ${isGoal?`<polygon class="bt-flag-edge" points="${poly}"/>`:''}
      ${isGoal&&!actor&&!bank?'<path class="bt-flag" d="M-9 12v-35l25 6-25 9"/>':''}
      ${cut?.cuts.length?'<path class="bt-route-cut" d="M-25 -14l9 9m-9 0l9 -9" aria-hidden="true"/>':''}
      ${bank&&!local?'<text class="bt-bank-mark" x="24" y="-17" aria-hidden="true">F</text>':''}
      ${actor?token(actor,api):`<text class="bt-coord" x="0" y="26">${c}</text>`}
      ${risk?`<g class="bt-g4-down-risk" data-g4-down-risk="${h(actor.id)}" aria-label="${h(risk)}"><title>${h(risk)}</title><circle cx="-24" cy="16" r="13"/><text x="-24" y="22">!</text></g>`:''}
      ${trails.badge(ctx,c,actor)}
      ${threats.length?familyArrow(h,'arrowThreat'):''}
      ${approaches.length?familyArrow(h,'arrowApproach'):''}
      ${group.length?`<g class="bt-family-mark" aria-hidden="true"><rect x="-32" y="-26" width="21" height="14" rx="6"/><text x="-21.5" y="-15">×${group.length}</text></g>`:''}
      ${follow.length?'<path class="bt-family-step" d="M-33 -10v-12l6 6-6 6z" aria-hidden="true"/>':''}
      ${count?`<g class="bt-count-in-range" aria-hidden="true"><circle cx="19" cy="-17" r="10.5"/><text x="19" y="-11">${count}</text></g>`:''}
      ${fordRisk?'<g class="bt-ford-risk" aria-hidden="true"><path d="M20 -26l9 15H11Z"/><path d="M20 -22v4m0 2v1"/></g>':''}
      ${move&&!actor&&!isGoal&&!b.parcels.some(p=>p.at===c)&&!Object.values(mission.gates||{}).includes(c)?`<circle class="bt-point" r="${move.type==='disengage'?5:4}" cy="-4"/>`:''}
    </g>`;
  }).join('');
  return `<svg class="bt-grid" viewBox="0 0 840 568" role="group" aria-label="${h(t('board'))}">${html}${lanes.layer(b,families,ctx.reply,center)}${trails.traceLayer(ctx,center)}${local?g4Witnesses(b,h):''}</svg>`;
}
function targetInfo(ctx){
  const {b,u,api,moves,target:v}=ctx,{h,icon}=api;
  if(!v)return '';
  const c=moves.find(x=>x.type==='attack'&&x.target===v.id);
  const w=fld.weapon(v);
  const enemyDetails=localFord(b)?
    '<p>'+h(g4('enemyHealth',{...v,max:maxHp(v.stats),armor:v.equipment.durability}))+'</p><p>'+h(screen.say('enemyRange',{weapon:w.name,range:screen.fieldCount(w.range,w.min)}))+'</p><p data-g4-enemy-intent>'+h(intentLine(b,v,convoy.intent(b,v)))+'</p>':'';
  const header=`<div class="bt-target-head"><b title="${h(t('targetState',condition.status(v)))}">${h(v.name)} · ${h(v.at)}</b><span>${localFord(b)?h(screen.say('shortHealth',{hp:v.hp,armor:v.equipment.durability})):`${icon('Heart',12)} ${v.hp} · ${icon('Shield',12)} ${v.equipment.durability}`}</span><button type="button" data-bt="close" aria-label="${h(t('close'))}">${icon('X',17)}</button></div>`;
  const local=localFord(b),guard=local?g4Guard(ctx):'';
  if(!c)return header+enemyDetails+(local?'<div class="bt-g4-card-actions">'+g4Disabled(ctx,'attack',refusal(b,u,'attack',{target:v.id},moves))+guard+'</div>': `<p>${h(refusal(b,u,'attack',{target:v.id},moves))}</p>`);
  const {odds,effects,count,after,mod}=core.preview(b,c);
  const hint=odds.bonus?t(count===1?'safetyOne':'safety',{n:count,bonus:odds.bonus}):t(odds.eligible?'safetyRule':'noSafety');
  return header+enemyDetails+`<div class="bt-chances">${Object.keys(hitKey).map(k=>`<div><span>${t(hitKey[k])}</span><strong>${odds[k]}%</strong><span>${h(injury(effects[k],b)+(k==='miss'?'':' '+afterHit(effects[k],v,b)))}</span></div>`).join('')}</div>
    ${local?'<div class="bt-g4-card-actions">':''}
    <button type="button" class="bt-commit" data-bt="attack">${icon('Swords',18)} ${t('strike')}${local?' '+h(screen.accusative(v.name)):' · '+h(v.name)}</button>${local?guard+'</div>':''}
    <p class="bt-safety ${odds.bonus?'bt-positive':''}">${h(hint)}</p>
    <p class="bt-math bt-attack-effort" data-attack-effort title="${h(mathText(u,mod,after))}"><b>${h(effortLine(u,after,b))}</b>${effortAfterAttack(u,after,mod,b)?`<small>${h(effortAfterAttack(u,after,mod,b))}</small>`:''}</p>`;
}
function g4Disabled(ctx,type,reason){
  const {h,icon}=ctx.api;
  const hint='bt-g4-'+type+'-reason';
  return '<div class="bt-g4-no-action"><button type="button" disabled data-bt="'+type+'" aria-describedby="'+hint+'" title="'+h(reason)+'">'+
    icon(type==='attack'?'Swords':'ShieldCheck',18)+' '+h(t(type==='attack'?'strike':'guard'))+'</button><p id="'+hint+'" data-g4-reason="'+type+'">'+h(reason)+'</p></div>';
}
function g4Guard(ctx){
 const {b,u,moves,api}=ctx,{h,icon}=api;
 const guard=moves.find(x=>x.type==='guard');
 if(!guard)return g4Disabled(ctx,'guard',actionReason(b,u.id,'guard'));
 const p=core.preview(b,guard),groups=convoy.nearGroups(b,u);
 const why=b.hands?'Osłania tylko tę osobę.':groups.length?screen.say('guardGroup',{groups:groups.join(', ')}):screen.say('guardNoGroup');
 const response=ctx.reply?.rest?.body||screen.say('enemyQuiet');
 const extra=t('guardHint',{amount:p.stopped})+' '+why+' '+response;
 return '<div class="bt-g4-guard"><button type="button" data-bt="guard" title="'+h(extra)+'" aria-describedby="bt-g4-guard-copy bt-g4-guard-reply">'+icon('ShieldCheck',18)+' '+h(t('guard'))+
   '</button><p id="bt-g4-guard-copy" data-g4-guard-copy>'+h(b.hands?'Kończy kolej tej osoby bez ciosu.':screen.say('guardCost'))+'</p>'+
   '<p id="bt-g4-guard-reply" class="bt-g4-guard-reply" data-g4-guard-reply>'+h(response)+'</p><p class="bt-g4-guard-scope">'+h(why)+'</p></div>';
}
function g4FindTarget(ctx){
 const {b,u,moves,api}=ctx,{h,icon}=api;
 const {text,targets}=attackChoices(b,u.id,moves);
 if(!targets.length)return g4Disabled(ctx,'attack',text);
 const targetAt=core.unit(b,targets[0]).at;
 return '<div class="bt-g4-find"><button type="button" data-bt="attack-pick" data-target-at="'+h(targetAt)+'" aria-describedby="bt-g4-find-copy" title="'+h(screen.say('attackSelect'))+'">'+
   icon('Swords',18)+' '+h(t('strike'))+'</button><p id="bt-g4-find-copy" data-g4-targets>'+h(text)+'</p></div>';
}
function panel(ctx){
  const {b,api,u,moves,target}=ctx,{h,icon,portrait}=api,w=fld.weapon(u),a=fld.armor(u);
  const local=localFord(b),active=b.side==='player',guard=moves.find(x=>x.type==='guard');
  const rest=guard?core.preview(b,guard):null;
  const oversee=guard&&localFord(b)?convoy.nearGroups(b,u):[];
  const purpose=localFord(b)&&!b.hands?oversee.length?' Kończy aktywację bez ciosu. Tu możesz osłonić gr. '+oversee.join(', ')+' w tej rundzie.':
    ' Kończy aktywację bez ciosu. Tutaj żadna grupa nie ma kroku w zasięgu osłony.':'';
  const reduction=rest&&(u.effort>rest.after.effort||u.stress>rest.after.stress)?' '+t('saveEffort',{breath:u.effort>rest.after.effort?t('saveBreath',{effort:u.effort-rest.after.effort}):'',spirit:u.stress>rest.after.stress?t('saveSpirit',{morale:u.stress-rest.after.stress}):''}).trim():'';
  const canAttack=moves.some(x=>x.type==='attack');
  const rescue=moves.filter(x=>x.type==='rescue');
  const conduct=b.hands?moves.filter(x=>x.type==='lead'||x.type==='coverAlly').map(c=>{
    const lead=c.type==='lead', label=lead?'Prowadź rodzinę '+c.group+' na '+c.to+' (runda '+hands.leadTiming(b,u)+')':'Osłoń: '+core.unit(b,c.target)?.name;
    const hint=lead?'Zajmuje przewodnika do podanej rundy bez ciosu i osłony. Krok w podanej rundzie, jeśli przewodnik nie porzuci rodziny, nie zostanie trafiony i przejście pozostanie wolne.':'Kończy kolej. Może przejąć cios w prowadzącego, jeśli ten sam rabuś dosięga również osłaniającego.';
    return '<button type="button" data-bt="'+c.type+'" '+(lead?'data-group="'+h(c.group)+'" data-to="'+h(c.to)+'"':'data-id="'+h(c.target)+'"')+' title="'+h(hint)+'">'+h(label)+'</button>';
  }).join(''):'';
  const relief=moves.filter(x=>x.type==='relieve');
  const dropped=b.units.filter(x=>x.side==='player'&&!x.hp&&!x.saved);
  const parcel=fld.carried(b,u);
  const ford=b.missionId==='ford'?crossing(b,u):null;
  const last=b.feed.at(-1),own=b.feed.findLast(e=>e.round>=b.round-1&&['attack','rescue'].includes(e.type)&&core.unit(b,e.actor)?.side==='player'),recent=ford?b.feed.findLast(e=>e.round>=b.round-1&&(
    ['passed','blocked','familyWait','familyCross','familyStep','familyDusk'].includes(e.type)||e.type==='attack'&&e.effect.down&&core.unit(b,e.target)?.side==='player'
  )):null;
  const state=[b.hands&&hands.occupied(b,u)?'Prowadzi rodzinę': '',u.injury?t('wounded'):'',fld.tied(b,u)?t('tied'):'',b.active?t('moved'):''].filter(Boolean);
  return `<aside class="bt-panel${target&&moves.some(c=>c.type==='attack'&&c.target===target.id)?' bt-attack-panel':''}">
    ${local&&target?'<section class="bt-g4-enemy-card" data-g4-enemy-card aria-label="'+h(g4('enemyCard'))+'">'+targetInfo(ctx)+'</section>':''}
    <div class="bt-person">${portrait(u,74)}
      <div><small>${h(u.at)} · ${h(state.length?state.join(' · '):stateLabel(u))}</small><h2>${h(u.name)}</h2>
      <span>${local?h(screen.say('fullHealth',{hp:u.hp,max:maxHp(u.stats),armor:u.equipment.durability,shield:a.durability})):`${icon('Heart',14)} ${u.hp}/${maxHp(u.stats)} <i>·</i> ${icon('Shield',15)} ${u.equipment.durability}/${a.durability}`}</span></div>
    </div>
     ${rescueHint(b,u,moves,dropped,api)}
    <div class="bt-loadout">
      <span>${icon(w.icon,17)} ${h(w.name)}</span><span>${t('range')}: ${local?screen.fieldCount(w.range,w.min):w.min===w.range?w.range:t('rangeFormat',{min:w.min,max:w.range})}</span>
       ${equipmentDetail(b,u,'weapon',api)}
      <span>${icon(a.icon,17)} ${h(a.name)}</span><span>${t('weight')} ${fld.mass(b,u)}${parcel?' · '+t(parcel.id):''}</span>
       ${equipmentDetail(b,u,'armor',api)}
      ${a.stages?`<small class="bt-shell-stride">${h(t("shellStride",a))}</small>`:''}
    </div>
    ${local&&!target&&active?`<div class="bt-commands bt-g4-primary" data-g4-primary>${g4FindTarget(ctx)}${g4Guard(ctx)}</div>`:''}
    ${body(u,api)}
    ${ctx.reply&&!ctx.reply.compact?`<div class="bt-ford-threat bt-reply" data-ford-threat data-reply-mode="${target&&ctx.reply.warning.attack?'attack':'plain'}"><b data-reply-prefix>${h((target?ctx.reply.warning:ctx.reply.rest).prefix)}</b><span data-reply-body>${h((target?ctx.reply.warning:ctx.reply.rest).body)}</span><small data-reply-reach>${h(target&&ctx.reply.warning.attack?'':ctx.reply.rest.reach)}</small></div>`:ford?`<p class="bt-ford-threat" data-ford-threat>${h(ford.risk)}</p>`:''}
    <div class="bt-commands">
      <span class="bt-overline">${active?t('orders'):t(b.enemyId==='swarm'?'beastsTurn':'enemy')}</span>
       ${missingWork(ctx)}
      ${conduct}
      ${!local&&!target&&active&&b.active?`<p class="bt-instruction">${h(nextAction(moves))}</p>`:''}
      ${!target?trails.commands(ctx):''}
      ${local?'':target?targetInfo(ctx):active&&b.active||moves.some(x=>['pickup','handoff','deliver'].includes(x.type))?'':`<p class="bt-instruction">${h(!active?t('enemyAction'):b.active?t('afterMove'):rescue.length&&b.parcels.length?t(canAttack?'rescueTarget':'rescueOrder'):canAttack?t('selectTarget'):t('turnHint'))}</p>`}
      ${!local&&!target&&!b.active&&active&&fld.tied(b,u)?`<p class="bt-warning">${t('tiedHint')}</p>`:''}
      ${rescue.map(c=>`<button type="button" data-bt="rescue" data-response="${h(nextReply.afterWork(b,c))}" data-id="${h(c.target)}">${icon('HandHeart',17)} ${h(t('rescue',{name:core.unit(b,c.target).name}))}</button><p>${t('rescuedHint')}</p>`).join('')}
      ${relief.map(c=>{
        const aim=core.unit(b,c.target),p=core.preview(b,c);
        const hint=t('relieveHint',{...p,name:u.name,target:aim.name});
        const desc='bt-relieve-'+c.target;
        return `<button type="button" data-bt="relieve" data-id="${h(c.target)}" aria-describedby="${h(desc)}" title="${h(hint)}">${icon('Repeat2',17)} ${h(t('relieveButton',{to:p.to}))}</button><p id="${h(desc)}" class="bt-math">${h(hint)}</p>`;
      }).join('')}
      ${local?'':guard?`<button type="button" data-bt="guard" title="${h(t('guardHint',{amount:rest.stopped})+reduction+purpose)}">${icon('ShieldCheck',18)} ${t('guard')}</button>${target?'':`<p>${h(t('guardHint',{amount:rest.stopped})+reduction+purpose)}</p>`}`:''}
    </div>
    ${local?'':`<div class="bt-notice" aria-live="polite">
      ${ctx.reply?.compact?'<div class="bt-exposure" data-exposure hidden><b></b><span></span><small></small></div>':''}
      <div class="bt-notice-title"><span class="bt-overline">${t('last')}</span>
      <button type="button" data-bt="log" ${active?'':'disabled'}>${icon('ScrollText',15)} ${t('journal')}</button></div>
      <p>${h(last?.type==='familyWait'&&ford?'Runda '+last.round+': rodzina nadal czeka na '+last.at+'.':eventLine(b,last))}</p>
      ${own&&own!==last&&own!==recent?`<p data-bt-own-result>${own.type==='rescue'?'Ratunek':'Twój atak'}: ${h(eventLine(b,own))}</p>`:''}
      ${recent&&recent!==last&&recent.type!=='familyWait'?`<p class="bt-ford-check" data-ford-event>${h(eventLine(b,recent))}</p>`:''}

    </div>`}
  </aside>`;
}
function render(el,b,api){
  const {ui,h,icon}=api;
  if(b.outcome)return;
  if(ui.btId!==b.battleId||ui.btStep!==b.step){
    ui.btLog=false;
    ui.btPaste=false;
    ui.btId=b.battleId;ui.btStep=b.step;ui.btTarget=null;ui.btFieldReason=null;
    if(!b.active)ui.btSelected=null;
  }
  const local=localFord(b),available=core.actors(b);
  const u=local&&b.side==='enemy'?(fld.standing(b,'player').find(x=>x.id===ui.btSelected)||fld.standing(b,'player')[0]):available.find(x=>x.id===ui.btSelected)||available[0];
  const moves=b.side==='player'?core.legal(b).filter(x=>x.actor===u.id):[];
  const target=core.unit(b,ui.btTarget);
  const pasteAvailable=moves.some(x=>x.type==='pasteMove');
  const paste=!!ui.btPaste&&pasteAvailable;
  const reply=replyPlan(b,u,moves.filter(c=>!['move','disengage','pasteMove'].includes(c.type)||(paste?c.type==='pasteMove':c.type!=='pasteMove')),target);
  const risks=screen.knockdownThreats(b);
  const ctx={el,b,api,u,moves,target,paste,reply,risks};
  const mission=fld.mission(b),active=b.side==='player';
  const hint=ui.btFieldReason||(local?g4('boardHint'):paste?t('pasteSelect'):active?(b.active?t('afterMove'):reply?.compact&&[...reply.cell.values()].some(x=>x.sources?.length)?'Cyfra: ilu wrogów może dosięgnąć pola, także po ruchu.'+(b.traces.length?' Strzałka = powrót.':''):b.traces.length?t('normalMove'):t('markers')):t('enemyAction'));
  const goals=fld.objectives(b),ford=b.missionId==='ford'?crossing(b,u):null;
  const goal=firstMill(b)?t('millPurpose'):b.parcels.length?t('recoverGoal',{home:mission.gates.player,enemy:mission.gates.enemy}):
    t(b.convoy?'marchGoal':b.missionId+'Goal',{total:b.progress.total,node:mission.objective,nodes:goals.join(t('joined')),begin:mission.checkpoints[0],end:mission.limit,turns:mission.checkpoints.join(', ')});
  const meter={ford:'people',recover:'parcels',toll:'securedCount',relief:'reliefCount'}[b.missionId];
  const crossingGoal=local?screen.goal(b):null;
  el.innerHTML=`<section class="bt-view${local?' bt-g4':''}" data-bt-side="${b.side}" data-bt-round="${b.round}" data-step="${b.step}">
    <header class="bt-head">
      <div class="bt-goal-head">${icon('Flag',26)}<div><h1>${t(b.missionId==='toll'&&['late-toll','road-toll'].includes(b.offerId)?b.offerId:mission.title||b.missionId)}${firstMill(b)?' · '+h(t('millHomeGate',{at:mission.gates.player})):''}</h1><p ${local?'data-g4-goal':''}>${h(local?crossingGoal.headline:goal)}</p>${local?`<p data-g4-rule>${h(b.hands?'Rodzina przejdzie na koniec tej rundy, a jeśli rabuś dosięga przewodnika już teraz — na koniec następnej.':screen.say('boardGuard'))}</p>`:''}${ford?`<p class="bt-ford-next" data-ford-progress>${h(b.hands?convoy.guidingText(b):ford.next)}</p>`:''}${local&&screen.quiet(b)?`<p class="bt-g4-quiet" data-g4-quiet>${h(screen.say('noFoes'))}</p>`:''}</div></div>
      ${trails.summary(ctx)}
      ${local?`<div class="bt-g4-counts" aria-label="${h(crossingGoal.current)}"><strong data-g4-progress="${b.progress.done}">${h(crossingGoal.progress)}</strong><span data-g4-clock="${crossingGoal.left}">${h(crossingGoal.clock)}</span></div>`:
      `<div class="bt-count"><span>${t(meter)}</span><b>${b.progress.done}/${b.progress.total}</b></div>
      <div class="bt-count"><span>${t('round')}</span><b>${b.round}/${mission.limit}</b></div>`}
      <span class="bt-side ${active?'':'bt-warning'}">${icon(active?'Footprints':'Swords',18)} ${t(!active&&b.enemyId==='swarm'?'beastsTurn':b.side)}</span>
      ${pasteAvailable?`<button type="button" data-bt="paste-toggle" aria-pressed="${paste}">${icon('Paintbrush',17)} ${t(paste?'pasteCancel':'pasteToggle')}</button>`:''}
      <button type="button" data-bt="retreat" ${active?'':'disabled'}>${icon('Undo2',17)} ${t('withdraw')}</button>
    </header>
    <div class="bt-stage">
      ${local?roundStrip(b,api,risks):''}
      <div class="bt-field"><img class="bt-background" src="${h(api.art('field'))}" alt="">${mapHtml(ctx)}</div>
      <div class="bt-belt">
        <div class="bt-tip">${icon('Eye',16)}<span>${h(hint)}</span></div>
        ${trails.trackRows(ctx)}
      </div>
      <nav class="bt-party" aria-label="${t('mySide')}">${b.units.filter(x=>x.side==='player').map(x=>card(x,api,x.id===u.id,local)).join('')}</nav>
    </div>
    ${local?'<div class="bt-g4-right">'+(ui.btLog?journal(ctx):panel(ctx))+g4Recent(b,api)+'</div>':ui.btLog?journal(ctx):panel(ctx)}
  </section>`;
  function choose(x){
    if(!active||!x)return;
    ui.btFieldReason=null;
    ui.btLog=false;
    if(x.side==='enemy'&&fld.alive(x)){ui.btSelected=u.id;ui.btTarget=x.id;api.render();return;}
    if(x.side==='player'&&x.ready&&(!b.active||x.id===b.active)){ui.btSelected=x.id;ui.btTarget=null;ui.btPaste=false;api.render();return;}
    api.toast(!x.hp?t('allyHelp'):b.active?t('afterMove'):tip(x));
  }
  function issue(c){if(active&&c)api.send(c);}
  const tipEl=el.querySelector('.bt-tip span');
  const replyPrefix=el.querySelector('[data-reply-prefix]'),replyBody=el.querySelector('[data-reply-body]');
  const replyReach=el.querySelector('[data-reply-reach]'),exposure=el.querySelector('[data-exposure]');
  const paths=el.querySelectorAll('[data-escort]'),board=el.querySelector('.bt-grid');
  let pointed=null,focused=null;
  function refreshReply(){
    const r=pointed||focused||(target?reply.warning:reply.rest);
    board?.classList.toggle('bt-testing',!!r?.route);
    for(const path of paths)path.setAttribute('visibility',path.dataset.escort===(r?.route?.key||'now')?'visible':'hidden');
    if(b.parcels.length){
      for(const hex of board.querySelectorAll('[data-hex]'))hex.classList.toggle('bt-potential',!!r?.sources?.some(s=>s.at===hex.dataset.hex));
      if(exposure){
        exposure.hidden=!r?.sources;
        if(!exposure.hidden){
          exposure.children[0].textContent=r.prefix;
          exposure.children[1].textContent=r.body;
          exposure.children[2].textContent=r.reach;
        }
      }
    }
    if(!r||!replyPrefix||!replyBody)return;
    replyPrefix.parentElement.dataset.replyMode=r.attack?'attack':'plain';
    replyPrefix.textContent=r.prefix;replyBody.textContent=r.body;
    if(replyReach)replyReach.textContent=r.route?.detail||r.reach;
  }
  function bindReply(node,r){
    if(!r)return;
    node.addEventListener('pointerenter',()=>{pointed=r;refreshReply();});
    node.addEventListener('pointerleave',()=>{if(pointed===r)pointed=null;refreshReply();});
    node.addEventListener('focus',()=>{focused=r;refreshReply();});
    node.addEventListener('blur',()=>{if(focused===r)focused=null;refreshReply();});
  }
  for(const node of el.querySelectorAll('[data-hex]')){
    const cell=node.dataset.hex;
    bindReply(node,reply?.cell.get(cell));
    const click=()=>{
      if(!active)return;
      const move=moveAt(ctx,cell);
    if(move?.type==='pasteMove'){api.confirm(pasteLine(b,move)+' '+t('pasteSpend'),()=>issue(move));return;}
      if(move){issue(move);return;}
      const unit=b.units.find(x=>x.at===cell&&fld.alive(x))||b.units.find(x=>x.at===cell);
      if(unit){choose(unit);return;}
      ui.btFieldReason=cell+': '+refusal(b,u,ui.btPaste?'pasteMove':'move',{to:cell},moves);
      api.render();
    };
    node.addEventListener('click',click);
    node.addEventListener('keydown',e=>{if(node.getAttribute('role')==='button'&&(e.key==='Enter'||e.key===' ')){e.preventDefault();e.stopPropagation();click();}});
    node.addEventListener('pointerenter',()=>{tipEl.textContent=node.dataset.hint;});
    node.addEventListener('pointerleave',()=>{tipEl.textContent=hint;});
    node.addEventListener('focus',()=>{tipEl.textContent=node.dataset.hint;});
    node.addEventListener('blur',()=>{tipEl.textContent=hint;});
  }
  for(const arr of el.querySelectorAll('[data-arrow]')){
    const act=()=>issue(moves.find(c=>c.trace===arr.dataset.arrow));
    bindReply(arr,reply?.traces.get(arr.dataset.arrow));
    arr.onclick=act;
    arr.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();act();}};
    arr.onpointerenter=()=>{tipEl.textContent=arr.dataset.hint;};
    arr.onpointerleave=()=>{tipEl.textContent=hint;};
  }
  for(const btn of el.querySelectorAll('[data-pick]'))btn.onclick=()=>choose(core.unit(b,btn.dataset.pick));
  for(const btn of el.querySelectorAll('[data-bt]')){
    if(btn.dataset.response){
      const on=()=>{tipEl.textContent=btn.dataset.response;};
      const off=()=>{if(tipEl.textContent===btn.dataset.response)tipEl.textContent=hint;};
      btn.addEventListener('pointerenter',on);btn.addEventListener('pointerleave',off);
      btn.addEventListener('focus',on);btn.addEventListener('blur',off);
    }
    if(btn.dataset.trace)bindReply(btn,reply?.traces.get(btn.dataset.trace));
    btn.onclick=()=>{
    const type=btn.dataset.bt;
    if(local&&type==='log'){ui.btLog=!ui.btLog;api.render();return;}
    if(!active)return;
    if(type==='paste-toggle'){ui.btPaste=!paste;api.render();return;}
    if(type==='log'){ui.btLog=!ui.btLog;api.render();return;}
    if(type==='close'){ui.btTarget=null;api.render();return;}
    if(local&&type==='attack-pick'){choose(fld.opposed(b,u).find(v=>v.at===btn.dataset.targetAt));return;}
    if(type==='retreat'){
      const c={type:'retreat'},p=core.preview(b,c);
      if(local){
        const r=core.retreatResult(b),names=r.units.filter(x=>x.dead).map(x=>core.unit(b,x.id).name);
        const msg=screen.say('leave',p)+' '+screen.say(names.length?'leaveDead':'leaveSafe',{names:names.join(', ')});
        api.confirm(msg,()=>issue(c));return;
      }
      const msg=t('leave',p)+(p.left.length?' '+t('abandon',{names:p.left.join(', ')}):b.missionId==='relief'?'':' '+t('returnSafe'));
      api.confirm([msg,...(api.retreatLines?.()||[])].join('\n'),()=>issue(c));return;
    }
    const targetId=type==='attack'?target?.id:btn.dataset.id;
    issue(moves.find(c=>c.type===type&&(!targetId||c.target===targetId)&&(!btn.dataset.parcel||c.parcel===btn.dataset.parcel)&&(!btn.dataset.trace||c.trace===btn.dataset.trace)&&(!btn.dataset.group||c.group===Number(btn.dataset.group))&&(!btn.dataset.to||c.to===btn.dataset.to)));
    };
  }
}
function key(e,b,api){
  if(e.key==='Escape'&&api.ui.btPaste){api.ui.btPaste=false;api.render();return true;}
  if(e.key==='Escape'&&api.ui.btLog){api.ui.btLog=false;api.render();return true;}
  if(e.key==='Escape'&&api.ui.btTarget){api.ui.btTarget=null;api.render();return true;}
  return false;
}
module.exports={render,key,actionReason,moveExplanation,attackChoices,g4EventText};
