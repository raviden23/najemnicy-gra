'use strict';
// For acceptance, pass actual campaign.pending into firstFord(). The fixture
// exists only to test this module while campaign/core is being prepared.
const core=require('./core.cjs');
const gear=require('./data/gear.json');
function fixture(seed=246013){
  const company=require('../campaign/data/company.json');
  const units=['lena','miran','ira'].map(id=>{
    const p=company.people[id],g=p.equipment;
    const stats=p.stats||Object.fromEntries(Object.entries(p.ranges).map(([k,bounds])=>[k,bounds[0]]));
    return {id,name:p.name,stats,look:p.look,equipment:{...g,durability:gear.armors[g.armorId].durability},startSlot:p.slot,hp:10,injury:null,skills:[]};
  });
  return {battleId:'trial:ford',offerId:'first-ford',battleSeed:seed,missionId:'ford',terrainId:'crossing',enemyId:'raiders',units};
}
function clickForFirstGroup(b){
  if(b.side==='enemy')return core.choose(b);
  const c=core.legal(b);
  const lead=b.units.find(x=>x.side==='player'&&x.startSlot===0);
  const target=c.find(x=>x.type==='move'&&x.actor===lead?.id&&x.to==='D3');
  return b.round>1?c.find(x=>x.type==='retreat'):target||c.find(x=>x.type==='guard');
}
function firstFord(input){
  let b=core.create(input);
  while(!core.result(b)&&b.step<80)b=core.dispatch(b,clickForFirstGroup(b));
  return {commands:b.history,result:core.result(b)};
}
module.exports={fixture,firstFord,clickForFirstGroup};
