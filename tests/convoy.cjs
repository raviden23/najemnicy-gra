'use strict';
// Direct and stationary departures use the same methods and earned results only.
const assert=require('node:assert/strict'),path=require('node:path');
const base=path.resolve(process.env.NJ_CORE||path.join(__dirname,'..'));
const A=require(base+'/battle/core.cjs'),B=require(base+'/campaign/core.cjs'),F=require(base+'/app/flow.cjs');
function sim({mode='mobile',meet='ford',policy='food',trace=false,stop=5,stewardship=false,pledge=null,pay=false,repair=true,teach=true,visit=false,cure=false,rekit=false,sub=false}={}){
 // Authentic historical route: pre-convoy rules are still reachable by importing older saves.
 const start={settlement:'legacy',homeMode:mode,stewardship,name:'Wielki Przewóz',seed:246013};
 let game=F.open(B.create(start)),orders=[],stages=[];
 const a=()=>game.battle,c=()=>game.campaign;
 function record(label){
  const s=c(),echo=B.exportSave(s);
  assert.equal(s.paused,true);assert.deepEqual(F.recover(echo),game);
  const last=s.completed.at(-1);
  stages.push({label,orders,save:echo,hour:s.hour,gold:s.gold,meal:s.rations,fuel:s.home.fuel,stock:{...s.home.stock},
   goal:last?.progress,bonus:last?.punctual,reserve:s.home.crew,pass:s.roster.ira?.skills,salvage:s.cargo.salvage,right:s.h2?.sites?.[s.home.place]?.right,health:B.living(s).map(u=>u.id+':'+u.hp+'/'+u.equipment.durability)});
  if(trace){const {save,orders,...metrics}=stages.at(-1);console.log(JSON.stringify(metrics));}
  game=F.recover(echo);orders=[];
 }
 function send(cmd){
  const order={...cmd};if(a())order.round=a().round;
  orders.push(order);
  try{
   game=F.transition(game,cmd);
   let steps=0;
   while(a()?.side==='enemy'){
    game=F.transition(game,A.choose(a()));assert(++steps<70);
   }
  }catch(e){console.error('Failed order',c().hour,cmd,c().gold,c().rations,e.message);throw e;}
 }
 const act=(type,params={})=>send({type,...params});
 const pick=(type,id,to)=>{
   const legal=A.legal(a());
   const found=legal.find(o=>o.type===type&&(!id||o.actor===id)&&(!to||[o.to,o.target,o.parcel].includes(to)));
   if(!found)throw Error([c().hour,a().round,type,id,to,legal.filter(x=>x.actor===id).map(x=>x.type+':'+(x.to||x.target||'')).join(',')].join(';'));
   send(found);
 };
 const close=()=>act('closeReport'), resume=()=>{if(c().paused)act('pause',{paused:false});};
 const tick=()=>{resume();act('tick',{hours:24});};
 const wait=()=>{let t=0;while(c().travel){tick();assert(++t<5);}};
 const go=to=>{act('travel',{to});wait();};
 const hire=id=>act('hire',{id}),slot=(id,pos)=>act('place',{id,slot:pos});
 const startJob=offerId=>{act('accept',{offerId});wait();act('begin');};
 const post=(id,to)=>{pick('move',id,to);pick('guard',id);};
 const guard=(end=20)=>{while(a()&&a().round<end)pick('guard');};
 const retreat=()=>{if(a())pick('retreat');};
 const build=(kind,x,y,rot=0)=>act('deck',{op:'build',kind,x,y,rot});
 const result=()=>({start,stages});
 hire('ira');hire('olin');build('still',1,0);act('housePolicy',{policy});
 if(meet!=='home')act('moveHome',{to:meet,pause:true});
 record('start');
 if(pledge)act('wardPledge',{offerId:'first-ford',place:pledge});
 startJob('first-ford');post('ira','D3');guard();
 record('ford');if(stop===1)return result();close();
 slot('lena',0);startJob('second-ford');post('lena','D3');guard(2);retreat();
 record('night');if(stop===2)return result();close();
 if(c().place!==meet)go(meet);
 while(c().home.travel)act('waitHour');
 if(pay)act('wardPay');
 if(teach)build('yard',3,2);
 hire('runa');act('swapHome',{stay:'ira'});
 if(teach)act('yardTrain',{id:'ira'});
 record('lesson');
 startJob('road-toll');post('olin','D2');post('miran','D6');guard();
 record('toll');if(stop===3)return result();close();
 go(meet);
 if(c().home.work.lesson){
  const left=12-c().home.work.lesson.elapsed;for(let n=0;n<left;n++)act('waitHour');
 }
 assert.equal(c().roster.ira.skills.includes('relay'),teach);assert.equal(c().roster.ira.hp,3);
 if(c().home.stock.food)act('houseCollect');
 if(teach)act('swapHome',{stay:'runa',join:'ira'});if(repair)act('repair',{id:teach?'ira':'miran'});slot('miran',0);
 record('rejoin');
 startJob('sealed-recovery');pick('move','miran','D3');pick('pickup','miran','seal');post('olin','C3');guard(2);
 pick('handoff','miran','olin');pick('move','olin','B4');pick('deliver','olin');retreat();
 record('seal');if(stop===4)return result();close();
 if(teach){
  slot('ira',0);startJob('first-recover');pick('move','ira','C4');pick('relay','ira','olin');pick('return','olin','B3');pick('deliver','olin');retreat();
 }else{
  startJob('first-recover');pick('move','miran','C4');pick('pickup','miran','ledger');guard(2);
  pick('handoff','miran','olin');pick('return','olin','B3');pick('deliver','olin');
  if(a()&&A.unit(a(),'miran').hp===0){pick('move','runa','B4');pick('rescue','runa','miran');}
  retreat();
 }
 record('list');
 if(stop===5)return result();
 close();
 if(visit){
  go(meet);
  if(c().home.stock.food)act('houseCollect');
  if(teach)act('swapHome',{stay:'ira',join:'runa'});
  else if(cure){act('heal',{id:'miran'});act('heal',{id:'olin'});}
  if(rekit){act('repair',{id:'miran'});act('repair',{id:'olin'});}
 }
 if(sub){
  act('swap',{id:'miran',other:'lena',kind:'armor'});slot('lena',3);slot('runa',1);
 }else{slot('miran',3);slot('olin',1);}
 record('lastprep');
 startJob('late-toll');post(sub?'runa':'olin','D2');post(sub?'lena':'miran','D6');guard();
 record('late');
 
 return result();
}
if(require.main===module){
 for(const [mode,meet] of [['fixed','home'],['mobile','home'],['mobile','ford']]){
  const g=sim({mode,meet});
  for(const {save,orders,...z} of g.stages)console.log(mode,meet,z.label,z.hour,z.gold,z.meal,z.fuel,z.stock.food,z.goal,z.bonus,z.health.join(' '));
 }
}
module.exports={sim};


