'use strict';
const A=require('../battle/core.cjs');
const ford=require('../battle/ford-screen.cjs');
const moves=new Set(['move','pasteMove','disengage','return']);
const closes=new Set(['guard','attack','rescue','disengage','relieve','pickup','deliver','handoff','relay','lead','coverAlly']);
const unit=(b,id)=>b.units.find(u=>u.id===id);
const pick=(b,legal,actor)=>b.active||actor||legal.find(c=>c.actor)?.actor;
const exact=(a,b)=>a&&b&&['type','actor','target','to','trace','parcel'].every(k=>a[k]===b[k]);

// Scratch view only. In particular do not read seed, dispatch or choose.
function copy(b,changes){
  const q={};
  for(const k of Object.keys(b))if(k!=='seed')q[k]=b[k];
  return {...q,units:b.units.map(u=>({...u,equipment:{...u.equipment}})),...changes};
}
function atOption(b,c){
  if(!c)return b;
  if(!moves.has(c.type)&&c.type!=='guard')return null;
  const p=A.preview(b,c),q=copy(b),u=unit(q,c.actor);
  if(!u)return null;
  if(p.after)Object.assign(u,p.after);
  if(c.to)u.at=c.to;
  if(c.type==='guard')u.guarding=true;
  return q;
}
function riskAt(q,actor){
  if(!q)return {kind:'unknown',direct:[],afterLegalMove:[]};
  const b=copy(q,{side:'enemy',active:null,fordWithdrawal:false});
  const direct=new Map(),after=new Map();
  function add(y,c,out){
    if(c.type!=='attack'||c.target!==actor||!unit(b,c.actor)?.at)return;
    const p=A.preview(y,c),key=c.actor+'/'+c.target;
    const mayDown=['full','graze'].some(k=>p.odds[k]>0&&p.effects[k].down);
    out.set(key,{source:c.actor,target:c.target,mayDown:mayDown||!!out.get(key)?.mayDown});
  }
  for(const c of A.legal(b)){
    if(c.type==='attack')add(b,c,direct);
    else if(c.type==='move'||c.type==='return'){
      const d=atOption(b,c);if(!d)continue;
      d.active=c.actor;
      if(c.type==='return')d.traces=d.traces.filter(t=>t.id!==c.trace);
      else if(A.preview(b,c).breakAway)d.fordWithdrawal=true;
      for(const a of A.legal(d))add(d,a,after);
    }
  }
  return {kind:'known',direct:[...direct.values()],afterLegalMove:[...after.values()]};
}
function describe(b,legal,{actor,command=null}={}){
  if(!b||b.offerId!=='first-ford'||b.side!=='player'||b.outcome)return null;
  const id=pick(b,legal,actor),u=unit(b,id);
  if(!u)return null;
  const own=legal.filter(c=>c.actor===id);
  const c=own.find(x=>exact(x,command));
  const guard=own.some(x=>x.type==='guard');
  const rescue=own.filter(x=>x.type==='rescue').map(x=>({id:x.target,name:unit(b,x.target).name}));
  let ownCost=null;
  if(c){
    const endsActivation=closes.has(c.type);
    const losesAttack=endsActivation&&c.type!=='attack'||(c.type==='move'||c.type==='pasteMove')&&!!A.preview(b,c).breakAway;
    ownCost={endsActivation,losesAttack,consumesAlternatives:endsActivation&&(guard||rescue.length>0||own.some(x=>x.type==='attack'))};
  }
  return {actor:{id,name:u.name},availability:{guard,rescue},ownCost,risk:riskAt(command&&!c?null:atOption(b,c),id)};
}
function lines(m,b){
  if(!m)return {availability:'',cost:'',risk:''};
  const {name}=m.actor,{rescue}=m.availability,c=m.ownCost;
  const accusative=s=>ford.accusative(s);
  const availability=rescue.length
    ?name+' może teraz ratować '+rescue.map(u=>accusative(u.name)).join(' lub ')+'. Ratunek kończy kolej tej osoby.'
    :'';
  const cost=!c?'':c.endsActivation?'Ta czynność kończy kolej tej osoby.'
    :c.losesAttack?'Po tym ruchu ta osoba nie może już uderzyć w tej kolejce.':'';
  const r=m.risk;
  // State geometries, never a promised reply. At most one named witness
  // per direct/approach distinction, prioritising a possible knockdown.
  const rank=(a,z)=>Number(z.mayDown)-Number(a.mayDown)||(a.source<z.source?-1:a.source>z.source?1:0);
  const direct=[...r.direct].sort(rank)[0];
  const after=[...r.afterLegalMove].filter(x=>!direct||x.source!==direct.source||x.mayDown&&!direct.mayDown).sort(rank)[0];
  function witness(x,walk){
    if(!x)return '';
    const source=unit(b,x.source)?.name,target=unit(b,x.target)?.name;
    if(!source||!target)return '';
    return source+(walk?' może dojść i uderzyć ':' może z tego miejsca uderzyć ')+accusative(target)+'.'+(x.mayDown?' Trafienie może powalić tę osobę.':'');
  }
  const risk=r.kind==='unknown'?'Nie można jeszcze ocenić zagrożenia po tej czynności.':[witness(direct??after,!direct),direct&&after?'Możliwy jest też cios po dojściu.':''].filter(Boolean).join(' ');
  return {availability,cost,risk};
}
// The baseline stand-alone battle renders canned reply forecasts. In G4-R
// these are intentionally replaced, even in title and accessibility text.
const forecastPrefixes=['Po ataku',...['ifMove','ifReturn','ifBreak','ifGuard','afterRescue'].map(k=>ford.say(k))];
function cleanForecast(text){
  return String(text??'').split(' · ').filter(part=>!forecastPrefixes.some(p=>part.trimStart().startsWith(p+':'))).join(' · ');
}
function stripForecast(view){
  const guard=view.querySelector('[data-g4-guard-reply]');
  const stale=guard?.textContent?.trim();
  if(guard)guard.textContent='';
  for(const node of view.querySelectorAll('[data-bt="guard"]')){
    const title=node.getAttribute('title');
    if(stale&&title?.endsWith(stale))node.setAttribute('title',title.slice(0,-stale.length).trimEnd());
  }
  for(const node of view.querySelectorAll('[data-reply-prefix], [data-reply-body], [data-reply-reach]'))node.textContent='';
  for(const node of view.querySelectorAll('[data-hex], [data-arrow], [data-trace]')){
    const accessible=node.getAttribute('aria-label');
    const safe=accessible&&cleanForecast(accessible);
    for(const attr of ['aria-label','data-hint','title']){
      const value=node.getAttribute(attr);if(value===null)continue;
      // The SVG hover combines clauses with single spaces, unlike aria.
      // Keep it unchanged unless it contains one of the removed forecasts.
      node.setAttribute(attr,attr==='data-hint'&&safe&&forecastPrefixes.some(p=>value.includes(p+':'))?safe:cleanForecast(value));
    }
    const svgTitle=node.querySelector('title');
    if(svgTitle)svgTitle.textContent=cleanForecast(svgTitle.textContent);
  }
  for(const node of view.querySelectorAll('[data-response]')){
    const r=node.getAttribute('data-response');
    if(cleanForecast(r)!==r)node.setAttribute('data-response','Ta czynność kończy kolej tej osoby.');
  }
  const tip=view.querySelector('.bt-tip span');
  if(tip)tip.textContent=cleanForecast(tip.textContent);
}
module.exports={describe,lines,stripForecast};
