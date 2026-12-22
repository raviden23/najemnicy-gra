'use strict';

const B=require('../core.cjs');
const A=require('../../battle/core.cjs');
const run=(state,...commands)=>commands.reduce(B.dispatch,state);
const hire=id=>({type:'hire',id}), accept=offerId=>({type:'accept',offerId});
const tick=hours=>({type:'tick',hours}),begin={type:'begin'};
const settle=result=>({type:'settle',result});
const close={type:'closeReport'};
const home={type:'travel',to:'home'};

function firstFord(){
  const campaign=run(B.create({settlement:'legacy',name:'Próba B2',seed:246013}),hire('ira'),hire('olin'),accept('first-ford'),tick(6),begin);
  let battle=A.create(campaign.pending);
  battle=A.dispatch(battle,{type:'move',actor:'ira',to:'D3'});
  while(!A.result(battle)&&battle.step<200){
    battle=A.dispatch(battle,battle.side==='enemy'?A.choose(battle):A.legal(battle).find(cmd=>cmd.type==='guard'));
  }
  return {history:battle.history,state:run(campaign,settle(A.result(battle)))};
}

function fork(raw,path) {
  let c=run(B.importSave(raw),close);
  if(path==='lesson'||path==='lessonSwap'||path==='healing'){
    c=run(c,home,tick(6));
    if(path==='healing')c=run(c,{type:'sell',itemId:'buckle'},{type:'heal',id:'ira'});
    else c=run(c,{type:'train',id:'ira'});
    if(path==='lessonSwap')c=run(c,{type:'swap',kind:'armor',id:'ira',other:'miran'});
  }
  if(path==='fastFord')return run(c,{type:'place',id:'lena',slot:0},accept('second-ford'),begin);
  if(path==='fastRisk')return run(c,accept('second-ford'),begin);
  return run(c,accept('first-recover'),tick(10),begin);
}
function playOpening(campaign,path,withdraw=true) {
  let battle=A.create(campaign.pending);
  const move=cmd=>{battle=A.dispatch(battle,cmd);};
  const ai=()=>{while(!A.result(battle)&&battle.side==='enemy')move(A.choose(battle));};
  let namedLegal=[], afterFirstAct;
  if(campaign.pending.missionId==='ford') {
    move({type:'move',actor:path==='fastRisk'?'ira':'lena',to:'D3'});
    while(!A.result(battle)&&battle.round===1&&battle.step<30) {
      if(battle.side==='enemy')ai();
      else move(A.legal(battle).find(x=>x.type==='guard'));
    }
  } else {
    move({type:'move',actor:'ira',to:'C4'});
    namedLegal=A.legal(battle);
    const taught=namedLegal.find(x=>x.type==='relay'&&x.actor==='ira'&&x.target==='olin');
    move(taught||{type:'pickup',actor:'ira',parcel:'ledger'});ai();
    afterFirstAct={parcel:battle.parcels.find(x=>x.id==='ledger'),available:A.legal(battle)};
    if(taught){
      move({type:'return',actor:'olin',trace:'trace:1',to:'B3'});move({type:'deliver',actor:'olin'});ai();
      if(path==='lessonRescue') {
        move({type:'disengage',actor:'lena',to:'B4'});ai();
        move({type:'guard',actor:'miran'});ai();
        move({type:'rescue',actor:'lena',target:'ira'});ai();
      }
    }
  }
  if(withdraw&&!A.result(battle))move({type:'retreat'});
  const result=A.result(battle);
  return {namedLegal,afterFirstAct,battle,result,state:result?run(campaign,settle(result)):null};
}

if(require.main===module){
  const fs=require('node:fs'), path=require('node:path');
  const proof=firstFord(), raw=B.exportSave(proof.state);
  const summary={firstFord:proof.state.completed[0],firstFordCommands:proof.history,paths:{}};
  for(const name of ['direct','healing','lesson','lessonSwap','fastFord','fastRisk']){
    const c=fork(raw,name), opening=playOpening(c,name);
    summary.paths[name]={entry:{hour:c.hour,gold:c.gold,rations:c.rations,gear:c.pending.units,premia:c.undertaking.early},
      firstNewAction:opening.namedLegal.find(x=>x.type==='relay')??null,
      result:opening.result,report:opening.state?.completed.at(-1),commands:opening.battle.history};
  }
  const now=JSON.stringify(summary,null,2)+'\n';
  if(process.argv.includes('--write')){
    fs.writeFileSync(path.join(__dirname,'B2-start.json'),raw+'\n');
    fs.writeFileSync(path.join(__dirname,'B2-scenarios.json'),now);
  }else process.stdout.write(now);
}
module.exports={firstFord,fork,playOpening,run,hire,accept,tick,begin,close};
