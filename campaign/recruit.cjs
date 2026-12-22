'use strict';
const company=require('./data/company.json');
const rules=require('../shared/rules.cjs');

const all=[...company.candidateWaves.initial,...company.candidateWaves.afterOne,...company.candidateWaves.relief];
const marksBySkill={steady:['held','hurt'],keen:['fought'],lungs:['returned','carried']};
const isScoutable=id=>all.includes(id);
const dynamicMatch=id=>typeof id==='string' && /^local-[1-9]\d{0,5}-[1-8]$/u.test(id);
function source(id) {
  if(Object.hasOwn(company.people,id))return company.people[id];
  if(!dynamicMatch(id))return null;
  const [round,ordinal]=id.slice(6).split('-').map(Number);
  const f=company.people[company.candidateWaves.relief[(round+ordinal-2)%company.candidateWaves.relief.length]];
  return {...f,name:f.name+' '+round,slot:(ordinal-1)%8};
}
function candidateList(state){
  const c=company.candidateWaves;
  const regular=[...c.initial,...(state.completed.some(x=>!x.relief)?c.afterOne:[])];
  const introduced=c.relief.slice(0,state.rescue.introduced);
  return [...regular,...introduced,...state.rescue.dynamic].filter(id=>!Object.hasOwn(state.roster,id));
}
function roll(source,id,key,seed){
  const [min,max]=source.ranges[key];
  const span=max-min+1;
  let x=rules.derive(seed,id+':stat:'+key);
  // Preserve the historical seed-to-stat relationship on all admissible
  // draws, resampling only the small incomplete block at the end.
  const cut=4294967296-(4294967296%span);
  while(x>=cut)x=rules.roll(x);
  return min+(x%span);
}
function narrow(actual,range) {
  const [min,max]=range;
  if(max-min<2)return [actual,actual];
  return actual>=7 ? [Math.max(min,7),max] : [min,Math.min(max,6)];
}
function worthTesting(id){
  const p=source(id),key=p.trialFocus||company.trial.focus;
  const [min,max]=p.ranges[key];
  // The check must narrow the public interval whatever the hidden roll.
  // A paid ±1 around either value of a 5–6 interval reveals nothing.
  // Leave inspect() intact so pre-0.8 paid records still validate.
  return (min<7&&max>=7)||(key==='skill'&&max-min>2);
}
function inspect(state,recruit){
  const id=recruit.id,p=source(id),key=p.trialFocus||company.trial.focus;
  const range=p.ranges[key],actual=roll(p,id,key,state.seed);
  const revealed=range[0]<7&&range[1]>=7?narrow(actual,range):
    [Math.max(range[0],actual-1),Math.min(range[1],actual+1)];
  const useful=actual>=7;
  return {stat:key,revealed,useful};
}
function earned(state,person,result){
  const s=source(person.id)?.potential;
  if(!s||person.dead||person.skills.includes(s))return [];
  const older=state.completed.filter(item=>!item.relief&&item.units.some(u=>u.id===person.id&&!u.dead));
  if((marksBySkill[s]||[]).some(m=>result.marks.includes(m))&&older.length>=1)return [s];
  // Avoid a required repeated action: two actual witnessed fights suffice
  // when at least one yielded a task/result or a tactical contribution.
  const evidence=e=>e.progress.done>0||e.units.some(u=>u.id===person.id&&u.marks.length);
  if(older.length>=1 && evidence(older.at(-1)) && result.marks.length>0)return [s];
  if(older.length>=2 && older.some(evidence))return [s];
  return [];
}
module.exports={isScoutable,candidateList,roll,inspect,earned,all,source,dynamicMatch,worthTesting};
