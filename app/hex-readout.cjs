'use strict';

function weaponText(w){
 const range=w.min===w.max?String(w.min):w.min+'–'+w.max;
 const armor=w.armor===0?'omija pancerz':w.armor===1?'najpierw rozbija pancerz':'część ciosu może przejść przez pancerz';
 return w.name+' · zasięg '+range+(w.min===1&&w.max===1?' pole':' pola')+' · cios '+w.cost+' PA · '+armor;
}
module.exports={weaponText};
