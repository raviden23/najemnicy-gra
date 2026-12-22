'use strict';
// No save edits. All worlds are new games, every action uses the same bridge as HTML.
const path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(process.env.NJ_CORE || path.resolve(__dirname,'..'));
const A=require(root+'/battle/core.cjs'),B=require(root+'/campaign/core.cjs'),F=require(root+'/app/flow.cjs');
function run({mode='mobile',ship=false,inspect=false,delay=0,alt='dobek',}={}){
 // Authentic historical route: pre-convoy rules are still reachable by importing older saves.
 const start={settlement:'legacy',name:'Dwa brzegi',seed:246013,homeMode:mode};
 let g=F.open(B.create(start)), orders=[],stages=[];
 const b=()=>g.battle, c=()=>g.campaign;
 function send(x){
  const cmd={...x};if(g.battle)cmd.round=g.battle.round;
  orders.push(cmd);
  g=F.transition(g,x);
  for(let j=0;b()?.side==='enemy';j++){assert(j<50);g=F.transition(g,A.choose(b()));}
 }
 const close=()=>send({type:'closeReport'});
 const tick=hours=>send({type:'tick',hours});
 const unpause=()=>{if(c().paused)send({type:'pause',paused:false});};
 const journey=()=>{while(c().travel){unpause();tick(24);}};
 const begin=offerId=>{send({type:'accept',offerId});journey();send({type:'begin'});};
 const checkpoint=label=>{
  assert(!b());const save=B.exportSave(c());assert.deepEqual(F.recover(save),g);
  g=F.recover(save);stages.push({label,orders,save});orders=[];
 };
 function pick(type,id,to){
  const cmd=A.legal(b()).find(k=>k.type===type&&(!id||k.actor===id)&&(!to||k.to===to||k.parcel===to||k.target===to));
  if(!cmd)throw new Error([b()?.round,type,id,to].join(':'));
  send(cmd);
 }
 const guard=who=>pick('guard',who);
 const post=(id,to)=>{pick('move',id,to);guard(id);};
 const hold=()=>{while(b())guard();};
 const hire=id=>send({type:'hire',id});
 hire('ira');hire('olin');
 begin('first-ford');post('ira','D3');hold();
 assert.equal(c().completed.at(-1).progress.done,3);assert.equal(c().roster.ira.hp,3);
 checkpoint('ford');close();
 if(ship)send({type:'moveHome',to:'mill'});
 if(delay){unpause();tick(delay);}
 begin('road-toll');post('olin','D2');post('miran','D6');hold();
 assert.equal(c().completed.at(-1).progress.done,2);
 checkpoint('north');close();
 send({type:'travel',to:ship?'mill':'home'});journey();
 if(c().home.travel){unpause();tick(24);}
 assert.equal(c().place,c().home.place);
 if(inspect)send({type:'trial',id:alt});
 hire(alt);send({type:'swapHome',stay:'ira'});
 send({type:'place',id:'miran',slot:0});
 const preparation={hour:c().hour,gold:c().gold,location:c().place,fuel:c().home.fuel};
 begin('sealed-recovery');const at=c().hour;
 pick('move','miran','D3');pick('pickup','miran','seal');
 post('olin','C3');guard('lena');guard(alt);
 pick('handoff','miran','olin');pick('move','olin','B4');pick('deliver','olin');
 if(b())pick('retreat');
 assert.equal(c().completed.at(-1).progress.done,1);assert.equal(c().roster.ira.hp,3);
 checkpoint('mill');
 const state=c(),report=state.completed.at(-1);
 const outcome={at,hour:state.hour,gold:state.gold,rations:state.rations,arrears:state.arrears,fuel:state.home.fuel,
    bonus:report.punctual,crew:state.home.crew,field:B.living(state).map(x=>[x.id,x.hp,x.equipment.durability])};
 return {start,stages,preparation,outcome};
}
function sample(){
 const variants=[
  {mode:'fixed',inspect:true},{mode:'mobile',inspect:true},{ship:true,inspect:true},
  {mode:'fixed'},{mode:'mobile'},{ship:true},{ship:true,inspect:true,delay:2},{ship:true,inspect:true,delay:3}];
 const all=variants.map(j=>run(j));
 for(let k of [0,3]){
   const fixed=JSON.parse(all[k].stages.at(-1).save),park=JSON.parse(all[k+1].stages.at(-1).save);
   assert.equal(fixed.state.home.mode,'fixed');
   fixed.state.home.mode='mobile';assert.deepEqual(fixed,park);
 }
 for(let j=1;j<all.length;j++)assert.deepEqual(all[0].outcome.field,all[j].outcome.field);
 return all.map(({preparation,outcome:{field,...out}},i)=>({...variants[i],...out,field:field.map(x=>x.join('/')).join(',')}));
}
if(require.main===module){
 console.table(sample());for(const alt of ['runa','wika','nera'])for(const ship of [false,true]){
 const options={alt,mode:ship?'mobile':'fixed',ship};console.log(alt,ship,JSON.stringify(run(options).outcome));
 }
}
module.exports={run,sample};


