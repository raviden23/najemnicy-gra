'use strict';
const {armors}=require('./data/gear.json');
function armorAt(armorId,durability){
  const armor=Object.hasOwn(armors,armorId)?armors[armorId]:undefined;
  if(!armor?.stages)return armor;
  const {mass,stride}=armor.stages.find(band=>(durability??armor.durability)>=band.min);
  return {...armor,mass,stride};
}
module.exports={armorAt};
