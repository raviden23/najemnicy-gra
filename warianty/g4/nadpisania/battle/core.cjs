'use strict';
// An order is the only way to alter state. Renderers and AI call the same
// legal/preview pair; neither advances the shared percent stream.
const {derive,percent,maxHp}=require('../shared/rules.cjs');
const gear=require('./data/gear.json');
const opposition=require('./data/opposition.json');
const callsigns=require('./data/callsigns.json');
const rules=require('./data/rules.json');
const f=require('./field.cjs');
const convoy=require('./convoy.cjs');
const hands=require('./busy-hands.cjs');
const condition=require('./condition.cjs');
const controller=require('./ai.cjs');
const {forecast,outcome}=require('./impact.cjs');
const copy=o=>JSON.parse(JSON.stringify(o));
const check=(condition,code)=>{if(!condition)throw Object.assign(new Error(code),{code});};
const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;
const text=s=>typeof s==='string'&&s.length>0;
const other=side=>side==='player'?'enemy':'player';
const unit=(b,id)=>b.units.find(u=>u.id===id);
const add=(u,k)=>{if(!u.marks.includes(k))u.marks.push(k);};
const matches=(a,b)=>a&&b&&Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&b[k]===a[k]);
function oppositionLimit(input){return f.mission(input).maxFoes||8;}
function countOpposition(input){return Math.min(input.units.length,oppositionLimit(input));}
// The charter and battle share the same deployment. No style forecast,
// damage roll, portrait seed or sample battle is needed to show the camp.
function deployment(input) {
  const mission=f.mission(input), a=opposition[input.enemyId], beast=input.enemyId==='swarm';
  const order=input.offerId, local=Object.hasOwn(callsigns,order)?callsigns[order]:
    /^relief-[0-9]+$/.test(order)?callsigns['relief-*']:null;
  return Array.from({length:countOpposition(input)},(_,i)=>{
    const wear=!beast&&mission.foeGear?.[i]||{};
    return {at:(mission.foes||f.data.foes)[i], name:(local||a.names)[i],
      weaponId:wear.weaponId||a.weaponId, armorId:wear.armorId||a.armorId};
  });
}
function wheelPath(offerId){
  const d=f.data.millTrace;
  if(offerId!==d.offerId)return null;
  return {id:'trace:house', owner:'home', start:d.route[0], end:d.route.at(-1),
    capacity:rules.heavy, expires:1+rules.traceLife};
}
function create(input){
  check(input&&text(input.battleId)&&text(input.offerId)&&integer(input.battleSeed,0,4294967295),'BATTLE_INPUT');
  check(Object.hasOwn(f.data.missions,input.missionId)&&Object.hasOwn(f.data.terrains,input.terrainId)&&Object.hasOwn(opposition,input.enemyId),'BATTLE_MISSION');
  check(Array.isArray(input.units)&&integer(input.units.length,1,8),'BATTLE_PARTY');
  const ids=new Set(),slots=new Set();
  for(const u of input.units){
    check(u&&text(u.id)&&text(u.name)&&!ids.has(u.id)&&integer(u.startSlot,0,7)&&!slots.has(u.startSlot),'BATTLE_SLOT');
    check(u.stats&&['skill','alert','endurance','resolve'].every(k=>integer(u.stats[k],1,10))&&integer(u.hp,1,maxHp(u.stats)),'BATTLE_STATS');
    check(u.look&&['face','hair','skin','tint'].every((k,i)=>integer(u.look[k],0,[5,7,4,5][i]))&&[null,'wound'].includes(u.injury)&&Array.isArray(u.skills)&&u.skills.every(text),'BATTLE_PERSON');
    const g=u.equipment;
    check(g&&Object.hasOwn(gear.weapons,g.weaponId)&&Object.hasOwn(gear.armors,g.armorId)&&integer(g.durability,0,gear.armors[g.armorId].durability),'BATTLE_GEAR');
    ids.add(u.id);slots.add(u.startSlot);
  }
  const mission=f.mission(input);
  const parcels=(mission.parcels||[]).map(p=>({...p,carrier:null,delivered:null,passedRound:null}));
  const b={parcels,traces:[],rulesVersion:rules.version,dataVersion:rules.dataVersion,battleId:input.battleId,offerId:input.offerId,
    seed:input.battleSeed,missionId:input.missionId,terrainId:input.terrainId,enemyId:input.enemyId,
    step:0,round:1,side:'player',active:null,units:[],history:[],feed:[],progress:{done:0,total:f.total(input)},outcome:null};
  if(Object.hasOwn(input,'supply')){
    check(input.supply&&ids.has(input.supply.pasteCarrierId),'BATTLE_SUPPLY');
    b.supply={pasteCarrierId:input.supply.pasteCarrierId,pasteUsed:false};
  }
  function introduce(source,side,at){
    const u={...copy(source),side,at,ready:true,guarding:false,misses:null,marks:[],saved:false};
    if(u.hp<=rules.woundAt)u.injury='wound';
    u.effort=0;u.stress=Number(!!u.injury);
    b.units.push(u);
  }
  for(const u of input.units)introduce(u,'player',(mission.starts||f.data.starts)[u.startSlot]);
  if(b.missionId==='ford'&&input.classicFord!==true)b.convoy=convoy.welcome(input.offerId==='first-ford'&&b.enemyId==='raiders');
  const a=opposition[input.enemyId];
  const oppositionHere=deployment(input);
  for(let i=0;i<oppositionHere.length;i++){
    let id='foe:'+i;
    while(ids.has(id))id=':'+id;
    const seed=derive(input.battleSeed,id);
    const beast=input.enemyId==='swarm';
    const {name,at,armorId,weaponId}=oppositionHere[i];
    introduce({id,name,hp:a.hp,stats:a.stats,injury:null,skills:[],look:{beast,face:seed%6,hair:(seed>>>4)%8,skin:(seed>>>8)%5,tint:(seed>>>12)%6},
      equipment:{weaponId,armorId,durability:beast?a.hide.durability:gear.armors[armorId].durability}},'enemy',at);
    if(convoy.moving(b))b.units.at(-1).fordRole=i%2===0?'pressure':'crossing';
  }
  if(convoy.moving(b)&&oppositionHere.length>=3)b.convoy.reserveUnit=b.units.pop();
  if(Object.hasOwn(input,'houseTrace')){
    const trace=wheelPath(input.offerId);
    check(input.houseTrace===true&&trace&&input.terrainId==='mill'&&input.missionId==='recover','BATTLE_SUPPLY');
    b.traces.push(trace);
    b.houseTrace=true;
  }
  return b;
}
function actors(b){
  return f.standing(b,b.side).filter(u=>u.ready&&(!b.active||u.id===b.active));
}
function legal(b){
  if(b.outcome)return [];
  const out=[];
  for(const u of actors(b)){
    const actor=u.id;
    if(!b.active)for(const [to,path] of Object.entries(f.routes(b,u))){
      out.push({type:path.breakAway&&(!convoy.moving(b)||path.contact)?'disengage':'move',actor,to});
      if(!path.breakAway&&!path.vein&&b.supply?.pasteCarrierId===actor&&!b.supply.pasteUsed)out.push({type:'pasteMove',actor,to});
    }
    if(!b.active)for(const tr of f.readyPaths(b,u))if(!tr.reason)out.push({type:'return',actor,trace:tr.id,to:tr.start});
    if(b.parcels.length){
      const carried=f.carried(b,u);
      const partners=f.standing(b,u.side).filter(x=>f.adjacent(x.at,u.at)&&!f.carried(b,x));
      if(carried){
        if(u.at===f.mission(b).gates[u.side])out.push({type:'deliver',actor});
        if(carried.passedRound!==b.round)for(const x of partners)out.push({type:'handoff',actor,target:x.id});
      }else{
        for(const p of b.parcels.filter(x=>x.at===u.at)){
          out.push({type:'pickup',actor,parcel:p.id});
          if(u.skills.includes('relay')&&p.passedRound!==b.round){
            for(const x of partners)out.push({type:'relay',actor,parcel:p.id,target:x.id});
          }
        }
      }
    }
    for(const v of b.units){
      if(!b.fordWithdrawal&&f.alive(v)&&v.side!==u.side&&f.reach(u,u.at,v.at))out.push({type:'attack',actor,target:v.id});
      if(v.side===u.side&&v.hp===0&&!v.saved&&f.adjacent(u.at,v.at))out.push({type:'rescue',actor,target:v.id});
      if(!b.fordWithdrawal&&u.skills.includes('relieve')&&v.side===u.side&&f.alive(v)&&v.guarding&&!v.ready&&
         f.adjacent(u.at,v.at)&&!f.carried(b,u)&&!f.carried(b,v))out.push({type:'relieve',actor,target:v.id});
    }
    out.push({type:'guard',actor});
    if(hands.active(b)&&u.side==='player')out.push(...hands.options(b,u,convoy.preview(b)));
  }
  if(b.side==='player')out.push({type:'retreat'});
  return out;
}
function allowed(b,cmd){const c=legal(b).find(candidate=>matches(candidate,cmd));check(c,'BATTLE_ORDER');return c;}
function describe(b,c){
  const u=unit(b,c.actor);
  if(c.type==='move'||c.type==='pasteMove'||c.type==='disengage'){
    const path=f.routes(b,u)[c.to],mass=f.mass(b,u);
    const paste=c.type==='pasteMove';
    const after=condition.spend(u,paste?'move':c.type,path.cost,mass);
    if(!paste)return {...c,...path,mass,after};
    const returnArea=[c.to,...f.edges[c.to]];
    const canUse=x=>x.id!==u.id&&x.ready&&returnArea.includes(x.at)&&f.mass(b,x)<=mass;
    return {...c,...path,mass,after,capacity:mass,expires:b.round+rules.traceLife,returnArea,
      enemies:f.opposed(b,u).filter(canUse).map(x=>x.name)};

  }
  if(c.type==='return')return {...c,...f.readyPaths(b,u).find(x=>x.id===c.trace)};
  if(['pickup','relay','handoff','deliver'].includes(c.type)){
    const p=c.parcel?b.parcels.find(x=>x.id===c.parcel):f.carried(b,u);
    const recipient=c.target?unit(b,c.target):u;
    return {...c,name:p.name,cargoMass:p.mass,mass:f.armor(recipient).mass+p.mass};
  }
  if(c.type==='attack')return {...c,...forecast(u,unit(b,c.target),b)};
  if(c.type==='relieve'){
    const v=unit(b,c.target);
    return {...c,from:u.at,to:v.at,targetFrom:v.at,targetTo:u.at,targetLosesGuard:true,
      stopped:rules.guard,after:condition.spend(u,'guard')};
  }
  if(c.type==='guard')return {...c,stopped:rules.guard,after:condition.spend(u,'guard')};
  if(c.type==='retreat')return {...c,done:b.progress.done,total:b.progress.total,left:b.units.filter(x=>x.side==='player'&&!x.hp&&!x.saved).map(x=>x.name)};
  return {...c};
}
function preview(b,cmd){return describe(b,allowed(b,cmd));}
function push(b,event){
  b.feed.push({round:b.round,...event});
  if(b.feed.length>128)b.feed.shift();
}
function finish(b,outcome){
  if(convoy.moving(b)&&!b.convoy.reason)b.convoy.reason=convoy.reason(b,outcome==='retreat'?'withdraw':outcome==='win'?'completed':!f.standing(b,'player').length?'noEscort':'dusk');
  b.outcome=outcome;
  b.active=null;
}
function finishProgress(b){finish(b,b.progress.done===b.progress.total?'win':b.progress.done?'partial':'loss');}
function checkEnd(b){
  if(!f.standing(b,'player').length){finish(b,b.progress.done?'partial':'loss');return true;}
  if(b.parcels.length&&b.parcels.every(p=>p.delivered)){finishProgress(b);return true;}
  if(!f.standing(b,'enemy').length){
    if(convoy.moving(b))return false;
    if(b.parcels.length){
      for(const p of b.parcels)if(!p.delivered){
        p.carrier=null;p.at=null;p.delivered='player';b.progress.done++;
      }
      finishProgress(b);return true;
    }
    if(b.missionId!=='ford'){
      b.progress.done=b.progress.total;finishProgress(b);return true;
    }
    // No opposition: secure the groups that haven't left yet, never restore lost ones.
    if(convoy.active(b)){
      const clocked=b.progress.done;
      const resolved=convoy.progressWithoutEnemy(b);
      resolved.clocked=clocked;resolved.cleared=b.progress.done-clocked;
      for(const e of resolved.events)push(b,e);
      b.convoy.clear=resolved;push(b,{type:'familyDusk',...resolved});
    }else b.progress.done+=f.mission(b).checkpoints.filter(r=>r>=b.round).length;
    finish(b,b.progress.done===b.progress.total?'win':b.progress.done?'partial':'loss');return true;
  }
  return false;
}
function groupStep(b){
  for(const event of convoy.advance(b)){
    if(event.actor)add(unit(b,event.actor),'held');
    push(b,event);
  }
  hands.afterRound(b);
  return b.progress.done===b.progress.total;
}
function advance(b){
  if(checkEnd(b))return;
  // With the wave already seen and no one awaiting rescue, no remaining
  // activation changes the crossing. Include this round, then end at dusk.
  if(convoy.safePassage(b)&&!b.units.some(u=>u.side==='player'&&u.hp===0&&!u.saved)){
    const start=b.round,clocked=b.progress.done,limit=f.mission(b).limit;
    for(let r=start;r<=limit;r++){
      b.round=r;
      if(groupStep(b))break;
    }
    b.convoy.clear={start,clocked,cleared:b.progress.done-clocked};
    finishProgress(b);return;
  }
  b.side=other(b.side);
  if(actors(b).length)return;
  b.side=other(b.side);
  if(actors(b).length)return;
  const mission=f.mission(b);
  if(convoy.active(b)){
    if(groupStep(b)){finishProgress(b);return;}
  }else if(mission.checkpoints?.includes(b.round)){
    const goals=f.objectives(b);
    const holders=f.standing(b,'player').filter(x=>goals.includes(x.at));
    for(const holder of holders)add(holder,'held');
    if(b.missionId==='ford'){
      if(holders.length)b.progress.done++;
      push(b,{type:holders.length?'passed':'blocked',actor:holders[0]?.id||null});
    }else{
      // A toll is broken by simultaneous occupation, not by visiting each
      // post one at a time. A previous partial success can still be banked.
      b.progress.done=Math.max(b.progress.done,holders.length);
      push(b,{type:'secured',count:holders.length,best:b.progress.done,posts:holders.map(x=>x.at)});
      if(b.progress.done===b.progress.total){finishProgress(b);return;}
    }
  }
  if(b.round>=mission.limit){
    finish(b,b.progress.done===b.progress.total?'win':b.progress.done?'partial':'loss');return;
  }
  b.round++;b.side='player';b.traces=b.traces.filter(x=>x.expires>=b.round);
  const arrivals=convoy.arrive(b);if(arrivals)push(b,arrivals);
  for(const u of b.units){
    u.guarding=false;u.ready=f.alive(u)&&!hands.occupied(b,u);
    if(convoy.moving(b))delete u.escortRound;
    if(u.ready)Object.assign(u,condition.spend(u,'round'));
  }
  if(hands.active(b)&&!actors(b).length){
    b.side='enemy';
    if(!actors(b).length){b.side='player';advance(b);}
  }
}
// Commit a known effect through the same code for a real roll and for
// counterfactual, seedless branches. Forecast supplies all damage math.
function strike(b,c,{odds,count,after,mod},hit,effect,roll){
    const u=unit(b,c.actor),v=unit(b,c.target);
    const ford=convoy.moving(b)&&u.side==='enemy'?{
      targetEscort:hands.active(b)?b.hands.guides.filter(g=>g.actor===v.id).map(g=>g.no):
        convoy.escorting(b,v)?convoy.nearGroups(b,v):[],
      ...(hands.active(b)?{targetGuide:true}:{}),targetWound:v.injury==='wound',targetHP:v.hp,fromReserve:!!u.fordReserve
    }:null;
    Object.assign(u,after);
    v.equipment.durability-=effect.armor;v.hp-=effect.hp;
    v.stress+=effect.stress;
    for(const id of effect.shaken)unit(b,id).stress++;
    if(v.hp<=rules.woundAt)v.injury='wound';
    if(effect.hp)add(v,'hurt');
    if(!v.hp){
      v.ready=false;v.guarding=false;
      const cargo=f.carried(b,v);
      if(cargo){cargo.at=v.at;cargo.carrier=null;}
    }
    add(u,'fought');
    u.misses=hit==='miss'&&odds.eligible?{target:v.id,weapon:u.equipment.weaponId,count:Math.min(count+1,2)}:null;
    push(b,{...c,hit,effect,...(roll===undefined?{}:{roll}),odds,mod,from:u.at,to:v.at,...(ford?{ford}:{})});
    const interrupted=hands.interrupt(b,u,v,hit);if(interrupted)push(b,interrupted);
}
function endActivation(b,u){
  u.ready=false;b.active=null;delete b.fordWithdrawal;advance(b);return b;
}
function attackBranches(state,cmd){
  const c=allowed(state,cmd);
  check(c.type==='attack','BATTLE_ORDER');
  // Do not enumerate the seed value, even to clone/delete it afterwards.
  const snapshot=Object.fromEntries(Object.keys(state).filter(k=>k!=='seed').map(k=>[k,state[k]]));
  const description=describe(snapshot,c);
  return ['full','graze','miss'].filter(hit=>description.odds[hit]>0).map(hit=>{
    const b=copy(snapshot);b.history.push(c);b.step++;
    hands.cancel(b,unit(b,c.actor));
    strike(b,c,description,hit,description.effects[hit]);
    endActivation(b,unit(b,c.actor));
    return {hit,b};
  });
}
function dispatch(state,cmd){
  const c=allowed(state,cmd), b=copy(state);
  b.history.push(c);b.step++;
  if(c.type==='retreat'){finish(b,'retreat');return b;}
  const u=unit(b,c.actor);
  hands.cancel(b,u);
  if(c.type==='move'||c.type==='pasteMove'||c.type==='disengage'){
    const from=u.at,path=describe(b,c);
    Object.assign(u,path.after);
    u.at=c.to;
    if(c.type==='pasteMove')b.supply.pasteUsed=true;
    const trace=(path.vein||c.type==='pasteMove')?{id:'trace:'+b.step,owner:u.id,start:from,end:u.at,capacity:f.mass(b,u),expires:b.round+rules.traceLife}:null;
    if(trace)b.traces.push(trace);
    push(b,{...c,from,trace});
    if(c.type==='move'||c.type==='pasteMove'){b.active=u.id;if(convoy.moving(b)&&path.breakAway)b.fordWithdrawal=true;return b;}
  }else if(c.type==='return'){
    const trace=b.traces.find(x=>x.id===c.trace);
    const from=u.at;u.at=trace.start;
    b.traces=b.traces.filter(x=>x.id!==c.trace);
    add(u,'returned');push(b,{...c,from,owner:trace.owner});
    b.active=u.id;return b;
  }else if(['pickup','relay','handoff','deliver'].includes(c.type)){
    const p=c.parcel?b.parcels.find(x=>x.id===c.parcel):f.carried(b,u);
    const recipient=c.target?unit(b,c.target):u;
    p.at=null;p.carrier=recipient.id;
    add(u,'carried');add(recipient,'carried');
    if(c.target){add(u,'handed');p.passedRound=b.round;}
    if(c.type==='deliver'){
      p.delivered=u.side;p.carrier=null;
      if(u.side==='player')p.deliveredBy=u.id;
      if(u.side==='player')b.progress.done++;
    }
    push(b,{...c,parcel:p.id});
  }else if(c.type==='attack'){
    const description=describe(b,c),roll=percent(b.seed);
    b.seed=roll.seed;
    const {odds,effects}=description;
    const hit=outcome(odds,roll.value),effect=effects[hit];
    strike(b,c,description,hit,effect,roll.value);
  }else if(c.type==='relieve'){
    const v=unit(b,c.target),{from,to,after}=describe(b,c);
    [u.at,v.at]=[to,from];
    Object.assign(u,after);u.guarding=true;v.guarding=false;
    push(b,{...c,from,to});
  }else if(c.type==='lead'){
    const plans=convoy.preview(b);
    Object.assign(u,condition.spend(u,'guard'));u.guarding=false;
    hands.lead(b,u,c,plans);push(b,c);
  }else if(c.type==='coverAlly'){
    Object.assign(u,condition.spend(u,'guard'));u.guarding=true;
    hands.cover(b,u,c);push(b,c);
  }else if(c.type==='guard'){
    Object.assign(u,describe(b,c).after);u.guarding=true;
    const escort=convoy.moving(b)&&u.side==='player'&&!hands.active(b);
    if(escort)u.escortRound=b.round;
    push(b,escort?{...c,escort:convoy.nearGroups(b,u)}:c);
  }else if(c.type==='rescue'){
    const v=unit(b,c.target);v.saved=true;v.hp=1;v.at=null;v.injury='wound';
    add(u,'rescued');push(b,c);
  }
  if(c.type!=='attack')u.misses=null;
  return endActivation(b,u);
}
function result(b){
  if(!b.outcome)return null;
  const clear=!f.standing(b,'enemy').length||b.outcome==='win';
  const units=b.units.filter(u=>u.side==='player').map(u=>{
    const dead=u.hp===0&&!clear&&!u.saved;
    return {id:u.id,hp:dead?0:Math.max(1,u.hp),armorLeft:u.equipment.durability,injury:u.injury,dead,marks:[...u.marks]};
  });
  const loot=[];
  if(['ford','recover'].includes(b.missionId)&&b.progress.done>0)loot.push({itemId:'buckle',qty:rules.loot.buckle});
  if(b.outcome==='win'&&b.missionId!=='relief'){
    loot.push({itemId:'salvage',qty:rules.loot.salvage});
    if(b.missionId==='ford')loot.push({itemId:'rations',qty:rules.loot.rations});
  }
  return {battleId:b.battleId,offerId:b.offerId,outcome:b.outcome,rounds:b.round,progress:{...b.progress},units,loot,
    ...(b.parcels.length?{manifest:b.parcels.map(p=>({id:p.id,
      disposition:p.delivered==='player'?(p.deliveredBy?'hand':'secured'):p.delivered==='enemy'?'lost':'left',
      courier:p.deliveredBy||null}))}:{}),...(b.supply?{supply:{pasteUsed:b.supply.pasteUsed}}:{}),...(b.convoy?{fordSummary:{
    groups:b.convoy.families.filter(x=>x.done).map(x=>x.no).sort((a,b)=>a-b),lastRound:b.convoy.clear?.start??b.round,clocked:b.convoy.clear?.clocked??b.progress.done,
    cleared:b.convoy.clear?.cleared??0,stranded:b.progress.total-b.progress.done,enemyCleared:!!b.convoy.clear
  }}:{}),...(b.convoy?.reason?{convoyReason:copy(b.convoy.reason)}:{}),
    ...(b.convoy?.moving&&Array.isArray(b.feed)?{reckoning:require('./rozliczenie.cjs').moments(b)}:{})};
}
function retreatResult(b){
  allowed(b,{type:'retreat'});
  const end={outcome:null,parcels:b.parcels,units:b.units,missionId:b.missionId,terrainId:b.terrainId,battleId:b.battleId,offerId:b.offerId,round:b.round,progress:b.progress,supply:b.supply,convoy:b.convoy?copy(b.convoy):b.convoy};
  finish(end,'retreat');
  return result(end);
}
function choose(b){return controller.choose(b,legal);}
module.exports={deployment,wheelPath,retreatResult,attackBranches,create,countOpposition,oppositionLimit,legal,dispatch,preview,result,choose,actors,unit};
