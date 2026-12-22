'use strict';
const path=require('node:path'),p=path.resolve(process.argv[2]||'.');
const A=require(p+'/battle/core.cjs'),original=A.dispatch;
let terminal=null;
A.dispatch=(...args)=>{const r=original(...args);if(r.outcome)terminal=r;return r;};
const {run}=require('./reakcja.cjs');
const party=[['ira','D3'],['lena','C4'],['miran','C5']];
const approaches={
 standardEscort:['marchPlan',party,[]],
 southernEscort:['marchPlan',[['ira','D3'],['lena','C4'],['miran','D5']],[]],
 woundProtection:['protectMarch',party,[]],
 lightAdvance:['marchPlan',[['ira','E3'],['lena','D3'],['miran',null]],[{type:'trade',id:'ira',kind:'armor',gearId:'coat'},{type:'place',id:'lena',slot:1}]]
};
const count=Number(process.argv[3]||100);
if(!Number.isInteger(count)||count<1||count>1000)throw Error('Usage: node dusk-four.cjs SOURCE [COUNT 1..1000]');
for(const job of ['first-ford','southern-ford'])for(const start of [1,501])for(const [name,[plan,opening,setup]] of Object.entries(approaches)){
 const results={full:0,liveFull:0,postCombatFull:0,dead:0,injury:0,armor:0,lateMoves:0,ordinary:0,contact:0,unresolved:0,noclear:0,shortAtDusk:0,extended:0};
 const outcomes=[0,0,0,0], first=[];
 for(let seed=start;seed<start+count;seed++){
  terminal=null;
  const r=run(seed,job,plan,null,opening,setup);
  if(r.undecided||!terminal){results.unresolved++;continue;}
  const sum=A.result(terminal).fordSummary,clear=terminal.convoy?.clear;
  if(!sum)throw Error('Wymagany domyślny kontrakt v0.3 z konwojem, nie classicFord.');
  outcomes[r.done]++;
  results.full+=r.full;
  results.liveFull+=Number(r.full&&sum.clocked===3);
  results.postCombatFull+=Number(r.full&&sum.clocked<3);
  results.dead+=r.dead;results.injury+=r.freshWounds;results.armor+=r.armorLost;
  results.lateMoves+=r.during;results.ordinary+=r.ordinary;results.contact+=r.contact;
  results.shortAtDusk+=Number(!!clear&&sum.stranded>0);
  results.extended+=Number(terminal.round>sum.lastRound);results.noclear+=Number(!clear);
  if((r.full&&sum.clocked===3||clear&&sum.stranded)&&first.length<5)first.push({seed,summary:sum,terminal:terminal.round,done:r.done});
 }
 console.log(JSON.stringify({job,start,name,outcomes,results,first}));
}
