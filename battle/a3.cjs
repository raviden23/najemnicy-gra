'use strict';
// Live A3 command paths. No fight state, economic balance or roll is replaced.
const a=require('./core.cjs'),f=require('./field.cjs'),c=require('../campaign/core.cjs');
const {ready,branch,play,one,second,carry,give,retreat,settled}=require('./proof.cjs');
const guard=actor=>({type:'guard',actor});
const move=(actor,to)=>({type:'move',actor,to});
const press=(actor,n)=>({type:'attack',actor,target:'foe:'+n});
const back=(actor,to)=>({type:'disengage',actor,to});
const swap=(id,other)=>({type:'swap',kind:'armor',id,other});
const journey=(state,commands)=>commands.reduce(c.dispatch,state);
function start(seed=246013,ids=['ira','olin'],prep=[]){
 return journey(c.create({name:'Świadkowie',seed,settlement:'legacy'}),[...ids.map(id=>({type:'hire',id})),...prep]);
}
function nextBattle(s,offerId,prep=[]){
 s=journey(s,[...(s.report?[{type:'closeReport'}]:[]),...prep,{type:'accept',offerId}]);
 if(s.travel)s=c.dispatch(s,{type:'tick',hours:s.travel.duration});
 return c.dispatch(s,{type:'begin'});
}

function policy(b,ids){
 while(!b.outcome){
  const list=a.legal(b);
  const act=list.find(m=>m.type==='move'&&ids[m.actor]===m.to)||list.find(m=>m.type==='guard');
  b=play(b,[act]);
 }
 return b;
}
const coats=['ira','miran','lena'].map(id=>({type:'trade',kind:'armor',id,gearId:'coat'}));
const gone=[move('ira','E3'),press('ira',0),move('lena','D5'),press('lena',1),move('miran','C4'),guard('miran'),
  move('lena','D4'),press('lena',0),move('miran','E3'),press('miran',0),back('miran','F3'),back('lena','E3'),back('lena','D4'),back('miran','E3'),back('miran','F3')];
