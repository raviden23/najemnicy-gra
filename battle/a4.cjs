'use strict';
// Every branch starts with the campaign, not an edited roster or a custom item.
const {start,nextBattle,policy,tactics}=require('./a3.cjs');
const {play,settled,retreat,give}=require('./proof.cjs');
const a=require('./core.cjs'),f=require('./field.cjs'),c=require('../campaign/core.cjs');
const move=(actor,to)=>({type:'move',actor,to});
const guard=actor=>({type:'guard',actor});
const reload=s=>c.importSave(c.exportSave(s));
function ocean(seed=246013){
 let s=nextBattle(start(seed),'southern-ford');
 let b=play(a.create(s.pending),[move('ira','D3'),guard('ira'),guard('olin'),guard('lena'),guard('miran'),retreat]);
 return settled(s,b);
}
const pad=(id,other)=>({type:'swap',kind:'armor',id,other});
const swaps=[pad('lena','miran'),pad('olin','ira')];
const brine=[move('olin','D5'),{type:'pickup',actor:'olin',parcel:'barrel'},move('lena','C5'),guard('lena'),guard('ira'),guard('miran')];
const loose=[move('olin','C3'),{type:'pickup',actor:'olin',parcel:'flask'},move('lena','A5'),guard('lena'),guard('ira'),guard('miran')];
function fromRoad(seed=246013){
  const s=nextBattle(start(seed),'road-toll');
  let b=play(a.create(s.pending),[move('olin','D2'),guard('olin'),move('miran','D6'),guard('miran')]);b=policy(b,{});
  return settled(s,b);
}
const loadBag=(actor,parcel)=>({type:'pickup',actor,parcel}),passTo=(actor,target)=>({type:'handoff',actor,target}),dropAt=actor=>({type:'deliver',actor});
const oldStamp=[move('ira','D3'),loadBag('ira','seal'),move('olin','C3'),guard('olin'),guard('lena'),guard('miran'),passTo('ira','olin'),move('olin','B4'),give];
const oldPrints=[move('miran','D6'),loadBag('miran','prints'),move('olin','C6'),guard('olin'),guard('lena'),guard('ira'),passTo('miran','olin'),move('olin','B4'),give,retreat];
const fast=[{type:'return',actor:'olin',trace:'trace:5',to:'B5'},give,retreat];
const ordinary=[passTo('olin','lena'),move('lena','B5'),dropAt('lena'),retreat];
const water=[passTo('olin','ira'),move('ira','B5'),dropAt('ira'),retreat];
function saltRuns(source=ocean()){
  return [
    ['plate',[],brine,fast],
    ['mail',[swaps[0]],brine,ordinary],
    ['pair',swaps,brine,ordinary],
    ['flask',[pad('lena','olin')],loose,water]
  ].map(([mode,prep,opening,closing])=>{
    const begin=nextBattle(reload(source),'salt-return',prep);
    const start=a.create(begin.pending),r2=play(start,opening);
    const path=f.readyPaths(r2,a.unit(r2,'olin')).find(x=>x.start==='B5');
    const end=play(r2,closing),after=settled(begin,end);
    return {mode,begin,r2,path,end,after};
  });
}
function stamps(source=fromRoad()){
  return [oldStamp,oldPrints].map(commands=>{
    const begin=nextBattle(reload(source),'sealed-recovery');
    const end=play(a.create(begin.pending),commands);
    return {begin,end,after:settled(begin,end)};
  });
}

const hit=(actor,i=0)=>({type:'attack',actor,target:'foe:'+i});
// Let their carriers do the first leg. This line needs several favorable
// rolls. It is a reproducible opportunity, not a policy for every seed.
const both=[
 move('ira','C3'),loadBag('ira','flask'),move('miran','C5'),hit('miran'),hit('olin'),hit('lena'),
 passTo('ira','olin'),hit('lena'),hit('miran',2),guard('olin'),
 hit('ira',2),move('miran','C4'),loadBag('miran','barrel'),passTo('olin','lena'),dropAt('lena'),
 {type:'disengage',actor:'miran',to:'C5'},move('lena','A5'),hit('lena',1),guard('olin'),guard('ira'),
 move('miran','B5'),dropAt('miran')
];
function fullSalt(source=ocean()){
 const begin=nextBattle(reload(source),'salt-return');
 const end=play(a.create(begin.pending),both);
 return {begin,end,after:settled(begin,end)};
}

