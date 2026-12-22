'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(__dirname,'../..'),at=name=>require(path.join(root,name+'.cjs'));
const A=at('battle/core'),B=at('campaign/core'),F=at('app/flow');
const saved=fs.readFileSync(path.join(root,'tests/fixtures/cut/01-lekcja-bez-nauczyciela.json'),'utf8');
function session(){
 let v=F.recover(saved);
 const orders=[];
 const go=(cmd,...a)=>{
  const c=typeof cmd==='string'?{type:cmd,...a[0]}:cmd;
  v=F.transition(v,c);orders.push(c);return v.campaign;
 };
 const state=()=>v.campaign, battle=()=>v.battle;
 const tick=()=>{if(v.campaign.paused)go('pause',{paused:false});go('tick',{hours:1});};
 const auto=()=>{while(battle()?.side==='enemy')go(A.choose(battle()));};
 const atHome=()=>B.preview(state(),{type:'jobs'}),until=h=>{while(state().hour<h)tick();assert.equal(state().hour,h);};
 const join=id=>go('fieldJoin',{id});
 return {go,state,orders,battle,tick,until,auto,atHome,join};
}
const ideas=['normal','class','dual','shift','late'];
function prepare(who){
 const e=session(),{state,go,join}=e;
 if(['dual','shift'].includes(who)){
   join('dobek');
   go('swapHome',{stay:'nera',join:null});
 }
 if(who==='late'){e.until(24);go('priority',{job:'care',level:0});}
 if(who==='class')go('priority',{job:'care',level:0});
 if(who==='shift'){
  go('priority',{job:'teach',level:2});go('priority',{job:'care',level:1});
 }
 return e;
}
function read(e){
 const c=e.state(),p=e.atHome();
 return [c.hour,c.gold,c.rations,c.arrears,c.home.work.lesson?.elapsed??'done',p.tasks.filter(x=>!x.reason).map(t=>t.workers.join('>')).join(','),Object.values(c.roster).filter(x=>x.status!=='dead').map(u=>u.id[0]+u.hp).join(' ')];
}

function depart(idea,opts={}){
 const e=prepare(idea),{state,go,until,join,tick}=e;
 until(opts.hour??({normal:44,class:30,dual:38,late:36,shift:30})[idea]);
 const remaining=new Set(state().home.crew);
 for(const id of ['miran','lena','nera','dobek','ira'])if(remaining.has(id)&&id!==opts.leave)join(id);
 if(opts.armor)for(const who of opts.armor)go('repair',{id:who});
 for(const [id,slot] of opts.order||[])go('place',{id,slot});
 if(opts.sw)go('swap',{kind:'armor',id:opts.sw[0],other:opts.sw[1]});
 go('accept',{offerId:opts.offer||'first-recover'});while(state().travel)tick();
 const ready=state();go('begin');
 return Object.assign(e,{ready});
}
function take(e,cmd,actor='',arg=''){
 const b=e.battle();if(!b)throw Error('DONE');
 const c=A.legal(b).find(a=>a.type===cmd&&(!actor||a.actor===actor)&&(!arg||[a.to,a.target,a.parcel,a.trace].includes(arg)));
 if(!c)throw Error([cmd,actor,arg,'not legal'].join('/'));
 e.go(c);e.auto();
}
function info(c){
 const t=c.completed.at(-1);
 return {hour:c.hour,gold:c.gold,rations:c.rations,debt:c.arrears,contract:t.offerId,score:t.progress.done,payout:t.payout,
   people:Object.fromEntries(Object.values(c.roster).map(u=>[u.id,[u.hp,u.equipment.durability]]))};
}
const kit={order:[['lena',0],['dobek',1]],armor:['nera','dobek'],sw:['nera','lena']};
const hand=[['move','lena','C4'],['relay','lena','dobek'],['return','dobek'],['deliver','dobek'],['retreat']];
function first(idea,opts=kit){
 const e=depart(idea,opts);for(const c of hand)take(e,...c);return e;
}
const standard={...kit,order:[...kit.order,['miran',3],['nera',5]]}, rear={...kit,order:[...kit.order,['miran',5],['nera',3]]};
function onward(e,opt={}){
 const {go,tick,state,auto}=e;
 go('closeReport');
 for(const [id,slot] of opt.order||[])if(state().roster[id].hp>0)go('place',{id,slot});
 if(opt.sw)go('swap',{kind:'armor',id:opt.sw[0],other:opt.sw[1]});
 go('accept',{offerId:'late-toll'});while(state().travel)tick();
 const nextReady=state();go('begin');auto();
 return Object.assign(e,{nextReady});
}
function towers(e,north='dobek',south='miran'){
 const {state,battle,auto}=e;
 for(const [who,to] of [[north,'D2'],[south,'D6']]){
   if(battle()&&A.legal(battle()).some(c=>c.actor===who&&c.to===to&&c.type==='move')){
    take(e,'move',who,to);take(e,'guard',who);
   }
 }
 while(battle()&&battle().round<3){
   const ready=A.legal(battle()).find(c=>c.type==='guard');
   if(!ready)throw Error('NO_GUARD');
   e.go(ready);auto();
 }
 if(battle())take(e,'retreat');
 return e;
}
const preserve={order:[['nera',1],['miran',3],['lena',4],['dobek',5]],sw:['nera','dobek']};
function optional(w,option=standard){
 const e=first(w,option),south=e.state().roster.miran.hp?'miran':'lena';
 const variant=south==='miran'?preserve:{order:[['nera',1],['lena',3],['dobek',5]],sw:['nera','dobek']};
 return towers(onward(e,variant),'nera',south);
}
function follow(e,before=false){
 const {go,state,tick,until,join}=e;
 go('closeReport');go('travel',{to:'home'});while(state().travel)tick();
 const arrival=state();
 go('swapHome',{stay:'lena',join:null});
 if(!state().home.jobs.levels.care)go('priority',{job:'care',level:2});
 while(state().roster.lena.hp<10&&state().hour<90)tick();
 join('lena');
 const saved=state();
 let deficit=0;
 if(before){deficit=B.living(state()).length;go('buyRation',{qty:deficit});}
 try{go('accept',{offerId:'road-toll'});}
 catch(err){
   if(before||err.code!=='INSUFFICIENT_RATIONS') throw err;
   deficit=B.living(state()).length;go('buyRation',{qty:deficit});go('accept',{offerId:'road-toll'});
 }
 while(state().travel)tick();
 go('begin');return {e,arrival,saved,deficit};
}
function last(w,before=false){
 const {e,arrival,saved,deficit}=follow(optional(w),before);
 const {state,go,tick,until}=e;
 const gate=info(state());towers(e,'nera','miran');
 const third=info(state());
 go('closeReport');let outside=0;
 try{go('travel',{to:'home'});}catch(err){
   if(err.code!=='INSUFFICIENT_RATIONS')throw err;
   outside=B.living(state()).length;go('buyRation',{qty:outside});go('travel',{to:'home'});
 }
 while(state().travel)tick();
 const back=info(state());
 go('swapHome',{stay:'nera',join:null});
 until(80);const common=info(state());until(82);
 return {arrival:info(arrival),saved:info(saved),deficit,gate,third,outside,back,common,next:info(state()),orders:e.orders};
}

