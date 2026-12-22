'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const F=require('../../../../app/flow.cjs'),A=require('../../../../battle/core.cjs'),R=require('../../../../battle/reply.cjs'),B=require('../../../../campaign/core.cjs');
const start=path.join(__dirname,'D8-pre.json');
const tape=require('./D8-rozkazy.json');
function play(){
 let game=F.transition(F.recover(fs.readFileSync(start,'utf8')),{type:'begin'}),turns=[],risks=[],orders=0;
 for(const [side,round,k,c,frame] of tape){
  const b=game.battle;
  assert.deepEqual([b.side,b.round,b.step],[side,round,k]);
  if(side==='enemy')assert.deepEqual(A.choose(b),c);
  else{
   const clean=structuredClone(b);
   Object.defineProperty(clean,'seed',{enumerable:true,get(){throw Error('seed');}});
   for(const x of A.legal(b).filter(x=>x.to)){
    const p=R.exposure(clean,x);
    assert(p);orders++;
    if(k===9&&x.actor==='ira')risks.push({to:x.to,...p});
    if(k===0&&x.actor==='ira'&&x.to==='C4')assert.match(p.prefix,/osłonie/);
   }
   turns.push({...c,round,k,frame,aim:c.target?A.unit(b,c.target).at:undefined});
  }
  game=F.transition(game,c);
 }
 assert.equal(game.campaign.hour,27);
 assert.equal(game.battle,null);
 const c3=risks.find(z=>z.to==='C3');
 assert.deepEqual(c3.sources.map(s=>s.name).sort(),['Klin','Rynka']);
 assert(c3.sources.every(s=>s.how==='move'));
 assert.match(c3.body,/Rynka idzie na D3, atak → Ira/);
 return {turns,risks,orders,save:JSON.parse(B.exportSave(game.campaign))};
}
module.exports={start,play};
if(require.main===module){const {risks,orders}=play();console.log(JSON.stringify({orders,risks}));}
