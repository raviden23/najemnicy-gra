'use strict';

const company=require('./data/company.json');
const gear=require('../battle/data/gear.json');
const pl=require('./pl.json');

const prefix='relief-';
const loanPrefix='loan-';
const isRescueId=id=>typeof id==='string' && /^relief-[1-9]\d{0,5}$/u.test(id);
const crisis=s=>s.failed || s.living<company.minimumSquad&&(s.completed>0||s.unhirable) || s.insolvent;
function job(state,eligible) {
  if(!eligible)return null;
  const id=prefix+(state.rescue.attempts+1);
  return {
    id,after:null,missionId:'relief',terrainId:'road',enemyId:'raiders',location:state.place,
    name:pl.reliefName,patron:pl.reliefPatron,description:pl.reliefDescription,total:1,
    rate:0,fullBonus:0,earlyBonus:0,earlyHours:0,earlyUntil:null,rescue:true
  };
}
function crew(offerId) {
  return company.loanees.map((p,i)=>({
    id:loanPrefix+offerId+'-'+i,name:p.name,look:{...p.look},hp:10,injury:null,
    stats:Object.fromEntries(Object.entries(p.ranges).map(([k,r])=>[k,r[0]])),
    equipment:{...p.equipment,durability:gear.armors[p.equipment.armorId].durability},
    skills:[],startSlot:p.slot
  }));
}
function booklet(id){
  if(!isRescueId(id))return null;
  return {id,name:pl.reliefName,rescue:true,missionId:'relief'};
}
function names(id) {return Object.fromEntries(crew(id).map(x=>[x.id,x]));}
module.exports={crisis,isRescueId,job,crew,booklet,names};
