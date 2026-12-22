'use strict';
const a=require('node:assert/strict'),path=require('node:path'),fs=require('node:fs');
const A=require('../../battle/core.cjs'),B=require('../../campaign/core.cjs'),F=require('../../app/flow.cjs');
const dir=path.join(__dirname,'../fixtures/tor');
const read=k=>JSON.parse(fs.readFileSync(path.join(dir,k+'.json'),'utf8'));
function route(key){
 const {prefixes,trips}=read('wyprawy'),leg=trips[key],seq=prefixes[leg.origin];
 let g=F.open(B.create(seq.start));
 const commands=[];let ai=0;
 function step(cmd){
   if(g.battle?.side==='enemy'){a.deepEqual(A.choose(g.battle),cmd);ai++;}
   g=F.transition(g,cmd,true);commands.push(cmd);
 }
 const reply=()=>{while(g.battle?.side==='enemy')step(A.choose(g.battle));};
 for(const {round,aim,...order} of seq.orders){
   if(seq.justPlayer)reply();
   if(round)a.equal(g.battle.round,round);
   if(aim)a.equal(A.unit(g.battle,order.target).at,aim);
   step(order);
 }
 if(seq.justPlayer)reply();
 const previous=g.campaign;
 for(const cmd of leg.orders)step(cmd);
 a.deepEqual(require('../version10.cjs').state10(g.campaign),read(key).state);
 return {save:B.exportSave(g.campaign),previous,commands,ai};
}
if(require.main===module){
 for(const key of Object.keys(read('wyprawy').trips)){
   const {save,previous,commands,ai}=route(key),c=B.importSave(save);
   console.log(key,previous.hour,'→',c.hour,c.gold,c.rations,B.living(c).map(x=>x.name),commands.length,ai);
 }
}
module.exports={route};
