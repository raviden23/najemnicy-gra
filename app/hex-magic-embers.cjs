'use strict';

// Opt-in #110 variant. The existing core charges AP, checks the projectile and resolves damage.
function createEmbers({power=3}={}){
 if(!Number.isInteger(power)||power<=0)throw new TypeError('Nieprawidłowa siła Żaru.');
 const byCell=new Map(),byCaster=new Map();
 const cell=id=>typeof id==='string'&&/^\d+,\d+$/.test(id);
 const unique=a=>[...new Set(a.filter(x=>typeof x==='string'&&x.length>0))];
 function eligible(actor,landings){
  return (landings??[]).filter(x=>x.actor!==actor.id&&x.side===actor.side&&cell(x.to));
 }
 function cellOptions({actor,range,landings,distance,free}){
  if(!actor?.id||!Number.isInteger(range)||range<1)return [];
  return unique(eligible(actor,landings).map(x=>x.to))
   .filter(to=>!byCell.has(to)&&free(to)&&distance(actor.at,to)<=range)
   .map(to=>({spell:'bolt',to}));
 }
 function describe({actor,to,landings=[]}){
  if(!cell(to)||!actor?.id)return {aftereffect:null,beneficiaries:[]};
  return {aftereffect:{kind:'embers',at:to,text:'Pozostawi Żar. Uruchomi go pchnięcie lub hak innej postaci zakończone na tym polu.'},
   beneficiaries:unique(eligible(actor,landings).filter(x=>x.to===to).map(x=>x.actor))};
 }
 function onSpell({spell='bolt',actor,to,unblocked,legalCell}){
  if(spell!=='bolt'||!actor?.id||!['enemy','player'].includes(actor.side)||!unblocked||!legalCell||!cell(to)||byCell.has(to))return null;
  const previous=byCaster.get(actor.id);
  if(previous)byCell.delete(previous);
  const mark={at:to,caster:actor.id,side:actor.side};
  byCell.set(to,mark);byCaster.set(actor.id,to);
  return {type:'embersMark',...mark};
 }
 function projectCell(at){
  const entry=byCell.get(typeof at==='string'?at:at?.id);
  return entry?{kind:'embers',...entry}:null;
 }
 function describeDisplacement({kind,actor,subject,from,to}){
  if(!['push','pull'].includes(kind)||!actor?.id||!subject?.id||!cell(from)||!cell(to)||from===to||
     !(subject.hp>0)||subject.retreated||subject.escaped)return null;
  const mark=byCell.get(to);
  if(!mark||mark.caster===actor.id)return null;
  return {type:'embersTriggered',source:mark.caster,actor:actor.id,subject:subject.id,at:to,power};
 }
 function onDisplace(ctx){
  // Use only the actual positions before and after successful push/pull.
  const event=describeDisplacement(ctx);
  if(!event)return null;
  byCell.delete(event.at);byCaster.delete(event.source);
  return event;
 }
 return {cellOptions,describe,onSpell,projectCell,describeDisplacement,onDisplace};
}
function createEmbersPlugin(){
 const m=createEmbers();
 return {
  spells:{bolt:{name:'Żar',cellTarget:true,projectile:true,manaCost:3,cost:2,preparationTurns:1,range:4,cooldownTurns:2,power:0}},
  needsLandings:true,
  cellOptions:({u,landings,free,distance})=>m.cellOptions({actor:u,range:4,landings,free,distance}).map(x=>({...x,spell:'bolt'})),
  // Recheck geometry, occupancy, range and the existing shield at release, not the beneficiary count.
  cellLegal:({to,free})=>free(to)&&!m.projectCell(to),
  describe:({u,to,landings})=>{if(!to)return {};const p=m.describe({actor:u,to,landings});return {...p,aftereffect:p.aftereffect?.text??null};},
  scoring:({preview})=>preview.blockedBy?0:preview.beneficiaries.length,
  onSpell({u,id,to,legalCell=true,unblocked=true,log}){if(id!=='bolt')return false;
   const e=m.onSpell({actor:u,to,legalCell,unblocked});if(!e)return false;
   log('embersMark',{actor:u.id,at:e.at,side:e.side});return true;
  },
  projectCell:(c)=>{const p=m.projectCell(c);return p?{embers:p}:{};},
  describeDisplacement:m.describeDisplacement,
  onDisplace(ctx){const e=m.onDisplace(ctx);if(!e)return null;ctx.log('embersTriggered',{actor:e.actor,source:e.source,target:e.subject,at:e.at});return {power:e.power};}
 };
}
module.exports={createEmbersPlugin};
