'use strict';
// Public actions on two actual campaign starts. Neither the own action nor
// the first enemy move uses an attack roll in a noncombat work preview.
const test=require('node:test'),a=require('node:assert/strict');
const F=require('../app/flow.cjs'),A=require('../battle/core.cjs'),R=require('../battle/reply.cjs');
const cases=require('./fixtures/tor/przejety-pakunek.json');
for(const {id,save,orders} of cases)test('Przewidywanie rozkazu po samym dojściu: '+id,()=>{
 let g=F.recover(save),seen=[];
 for(const cmd of orders){
   const b=g.battle;
   if(b?.side==='enemy')a.deepEqual(cmd,A.choose(b));
   else if(b&&['pickup','handoff','deliver'].includes(cmd.type)){
     const old=JSON.stringify(b),publicState={...b};
     Object.defineProperty(publicState,'seed',{get(){throw Error('odczyt ziarna')},enumerable:true});
     const shown=R.afterWork(publicState,cmd);
     a.equal(old,JSON.stringify(b));
     const changed=A.dispatch(b,cmd);
     if(changed.outcome)a.match(shown,/koniec starcia/);
     else if(changed.side==='enemy'){
       const move=A.choose(changed);
       if(move.type==='move'||move.type==='return'){
         const afterMove=A.dispatch(changed,move);
         if(afterMove.side==='enemy'&&!afterMove.outcome){
           const v=A.choose(afterMove);
           if(['pickup','deliver'].includes(v.type)){
             a.equal(v.actor,move.actor);
             const phrase=move.to+', '+(v.type==='pickup'?'podnosi':'oddaje')+' pakunek';
             a(shown.includes(phrase));seen.push(phrase);
           }
         }
       }
     }
   }
   g=F.transition(g,cmd);
 }
 a.deepEqual(seen,id==='A37'?['E5, podnosi pakunek']:['D6, podnosi pakunek','G5, oddaje pakunek']);
});
