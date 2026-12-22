'use strict';
const path=require('node:path');
if(!process.env.G4_SOURCE)throw new Error('Uruchom npm run test:g4, aby najpierw złożyć wariant.');
const source=name=>require(path.join(process.env.G4_SOURCE,'battle',name+'.cjs'));
const A=source('core'),F=source('field'),escort=source('convoy');
const start=()=>A.create(source('example').fixture());
const person=(b,id)=>A.unit(b,id);
function onlyReady(b,...ids){
  for(const u of b.units)u.ready=ids.includes(u.id);
}
function order(b,toMatch) {
  const cmd=A.legal(b).find(toMatch);
  if(!cmd)throw Error('Brak oczekiwanego legalnego rozkazu w rundzie '+b.round+'.');
  return A.dispatch(b,cmd);
}
const guard=(b,who)=>order(b,c=>c.type==='guard'&&(!who||c.actor===who));
module.exports={A,F,escort,source,start,person,onlyReady,order,guard};
