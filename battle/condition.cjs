'use strict';
// Stress and exertion are local to a battle. Persistent injury makes the next
// opening less certain without prohibiting a rescue, a step or a delivery.
const {body:r,heavy}=require('./data/rules.json');
const has=(u,id)=>u.skills.includes(id);
const threshold=u=>r.threshold+Number(u.stats.endurance>=r.statBonus);
const tired=u=>u.effort>=threshold(u);
const shaken=u=>u.stress>=r.stressLimit;
const steady=u=>has(u,'steady')||u.stats.resolve>=r.statBonus;
const movement=(u,stride)=>Math.max(1,stride-Number(tired(u)||shaken(u)));
const focus=u=>({exhaustion:tired(u)?r.exhaustionLoss:0,stress:u.stress*r.stressStep,keen:has(u,'keen')?r.keen:0});
function spend(u,type,points=0,mass=0){
  let stress=u.stress,effort=u.effort;
  switch(type){
    case 'attack': effort+=Math.max(0,points-Number(has(u,'lungs')));break;
    case 'move': case 'disengage': effort+=points+(mass>=heavy?r.heavyMove:0);break;
    case 'guard': stress=Math.max(0,stress-1);effort=Math.max(0,effort-r.rest);break;
    case 'round': effort=Math.max(0,effort-r.recovery);break;
  }
  return {stress,effort};
}
const status=u=>({morale:r.stressLimit-u.stress,maxMorale:r.stressLimit,threshold:threshold(u),effort:u.effort,tired:tired(u),shaken:shaken(u)});
module.exports={status,focus,spend,threshold,movement,steady,shaken,tired};
