'use strict';
const path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(process.argv[2]||'.');
const A=require(path.join(root,'battle/core.cjs')),C=require(path.join(root,'campaign/core.cjs')),F=require(path.join(root,'app/flow.cjs')),field=require(path.join(root,'battle/field.cjs'));
const gates=b=>field.objectives(b);
const march=b=>b.convoy?require(path.join(root,'battle/convoy.cjs')).preview(b):null;
const read=b=>field.gateReport?field.gateReport(b).sides:gates(b).map(at=>{
 const support=field.standing(b,'player').filter(u=>field.dist(u.at,at)<=1),threat=field.standing(b,'enemy').filter(u=>field.dist(u.at,at)<=1);
 const holder=support.find(u=>u.at===at);
 return {at,holder:holder?.id||null,support:support.map(u=>u.id),threat:threat.map(u=>u.id),safe:!!holder};
});
const hypothetical=(b,c)=>{
 const u=A.unit(b,c.actor),m={...b,units:b.units.map(x=>x.id===u.id?{...x,at:c.to}:x)};return read(m);
};
const pressure=(b,u,at=u.at)=>field.opposed(b,u).filter(x=>x.ready&&field.reach(x,x.at,at)).length;
function score(b,c,initialGuard=false,intercept=false,cover=false,onlySwap=false,flankRoute=false,carefulFlank=false,marchPlan=false,protectMarch=false){
 if(c.type==='retreat')return -999;
 if(c.type==='rescue')return 200;
 if(c.type==='swapStep'){
  if(!cover&&!onlySwap)return -100;
  const u=A.unit(b,c.actor),v=A.unit(b,c.target),old=pressure(b,u),next=pressure(b,u,v.at);
  return gates(b).includes(u.at)&&u.hp<=6&&v.hp-u.hp>=3&&next<old?130:0;
 }
 const u=A.unit(b,c.actor),route=read(b),current=route.find(r=>r.at===u.at),safe=route.find(r=>r.safe);
 const due=field.mission(b).checkpoints.includes(b.round);
 const seen=pressure(b,u),health=u.hp+u.equipment.durability;
 const margin=r=>r.support.length-r.threat.length;
 if(c.type==='guard'){
  if(protectMarch&&u.hp<=6&&seen>0)return 79+seen*5;
  const protects=cover&&field.standing(b,'player').some(v=>v!==u&&v.ready&&u.hp>=v.hp&&v.hp<=7&&field.tied(b,v)&&field.edges[v.at].some(to=>field.adjacent(to,u.at)) );
  return (protects?37:0)+23+(current?13:0)+Math.min(seen,3)*4+(seen&&health<=7?9:0)+(initialGuard&&u.id==='ira'?24:0);
 }
 if(c.type==='press'){
  const v=A.unit(b,c.target);return 22+(route.some(r=>r.at===v.at)?24:0)+(pressure(b,v,c.to)>0?5:0);
 }
 if(c.type==='attack'){
  const p=A.preview(b,c),v=A.unit(b,c.target),near=route.some(r=>field.dist(r.at,v.at)<=1);
  const familyBlock=marchPlan&&march(b)?.some(p=>p.choices.some(g=>g.foe===v.id)&&!p.choices.some(g=>!g.reason));
  const block=route.some(r=>r.blocker===v.id&&(r.holder||!safe));
  const vulnerable=field.standing(b,'player').some(w=>w.hp<=5&&field.reach(v,v.at,w.at));
  const expected=Object.entries(p.effects).reduce((sum,[k,e])=>sum+(p.odds[k==='full'?'full':k==='graze'?'graze':'miss']/100)*(e.hp+.52*e.armor+(e.down?7:0)),0);
  return 15+3.4*expected+(near?8:0)+(vulnerable?6:0)+(due&&near&&!safe?4:0)+(block?15:0)+(familyBlock?14:0);
 }
 if(c.type==='move'||c.type==='disengage'||c.type==='return'){
  const projected=hypothetical(b,c);
  let familyGain=0;
  if(marchPlan&&b.convoy){
    const before=march(b),after=march({...b,units:b.units.map(x=>x.id===u.id?{...x,at:c.to}:x)});
    const canStep=p=>Number(p?.choices.some(g=>!g.reason));
    const gains=after.reduce((n,p)=>n+canStep(p)-canStep(before.find(q=>q.no===p.no)),0);
    familyGain=(gains>0?42:0)+(gains<0?-53:0);
  }
  const hold=projected.find(r=>r.at===c.to);
  const createsFlank=(flankRoute||carefulFlank&&!safe)&&projected.some(r=>r.safe&&r.blocker&&r.pins?.includes(u.id)&&!route.find(x=>x.at===r.at)?.safe);
  if(createsFlank){
    if(!carefulFlank)return 88-(c.type==='disengage'?5:0)-Math.max(0,7-u.hp)*6;
    const rivals=field.opposed(b,u),danger=rivals.reduce((n,v)=>n+Number(field.reach(v,v.at,c.to)),0);
    const waiting=field.mission(b).checkpoints.filter(r=>r<=b.round).length-b.progress.done;
    return 77+(waiting>0?16:0)-danger*9-Math.max(0,8-u.hp)*6-(c.type==='disengage'?2:0);
  }
  const steppingOut=intercept&&projected.some(r=>r.exitCell===c.to&&!r.blocker&&r.holder);
  const change=projected.some(r=>r.safe)&&!safe?32:0;
  const loss=safe&&!projected.some(r=>r.safe)?-40:0;
  const warning=pressure(b,u,c.to);
  const approaching=Math.min(...gates(b).map(at=>field.dist(u.at,at)))-Math.min(...gates(b).map(at=>field.dist(c.to,at)));
  const anchor=field.pushTo&&b.units.some(v=>{
    if(v.side!==u.side||v.id===u.id||!v.guarding||!route.some(g=>g.at===v.at))return false;
    return field.opposed(b,v).some(x=>field.pushTo(b,x,v)===c.to);
  });
  const backing=seen>0&&!warning&&health<=6?20:0;
  const nearby=Math.max(...projected.map(r=>(r.holder&&r.support.includes(u.id)?Math.max(0,margin(r)-margin(route.find(x=>x.at===r.at)))*4:0)));
  const behind=cover&&c.type==='move'&&field.tied(b,u)&&field.standing(b,'player').some(v=>v!==u&&v.guarding&&v.hp>=u.hp&&field.adjacent(v.at,c.to) );
  const woundedOut=behind&&u.hp<=7&&(!warning||warning<seen)?40:0;
  const fillGap=cover&&hold&&!hold.blocker&&u.hp>=8&&!safe?20:0;
  return 11+change+loss+familyGain+(protectMarch&&u.hp<7?(seen-warning)*15:0)+woundedOut+fillGap+(steppingOut?22:0)+(anchor?25:0)+(hold?14:0)+approaching*3+nearby+backing-warning*(health<8?5:2)-(c.type==='disengage'?4:0);
 }
 return -100;
}
function run(seed,job,kind='reactive',force=null,starting=null,setup=[]){
 let state=F.open(C.create({name:'Kontrola A13',seed})),n=0,trace=[],undecided=null,edited=null,autoClear=false;
 const apply=c=>{
  assert(c&&++n<200,'decyzje');
  const was=state.battle;
  if(was)trace.push({round:was.round,...c});
  state=F.transition(state,c);
  if(was?.convoy&&!state.battle){
   const end=A.dispatch(was,c);
   autoClear=end.outcome==='win'&&(end.convoy.clear?.clocked??end.convoy.families.filter(x=>x.done).length)<end.progress.done;
  }
  while(state.battle?.side==='enemy'){
   const before=state.battle,chosen=A.choose(before);
   if(force&&!edited&&before.round>=2&&chosen.type==='attack'){
    edited={round:before.round,actor:chosen.actor,target:chosen.target,step:before.step};
    process.env.NJ_A13_FORCE_EFFECT=force;
    try{state=F.transition(state,chosen);}finally{delete process.env.NJ_A13_FORCE_EFFECT;}
   }else state=F.transition(state,chosen);
   if(before.convoy&&!state.battle){
    const end=A.dispatch(before,chosen);
    autoClear=end.outcome==='win'&&(end.convoy.clear?.clocked??end.convoy.families.filter(x=>x.done).length)<end.progress.done;
   }
  }
 };
 for(const cmd of [{type:'hire',id:'ira'},...setup,{type:'accept',offerId:job}])apply(cmd);
 apply({type:'tick',hours:state.campaign.travel.duration});apply({type:'begin'});
 let b=state.battle;
 if(starting||['staticSplit','supportHold','lateBranch','southernHold','alwaysD5','coverTriage','onlySwap','flankRoute','alwaysD4','alwaysD4Fight','carefulFlank','alwaysD4D5','marchPlan','protectMarch'].includes(kind)){
  const opening=starting||(kind==='staticSplit'?[['ira','D3'],['miran','D5'],['lena','C4']]:
   kind==='southernHold'?[['miran','D5'],['lena','C5'],['ira','C4']]:[['ira','D3'],['lena','C4'],['miran','C5']]);
  for(const [id,to] of opening){
   b=state.battle;const list=A.legal(b);const move=list.find(c=>c.type==='move'&&c.actor===id&&c.to===to);if(move)apply(move);
   const guard=A.legal(state.battle).find(c=>c.type==='guard'&&c.actor===id);if(guard)apply(guard);
  }
 }
 let mobile=0,activations=0,contact=0,ordinary=0,finished=0,repeated=0,covered=0,rotation=0;let post=null,flanked=0;const blockedRounds=new Set(),reachableRounds=new Set(),ordinaryReachRounds=new Set(),switchedRounds=new Set(),postReachRounds=new Set(),postSwitchRounds=new Set(); const prior=new Map(), touched=new Set();
 while(state.battle){
  b=state.battle;const list=A.legal(b);
  const g=b.round>=2&&b.round<=4?read(b):[];
  const denied=g.find(r=>r.blocker),alternatives=denied?g.filter(r=>r.at!==denied.at&&!r.blocker&&!r.holder):[];
  const towardPost=c=>!!denied&&['move','disengage','return'].includes(c.type)&&g.some(r=>r.at!==denied.at&&r.at===c.to);
  const toward=c=>['move','disengage','return'].includes(c.type)&&alternatives.some(r=>r.at===c.to);
  if(list.some(towardPost))postReachRounds.add(b.round);
  if(denied)blockedRounds.add(b.round);
  if(list.some(toward))reachableRounds.add(b.round);
  if(list.some(c=>c.type==='move'&&toward(c)))ordinaryReachRounds.add(b.round);
  if(!b.active){activations++;mobile+=Number(list.some(c=>c.type==='move'||c.type==='disengage'||c.type==='return'));
    for(const u of field.standing(b,'player'))if(field.opposed(b,u).some(v=>field.dist(u.at,v.at)===1))touched.add(u.id);
  }
  const choose=c=>{
    if(['flankRoute','carefulFlank'].includes(kind)&&['move','disengage','return'].includes(c.type)&&hypothetical(b,c).some(r=>r.safe&&r.blocker&&r.pins?.includes(c.actor)&&!read(b).find(x=>x.at===r.at)?.safe))flanked++;
    if(toward(c))switchedRounds.add(b.round);
    if(towardPost(c))postSwitchRounds.add(b.round);
    if(c.type==='swapStep'){covered++;rotation++;}
    if(c.type==='move'){
      const u=A.unit(b,c.actor),protect=field.standing(b,'player').some(v=>v!==u&&v.guarding&&v.hp>=u.hp&&field.adjacent(v.at,c.to));
      if(field.tied(b,u)&&protect){covered++;if(u.hp<=7&&gates(b).includes(u.at))post={round:b.round,at:u.at,id:u.id};}
      if(post?.round===b.round&&post.at===c.to&&post.id!==u.id&&u.hp>=8){rotation++;post=null;}
    }
    if(!b.active&&touched.has(c.actor)){contact++;ordinary+=Number(list.some(x=>x.type==='move'&&x.actor===c.actor));}if(!['move','disengage','return','swapStep'].includes(c.type)){finished++;repeated+=Number(prior.get(c.actor)===c.type);prior.set(c.actor,c.type);}apply(c);};
  if(kind==='alwaysD4'||kind==='alwaysD4Fight'||kind==='alwaysD4D5'){
    const step=b.round===2&&!b.active&&list.find(c=>['move','disengage'].includes(c.type)&&(c.actor==='lena'&&c.to==='D4'||kind==='alwaysD4D5'&&c.actor==='miran'&&c.to==='D5'));
    choose(step||(kind==='alwaysD4Fight'&&list.find(c=>c.type==='attack'))||list.find(c=>c.type==='guard'));continue;
  }
  if(kind==='alwaysD5'){
    const step=b.round===2&&!b.active&&list.find(c=>c.type==='move'&&c.actor==='miran'&&c.to==='D5');
    choose(step||list.find(c=>c.type==='guard'));continue;
  }
  if(kind==='staticSplit'||kind==='southernHold'||kind==='supportHold'){choose(list.find(c=>c.type==='guard'));continue;}
  // No scripted goals per round; the highest-ranked visible action wins.
  const choice=list.map(c=>[score(b,c,false,kind==='intercept',kind==='coverTriage',kind==='onlySwap',kind==='flankRoute',kind==='carefulFlank',['marchPlan','protectMarch'].includes(kind),kind==='protectMarch'),c]).sort((a,b)=>b[0]-a[0])[0];
  if(!choice){undecided='missing-legal';break;}
  choose(choice[1]);
 }
 const r=undecided?null:state.campaign.completed.at(-1);
 return {seed,job,kind,done:r?.progress.done??null,full:Number(r?.progress.done===3),dead:r?.units.filter(u=>u.dead).length??null,
   freshWounds:r?.units.filter(u=>u.injury&&!u.dead).length??null,steps:trace.filter(c=>c.type==='move'||c.type==='disengage').length,during:trace.filter(c=>c.round>1&&['move','disengage','return','swapStep'].includes(c.type)).length,
   mobile,activations,contact,ordinary,finished,repeated,covered,rotation,flanked,blockedRounds:blockedRounds.size,reachableRounds:reachableRounds.size,ordinaryReachRounds:ordinaryReachRounds.size,switchedRounds:switchedRounds.size,postReachRounds:postReachRounds.size,postSwitchRounds:postSwitchRounds.size,armorLost:r?.units.reduce((n,u)=>n+u.beforeArmor-u.armorLeft,0)??null,trace,undecided,edited,autoClear};
}
if(require.main===module){
 for(const job of ['first-ford','southern-ford'])for(const kind of ['reactive','lateBranch','staticSplit','southernHold','supportHold','alwaysD5','coverTriage','onlySwap','flankRoute','alwaysD4','alwaysD4Fight','carefulFlank','marchPlan']){
  const rows=[];const start=Number(process.argv[3])||1;for(let i=start;i<start+100;i++)rows.push(run(i,job,kind));
  console.log(job,kind,['full','dead','freshWounds','steps','during','mobile','activations','contact','ordinary','finished','repeated','covered','rotation','flanked','armorLost'].map(k=>[k,rows.reduce((s,r)=>s+r[k],0)]), 'undecided',rows.filter(r=>r.undecided).length);
  if(process.argv.includes('--orders'))console.log(JSON.stringify(rows.map(r=>[r.seed,r.full,r.trace])));
 }
}
module.exports={run,read,score};
