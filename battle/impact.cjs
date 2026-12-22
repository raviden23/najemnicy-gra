'use strict';
const rules=require('./data/rules.json');
const {weapon,standing,adjacent,armor:equipped,carried}=require('./field.cjs');
const {focus,spend,steady}=require('./condition.cjs');
const cap=(x,a,b)=>Math.max(a,Math.min(x,b));
function chances(full,graze,count){
  const miss=100-full-graze;
  const eligible=(full+graze)>=rules.eligible;
  const bonus=eligible?Math.min(miss,rules.protection[Math.min(count,rules.protection.length-1)]):0;
  return {full,graze:graze+bonus,miss:miss-bonus,bonus,eligible};
}
function outcome({full,graze},roll){return roll<full?'full':roll<full+graze?'graze':'miss';}
function harm(b,target,points) {
  const stopped=Math.min(points,target.guarding?rules.guard:0);
  const armor=Math.min(target.equipment.durability,points-stopped);
  const hp=Math.min(target.hp,points-stopped-armor);
  const down=target.hp===hp,wound=target.hp-hp<=rules.woundAt&&target.hp-hp>0;
  // Loss of morale is based on actual damage, not a pre-armor roll.
  const stress=Number(!down&&hp>0&&target.stress<rules.body.stressLimit);
  const shaken=down&&b?standing(b,target.side).filter(u=>u!==target&&adjacent(u.at,target.at)&&!steady(u)&&u.stress<rules.body.stressLimit).map(u=>u.id):[];
  const current=equipped(target),next=current.stages&&equipped(target,target.equipment.durability-armor);
  const base={stopped,armor,hp,wound,down,stress,shaken};
  if(next&&current.mass!==next.mass){
    const extra=carried(b,target)?.mass||0;
    base.massShift={from:current.mass+extra,to:next.mass+extra,stride:next.stride};
  }
  return base;
}
function forecast(actor,target,b) {
  const w=weapon(actor),mod=focus(actor);
  const skill=rules.skillFactor*(actor.stats.skill-target.stats.alert);
  const raw=w.hit+skill+mod.keen-mod.exhaustion-mod.stress;
  const base=cap(raw,rules.minFull,rules.maxFull);
  const prev=actor.misses;
  const count=prev&&prev.target===target.id&&prev.weapon===actor.equipment.weaponId?prev.count:0;
  const odds=chances(base,w.graze,count);
  const effects={full:harm(b,target,w.damage),graze:harm(b,target,w.chip),miss:harm(b,target,0)};
  const after=spend(actor,'attack',w.effort);
  return {odds,effects,count,after,mod:{...mod,hit:w.hit,skill,raw,limit:base!==raw?base:null}};
}
module.exports={chances,outcome,forecast};
