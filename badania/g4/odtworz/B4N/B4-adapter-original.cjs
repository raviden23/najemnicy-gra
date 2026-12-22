'use strict';
const fs=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const A=require('./frozen/battle/core.cjs'),B=require('./frozen/campaign/core.cjs'),F=require('./frozen/app/flow.cjs');
const C=require('./frozen/battle/convoy.cjs'),field=require('./frozen/battle/field.cjs'),app=require('./frozen/app/pl.json');
const {assign,decide,focus,d,possibilities}=require('./policy.cjs');
const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
const read=f=>fs.readFileSync(f);
const canon=x=>JSON.stringify(x,(_,v)=>v && typeof v==='object' && !Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);
const html=sha(read('./candidate.html')),expected='0f8a34c4c21109bfb27a1a80b8b54c000420ea131cfe28a2f778fd27a09fc281';
assert.equal(html,expected);assert.equal(sha(read('protocol.md')),'54a0562a3547d4d7ef9bb58da09d40dbace149ebf691ce5d03f2913604012f64');
const config=['adapter.cjs','policy.cjs','settings.md','protocol.md'];
const adapter=sha(Buffer.concat(config.map(read)));
const arms=['M-T','M-O','L-T','L-O','S-T','S-O','K-T','K-O','P','B','H'],ks=[1,3],crew={1:'ira',3:'nera'};
const seeds=Array.from({length:8},(_,j)=>parseInt(sha('NJ09-B4/'+(j+1)).slice(0,8),16));
assert.deepEqual(seeds,[1930174656,3085202694,2433035293,2075733936,105240941,3762560887,2125832101,2085723320]);
const makeId=(i,k,a)=>'i'+i+'-K'+k+'-'+a;
const count=(rows,p)=>rows.filter(p).length, total=(rows,key)=>rows.reduce((s,x)=>s+x[key],0);
const longest=bits=>{let best=0,n=0;for(const yes of bits){n=yes?n+1:0;best=Math.max(best,n);}return best;};
const distCheck=(()=>{for(const x of field.cells)for(const y of field.cells)assert.equal(field.dist(x,y),d(x,y));})();
function start(seed,recruit) {
 const opts={name:app.defaultName,seed,homeMode:'mobile',stewardship:true,settlement:'crew'};
 const clicks=[{ui:'Ziarno świata > Załóż kompanię',opts,hour:0}];
 let g=F.open(B.create(opts));
 const act=(cmd,ui)=>{g=F.transition(g,cmd);clicks.push({cmd,ui,hour:g.campaign.hour});};
 assert(B.preview(g.campaign,{type:'hire',id:recruit}));
 act({type:'hire',id:recruit},'Zatrudnij: '+recruit);
 clicks.push({ui:'Wróć na mapę > Rodziny przy brodzie (domyślne)',hour:g.campaign.hour});
 act({type:'accept',offerId:'first-ford'},'Ruszaj');
 while(g.campaign.travel){
   assert(!g.campaign.paused && g.campaign.hour<24);
   act({type:'tick',hours:1},'automatycznie');
 }
 act({type:'begin'},'Wejdź do walki');
 const b=g.battle,order=['lena','miran',recruit];
 assert.equal(b.progress.total,3);assert(b.convoy.moving);assert.equal(b.offerId,'first-ford');assert.equal(g.campaign.hour,6);
 assert.deepEqual(field.standing(b,'player').map(x=>x.id).sort(),[...order].sort());
 return {g,clicks,order,startHash:sha(canon(g)),rng:sha(String(b.seed)),rng0:b.seed};
}
function allowedAfter(b,u,c) {
 if(c.type==='return')return true;
 if(c.type==='disengage')return false;
 if(c.type==='move')return !field.tied(b,u);
 return false;
}
function publicView(b,order) {
  const people=field.standing(b,'player').map(u=>({id:u.id,at:u.at,min:field.weapon(u).min,max:field.weapon(u).range}));
  const ready=order.filter(id=>people.some(x=>x.id===id)&&A.unit(b,id).ready);
  const actor=people.find(u=>u.id===ready[0]);
  const units=field.standing(b,'enemy'),foes=units.map(({id,at})=>({id,at}));
  const intents=units.map(u=>({foe:u.id,...C.intent(b,u)}));
  const groups=C.preview(b).map(g=>{
    const shown=g.choices.find(x=>!x.reason)||g.choices.find(x=>['enemy','escort'].includes(x.reason));
    return {no:g.no,at:g.at,step:shown?.at??null,status:shown?(shown.reason||'available'):'absent',...(shown?.foe?{blocker:shown.foe}:{})};
  });
  const commands=A.legal(b);
  const available=Object.fromEntries(ready.map(id=>{
    const u=A.unit(b,id),options=commands.filter(x=>x.actor===id),paths=field.routes(b,u);
    return [id,{direct:options.filter(x=>x.type==='attack').map(x=>x.target),
      moves:options.filter(x=>['move','disengage','return'].includes(x.type)).map(x=>({order:x,to:x.to,cost:x.type==='return'?1:paths[x.to].cost,attackAllowed:allowedAfter(b,u,x)})),
      rescue:options.filter(x=>x.type==='rescue').map(x=>x.target)}];
  }));
  const cells=field.cells.filter(h=>!field.terrain(b).blocked.includes(h));
  return {order,ready,people,foes,intents,groups,actor,available,cells,gates:[...C.bank]};
}
const typeFor=(guard,wound)=>guard?(wound?'both':'guard'):(wound?'wound':'neither');
function enemyDecision(b,cmd){
 const legal=A.legal(b),targets=field.standing(b,'player'),prospects=[],direct=[];
 for(const a of legal.filter(x=>x.type==='attack'))direct.push({actor:a.actor,target:a.target});
 for(const m of legal.filter(x=>['move','disengage','return'].includes(x.type))) {
  const who=A.unit(b,m.actor);if(!allowedAfter(b,who,m))continue;
  for(const v of targets)if(field.reach(who,m.to,v.at))prospects.push({actor:who.id,target:v.id,to:m.to,type:m.type});
 }
 const statuses=Object.fromEntries(targets.map(v=>{
  const guarding=C.escorting(b,v),wound=v.injury==='wound',near=guarding?C.nearGroups(b,v):[];
  return [v.id,{armor:v.equipment.durability,hp:v.hp,guarding,wound,near,category:typeFor(guarding,wound),critical:typeFor(near.length>0,wound)}];
 }));
 return {round:b.round,seq:b.step+1,cmd,direct,prospects,statuses};
}
function intervalDecision(v,reserve,filter=null){
 const ids=filter?[filter]:v.ready,sets=new Map(),example=[];
 for(const id of ids){
  const v2={...v,actor:v.people.find(u=>u.id===id)};
  const options=possibilities(v2,id);
  const sig=o=>JSON.stringify(o);
  for(const o of options) {
   const progress=v.groups.filter(g=>g.status==='available'||g.status==='escort'&&g.step&&o.action?.type==='guard'&&d(o.spot.to,g.step)<=1);
   const desc=progress.map(g=>'grupa:'+g.no+':'+g.step);
   const a={id,move:o.spot.order,action:o.action,desc};
   sets.set(sig(desc),desc);if(example.length<2||new Set(example.map(x=>sig(x.desc))).size<2&&!example.some(x=>sig(x.desc)===sig(desc)))example.push(a);
  }
  for(const t of v.available[id].rescue){
   const desc=['ratunek:'+t],a={id,move:null,action:{type:'rescue',actor:id,target:t},desc};
   sets.set(sig(desc),desc);example.push(a);
  }
 }
 if(sets.size>1) {
   const a=[...sets.values()],max=a.filter(x=>!a.some(y=>y.length>x.length&&x.every(s=>y.includes(s))));
   return {type:'D',ids,sets:a,meaning:max.length>1?'conflict':'one',example};
 }
 const otherStep=v.groups.some(g=>g.status==='absent'&&ids.some(id=>v.available[id].moves.length));
 if(reserve||otherStep)return {type:'U',ids,reason:reserve?'jawna zapowiedź rezerwy':'brak podanego kroku przy legalnym ruchu',sets:sets.size};
 return {type:'Z',ids,sets:sets.size,legalMoves:ids.reduce((n,id)=>n+v.available[id].moves.length,0)};
}
function run(i,k,arm){
 const seed=seeds[i-1],recruit=crew[k],id=makeId(i,k,arm);
 const {g,clicks,order,startHash,rng,rng0}=start(seed,recruit);
 const info={id,i,k,recruit,arm,seed,html,adapter,startHash,rng,rng0,version:app.version,startHour:g.campaign.hour};
 let b=g.battle,assigned=null,role=null;
 const actions=[],steps=[],rounds=[],attacks=[],decisions=[],passages=[],arrivals=[],down=new Map(),energies=new Map();
 const strikeLoss=Object.fromEntries(order.map(id=>[id,{hp:0,armor:0}]));
 const foeIds=x=>field.standing(x,'enemy').map(u=>u.id);
 function issue(cmd,n){
  const old=b,a=A.unit(old,cmd.actor),legal=A.legal(old);
  assert(legal.some(x=>canon(x)===canon(cmd)),'illegal '+JSON.stringify(cmd));
  const orderNo=b.step+1,isEnemy=a.side==='enemy',choice=isEnemy?enemyDecision(b,cmd):null;
  if(choice)decisions.push(choice);
  const rec=actions.at(-1),v=cmd.type==='attack'?A.unit(old,cmd.target):null;
  b=A.dispatch(old,cmd);
  // Halt in a separately labelled adapter revision if this cap is reached.
  assert(b.feed.length<128,'feed cap reached');
  const fresh=b.feed.slice(old.feed.length);
  assert.equal(fresh[0].type,cmd.type);
  const row={seq:orderNo,round:old.round,activation:n,side:a.side,actor:a.id,from:a.at,to:A.unit(b,a.id).at,cmd,
    foesBefore:foeIds(old),foesAfter:foeIds(b),ended:b.outcome??null,events:[]};
  for(const [j,z] of fresh.entries()){
   const e={eid:id+':'+orderNo+':'+j,...z};row.events.push(e);
   if(e.type==='attack'&&isEnemy){
    assert(v&&v.side==='player'&&e.ford);
    const cat=choice.statuses[v.id];assert(cat);
    assert.equal(cat.wound,e.ford.targetWound);assert.deepEqual(cat.near,e.ford.targetEscort);
    const hp=e.effect.hp,armor=e.effect.armor;
    const legalTargets=choice.direct.filter(x=>x.actor===a.id).map(x=>x.target);
    assert(legalTargets.includes(v.id));
    const prior=attacks.findLast(x=>x.foe===a.id);
    const opposite=!!prior&&((['guard','both'].includes(prior.category)&&['wound','both'].includes(cat.category))
     ||(['wound','both'].includes(prior.category)&&['guard','both'].includes(cat.category)))&&prior.category!==cat.category;
    const eligibleSwitch=!!prior&&prior.target!==v.id&&legalTargets.includes(prior.target);
    const retarget=eligibleSwitch&&opposite,strict=retarget&&[prior.category,cat.category].sort().join('/')==='guard/wound';
    const importantRetarget=retarget&&[prior.critical,cat.critical].sort().join('/')==='guard/wound';
    const obj={eid:e.eid,seq:orderNo,round:e.round,foe:a.id,target:v.id,category:cat.category,critical:cat.critical,
       before:cat,hit:e.hit,hp,armor,stopped:e.effect.stopped,damage:hp+armor,down:e.effect.down,
       wave:e.ford.fromReserve,legalTargets,prior:prior?.eid??null,eligibleSwitch,retarget,strict,importantRetarget};
    attacks.push(obj);
    strikeLoss[v.id].hp+=hp;strikeLoss[v.id].armor+=armor;
    if(e.effect.down&&!down.has(v.id))down.set(v.id,{seq:orderNo,round:e.round,foe:a.id,eid:e.eid});
    if(e.effect.stopped){
     const x=actions.find(q=>q.round===e.round&&q.actor===v.id);
     assert(x?.action?.type==='guard');x.absorbed+=e.effect.stopped;
    }
   }
   if(e.type==='fordReserve')arrivals.push({eid:e.eid,seq:orderNo,round:e.round,actor:e.actor,to:e.to});
   if(e.type==='familyStep'||e.type==='familyCross'){
    assert(e.escort.length);
    const matched=e.escort.map(t=>actions.find(x=>x.actor===t&&x.round===e.round&&x.action?.type==='guard'));
    assert(matched.every(Boolean));
    const arrived=fresh.find(v=>v.type==='fordReserve')?.actor;
    const foes=field.standing(b,'enemy').filter(x=>x.id!==arrived);
    const phase=e.round>old.round?'auto':foes.length?'opposed':C.reserve(b)||arrived?'before-wave':'after';
    const span={eid:e.eid,seq:orderNo,round:e.round,no:e.no,type:e.type,from:e.from,to:e.to,escorts:e.escort,phase};
    passages.push(span);
    for(const x of matched){x.holds.push(e.eid);if(e.escort.length===1)x.necessary.push(span);}
   }
  }
  if(!isEnemy&&cmd.type==='guard'){
   rec.liveAtGuard=field.standing(old,'enemy').length>0;
   rec.directAtGuard=legal.filter(x=>x.type==='attack'&&x.actor===a.id).map(x=>x.target);
   rec.guardSeq=orderNo;
   rec.estimatedSamePosition=rec.samePositionAttack;
   rec.samePositionAttack=rec.directAtGuard.length>0;
   rec.guardStagedRecovery=a.effort>0||a.stress>0;
   rec.guardFor=firstGuard(fresh);
  }
  if(!isEnemy&&cmd.type==='attack'){
   rec.attackSeq=orderNo;
   rec.hit=fresh[0].hit;
   if(v.fordReserve){
     rec.playerAgainstWave=true;
     rec.altAttackOnOther=legal.filter(x=>x.type==='attack'&&x.actor===a.id&&x.target!==v.id).map(x=>x.target);
     rec.altTacticalGuard=C.nearGroups(old,a).length>0&&legal.some(x=>x.type==='guard'&&x.actor===a.id);
   }
  }
  steps.push(row);
 }
 const firstGuard=f=>f[0]?.escort||[];
 while(!b.outcome){
  assert(b.step<120,'unsupported step count');
  if(b.side==='enemy'){issue(A.choose(b),null);continue;}
  assert(!b.active,'unexpected remaining activation');
  const v=publicView(b,order);
  if(role?.round!==b.round){
   const before=assigned;assigned=assign(v,arm,before);
   role={round:b.round,escort:assigned,available:v.ready.includes(assigned),ready:v.ready,
     focus:focus(v),change:before&&assigned&&before!==assigned?(v.ready.includes(before)?'voluntary':'forced'):null,
     foes:v.foes.map(u=>u.id),announcement:v.intents.length>0};
   rounds.push(role);
  }
  const pick=decide(v,arm,assigned),n=actions.length+1,visibleReserve=C.reserve(b),waveIds=new Set(arrivals.map(x=>x.actor));
  const allOptions=possibilities(v), alternativeAttack=allOptions.some(x=>x.spot.to!==pick.to&&x.action?.type==='attack');
  const rec={n,round:b.round,start:b.step+1,...pick,otherPositionAttack:alternativeAttack,escort:assigned,view:v,
   foeCount:v.foes.length,empty:!pick.move&&pick.action?.type==='guard',
   absentClass:v.foes.length?null:intervalDecision(v,visibleReserve),
   absentSelected:v.foes.length?null:intervalDecision(v,visibleReserve,pick.actor),
   wavePresent:v.foes.some(u=>waveIds.has(u.id)),
   waveCandidate:qBlock(v,waveIds,pick.group),
   waveIntent:v.intents.filter(j=>waveIds.has(j.foe)),reserve:visibleReserve?.round??null,
   absorbed:0,holds:[],necessary:[],noOtherLegal:!A.legal(b).some(x=>x.actor===pick.actor&&x.type!=='guard')};
  actions.push(rec);
  if(pick.move)issue(pick.move,n);
  if(pick.action){
   if(pick.move)assert.equal(b.active,pick.actor);
   issue(pick.action,n);
  }
  rec.end=b.step;
 }
 const result=A.result(b);
 const camp=B.dispatch(g.campaign,{type:'settle',result});
 const end=camp.completed.at(-1);
 assert(camp.report===end.battleId&&!camp.pending);
 const finalDead=end.units.filter(x=>x.dead).map(x=>x.id);
 assert(finalDead.every(t=>down.has(t)));
 const crossings=passages.filter(x=>x.type==='familyCross');
 assert.equal(end.progress.done,crossings.length);
 assert.deepEqual(end.fordSummary.groups,crossings.map(e=>e.no).sort((a,b)=>a-b));
 for(const x of end.units){
  const u=A.unit(b,x.id);assert.equal(x.beforeHp-u.hp,strikeLoss[x.id].hp);
  assert.equal(x.beforeArmor-u.equipment.durability,strikeLoss[x.id].armor);
  assert.equal(x.dead,camp.roster[x.id].dead);
 }
 const firstDown=Math.min(Infinity,...[...down.values()].map(x=>x.seq));
 const firstFatal=Math.min(Infinity,...finalDead.map(x=>down.get(x).seq));
 const switches=[];
 for(const a of actions){
  const guard=a.action?.type==='guard'&&a.necessary.length>0,attack=a.action?.type==='attack';
  if(!guard&&!attack)continue;
  for(const p of actions){
   if(p.n>=a.n||p.actor!==a.actor||!(guard?p.action?.type==='attack':p.action?.type==='guard'&&p.necessary.length))continue;
   const G=guard?a:p,S=guard?p:a;
   const witness=b4StepTime(G);
   const completion=Math.max(witness,S.attackSeq);
   const ownFall=down.get(a.actor)?.seq??Infinity;
   if(ownFall<=completion)continue; // a future edge case with revival is reported rather than silently credited
   switches.push({actor:a.actor,round:a.round,a:p.n,b:a.n,direction:guard?'attack→guard':'guard→attack',guard:G.n,attack:S.n,
     guardChoices:G.directAtGuard,guardWithOtherPosition:G.otherPositionAttack,steps:G.necessary.map(x=>x.eid),
     completed:completion,liveAtGuard:G.liveAtGuard,beforeAnyDown:completion<firstDown,beforeFatal:completion<firstFatal});
  }
 }
 const uniqueSwitch=new Set(switches.map(x=>x.actor)),guardActual=actions.filter(x=>x.necessary.length>0);
 const ends=rounds.map(r=>{
  const xs=actions.filter(x=>x.round===r.round),ss=steps.filter(x=>x.round===r.round);
  assert(xs.length>0);
  const noFoes=ss.every(x=>x.foesBefore.length===0),empty=xs.every(x=>x.empty),mixed=!noFoes&&xs.some(x=>x.foeCount===0);
  const binary=t=>xs.every(x=>x.absentClass?.type===t);
  return {...r,noFoes,empty,mixed,allZ:noFoes&&binary('Z'),allSimple:noFoes&&xs.every(x=>x.absentClass?.type==='Z'||x.absentClass?.meaning==='one'),
   activeAttack:count(xs,x=>x.action?.type==='attack'),anyFamilyStep:passages.some(x=>x.round===r.round)};
 });
 const silent=actions.filter(x=>!x.foeCount);
 const segments=[];let seg=null;
 for(const x of actions) {
  if(x.foeCount){seg=null;continue;}
  // Any known enemy presence between the end of one activation and the next prevents merging.
  if(seg&&steps.slice(seg.lastSeq,x.start-1).some(y=>y.foesBefore.length||y.foesAfter.length))seg=null;
  if(!seg){seg={from:x.n,to:x.n,firstRound:x.round,lastRound:x.round,lastSeq:x.end,acts:0,Z:0,U:0,D:0,phase:x.reserve?'before-wave':x.wavePresent?'opposed':arrivals.length?'post-wave':'no-wave'};segments.push(seg);}
  ++seg.acts;seg.to=x.n;seg.lastRound=x.round;seg.lastSeq=x.end;seg[x.absentClass.type]++;
 }
 const waveAttacks=attacks.filter(x=>x.wave);
 const wavePlayer=actions.filter(x=>x.playerAgainstWave);
 const wavePlayerStrict=wavePlayer.filter(x=>x.altAttackOnOther.length||x.altTacticalGuard);
 const waveBlock=steps.flatMap(x=>x.events.filter(e=>e.type==='familyWait'&&e.choices.some(c=>c.reason==='enemy'&&arrivals.some(w=>w.actor===c.foe))));
 const threatSwitch=attacks.filter(x=>x.retarget),strongThreat=attacks.filter(x=>x.strict);
 const directGuard=guardActual.filter(x=>x.directAtGuard.length);
 const summary={
  ...info,groups:end.progress.done,outcome:end.outcome,rounds:end.rounds,full: Number(end.progress.done===3),
  clean:Number(end.progress.done===3&&!finalDead.length),unfallen:Number(end.progress.done===3&&!down.size),
  dead:finalDead.length,down:down.size,saved:down.size-finalDead.length,
  injuries:count(end.units,x=>!!x.injury&&!A.unit(g.battle,x.id).injury),hp:total(attacks,'hp'),armor:total(attacks,'armor'),
  acts:actions.length,empty:count(actions,x=>x.empty),emptyUseful:count(actions,x=>x.empty&&(x.holds.length>0||x.absorbed>0)),emptyRecovery:count(actions,x=>x.empty&&x.guardStagedRecovery),
  emptyNoOther:count(actions,x=>x.empty&&x.noOtherLegal),
  blankRounds:count(ends,x=>x.empty),blankLongest:longest(ends.map(x=>x.empty)),
  noFoes:count(ends,x=>x.noFoes),mixed:count(ends,x=>x.mixed),silent:silent.length,periods:segments.length,
  longestNoFoes:longest(ends.map(x=>x.noFoes)),longestSilent:Math.max(0,...segments.map(x=>x.acts)),
  noFoesBeforeR4:count(ends,x=>x.noFoes&&x.round<4),noFoesPreWave:count(ends,x=>x.noFoes&&!!arrivals[0]&&x.round<arrivals[0].round),
  noFoesAfterWave:count(ends,x=>x.noFoes&&!!arrivals[0]&&x.round>=arrivals[0].round),autoRounds:end.rounds-ends.length,
  silenceD:count(silent,x=>x.absentClass.type==='D'),silenceU:count(silent,x=>x.absentClass.type==='U'),silenceZ:count(silent,x=>x.absentClass.type==='Z'),
  silenceConflict:count(silent,x=>x.absentClass.meaning==='conflict'),silenceOne:count(silent,x=>x.absentClass.meaning==='one'),
  silenceZRounds:count(ends,x=>x.allZ),silenceSimpleRounds:count(ends,x=>x.allSimple),silenceZEmpty:count(silent,x=>x.absentClass.type==='Z'&&x.empty),
  silenceZMoved:count(silent,x=>x.absentClass.type==='Z'&&!!x.move),silenceZLongest:longest(ends.map(x=>x.allZ)),
  guardNeeded:guardActual.length,guardInstead:directGuard.length,guardInsteadLive:count(directGuard,x=>x.liveAtGuard),
  guardInsteadPossibleOtherMove:count(guardActual,x=>!x.directAtGuard.length&&x.otherPositionAttack),
  switches:uniqueSwitch.size,switchBeforeFatal:new Set(switches.filter(x=>x.beforeFatal).map(x=>x.actor)).size,
  switchBeforeAnyDown:new Set(switches.filter(x=>x.beforeAnyDown).map(x=>x.actor)).size,
  switchWithAttackOption:new Set(switches.filter(x=>x.guardChoices.length).map(x=>x.actor)).size,
  switchesLive:new Set(switches.filter(x=>x.liveAtGuard).map(x=>x.actor)).size,
  roleChanges:count(ends,x=>x.change),roleVoluntary:count(ends,x=>x.change==='voluntary'),roleForced:count(ends,x=>x.change==='forced'),
  E1missing:count(actions,x=>x.mode==='E'),
  wave:arrivals.length,waveAtR4:count(arrivals,x=>x.round===4),waveFirst:arrivals[0]?.round??null,
  waveEverDecisions:count(actions,x=>x.wavePresent),waveAttacks:waveAttacks.length,wavePlayer:wavePlayer.length,
  wavePlayerStrict:wavePlayerStrict.length,waveBlock:waveBlock.length,
  misses:count(attacks,x=>x.hit==='miss'),blocked:count(attacks,x=>x.damage===0&&x.stopped>0),damage:count(attacks,x=>x.damage>0),
  injuredTargets:new Set(attacks.filter(x=>x.damage>0).map(x=>x.target)).size,
  totalAttacks:attacks.length,enemyDecisions:decisions.length,
  pressureSwitch:threatSwitch.length,pressureStrict:strongThreat.length,pressureImportant:count(attacks,x=>x.importantRetarget),
  joint:Number(directGuard.length>0&&threatSwitch.length>0&&wavePlayer.length>0),
  jointStrict:Number(directGuard.some(x=>x.liveAtGuard)&&strongThreat.length>0&&wavePlayerStrict.length>0),
  attackGuard:count(attacks,x=>['guard','both'].includes(x.category)),attackWound:count(attacks,x=>['wound','both'].includes(x.category)),
  attackGuardGroup:count(attacks,x=>['guard','both'].includes(x.critical)),
  oppAttackGuard:count(decisions,z=>z.direct.some(a=>['guard','both'].includes(z.statuses[a.target].category))),
  oppAttackWound:count(decisions,z=>z.direct.some(a=>['wound','both'].includes(z.statuses[a.target].category))),
  crossOpposed:count(crossings,x=>x.phase==='opposed'),crossSilent:count(crossings,x=>x.phase!=='opposed'),
  deadIds:finalDead.join('|'),groupsByRound:crossings.map(x=>x.no+'@'+x.round+':'+x.phase).join('|')
 };
 assert.equal(summary.acts,actions.length);assert.equal(summary.silent,summary.silenceD+summary.silenceU+summary.silenceZ);
 assert.equal(summary.totalAttacks,summary.misses+summary.blocked+summary.damage);
 assert(summary.attackGuard<=summary.oppAttackGuard&&summary.attackWound<=summary.oppAttackWound);
 const trace={...info,clicks,rounds:ends,actions,steps,attacks,decisions,passages,arrivals,segments,switches,down:Object.fromEntries(down),
  end,finalDead,strikeLoss,waveBlock,summary};
 return {trace,summary:{...summary,traceHash:sha(canon(trace))}};
}
const qBlock=(view,ids,no)=>view.groups.find(g=>g.no===no&&ids.has(g.blocker))?.blocker??null;
const b4StepTime=g=>Math.min(...g.necessary.map(x=>x.seq));
function execute(folder){
 fs.mkdirSync(folder);fs.mkdirSync(folder+'/trace');
 const write=(f,data)=>fs.writeFileSync(folder+'/'+f,JSON.stringify(data)+'\n');
 const summaries=[],checks=[],errors=[];
 const metadata={adapter,html,node:process.version,seeds,arms,ks,crew,files:Object.fromEntries(config.map(x=>[x,sha(read(x))]))};
 write('manifest.json',metadata);
 for(let i=1;i<=8;i++)for(const k of ks){
  const block=[];
  for(const arm of arms){
   try {
    const {summary,trace}=run(i,k,arm);
    write('trace/'+summary.id+'.json',trace);
    block.push(summary);
   }catch(e){errors.push({i,k,arm,message:e.message,stack:e.stack});}
  }
  const match=new Set(block.map(x=>x.startHash+'|'+x.rng)).size===1;
  for(const x of block)summaries.push({...x,match});
 }
 write('rows.json',summaries);
 for(const k of ks)for(const arm of arms) {
  try {
   const {summary,trace}=run(1,k,arm),old=read(folder+'/trace/'+summary.id+'.json').toString();
   checks.push({id:summary.id,hash:summary.traceHash,same:JSON.stringify(trace)+'\n'===old});
  }catch(e){errors.push({i:1,k,arm,replay:true,message:e.message,stack:e.stack});}
 }
 write('errors.json',errors);write('checks.json',checks);
 console.log({adapter,html,rows:summaries.length,replays:checks.length,consistent:checks.filter(x=>x.same).length,mismatch:summaries.filter(x=>!x.match).length,errors:errors.length,firstError:errors[0]});
}
if(require.main===module)execute(process.argv[2]||'v1');
module.exports={start,publicView,adapter,html,canon,sha};
