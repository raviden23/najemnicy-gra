'use strict';
// Direct and stationary departures use the same methods and earned results only.
const assert=require('node:assert/strict'),path=require('node:path');
const base=path.resolve(process.env.NJ_CORE||path.join(__dirname,'..'));
const A=require(base+'/battle/core.cjs'),B=require(base+'/campaign/core.cjs'),F=require(base+'/app/flow.cjs');
function sim({mode='mobile',direct=false,care=true,lesson=true,all=false,helper=false,sub=lesson,safe=!lesson,spare=true,late=true,equal=false,trace=false,swap=false,run=true}={}){
 const stewardship=true,pledge=mode==='fixed'?'home':'ford';
 const start={settlement:'crew',homeMode:mode,stewardship,name:'Wielki Przewóz',seed:246013};
 let game=F.open(B.create(start)),orders=[],stages=[];
 const a=()=>game.battle,c=()=>game.campaign;
 function record(label){
  const s=c(),echo=B.exportSave(s);
  assert.equal(s.paused,true);assert.deepEqual(F.recover(echo),game);
  const last=s.completed.at(-1);
  stages.push({label,orders,subjects:s.home.jobs.changes,debt:s.arrears,injuries:B.living(s).filter(u=>u.injury).map(u=>u.id),save:echo,hour:s.hour,gold:s.gold,meal:s.rations,fuel:s.home.fuel,stock:{...s.home.stock},
   goal:last?.progress,bonus:last?.punctual,reserve:s.home.crew,pass:s.roster.lena?.skills,salvage:s.cargo.salvage,total:s.home.work.lesson?.elapsed,doctor:s.home.jobs?.care.lena,lenaHP:s.roster.lena?.hp,right:s.h2?.sites?.[s.home.place]?.right,health:B.living(s).map(u=>u.id+':'+u.hp+'/'+u.equipment.durability)});
  if(trace){const {save,orders,...metrics}=stages.at(-1);console.log(JSON.stringify(metrics));}
  game=F.recover(echo);orders=[];
 }
 function send(cmd){
  const order={...cmd};if(a()){order.round=a().round;if(cmd.type==='attack')order.aim=A.unit(a(),cmd.target).at;}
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

 const result=()=>({start,stages});
 hire('ira');hire('olin');
 if(mode==='mobile')act('moveHome',{to:'ford',pause:true});
 record('start');
 if(pledge)act('wardPledge',{offerId:'first-ford',place:pledge});
 startJob('first-ford');
 // The 34 real commands from the common injured-Lena opening, including disengagement.
 for(const [round,id,type,target] of [[1,"ira","move","D3"],[1,"ira","guard",null],[1,"lena","move","C4"],[1,"lena","guard",null],[1,"miran","move","C5"],[1,"miran","guard",null],[1,"olin","move","C3"],[1,"olin","guard",null],[2,"ira","guard",null],[2,"lena","attack","foe:1"],[2,"olin","attack","foe:1"],[2,"miran","attack","foe:3"],[3,"ira","guard",null],[3,"miran","attack","foe:3"],[3,"olin","attack","foe:3"],[3,"lena","attack","foe:1"],[4,"ira","guard",null],[4,"olin","attack","foe:1"],[4,"lena","attack","foe:1"],[4,"miran","guard",null],[5,"lena","guard",null],[5,"miran","move","D5"],[5,"miran","attack","foe:1"],[5,"ira","guard",null],[5,"olin","attack","foe:0"],[6,"miran","move","D4"],[6,"miran","attack","foe:0"],[6,"ira","guard",null],[6,"lena","attack","foe:2"],[6,"olin","attack","foe:2"],[7,"miran","disengage","E5"],[7,"ira","guard",null],[7,"lena","attack","foe:2"],[7,"olin","attack","foe:2"]]){assert.equal(a().round,round);pick(type,id,target);}
 record('ford');close();if(mode==='fixed')go('home');while(c().home.travel)act('waitHour');
 record('meet');
 if(helper)hire('runa');
 if(lesson&&direct)act('train',{id:'lena',skill:'relay'});
 else if(lesson)act('deck',{op:'build',kind:'yard'});
 act('swapHome',{stay:'lena',join:null});
 if(helper)act('swapHome',{stay:'runa',join:null});
 if(lesson&&!direct)act('yardTrain',{id:'lena',skill:'relay'});
 if(!care){act('priority',{job:'care',level:0});}
 record('rota');
 startJob('road-toll');post('olin','D2');post('miran','D6');guard();record('toll');close();
 
 go(mode==='fixed'?'home':'ford');
 record('back');
 if(!run)return result();
 while(c().home.work.lesson)act('waitHour');
 if(c().home.stock.food)act('houseCollect');
 act('fieldJoin',{id:'lena'});if(helper)act('fieldJoin',{id:'runa'});
 act('repair',{id:lesson?'ira':'miran'});
 if(spare)for(const id of ['miran','olin','ira','lena'])if(c().roster[id].equipment.durability===0)act('repair',{id});
 record('afterLesson');
 {
 slot('miran',0);
 startJob('sealed-recovery');pick('move','miran','D3');pick('pickup','miran','seal');post('olin','C3');guard(2);
 pick('handoff','miran','olin');pick('move','olin','B4');pick('deliver','olin');retreat();
 record('seal');close();
 }
 if(lesson){slot('lena',0);act('swap',{kind:'armor',id:'lena',other:'ira'});}else slot('miran',0);
 startJob('first-recover');pick('move',lesson?'lena':'miran','C4');
 if(lesson){
   pick('relay','lena','olin');pick('return','olin','B3');pick('deliver','olin');retreat();
 }else{
   pick('pickup','miran','ledger');guard(2);pick('handoff','miran','olin');pick('return','olin','B3');pick('deliver','olin');
   if(a()&&A.unit(a(),'miran').hp===0 ){pick('disengage','lena','B4');guard(3);pick('rescue','lena','miran');}
   retreat();
 }
 record('list');
 if(late){
   close();slot('miran',3);slot('olin',1);
   if(sub){act('swap',{kind:'armor',id:'lena',other:'ira'});slot('ira',3);}
   if(swap){act('swap',{kind:'armor',id:'lena',other:'miran'});slot('lena',3);}
   if(safe){act('swap',{kind:'armor',id:'lena',other:'olin'});slot('lena',1);slot('ira',3);}
   let price=B.preview(c(),{type:'accept',offerId:'late-toll'}).journey.rations;
   if(price>c().rations)act('buyRation',{qty:price-c().rations});
   record('road');
   startJob('late-toll');post(safe?'lena':'olin','D2');post(safe||sub?'ira':swap?'lena':'miran','D6');guard();record('late');if(equal){close();while(c().hour<62)act('waitHour');record('equal');}
 }
 if(all){
  assert(mode==='mobile'&&!lesson&&!helper&&!equal);
  const {support}=require('./disaster.cjs');
   close();go('ford');act('houseCollect');
 for(const itemId of ['buckle','salvage'])while(c().cargo[itemId])act('sell',{itemId});
 for(const id of ['miran','lena'])act('swapHome',{stay:id,join:null});
 for(const id of ['runa','nera'])hire(id);
 slot('ira',0);slot('runa',1);slot('nera',2);slot('olin',3);
 record('rondo');startJob('second-ford');support(a,send);record('night');close();
 for(const id of ['ira','runa'])act('heal',{id});
 while(c().roster.lena.hp<10)act('waitHour');
 for(const id of ['miran','lena'])act('fieldJoin',{id});
 for(const id of ['miran','lena','ira','runa'])act('repair',{id});
 for(const id of ['sil','wika'])hire(id);
 if(c().home.stock.food)act('houseCollect');
 while(c().rations<24)act('buyRation');
 record('eight');startJob('southern-ford');support(a,send);record('south');close();
 slot('ira',6);slot('runa',7);slot('sil',1);slot('olin',2);slot('wika',0);
 startJob('salt-return');pick('move','sil','D5');pick('pickup','sil','barrel');post('olin','C5');guard(2);pick('return','sil','B5');pick('deliver','sil');retreat();record('barrel');close();

  assert.equal(B.preview(c()).offers.length,0);
 }
 return result();
}
module.exports={sim};

if(require.main===module){
 for(const mode of ['mobile','fixed'])for(const [care,lesson,helper,direct=false]of[[true,true,false],[false,true,false],[true,false,false],[false,true,true],[true,true,false,true]]){
 const {stages}=sim({mode,care,lesson,helper,direct,equal:true});
 console.log(JSON.stringify({mode,care,lesson,helper,direct,stages:stages.map(({orders,save,...s})=>s)}));
 }
}

