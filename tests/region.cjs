'use strict';
const assert=require('node:assert/strict');
const B=require('../campaign/core.cjs'),A=require('../battle/core.cjs'),F=require('../app/flow.cjs');

// Authentic historical route: pre-convoy rules are still reachable by importing older saves.
 const start={settlement:'legacy',name:'Cała Łacha',seed:246013};
function region(stop=8){
 let g=F.open(B.create(start));
 let n=0,log=[];
 const stages=[];
 const a=()=>g.battle,c=()=>g.campaign;
 const cmd=order=>{
   if(++n>1800)throw Error('loop');
   if(!order)throw Error('choice');
   let was=a();
   const sight=was&&{round:was.round,from:was.units.find(x=>x.id===order.actor)?.at,aim:was.units.find(x=>x.id===order.target)?.at};
   log.push({...order,...sight});
   try{
    g=F.transition(g,order);
    while(a()?.side==='enemy')g=F.transition(g,A.choose(a()));
   }catch(e){console.error(log.slice(-3));throw e;}
   if(was&&!a()){
     const raw=B.exportSave(c());
     assert.deepEqual(F.recover(raw),g);
     const r=c().completed.at(-1);
     stages.push({label:r.offerId,hour:c().hour,gold:c().gold,rations:c().rations,outcome:r.outcome,progress:r.progress,
       people:B.living(c()).map(u=>[u.id,u.hp,u.equipment.durability]),save:raw,orders:log.splice(0)});
     g=F.recover(raw);
   }
 };
 const hire=id=>cmd({type:'hire',id});
 const place=(id,slot)=>cmd({type:'place',id,slot});
 const wait=()=>{if(c().travel)cmd({type:'tick',hours:c().travel.duration});};
 const close=()=>{if(c().report)cmd({type:'closeReport'});};
 const accept=offerId=>{close();cmd({type:'accept',offerId});wait();cmd({type:'begin'});};
 const home=()=>{close();cmd({type:'travel',to:'home'});wait()};
 const buy=(qty)=>{if(qty>0)cmd({type:'buyRation',qty})};
 const sell=()=>{for(const itemId of ['buckle','salvage'])while(c().cargo[itemId])cmd({type:'sell',itemId});};
 const opts=()=>a()?A.legal(a()):[];
 const find=(type,id,to)=>opts().find(x=>x.type===type&&(!id||x.actor===id)&&(!to||x.to===to||x.target===to||x.parcel===to));
 const pick=(type,id,to)=>{const v=find(type,id,to);if(!v)throw Error([type,id,to,a()?.step].join(':'));cmd(v)};
 const point=(id,to)=>{pick('move',id,to);pick('guard',id);};
 const hold=(to=10)=>{while(a()&&a().round<to)pick('guard');};
 const leave=()=>{if(a())pick('retreat')};
 hire('ira');hire('olin');
 accept('first-ford');point('ira','D3');hold();
 close();place('lena',0);accept('second-ford');point('lena','D3');hold(2);leave();
 accept('road-toll');point('olin','D2');point('miran','D6');hold();
 
 // Pay the first day's wages for four before hiring four more people.
 home();cmd({type:'train',id:'ira'});sell();
 for(const id of ['runa','wika','sil','nera'])hire(id);

 for(let i=0;i<3;i++)buy(8);
 cmd({type:'swap',id:'ira',other:'nera',kind:'armor'});place('ira',0);place('runa',1);
 accept('first-recover');
 assert.equal(a().units.length,16);
 pick('move','ira','C4');pick('relay','ira','runa');pick('return','runa','B3');pick('deliver','runa');leave();
 if(stop===4)return {start,stages};
 close();place('ira',7);place('sil',1);place('wika',3);accept('late-toll');point('sil','D2');point('wika','D6');hold();
 close();place('lena',0);accept('southern-ford');point('lena','D3');hold(2);leave();

 close();buy(2);place('lena',2);place('runa',1);
 accept('salt-return');
 pick('move','runa','D5');pick('pickup','runa','barrel');point('lena','C5');
 hold(2);pick('return','runa','B5');pick('deliver','runa');leave();
 close();place('wika',1);accept('sealed-recovery');
 pick('move','wika','D3');pick('pickup','wika','seal');
 point('olin','C3');point('lena','C5');hold(2);
 pick('handoff','wika','olin');pick('return','olin','B4');pick('deliver','olin');leave();
 assert.equal(B.preview(c()).offers.length,0);
 return {start,stages};
}
module.exports={region};
if(require.main===module){
 const {stages}=region();
 for(const {save,orders,...s} of stages)console.log(s.label,s.hour,s.gold,s.rations,s.progress.done+'/'+s.progress.total,s.people.map(u=>u.join(':')).join(' '));
}