function loops(b){
 const stats={bouncers:0,unanswered:0,still:0};for(const u of b.units.filter(x=>x.side==='enemy')){
    const orders=b.feed.filter(m=>m.actor===u.id),moves=orders.filter(m=>m.type==='move'||m.type==='disengage');
    if(!orders.length)continue; 
    if(!orders.some(m=>m.type==='attack'))stats.unanswered++;
    if(!moves.length)stats.still++;
    if(moves.some((m,i)=>i>=2&&moves[i-1].from===m.to&&moves[i-2].from===m.from)&&!orders.some(m=>m.type==='attack'))stats.bouncers++;
 }
 return stats;
}
function series(n=128){const result=[];for(const mode of ['guard','paired']){
 let z={mode,wins:0,dead:0,wounds:0,bouncers:0,unanswered:0,idling:0};
 for(let i of [...Array.from({length:n},(_,i)=>i+1),246013]){
   let b=tactics(nextBattle(start(i),'southern-ford'),mode),s=loops(b);
   z.wins+=b.outcome==='win';z.dead+=a.result(b).units.filter(x=>x.dead).length;z.wounds+=a.result(b).units.filter(x=>!x.dead&&x.injury).length;z.bouncers+=s.bouncers;z.unanswered+=s.unanswered;z.idling+=s.bouncers>0;
 }
 result.push(z);
}return result;}

function routesSample(n=128){
 const rows=[
  ['plate',ocean,[],[...brine,...fast]],['mail',ocean,[swaps[0]],[...brine,...ordinary]],
  ['pair',ocean,swaps,[...brine,...ordinary]],['flask',ocean,[pad('lena','olin')],[...loose,...water]],
  ['both',ocean,[],both],['stamp',fromRoad,[],oldStamp],['prints',fromRoad,[],oldPrints]
 ];
 return rows.map(([mode,init,prep,plan])=>{
  const row={mode,ran:0,paid:0,full:0,intact:0,newWound:0,death:0,priorFailure:0,interrupted:0};
  for(const seed of [...Array.from({length:n},(_,i)=>i+1),246013]){
   let s;
   try{s=nextBattle(init(seed),init===ocean?'salt-return':'sealed-recovery',prep);}
   catch(e){if(e.code!=='NEED_RECRUIT')throw e;row.priorFailure++;continue;}
   let b=a.create(s.pending);row.ran++;
   for(const cmd of plan){
    if(b.outcome)break;
    if(!a.legal(b).some(x=>Object.entries(cmd).every(([key,value])=>x[key]===value))){row.interrupted++;break;}
    b=play(b,[cmd]);
   }
   if(!b.outcome)continue;
   const post=settled(s,b),dead=a.result(b).units.filter(x=>x.dead).length,wounded=a.result(b).units.filter(x=>x.injury&&!x.dead&&!s.roster[x.id].injury).length;
   const paid=post.gold>s.gold;
   row.full+=b.progress.done===2;row.paid+=paid;row.intact+=paid&&!dead&&!wounded;row.death+=dead;row.newWound+=wounded;
  }
  return row;
 });
}
module.exports={both,fullSalt,routesSample,ocean,swaps,brine,loose,fast,ordinary,water,oldStamp,oldPrints,saltRuns,stamps,series};
if(require.main===module){
  for(const {mode,begin,path,end,after} of saltRuns()){
    console.log(mode,'seed',begin.pending.battleSeed,'ciężar / nośność',path?[path.weight,path.capacity]:null,end.progress,'gold',after.gold,'Olin',after.roster.olin.hp,after.roster.olin.injury);
  }
  for(const {begin,end,after} of stamps())console.log(begin.pending.battleSeed,end.parcels.map(x=>[x.id,x.delivered]),end.outcome,after.gold,'Miran',after.roster.miran.hp);
  const full=fullSalt();console.log('both',full.end.progress,'gold',full.after.gold,'runda',full.end.round);
  if(process.argv.includes('--sample')){console.table(series());console.table(routesSample());}
}
