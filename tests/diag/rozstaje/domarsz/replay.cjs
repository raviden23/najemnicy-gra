'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(process.argv[2]||'.'),A=require(root+'/battle/core.cjs'),B=require(root+'/campaign/core.cjs'),F=require(root+'/app/flow.cjs'),V=require(root+'/battle/convoy.cjs'),H=require(root+'/battle/field.cjs');
const play=require('./pozycje.cjs')(root),{run}=require('./reakcja.cjs');
const snapshot=b=>({r:b.round,k:b.step,actors:H.standing(b,'player').map(u=>[u.id,u.at,u.hp,u.equipment.durability,u.ready]),foes:H.standing(b,'enemy').map(u=>[u.id,u.at,u.hp]),families:b.convoy.families,done:b.progress.done});
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
let final,events,states;
const dispatch=A.dispatch;
A.dispatch=(before,c)=>{
 const b=dispatch(before,c);
 if(before.convoy&&b.convoy){
   if(states)states.push({before,c,after:b});
   for(const g of b.feed.slice(before.feed.length))if(g.type==='familyCross'||g.type==='familyStep')events?.push(g);
   if(b.outcome)final={before,c,b};
 }
 return b;
};
function capture(call){final=null;events=[];states=null;const r=call();return {r,...detail(final)};}
function detail(z){
 if(!z)return {unresolved:true};const {before,c,b}=z,{clear}=b.convoy;
 const sample={end:snapshot(b),pre:snapshot(before),c,clear:clear||null,summary:A.result(b).fordSummary,visible:V.preview(before),familiesDuring:events,manualNull:null};
 if(clear){
   // Static surviving bodies; same graph and escort rule. No hypothetical moves or new turns of the game.
   const copy={...b,progress:{...before.progress,done:clear.clocked},convoy:{families:structuredClone(before.convoy.families),last:null}};
   const rounds=[];
   for(let r=clear.start;r<=clear.limit;r++){copy.round=r;rounds.push([r,V.advance(copy)]);if(copy.progress.done===copy.progress.total)break;}
   const uncovered=clear.events.filter(e=>e.to&&!H.standing(b,'player').some(u=>H.dist(u.at,e.to)<=1)).map(e=>[e.round,e.no,e.from,e.to]);
   sample.manualNull={still:copy.progress.done,rounds,uncovered,windows:clear.limit-clear.start+1};
 }
 return sample;
}
const fixed={oslona:(seed,job)=>play(seed,job,'oslona'),wszyscy_stoj:(seed,job)=>play(seed,job,'wszyscy_stoj'),wszyscy_ruch:(seed,job)=>play(seed,job,'wszyscy_ruch'),
 reaguj:(seed,job)=>run(seed,job,'marchPlan',null,[['ira','D3'],['lena','C4'],['miran','C5']])};
function history(name){
 const orders=fs.readFileSync(path.join(__dirname,name+'.txt'),'utf8').trim().split('\n').map(JSON.parse);
 const opts=orders[0].type==='create'?orders.shift().options:{name:'Pod wspólną banderą',seed:246013,homeMode:'mobile',stewardship:true};
 return capture(()=>{let g=F.open(B.create(opts)),i=0;
 for(const c of orders){try{if(g.battle){assert(A.legal(g.battle).some(x=>same(x,c)));if(g.battle.side==='enemy')assert.deepEqual(A.choose(g.battle),c);}
 g=F.transition(g,c);i++;
 }catch(e){return {opts,divergence:{i,c,why:e.code??String(e),next:g.battle?.side==='enemy'?A.choose(g.battle):null},orders:orders.slice(0,i)};}}
 return {opts,orders,report:g.campaign.completed.at(-1),save:B.exportSave(g.campaign)};
 });
}
function branch(){
 final=null;events=[];states=[];
 const orig=play(501,'first-ford','wszyscy_ruch');
 const terminal=states.findLast(x=>x.after===final.b),b=terminal.before;
 const attacks=A.attackBranches(b,terminal.c).map(x=>[x.hit,x.b.progress.done,x.b.outcome??null]);
 const actions=A.legal(b).filter(c=>c.actor===terminal.c.actor&&['move','disengage','return','guard'].includes(c.type));
 const route=c=>{let g=F.open(B.create({name:orig.name,seed:501}));
 for(const row of orig.orders.slice(0,-1)){g=F.transition(g,row.cmd);while(g.battle?.side==='enemy')g=F.transition(g,A.choose(g.battle));}
 assert.deepEqual(g.battle,b);
 g=F.transition(g,c);let s=g.battle??dispatch(b,c);const orders=[c];
 while(!s.outcome&&orders.length<100){
   const legal=A.legal(s),actor=A.actors(s)[0];
   const p=s.side==='enemy'?A.choose(s):legal.find(x=>x.type==='attack'&&x.actor===actor.id)||legal.find(x=>x.type==='guard'&&x.actor===actor.id);
   if(!p)break;orders.push(p);const before=s;g=F.transition(g,p);s=g.battle??dispatch(before,p);
 }return {orders,summary:s.outcome?A.result(s):null,last:s.feed.slice(-8),report:g.campaign.completed.at(-1),save:!g.battle&&B.exportSave(g.campaign)};};
 return {point:snapshot(b),attack:terminal.c,odds:A.preview(b,terminal.c).odds,attacks,actions,
    actual:{report:orig.state.completed.at(-1),orders:orig.orders},alt:actions.find(x=>x.type==='guard')&&route(actions.find(x=>x.type==='guard'))};
}
if(process.argv[3]==='cases'){
 for(const name of ['03a','D3'])console.log(JSON.stringify({name,...history(name)}));
 for(const seed of [521,501])console.log(JSON.stringify({seed,...capture(()=>fixed.wszyscy_ruch(seed,'first-ford'))}));
 console.log(JSON.stringify({branch:branch()}));
}else for(const job of ['first-ford','southern-ford'])for(const start of [1,501]){
 const out={job,start,plans:{},agreement:{allFull:0,allNotFull:0,unresolved:0},sameOpeningPlan:'original owner rules (3 policies) / standardEscort §4 (1 policy)'};
 for(let seed=start;seed<start+100;seed++){
  const full=[];
  for(const [key,policy] of Object.entries(fixed)){
   const r=capture(()=>policy(seed,job)),t=r.summary,n=out.plans[key]??={done:[0,0,0,0],unresolved:0,clocked:0,cleared:0,postClearWin:0,postClearWinWithNoMove:0,extraWithNoMove:0,windows:0,armour:0,deaths:0};
   if(!t){n.unresolved++;continue;}const done=t.clocked+t.cleared;n.done[done]++;n.clocked+=t.clocked;n.cleared+=t.cleared;n.postClearWin+=+(done===3&&t.cleared>0);
   if(r.clear){n.postClearWinWithNoMove+=+(done===3&&t.cleared>0&&r.manualNull.still===3);n.extraWithNoMove+=r.manualNull.still-t.clocked;n.windows+=r.manualNull.windows;}
   n.armour+=(r.r.row?.utrata_pancerza??r.r.armorLost);n.deaths+=(r.r.row?.zgony??r.r.dead);full.push(done===3);
  }
  if(full.length<4)out.agreement.unresolved++;else if(full.every(Boolean))out.agreement.allFull++;else if(!full.some(Boolean))out.agreement.allNotFull++;
 }
 console.log(JSON.stringify(out));
}
