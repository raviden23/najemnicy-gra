'use strict';
const A=require('./core.cjs'),B=require('../campaign/core.cjs'),P=require('./proof.cjs');
const C=require('../tests/convoy.cjs'),{nextBattle}=require('./a3.cjs'),{derive}=require('../shared/rules.cjs');
const move=(actor,to)=>({type:'move',actor,to}),guard=actor=>({type:'guard',actor});
const standard=[move('olin','D2'),guard('olin'),move('miran','D6'),guard('miran')];
function ready(upper='lena'){
 const history=C.sim({stewardship:true,pledge:'ford',visit:true,rekit:true,stop:5});
 const s=B.importSave(history.stages.find(x=>x.label==='list').save);
 return nextBattle(s,'late-toll',[{type:'place',id:'miran',slot:3},{type:'place',id:'olin',slot:1},{type:'place',id:upper,slot:0}]);
}
const scripted=(upper,to='D3')=>[...standard,move(upper,to),{type:'relieve',actor:upper,target:'olin'}];
function run(s,{upper='lena',swap=false,to='D3',seed=s.pending.battleSeed}={}){
 // For C's controlled comparison only. A real school save is a separate
 // proof and does not add any skill to the input.
 const units=swap?s.pending.units.map(u=>u.id===upper&&!u.skills.includes('relieve')?{...u,skills:[...u.skills,'relieve']}:u):s.pending.units;
 let b=A.create({...s.pending,units,battleSeed:seed});
 b=P.play(b,swap?scripted(upper,to):[...standard,move(upper,to),guard(upper)]);
 while(!b.outcome)b=P.play(b,[A.legal(b).find(c=>c.type==='guard')]);
 return b;
}
function comparison(){
 for(const upper of ['lena','ira']){
  const s=ready(upper);
  for(const to of ['D3','C2'])for(const swap of [false,true]){
   let full=0,wounds=0,dead=0,interrupted=0,first;
   for(let i=0;i<129;i++){
    try{
      const b=run(s,{upper,swap,to,seed:i?derive(s.pending.battleSeed,'podmiana:'+i):s.pending.battleSeed});
      const r=A.result(b);
      full+=r.progress.done===2;wounds+=r.units.filter(u=>u.injury&&!u.dead&&u.id!=='ira').length;dead+=r.units.filter(u=>u.dead).length;
      if(!i)first={round:r.rounds,done:r.progress.done,units:r.units.map(u=>[u.id,u.hp,u.armorLeft,u.dead])};
    }catch(e){if(e.code!=='BATTLE_ORDER')throw e;interrupted++;}
   }
   console.log(JSON.stringify({upper,to,swap,seed:s.pending.battleSeed,full,wounds,dead,interrupted,first}));
  }
 }
}
if(require.main===module)comparison();
module.exports={ready,run,standard,scripted};
