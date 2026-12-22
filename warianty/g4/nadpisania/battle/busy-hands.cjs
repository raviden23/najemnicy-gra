'use strict';
// Rules for the standalone first ford. Other battles do not carry this state.
const f=require('./field.cjs');
const active=b=>!!b.hands&&b.offerId==='first-ford'&&b.enemyId==='raiders';
function start(b){
  if(b.offerId!=='first-ford'||b.enemyId!=='raiders'||b.step!==0)throw Error('To nie jest początek Pierwszej przeprawy.');
  return {...b,hands:{guides:[],covers:[],prepared:[],interruptions:[]}};
}
const unit=(b,id)=>b.units.find(u=>u.id===id);
const live=(b,id)=>{const u=unit(b,id);return u&&u.hp>0&&u.at?u:null;};
const occupied=(b,u)=>active(b)&&u.side==='player'&&b.hands.guides.some(g=>g.actor===u.id&&g.due>=b.round&&u.at===g.at);
function leadTiming(b,u){return b.round+(f.standing(b,'enemy').some(v=>f.reach(v,v.at,u.at))?1:0);}
function options(b,u,plans){
  if(!active(b)||u.side!=='player')return [];
  const leads=[];
  const due=leadTiming(b,u);
  for(const g of plans){
    if(b.hands.guides.some(x=>x.no===g.no&&x.actor!==u.id&&live(b,x.actor)))continue;
    for(const c of g.choices)if(due<=f.mission(b).limit&&c.reason==='escort'&&intoCurrent(c.at)&&f.dist(u.at,c.at)<=1)
      leads.push({type:'lead',actor:u.id,group:g.no,to:c.at});
  }
  const cover=f.standing(b,'player').filter(v=>v.id!==u.id&&f.adjacent(u.at,v.at))
    .map(v=>({type:'coverAlly',actor:u.id,target:v.id}));
  return [...leads,...cover];
}
function cancel(b,u){
  if(!active(b)||u.side!=='player')return;
  b.hands.guides=b.hands.guides.filter(x=>x.actor!==u.id);
  b.hands.covers=b.hands.covers.filter(x=>x.actor!==u.id);
}
function lead(b,u,c,plans){
  const g=plans.find(x=>x.no===c.group);
  b.hands.guides.push({actor:u.id,no:c.group,from:g.at,to:c.to,at:u.at,due:leadTiming(b,u)});
}
function cover(b,u,c){b.hands.covers.push({actor:u.id,target:c.target});}
function interrupt(b,u,v,hit){
  if(!active(b)||u.side!=='enemy'||v.side!=='player'||hit==='miss')return null;
  const guide=b.hands.guides.find(g=>g.actor===v.id);
  if(!guide)return null;
  b.hands.guides=b.hands.guides.filter(g=>g!==guide);
  const event={type:'familyInterrupted',round:b.round,actor:v.id,foe:u.id,no:guide.no,to:guide.to,hit};
  b.hands.interruptions.push(event);
  return event;
}
function afterRound(b){
  if(!active(b))return;
  b.hands.guides=b.hands.guides.filter(g=>g.due>b.round&&live(b,g.actor)?.at===g.at);
  b.hands.covers=[];
}
const intoCurrent=at=>/^D[1-7]$/.test(at);
function prepare(b,group){
  if(!active(b))return null;
  const step=group.choices.find(c=>c.reason==='prepare');
  if(!step)return null;
  if(!b.hands.prepared.includes(group.no))b.hands.prepared.push(group.no);
  return {type:'familyPrepare',no:group.no,at:group.at,to:step.at};
}
function advanceChoices(b,group,options,cleared){
  if(!active(b))return options;
  return options.map(c=>{
    if(cleared&&!c.reason&&intoCurrent(c.at)&&!b.hands.prepared.includes(group.no))
      return {...c,reason:'prepare'};
    if(c.reason!=='escort')return c;
    if(!intoCurrent(c.at))return {at:c.at,escort:[]};
    const g=b.hands.guides.find(x=>x.no===group.no&&x.from===group.at&&x.due<=b.round&&x.to===c.at&&live(b,x.actor)?.at===x.at);
    if(!g)return c;
    return {at:c.at,escort:[g.actor]};
  }).sort((a,z)=>Number(!!a.reason)-Number(!!z.reason));
}
// Never manufacture a command or alter the raider selected by normal AI.
// The defender is eligible only if the same raider can already attack them.
function retarget(b,chosen,moves){
  if(!active(b)||b.side!=='enemy'||chosen.type==='rescue')return chosen;
  const guides=b.hands.guides.map(g=>live(b,g.actor)?.at===g.at?live(b,g.actor):null).filter(Boolean);
  if(!guides.length)return chosen;
  const options=moves.filter(c=>c.actor===chosen.actor),attacks=options.filter(c=>c.type==='attack');
  const target=attacks.find(c=>guides.some(u=>u.id===c.target));
  if(target){
    const guide=live(b,target.target);
    const defender=attacks.find(c=>b.hands.covers.some(x=>x.actor===c.target&&x.target===guide.id&&
      live(b,x.actor)?.guarding&&f.adjacent(live(b,x.actor).at,guide.at)));
    return defender??target;
  }
  // An enemy already committed to a strike does not walk away mid-attack.
  // Normal routes and action availability still constrain pursuit.
  if(chosen.type==='attack'||b.active)return chosen;
  const enemy=unit(b,chosen.actor),routes=f.routes(b,enemy);
  return options.find(c=>c.type==='move'&&!routes[c.to]?.breakAway&&
    guides.some(g=>f.reach(enemy,c.to,g.at)&&f.dist(c.to,g.at)<f.dist(enemy.at,g.at)))??chosen;
}
module.exports={active,start,options,cancel,lead,cover,interrupt,occupied,leadTiming,afterRound,advanceChoices,prepare,retarget};
