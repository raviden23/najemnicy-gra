'use strict';

function moraleText(u){
 if(!Number.isInteger(u.morale))return '';
 return 'Morale: '+u.morale+(u.broken?' · złamana postać':'');
}
function enemyOrders(f){
 return (f.enemyGroups??[]).map(g=>g.name+' — '+g.order+(g.movement?' · '+g.movement:''));
}
function numbersText(n){
 if(!n)return '';
 const bonus=Number.isFinite(n.bonus)?' · '+(n.bonus>0?'+':'')+n.bonus+' pkt proc. do trafienia':'';
 return 'Wokół celu: napastnicy '+n.attackers+', wsparcie celu '+n.supporters+bonus+'.';
}
function causeText(e){
 if(!e)return '';
 if(e.reason==='death')return e.actor+': upadek w pobliżu ('+e.source+').';
 if(e.reason==='panic')return e.actor+': panika w pobliżu ('+e.source+').';
 if(e.reason==='surrounded')return e.actor+': otoczenie ('+e.attackers+' napastników, '+e.supporters+' wsparcia).';
 return '';
}
function exitLines(units){
 const dead=units.filter(u=>u.hp===0).map(u=>u.id);
 const withdrew=units.filter(u=>u.hp>0&&(u.retreated||u.escaped)).map(u=>u.id);
 return ['Polegli: '+(dead.join(', ')||'nikt')+'.','Wycofali się żywi: '+(withdrew.join(', ')||'nikt')+'.'];
}
function nearBreakText(u){
 if(!u?.nearBreak)return '';
 const c=causeText({actor:u.id,...u.nearBreak});
 return u.id+' blisko załamania'+(c?': '+c.replace(u.id+': ',''):' (niskie morale).');
}
function breakdownLines(b){
 if(!b)return [];
 return [(b.side==='player'?'Nasi się załamali.':'Wrogowie się załamali.')+(Number.isFinite(b.tick)?' Chwila '+b.tick+'.':''),
  ...(b.firstCause&&causeText(b.firstCause)?['Początek załamania: '+causeText(b.firstCause)]:[]),
  ...(b.causes??[]).map(causeText).filter(Boolean)];
}
const finalGroupHistory=(g,f)=>f.finish?f.events.filter(e=>e.type==='groupOrder').map(e=>'Chwila '+e.tick+': '+g.explain(e)):[];
module.exports={moraleText,enemyOrders,finalGroupHistory,numbersText,breakdownLines,nearBreakText,exitLines};
