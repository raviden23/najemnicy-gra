'use strict';
// The sole bridge between campaign transactions and discrete battle steps.
const {lastAction}=require('./briefing.cjs');
const B=require('../campaign/core.cjs');
const Rally=require('../platform/rally.cjs');
const A=require('../battle/core.cjs');
function open(c){
  if(c.pending) throw Error('PENDING_AT_OPEN');
  return {campaign:c, battle:null};
}
// This is deliberately a UI shortcut, not a new combat rule. No AI, no
// extra actions, no downed people to rescue, never crosses a round boundary.
function standDown(b){
  if(!b?.convoy || b.side!=='player' || b.outcome ||
     b.units.some(u=>u.side==='enemy'?u.hp>0&&u.ready:!u.hp&&!u.saved))return [];
  const ready=b.units.filter(u=>u.side==='player'&&u.hp>0&&u.ready);
  if(ready.length<2)return [];
  if(b.active)ready.sort((a,b2)=>Number(b2.id===b.active)-Number(a.id===b.active));
  return ready;
}
// The real-time and text clients tick one hour at a time. Don't interrupt
// either journey, a paid service, a fight, or work taking place far away.
function homeStop(c){
  if(!c.home.jobs||c.travel||c.home.travel||c.place!==c.home.place||c.undertaking||c.report)return null;
  return c.home.jobs.log.find(e=>e.hour===c.hour&&['heal','trained','course'].includes(e.code))||null;
}
// attachReceipt is a transient view detail. Recovered and headless states stay comparable.
function transition(old,cmd,attachReceipt=false){
  let c=old.campaign, b=old.battle;
  if(b){
    if(cmd.type==='guardRemaining'){
      const team=standDown(b);
      if(!team.length||b.round!==cmd.round||b.step!==cmd.step)throw Error('STALE_ROUND');
      for(const u of team){
        if(b.round!==cmd.round||b.side!=='player')throw Error('UNEXPECTED_TURN');
        b=A.dispatch(b,{type:'guard',actor:u.id});
      }
    }else b=A.dispatch(b,cmd);
    const result=A.result(b);
    if(result){
      c=B.dispatch(c,{type:'settle',result});
      if(c.pending) throw Error('UNSETTLED');
      const receipt=attachReceipt&&lastAction(b);
      return {campaign:c,battle:null,...(receipt?{receipt}:{})};
    }
  }else{
    if(cmd.type==='settle') throw Error('RESERVED');
    if(cmd.type==='rallyWait')return Rally.wait(c,cmd);
    if(cmd.type==='rallyJoin')return open(Rally.join(c,cmd));
    if(cmd.type==='waitHour'){
      if(!c.paused||c.report||(c.undertaking&&!c.travel))throw Error('WAIT_STATE');
      c=B.dispatch(c,{type:'pause',paused:false});
      c=B.dispatch(c,{type:'tick',hours:1});
      if(!c.paused)c=B.dispatch(c,{type:'pause',paused:true});
    }else c=B.dispatch(c,cmd);
    if(cmd.type==='tick'&&old.rallyUntil){
      if(cmd.hours!==1)throw Error('ONE_HOUR');
      const other=c.home.jobs.log.some(e=>e.hour===c.hour&&['trained','course'].includes(e.code));
      if(!c.paused&&old.rallyUntil>c.hour&&!other&&c.arrears===old.campaign.arrears){
        return {campaign:c,battle:null,rallyUntil:old.rallyUntil};
      }
      if(!c.paused)c=B.dispatch(c,{type:'pause',paused:true});
    }
    if(cmd.type==='tick'&&cmd.hours===1&&!c.paused&&homeStop(c))c=B.dispatch(c,{type:'pause',paused:true});
    if(c.pending) b=A.create(c.pending);
  }
  return {campaign:c,battle:b};
}
function recover(text){
  let c=B.importSave(text);
  if(!c.paused)c=B.dispatch(c,{type:'pause',paused:true});
  return open(c);
}
function retreatLines(g){
  const q=B.retreatSettlement(g.campaign,A.retreatResult(g.battle));
  const pl=require('./pl.json').retreatPrice;
  if(q.relief)return [pl.none];
  const line=[pl.pay+q.payout+pl.suffix+(q.punctual?' + '+q.punctual+pl.bonus:'')];
  if(q.debtPaid)line.push(pl.debt+': −'+q.debtPaid);
  if(q.upkeep)line.push(pl.wages+': −'+q.upkeep);
  if(q.upkeep||q.debtPaid)line.push(pl.balance+': '+g.campaign.gold+' → '+q.finalGold);
  const loot=q.retained.map(({itemId,qty})=>pl[itemId]+' ×'+qty);
  return [line.join(' · '),...(loot.length?[pl.keep+loot.join(', ')]:[])];
}
module.exports={retreatLines,open,transition,recover,standDown,homeStop};
