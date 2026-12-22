'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const B = require('../campaign/core.cjs');
const F = require('../app/flow.cjs');
const {sim} = require('./convoy.cjs');
const six = {stewardship:true,stop:6};
const route = {...six,visit:true,rekit:true};
const entitled = {...route,pledge:'ford'};
const read = stage => F.recover(stage.save).campaign;
const state = opts => read(sim(opts).stages.at(-1));
const accounting = s => [s.hour,s.gold,s.arrears,s.rations,s.home.stock.food,s.home.fuel,s.cargo.salvage];
const condition = s => Object.values(s.roster).map(x=>[x.id,x.hp,x.injury,x.dead,x.equipment.durability]);
const deaths = s => condition(s).filter(x=>x[3]).length;
const injuries = s => condition(s).filter(x=>!x[3]&&x[2]).length;
test('no compulsory motion: parked mobile home reproduces fixed home over 5 jobs',()=>{
 const mobile=state({meet:'home'}),fixed=state({mode:'fixed',meet:'home'});
 assert.equal(mobile.home.mode,'mobile');assert.equal(fixed.home.mode,'fixed');
 assert.deepEqual({...mobile,home:{...mobile.home,mode:'fixed'}},fixed);
 const moving=state({});
 assert.deepEqual(condition(moving),condition(fixed));
 assert.deepEqual([moving.hour,moving.gold,moving.rations,moving.home.fuel],[35,65,17,2]);
 assert.deepEqual([fixed.hour,fixed.gold,fixed.rations,fixed.home.fuel],[41,59,9,10]);
});
test('a pledge trades a real iron for local production, not money or a combat boost',()=>{
 const {stages}=sim(entitled),a=read(stages.at(-1)),b=state(route);
 assert.deepEqual(a.home.crew,['ira']);assert.deepEqual(condition(a),condition(b));
 assert.deepEqual(accounting(a),[47,93,0,18,6,2,2]);
 assert.deepEqual(accounting(b),[47,93,0,6,0,2,3]);
 assert.equal(a.h2.sites.ford.right,a.completed[0].battleId);
 assert(!b.h2.sites.ford.right);
 const at=key=>read(stages.find(x=>x.label===key));
 assert.equal(at('night').home.travel.duration-at('night').home.travel.elapsed,3);
 assert.equal(at('toll').home.work.lesson.elapsed,8);
 assert(at('rejoin').roster.ira.skills.includes('relay'));
 assert.deepEqual(at('list').home.crew,['runa']);
 assert.equal(at('list').hour,35);
});
test('compare same hour, not just cash before and after payroll',()=>{
 const a=state(entitled),b=state({...route,meet:'home',mode:'fixed',pledge:'home'});
 assert.deepEqual(accounting(b),[56,73,0,13,3,10,2]);
 assert.deepEqual(condition(a),condition(b));
 const closed=B.dispatch(a,{type:'closeReport'});
 const ready=B.dispatch(closed,{type:'pause',paused:false});
 const matched=B.dispatch(ready,{type:'tick',hours:9});
 assert.deepEqual(accounting(matched),[56,83,0,13,12,2,2]);
 assert.equal(matched.hour,b.hour);
 assert.equal(matched.gold-b.gold,a.completed.reduce((d,v,i)=>d+v.punctual-b.completed[i].punctual,0));
});
test('alternate quick sixth job: the same two objectives, more wounds, not a free win',()=>{
 const safer=state(entitled),risk=state({...six,teach:false,sub:true});
 assert.deepEqual([safer.completed.at(-1).progress.done,risk.completed.at(-1).progress.done],[2,2]);
 assert.deepEqual([deaths(safer),deaths(risk),injuries(safer),injuries(risk)],[0,0,2,4]);
 assert.deepEqual(accounting(risk),[45,116,0,6,0,2,3]);
 const unadapted=state({...six,teach:false});
 assert.deepEqual([unadapted.completed.at(-1).progress.done,deaths(unadapted)],[0,2]);
 const rush=state({...six,pledge:'ford'});
 assert.deepEqual([rush.completed.at(-1).progress.done,deaths(rush)],[1,2]);
});
test('a home arriving mid-battle does not lose the rest of the settlement hours',()=>{
 const root=sim({stewardship:true,stop:1}).stages[0],A=require('../battle/core.cjs');
 for(let delay=3;delay<=5;delay++){
   let game=F.recover(root.save);
   function send(cmd){
     game=F.transition(game,cmd);
     while(game.battle?.side==='enemy')game=F.transition(game,A.choose(game.battle));
   }
   for(let j=0;j<delay;j++)send({type:'waitHour'});
   send({type:'accept',offerId:'first-ford'});send({type:'tick',hours:6});
   const t=game.campaign.home.travel;
   assert.equal(t.duration-t.elapsed,6-delay);
   send({type:'begin'});
   send(A.legal(game.battle).find(m=>m.type==='move'&&m.to==='D3'&&m.actor==='ira'));
   while(game.battle)send(A.legal(game.battle).find(m=>m.type==='guard'));
   assert.equal(game.campaign.hour,8+delay);
   assert.equal(game.campaign.home.work.elapsed,Math.max(0,delay-4));
   game=F.recover(B.exportSave(game.campaign));
   send({type:'closeReport'});
   while(game.campaign.hour<16)send({type:'waitHour'});
   assert.equal(game.campaign.home.place,'ford');
   assert.equal(game.campaign.home.work.elapsed,0);
   assert.equal(game.campaign.home.stock.food,3);
   assert.equal(game.campaign.h2.sites.ford.used,1);
   assert.equal(game.campaign.completed.length,1);
 }
});
