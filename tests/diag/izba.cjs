'use strict';
const fs=require('node:fs'),p=require('node:path'),a=require('node:assert/strict');
const dir=p.resolve(process.argv[2]||'.'), F=require(dir+'/app/flow.cjs'), B=require(dir+'/campaign/core.cjs'), A=require(dir+'/battle/core.cjs');
const out={},trace={},d5=require('../fixtures/tor/piata-sesja.json'),read=x=>fs.readFileSync(p.join(__dirname,'../fixtures/tor',x),'utf8').trim();
let g=F.recover(read('Olin-pusto.json'));
// Historical 06a receipt. Keep old legal orders and outcomes and explicitly
// check the new 0.7 opponent's different proposals on all four old states.
// tests/diag/przystan drives the real 0.7 opponent in separate live games.
const changed={13:['D2','D3'],18:['E3','D3'],27:['D2','D3'],37:['D2','C3']};
const inc=(g,cmd,name)=>{
 if(name)(trace[name]??=[]).push(cmd);
 if(g.battle?.side==='enemy'){
   const pair=changed[g.battle.step];
   if(pair)a.deepEqual(cmd,{type:'move',actor:'foe:2',to:pair[0]});
   a.deepEqual(A.choose(g.battle),pair?{...cmd,to:pair[1]}:cmd);
 }
 return F.transition(g,cmd);
};
const snap=(g)=>{const c=g.campaign,j=B.preview(c,{type:'jobs'}),care=j.tasks.find(t=>t.id==='care');
return {h:c.hour,paused:c.paused,gold:c.gold,rations:c.rations,debt:c.arrears,fuel:c.home.fuel,cargo:c.cargo,care:{target:care.target,staff:care.workers,elapsed:care.elapsed,left:care.left,saved:c.home.jobs.care},field:B.living(c).map(u=>[u.id,u.hp,u.injury]),crew:c.home.crew.map(id=>[id,c.roster[id].hp,c.roster[id].injury]),log:c.home.jobs.log.slice(0,5)};};
const tick=(g,name)=>{g=inc(g,{type:'pause',paused:false},name);let n=0;do{g=inc(g,{type:'tick',hours:1},name);if(++n>24)throw Error('NO_STOP');}while(!g.campaign.paused);return g;};
for(let i=0;i<d5.length-1;i++){
 if(d5[i].type==='closeReport')out.report=g.campaign.completed.at(-1);
 g=inc(g,d5[i],'common');
 if(i===21){
   const alt=inc(g,A.legal(g.battle).find(c=>c.type==='retreat'),'earlier');
   out.early=snap(alt);out.earlyResult=alt.campaign.completed.at(-1);
   a.deepEqual([out.early.h,out.early.gold,out.earlyResult.progress.done],[21,29,0]);
 }
}
out.before=snap(g);
const putIra={type:'swapHome',stay:'ira',join:null};
const actual=inc(g,putIra,'d5');out.d5=[snap(actual)];
let rally=inc(actual,{type:'rallyWait',from:22,at:36},'rally');const attempted=[];while(!rally.campaign.paused){rally=inc(rally,{type:'tick',hours:1},'rally');if([24,30,36].includes(rally.campaign.hour))attempted.push(snap(rally));}out.rally=attempted;a.equal(rally.campaign.hour,36);
const first=tick(actual,'d5');out.d5.push(snap(first));out.d5.push(snap(tick(first,'d5')));
const preserve=tick(g,'lena-first');out.preserve=[snap(preserve)];
const putAfter=inc(preserve,putIra,'lena-first');out.preserve.push(snap(putAfter));out.preserve.push(snap(tick(putAfter,'lena-first')));
a.equal(out.before.care.saved.lena,2);a.equal(out.d5[0].care.saved.lena,2);
a.deepEqual(out.d5.map(s=>s.h),[22,30,36]);a.deepEqual(out.preserve.map(s=>s.h),[28,28,36]);
for(const [key,x,id] of [['ira',first,'ira'],['lena',putAfter,'lena']]){
 let y=inc(x,{type:'fieldJoin',id},key);
 const offer=B.preview(y.campaign,{type:'accept',offerId:'second-ford'});
 y=inc(y,{type:'accept',offerId:'second-ford'},key);
 out[key]={offer,start:snap(y),arrival:[]};
 while(y.campaign.travel){
   y=inc(y,{type:'tick',hours:1},key);out[key].arrival.push(snap(y));
   if(y.campaign.paused&&y.campaign.travel)y=inc(y,{type:'pause',paused:false},key);
 }
 y=inc(y,{type:'begin'},key);out[key].pending=y.campaign.pending;
}
a.deepEqual([out.before.h,out.before.gold,out.before.rations,out.report.progress.done],[22,41,10,1]);
a.deepEqual(out.d5[0].care.target,'ira');a.deepEqual(out.d5[1].care.target,'lena');
for (const end of [out.d5.at(-1),out.preserve.at(-1),out.rally.at(-1)]){
  a.deepEqual([end.h,end.gold,end.rations],[36,32,2]);a(end.crew.every(r=>r[1]===10));
}
a.deepEqual([out.ira.arrival.at(-1).h,out.lena.arrival.at(-1).h],[34,32]);
if(require.main===module)console.log(JSON.stringify({out,trace},null,2));
module.exports=out;