/*
 * Jedna rzeczywista kompania. 'normal': czekaj na zwykłe ukończenie lekcji.
 * 'class': odłóż opiekę, 'dual': zamień ludzi bez zmiany kolejki,
 * 'shift': zamień ludzi oraz daj nauce pierwszeństwo,
 * 'late': odłóż opiekę dopiero po wyleczeniu Mirana.
 * Wszystkie serie używają legalnego wejścia od godz. 18. Nie są testem optimum.
 */
function compare(){
 const pairs={};
 for(const w of ideas){
   const a=first(w,standard),b=first(w,rear);
   const one=info(a.state()),back=info(b.state());
   assert.equal(one.score,1);assert.equal(one.payout,12);
   const direct=towers(onward(a)),rotated=optional(w),flipped=optional(w,rear);
   const result={one,back,direct:info(direct.state()),rotated:info(rotated.state()),flipped:info(flipped.state())};
   result.orders={direct:direct.orders,rotated:rotated.orders,flipped:flipped.orders};
   pairs[w]=result;
 }
 assert.deepEqual(ideas.map(w=>pairs[w].one.hour),[55,41,49,41,47]);
 assert.deepEqual(ideas.map(w=>pairs[w].one.people.miran[0]),[5,0,5,10,10]);
 assert.equal(pairs.class.back.people.miran[0],1);
 assert.deepEqual(ideas.map(w=>pairs[w].rotated.score),[1,2,1,2,2]);
 assert.deepEqual(pairs.shift.rotated.people,pairs.late.rotated.people);
 assert.equal(pairs.shift.rotated.payout,29);
 assert.equal(pairs.shift.direct.score,1);
 const routes={advance:last('shift',true),unplanned:last('shift'),afterCare:last('late')};
 for(const r of Object.values(routes)){
   assert.equal(r.third.score,2);assert.equal(r.third.payout,24);
   assert.deepEqual(r.common.people,routes.afterCare.common.people);
   assert.equal(r.common.debt,0);assert.equal(r.common.rations,0);
 }
 const ary=fn=>Object.values(routes).map(fn);
 assert.deepEqual(ary(r=>r.gate.hour),[69,69,75]);
 assert.deepEqual(ary(r=>r.back.hour),[74,74,80]);
 assert.deepEqual(ary(r=>r.common.gold),[52,48,52]);
 assert.deepEqual(ary(r=>r.next.people.nera[0]),[10,10,1]);
 return {pairs,routes};
}
if(require.main===module)console.log(JSON.stringify(compare(),(k,v)=>k==='orders'&&!process.argv.includes('--orders')?undefined:v,2));
module.exports={session,prepare,depart,first,optional,compare,standard,hand,ideas,info,read};