function helpAfterLoss(){
  const s=nextBattle(start(246013,['ira'],coats),'southern-ford');
  const noCrew=settled(s,play(a.create(s.pending),gone));
  const trial=nextBattle(noCrew,'relief-1');
  const failed=settled(trial,policy(a.create(trial.pending),{}));
  const retry=nextBattle(c.importSave(c.exportSave(failed)),'relief-2');
  const survivor=settled(retry,policy(a.create(retry.pending),{[retry.pending.units[0].id]:'C4'}));
  const refresh=journey(survivor,[{type:'closeReport'},...['jada','mora','toren'].map(id=>({type:'hire',id}))]);
  const restarted=nextBattle(c.importSave(c.exportSave(refresh)),'salt-return');
  return {noCrew,failed,survivor,restarted};
}
function eight(){
  const preparation=[{type:'travel',to:'home'},{type:'tick',hours:6},{type:'sell',itemId:'buckle'},{type:'sell',itemId:'salvage'},
    ...['nera','runa','sil','wika'].map(id=>({type:'hire',id}))];
  const s=journey(ready(),preparation);
  return nextBattle(s,'southern-ford');
}
const longer=[...one,...second.slice(0,-4),{type:'handoff',actor:'olin',target:'miran'},move('miran','B3'),{type:'deliver',actor:'miran'}];
const noStudy=[move('miran','C4'),{type:'pickup',actor:'miran',parcel:'ledger'},press('olin',1),guard('ira'),guard('lena'),{type:'handoff',actor:'miran',target:'olin'},carry,give,{type:'rescue',actor:'lena',target:'ira'},retreat];
function compare(){const previous=ready();
  const study=branch(previous,'train');
  const alternative=branch(previous,'rush',[{type:'place',id:'miran',slot:0}]);
  const x=settled(study,play(a.create(study.pending),[...one,retreat]));
  const y=settled(alternative,play(a.create(alternative.pending),noStudy));
  return [x,y];
}
function align(s){return s.roster.miran.startSlot===3?[]:[{type:'place',id:'miran',slot:3}]} 
const order=(id,slot)=>({type:'place',id,slot});
function third(s,offerId,extra=[]){
 const load=s.rations<4?[{type:'buyRation',qty:2}]:[];
 return nextBattle(s,offerId,[...load,...align(s),order('ira',4),...extra]);
}
function split(s,id='miran'){
 let b=play(a.create(s.pending),[move('olin','D2'),guard('olin'),move(id,'D6'),guard(id)]);
 while(!b.outcome&&b.round<=2)b=play(b,[a.legal(b).find(x=>x.type==='guard')]);
 return b;
}
function rollTrial(seed){
 const s=nextBattle(start(seed),'road-toll');
 let b=play(a.create(s.pending),[move('miran','D6'),guard('miran')]);
 const shots=[];
 while(!b.outcome&&b.round<=3){
  const choices=a.legal(b),cmd=choices.find(x=>x.type==='attack'&&x.actor==='olin'&&x.target==='foe:0');
  if(!cmd&&a.unit(b,'olin').ready)return [];
  if(cmd){
   const p=a.preview(b,cmd);b=play(b,[cmd]);
   const e=b.feed.findLast(x=>x.type==='attack'&&x.actor==='olin');shots.push([b.round,p.odds,e.roll,e.hit]);
   if(shots.length===3)return shots;
   if(e.hit!=='miss')return [];
  }else b=play(b,[choices.find(x=>x.type==='guard')]);
 }
 return [];
}
function tactics(s,plan){
 let b=a.create(s.pending);
 const captain=s.pending.units.find(u=>u.startSlot===0)?.id;
 while(!b.outcome){
   const possible=a.legal(b),want=(who,how,at)=>possible.find(cmd=>cmd.actor===who&&cmd.type===how&&(!at||cmd.to===at));
   const guardFirst=possible.find(x=>x.type==='guard');
   const first=want(captain,'move','D3');
   const cover=want(captain,'guard');
   const line=possible.find(x=>x.type==='attack'&&f.adjacent(a.unit(b,x.target).at,'D3'));
   const rescue=possible.find(x=>x.type==='rescue');
   const step=want('lena','move','C4')||want('miran','move','C5');
   const assist=possible.find(x=>x.type==='attack'&&x.actor!==captain);
   let cmd=first||cover;
   if(!cmd){
      if(plan==='paired'&&b.round===1)cmd=step||line||assist;
      else if(plan==='paired'||plan==='fire')cmd=rescue||line||assist;
   }
   b=play(b,[cmd||guardFirst]);
 }
 return b;
}
function bench(n=128){
 const rows={};let seen=0;
 for(const seed of [...Array.from({length:n},(_,i)=>i+1),246013]){
  for(let id of ['first-ford','southern-ford'])for(let roster of [['ira','olin'],['ira']]){
   const s=nextBattle(start(seed,roster),id);
   for(let plan of ['guard','paired','fire']){
    if(plan==='fire'&&roster.length===1)continue;
    const key=[id,roster.length+2,plan].join(' ');
    const b=tactics(s,plan),r=a.result(b);seen++;
    const row=rows[key]||={won:0,preserved:0,dead:0,wounded:0,armor:0,brought:0};
    if(r.outcome==='win')row.won++;
    if(r.outcome==='win'&&!r.units.some(u=>u.injury))row.preserved++;
    row.dead+=r.units.filter(u=>u.dead).length;
    row.wounded+=r.units.filter(u=>u.injury&&!u.dead).length;
    row.armor+=r.units.reduce((n,u)=>n+u.armorLeft,0);
    row.brought+=r.progress.done;
   }
  }
 }
 return {seen,rows};
}
function choices(){
 const [study,cash]=compare();
 const trained=third(study,'late-toll');
 const fast=third(cash,'late-toll');
 const switchKit=third(cash,'late-toll',[order('lena',3),swap('miran','lena')]);
 return [
  settled(trained,split(trained)),
  settled(fast,play(split(fast),[retreat])),
  settled(switchKit,split(switchKit,'lena'))
 ];
}
module.exports={start,nextBattle,helpAfterLoss,policy,eight,rollTrial,split,compare,choices,tactics,bench,third,longer};
if(require.main===module){
  const relief=helpAfterLoss();
  console.log('Kryzys',relief.survivor.completed.map(x=>[x.offerId,x.outcome,x.progress.done]),'Powrót',relief.restarted.pending.units.map(u=>u.id));
  console.log('F6: los 1–100',rollTrial(392).map(([turn,odds,r,hit])=>[turn,odds.full,odds.graze,odds.miss,r+1,hit]));
  console.log('Szkolenie / pośpiech / pośpiech ze zmianą wyposażenia');
  for(const s of choices())console.log(s.gold,s.rations,s.completed.at(-1).progress,s.completed.at(-1).units.map(u=>u.id+':'+u.hp+'/'+u.armorLeft));
  if(process.argv.includes('--sample'))console.table(bench().rows);
}
