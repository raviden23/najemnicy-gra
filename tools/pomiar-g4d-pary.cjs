'use strict';
const assert=require('node:assert/strict');
const {isDeepStrictEqual}=require('node:util');
const adapter=require('./pomiar-g4-pary-adapter.cjs');
const {draws}=require('./pomiar-g4-los.cjs');
const {delta}=require('./pomiar-g4-zagrozenie.cjs');
const {loadG4}=require('./przeprawa-runtime.cjs');
const worlds=require('./pomiar-g4-ziarna.json');
const {decide}=require('./pomiar-g4d-plan.cjs');
const baseStable={
 wazenie:['3085202694/K1','2433035293/K1','2433035293/K3','3762560887/K3','2125832101/K3','2085723320/K3'],
 P4:['1930174656/K1','3085202694/K1','2433035293/K3','2075733936/K3','105240941/K1','105240941/K3','3762560887/K1','2125832101/K3','2085723320/K1','2085723320/K3'],
 R0:['1930174656/K1','3085202694/K1','2433035293/K1','2433035293/K3','2075733936/K1','2075733936/K3','105240941/K1','105240941/K3','3762560887/K1','2125832101/K3','2085723320/K1','2085723320/K3']
};
// Historical reference above: test-only tape be4c85f2…; W in #49 was another policy.
function losChange(now){
 return Object.fromEntries(Object.entries(baseStable).map(([k,old])=>[k,{old:old.length,now:now[k].length,
  lost:old.filter(id=>!now[k].includes(id)),gained:now[k].filter(id=>!old.includes(id))}]));
}
const labels=['wazenie','P4','R0','prowadzenie','prowadzenie-oslona','prowadzenie-pozno'];
const types=new Set(['move','return','disengage']);
const own=(x)=>x?.side==='player';
function familyKeys(plans,f,no,to,b,dist){
 const g=plans.find(x=>x.no===no), need=dist(g?.at);
 const left=(f.mission(b).limit??8)-b.round+1;
 return {no,to,from:g?.at,slack:left-need,forward:need-dist(to),bank:dist(to)===0};
}
function timing(e,b,u,flags){
 if(typeof e.H?.leadTiming==='function')return e.H.leadTiming(b,u);
 assert(flags.legacyTiming,'Brak jawnego terminu prowadzenia w kandydacie.');
 return b.round+Number(!e.field.standing(b,'enemy').some(x=>x.ready));
}
function project(e,b,order,flags={}){
 const {A,C,field:f}=e;
 const plans=C.preview(b), foes=f.standing(b,'enemy'), ready=foes.filter(x=>x.ready), party=f.standing(b,'player');
 const guides=(b.hands?.guides??[]).map(({actor,no,to,from,due})=>({actor,no,to,from,due}));
 const covered=new Set((b.hands?.covers??[]).map(c=>c.target));
 const blocked=new Set(f.terrain(b).blocked);
 const distBy=new Map(), queue=C.bank.filter(p=>!blocked.has(p));
 queue.forEach(at=>distBy.set(at,0));
 for(let i=0;i<queue.length;i++)for(const p of f.edges[queue[i]])if(!blocked.has(p)&&!distBy.has(p)){
  distBy.set(p,distBy.get(queue[i])+1);queue.push(p);
 }
 const dist=p=>distBy.get(p)??99;
 const fallback=adapter.playerInterface(e,b,order).view.p4;
 const native=A.legal(b);
 // Routes are public and use current occupancy. For a proposed move this is
 // only a geometric pressure heuristic, not a safety guarantee or AI forecast.
 const foesAt=Object.fromEntries(ready.map(x=>[x.id,Object.entries(f.routes(b,x)).filter(([,r])=>!r.breakAway).map(([p])=>p)]));
 const direct=(enemy,at)=>f.reach(enemy,enemy.at,at);
 const canApproach=(enemy,at)=>foesAt[enemy.id].some(p=>p!==at&&f.reach(enemy,p,at));
 const risk=(u,at=u.at)=>{
  const enemies=ready.filter(x=>direct(x,at)), via=ready.filter(x=>!direct(x,at)&&canApproach(x,at));
  return {direct:enemies.length,reachable:via.length,downed:enemies.some(x=>{
    const w=f.weapon(x);return (w.damage??w.harm??5)>=u.hp+u.equipment.durability;
  }),availableCover:party.filter(p=>p.id!==u.id&&p.ready&&f.adjacent(p.at,at)&&enemies.some(x=>direct(x,p.at))).length};
 };
 const paths=plans.flatMap(g=>g.choices.filter(c=>c.reason==='escort').map(c=>({no:g.no,to:c.at})))
  .filter(c=>!guides.some(x=>x.no===c.no));
 const near=(at)=>new Set(paths.filter(p=>f.dist(at,p.to)<=1).map(p=>p.no));
 const row=native.flatMap((c,i)=>{
  if(!c.actor||!A.unit(b,c.actor)?.at)return [];
  const u=A.unit(b,c.actor), choice={id:'o'+i,type:c.type,actor:c.actor,
    ...(c.target?{target:c.target}:{}),...(c.to?{to:c.to}:{}),...(c.group?{group:c.group}:{}),risk:risk(u)};
  if(c.type==='lead'){
   const due=timing(e,b,u,flags);
   assert(due===b.round||due===b.round+1,'Nieznany termin prowadzenia.');
   choice.family=familyKeys(plans,f,c.group,c.to,b,dist);
   choice.family.slack-=due-b.round;
   choice.due=due;
   choice.occupiesNext=due>b.round;
   choice.delay=choice.occupiesNext?'next-round':'end-round';
  }
  if(c.type==='coverAlly'){
   const v=A.unit(b,c.target), lead=guides.find(g=>g.actor===v.id);
   const paired=ready.filter(x=>direct(x,v.at)&&direct(x,u.at)||
    foesAt[x.id].some(p=>p!==u.at&&p!==v.at&&f.reach(x,p,u.at)&&f.reach(x,p,v.at)));
   choice.cover={live:!!lead&&!covered.has(v.id),redirect:paired.length,
     protectedDown:risk(v).downed,downedRisk:risk(u).downed,
     family:lead?familyKeys(plans,f,lead.no,lead.to,b,dist):null};
  }
  if(c.type==='attack'){
   const p=A.preview(b,c), target=A.unit(b,c.target);
   assert(p?.effects&&p?.odds,'Brak jawnego podglądu własnego legalnego ciosu.');
   const kill=['full','graze'].reduce((n,k)=>n+Number(p.effects[k].down)*p.odds[k],0);
   const damage=['full','graze'].reduce((n,k)=>n+((p.effects[k].hp??0)+0.4*(p.effects[k].armor??0))*p.odds[k]/100,0);
   choice.attack={kill,damage,clear:plans.some(g=>g.choices.some(x=>x.foe===target.id))?kill:0,last:foes.length===1&&b.round>=4,
     removeThreat:target.ready&&(guides.some(x=>direct(target,A.unit(b,x.actor).at))||party.some(x=>direct(target,x.at)&&risk(x).downed))?kill:0};
  }
  if(types.has(c.type)&&c.to&&f.edges[c.to]){
   const old=near(u.at), next=near(c.to);
   const close=p=>Math.min(9,...foes.map(x=>f.dist(p,x.at)));
   const hit=p=>foes.some(x=>f.reach(u,p,x.at));
   choice.setup={gain:[...next].filter(n=>!old.has(n)).length,attackGain:hit(c.to)&&!hit(u.at),
     approach:close(u.at)-close(c.to),wasExposed:choice.risk.downed,risk:risk(u,c.to)};
  }
  return [choice];
 });
 return {native,public:{round:b.round,enemyReady:ready.length>0,guides,options:row,fallback}};
}
function runOne(e,g,order,rolls,name,flags={}){
 let b={...structuredClone(g.battle),seed:rolls},cursor=rolls;
 adapter.sameBoard(g.battle,b);
 const stats={rollTrace:[],commands:[],enemyBlows:0,interrupted:[],lead:0,cover:0,late:0,delay:0,
  waited:0,coverOpportunity:0,coverContact:0,leadSteps:0,lateLeadSteps:0,playerOrders:0,eventKinds:[]};
 const nativeKinds=new Set();
 const issued=new Map();
 const reactiveState={};
 const send=c=>{
  assert(e.A.legal(b).some(x=>isDeepStrictEqual(c,x)),'Nielegalna komenda.');
  const before=b, after=e.A.dispatch(before,c);
  if(before.side==='player'){
   stats.playerOrders++;
   if(c.type==='lead'){
    stats.lead++;
    const isLate=!e.field.standing(before,'enemy').some(x=>x.ready);
    if(isLate)stats.late++;
    const due=timing(e,before,e.A.unit(before,c.actor),flags);
    if(due>before.round)stats.delay++;
    issued.set(c.actor+'/'+c.group,{due,isLate});
   }
   if(c.type==='coverAlly')stats.cover++;
  }
  stats.commands.push(c);
  const events=delta(before,after);
  for(const ev of events){
   nativeKinds.add(ev.type);
   if(ev.type==='familyStep'||ev.type==='familyCross'){
    const o=issued.get(ev.actor+'/'+ev.no);
    if(o&&o.due===ev.round){stats.leadSteps++;if(o.isLate)stats.lateLeadSteps++;}
   }
   if(ev.type==='familyInterrupted'){
    const cause=events.find(a=>a.type==='attack'&&a.hit!=='miss'&&a.actor===ev.foe&&a.target===ev.actor);
    stats.interrupted.push({round:ev.round,step:before.step,who:ev.actor,foe:ev.foe,family:ev.no,hit:ev.hit??cause?.hit??null});
   }
   if(ev.type==='attack'){
    const next=e.rng.percent(cursor);
    assert.equal(ev.roll,next.value,'Niewspólny rzut.');
    stats.rollTrace.push(next.value);cursor=next.seed;
    if(own(e.A.unit(before,ev.target))&&!own(e.A.unit(before,ev.actor))){
     stats.enemyBlows++;
     const cover=before.hands?.covers?.find(x=>x.actor===ev.target), foe=e.A.unit(before,ev.actor);
     const target=cover&&e.A.unit(before,cover.target);
     if(target?.hp>0&&before.hands.guides.some(x=>x.actor===target.id)&&e.field.reach(foe,foe.at,target.at))stats.coverContact++;
    }
   }
  }
  assert.equal(after.seed,cursor,'Zmiana strumienia poza atakiem.');
  b=after;
 };
 while(!b.outcome){
  assert(b.step<140,'Brak naturalnego końca.');
  if(b.side==='enemy'){send(e.A.choose(b));continue;}
  if(name==='P4'){
   const pick=adapter.legacyChoice(e,b,order,'P4',reactiveState);
   for(const c of [pick.move,pick.action].filter(Boolean))if(!b.outcome)send(c);
   continue;
  }
  if(name==='R0'){
   const {view,legal}=adapter.playerInterface(e,b,order);
   send(legal[view.options.findIndex(x=>x.id===adapter.reactive(view))]);continue;
  }
  const {native,public:v}=project(e,b,order,flags);
  if(v.options.some(c=>c.type==='coverAlly'&&c.cover.live&&c.cover.redirect>0&&!c.cover.downedRisk))stats.coverOpportunity++;
  const selected=decide(v,name);
  if(name==='prowadzenie-pozno'&&v.enemyReady&&v.options.some(c=>c.type==='lead')&&v.options.find(c=>c.id===selected).type!=='lead')stats.waited++;
  assert(v.options.some(c=>c.id===selected),'Plan nie zwrócił legalnego ID.');
  send(native[Number(selected.slice(1))]);
 }
 const end=e.A.result(b);
 const losses=end.units.filter(x=>x.dead).length;
 const crossed=end.progress.done===3;
 return {...stats,eventKinds:[...nativeKinds].sort(),losses,crossed,win:crossed&&!losses,groups:end.progress.done,terminalRound:b.round};
}
function exactSign(plus,minus){
 const n=plus+minus;
 if(!n)return {n,p:1};
 let k=1, sum=1;
 for(let i=1;i<=Math.min(plus,minus);i++){k=k*(n-i+1)/i;sum+=k;}
 return {n,p:Math.min(1,2*sum/2**n)};
}
function compare(rows,control,metric='win'){
 assert(metric==='win'||metric==='crossed','Nieznana miara przejścia.');
 const total=[0,0,0,0], packs=new Map(), crews=new Map();
 for(const row of rows){
  const a=row.plans.wazenie[metric],b=row.plans[control][metric];
  assert(typeof a==='boolean'&&typeof b==='boolean','Brak miary przejścia dla pary.');
  total[a?b?0:1:b?2:3]++;
  const d=Number(a)-Number(b);
  packs.set(row.seed,(packs.get(row.seed)??0)+d);
  crews.set(row.crew,(crews.get(row.crew)??0)+d);
 }
 const plus=[...packs.values()].filter(n=>n>0).length, minus=[...packs.values()].filter(n=>n<0).length;
 return {control,metric,total,net:total[1]-total[2],packs:[...packs],crews:[...crews],sign:exactSign(plus,minus)};
}
function stable(rows){
 return Object.fromEntries(labels.map(p=>{
  const groups=new Map();
  for(const row of rows){
   const key=row.seed+'/'+row.crew, wins=groups.get(key)??new Map();
   assert(Number.isInteger(row.stream)&&row.stream>=1&&row.stream<=4&&!wins.has(row.stream),'Powtórzony lub niekanoniczny strumień LOS.');
   wins.set(row.stream,row.plans[p].win);groups.set(key,wins);
  }
  return [p,[...groups].filter(([,w])=>w.size===4&&[...w.values()].every(Boolean)).map(([key])=>key)];
 }));
}
function entry(load,H,legacyProbe,textStart){
 if(legacyProbe)return;
 const solo=load('../app/solo.cjs').firstBattle();
 assert(solo?.battle&&H.active(solo.battle),'Produkcyjny start HTML musi mieć tę samą mechanikę.');
 assert(typeof textStart==='function','Brak produkcyjnego wejścia CLI dla tej samej mechaniki.');
 const cli=textStart(load,{seed:36});
 assert(cli?.battle&&H.active(cli.battle),'Produkcyjny start CLI nie uruchamia prowadzenia.');
 assert.deepEqual(cli.battle,solo.battle,'Produkcja CLI i HTML uruchamiają inną bitwę.');
}
function initMeasured(H,g){
 // The historical starts intentionally use the unchanged campaign adapter
 // (both crews and original hourly travel); only standalone enables hands.
 const b=g.battle;
 if(H.active(b))return g;
 const active=H.start(b);
 const {hands:oldHands,...before}=b,{hands:newHands,...after}=active;
 assert.deepEqual(after,before,'Prowadzenie zmieniło planszę przed pierwszym rozkazem.');
 assert(H.active(active),'Start kontraktu pomiarowego nie zawiera prowadzenia.');
 return {...g,battle:active};
}
function outcomes(rows){
 return Object.fromEntries(labels.map(p=>{
  const xs=rows.map(r=>r.plans[p]);
  for(const x of xs)assert(x.crossed===(x.groups===3)&&x.win===(x.crossed&&x.losses===0),'Sprzeczne kolumny przeprawy.');
  return [p,{n:xs.length,crossed:xs.filter(x=>x.crossed).length,withoutFallen:xs.filter(x=>x.win).length,
    crossedDespiteLoss:xs.filter(x=>x.crossed&&!x.win).length,fallen:xs.reduce((a,x)=>a+x.losses,0)}];
 }));
}
function run({legacyProbe=false}={}){
 const load=loadG4(), H=load('../battle/busy-hands.cjs');
 const e={...adapter.engine(load),H};
 const rows=[];
 entry(load,H,legacyProbe,require('./przeprawa.cjs').start);
 const starts=worlds.testowe;
 assert.equal(starts.length,8);
 for(const seed of starts)for(const [crew,order] of Object.entries(worlds.sklady)){
  const g=initMeasured(H,adapter.setup(load,e,seed,order));
  for(const [i,rolls] of draws(e,seed,crew,4).entries()){
   const plans=Object.fromEntries(labels.map(name=>[name,runOne(e,g,order,rolls,name,{legacyTiming:legacyProbe})]));
   const common=Math.min(...labels.map(p=>plans[p].rollTrace.length));
   for(const p of labels.slice(1))assert.deepEqual(plans[p].rollTrace.slice(0,common),plans.wazenie.rollTrace.slice(0,common));
   rows.push({seed,crew,stream:i+1,rolls,common,plans});
  }
 }
 assert.equal(rows.length,64);
 const steady=stable(rows);
 return {legacyProbe,rows,outcomes:outcomes(rows),pairs:labels.slice(1).map(p=>compare(rows,p)),crossingPairs:labels.slice(1).map(p=>compare(rows,p,'crossed')),stable:steady,losChange:losChange(steady)};
}
function main(){
 const args=process.argv.slice(2);
 assert(args.every(x=>x==='--roboczy-prototyp'||x==='--json'),'Polecenie nie obsługuje holdoutu ani dowolnych startów.');
 const r=run({legacyProbe:args.includes('--roboczy-prototyp')});
 if(args.includes('--json'))console.log(JSON.stringify(r));
 else {
  const table=Object.entries(r.outcomes).map(([p,x])=>p+' '+x.crossed+'/'+x.n+' | '+x.withoutFallen+'/'+x.n+' ('+x.crossedDespiteLoss+' mimo poległych)');
  const pair=(p,i)=>p.control+' '+r.crossingPairs[i].total.join('/')+' | '+p.total.join('/')+'; p='+p.sign.p.toFixed(5);
  console.log((r.legacyProbe?'PROTOTYP PARY: ':'PARY: ')+'przeprawa | przeprawa bez poległych: '+table.join(' · ')+' || pary (obaj/tylko ważenie/tylko kontrola/żaden), w obu miarach: '+r.pairs.map(pair).join(' · '));
  console.log((r.legacyProbe?'PROTOTYP LOS: ':'LOS: ')+Object.entries(r.stable).map(([p,v])=>p+' '+v.length+'/16 ('+v.join(', ')+')').join(' · '));
 }
}
if(require.main===module)main();
module.exports={run,runOne,project,compare,stable,losChange,exactSign,entry,initMeasured,outcomes};
