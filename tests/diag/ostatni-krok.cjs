'use strict';
const path=require('node:path'),fs=require('node:fs'),a=require('node:assert/strict');
const F=require('../../app/flow.cjs'),H=require('../../app/briefing.cjs'),A=require('../../battle/core.cjs'),B=require('../../campaign/core.cjs');
const frames=[29,31,35,37,40,41,43,45,46,48,50,51,52,64,66,68,69,71,73,75,77,78];
// Authentic handover: in the settlement, before the player decided to wait.
// Every command including enemy decisions passes through normal state transitions.
function run(){
 let g=F.recover(fs.readFileSync(path.join(__dirname,'../fixtures/cut/01-lekcja-bez-nauczyciela.json'),'utf8')),save,ai=0;
 const rows=[],orders=[];
 for(const c of require('../fixtures/ostatni-krok.json')){
  if(c.type==='begin'){a.equal(g.campaign.hour,42);save=B.exportSave(g.campaign);}
  if(save)orders.push(c);
  if(g.battle?.side==='enemy'){a.deepEqual(A.choose(g.battle),c);ai++;}
  if(g.battle?.side==='player')rows.push({index:orders.length-1,frame:frames[rows.length],c,before:g.battle,step:g.battle.step,plan:A.preview(g.battle,c)});
  g=F.transition(g,c,true);
 }
 const result=g.campaign,entry=result.completed.at(-1),receipt=H.line(g,entry);
 a.equal(ai,20);a.equal(rows.length,22);a.equal(result.hour,45);a.equal(result.gold,12);a.equal(result.rations,8);
 a.deepEqual(['nera','miran','dobek'].map(id=>result.roster[id].hp),[8,8,1]);a.equal(result.roster.dobek.injury,'wound');
 for(const part of ['Dobek','Matryca',A.unit(rows.at(-1).before,'foe:1').name,'42 → 45'])a(receipt.includes(part));
 return {save,rows,orders,ai,receipt,result};
}
if(require.main===module){
 const {rows,ai,receipt,result}=run();
 console.log(JSON.stringify({players:rows.length,ai,receipt,gold:result.gold,rations:result.rations}));
}
module.exports={run};

