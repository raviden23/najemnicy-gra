'use strict';
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict');
const root=path.resolve(process.argv[2]||'.'),rules=require(root+'/shared/rules.cjs'),percent=rules.percent;
let checking=false,spiedRolls=0;
rules.percent=(...a)=>{if(checking){spiedRolls++;throw Error('roll in preview');}return percent(...a);};
const F=require(root+'/app/flow.cjs'),A=require(root+'/battle/core.cjs'),B=require(root+'/campaign/core.cjs');
const C=require(root+'/battle/convoy.cjs'),V=require(root+'/battle/escort-view.cjs'),f=require(root+'/battle/field.cjs');
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const supported=new Set(['move','pasteMove','disengage','return']);
const archives=['first-session','fixtures/druga-sesja'];
const lock=o=>{if(o&&typeof o==='object'&&!Object.isFrozen(o)){Object.freeze(o);for(const v of Object.values(o))lock(v);}return o;};
// Call the *actual* legal engine. If the order ends the round, capture
// the state at convoy.advance entry, before the real family advance.
function beforeAdvance(b,cmd){
 let intercept=null;
 const old=C.advance;C.advance=function(s,...rest){if(!intercept)intercept=structuredClone(s);return old(s,...rest);};
 try{
  const landed=A.dispatch(b,cmd);
  return {state:intercept??landed,ended:!!intercept};
 }finally{C.advance=old;}
}
// Independent path walk. Same distance, cover, ordering and public rule;
// no call into C.preview/open/escort-view/road to provide the expected value.
function oracle(b,blockedExtra=null){
 const stands=f.standing(b,'player'),foes=f.standing(b,'enemy'),land=f.terrain(b),bank=['F2','F3','F4','F5','F6'];
 const enemyBlock=hex=>foes.some(v=>v.at===hex||f.adjacent(v.at,hex)&&!stands.some(p=>f.adjacent(v.at,p.at)));
 const valid=x=>x!==blockedExtra&&!land.blocked.includes(x)&&!enemyBlock(x);
 const ds={},q=bank.filter(valid);for(const h of q)ds[h]=0;
 for(let i=0;i<q.length;i++)for(const h of f.edges[q[i]])if(ds[h]===undefined&&valid(h)){ds[h]=ds[q[i]]+1;q.push(h);}
 const fam=b.convoy.families.filter(g=>!g.done);if(b.round<=3&&fam.length+b.progress.done<b.round)fam.push({no:b.round,at:'B4'});
 return fam.map(g=>{
   const options=f.edges[g.at].filter(h=>valid(h)&&ds[h]!==undefined&&ds[h]<(ds[g.at]??Infinity)).map(h=>({h,dist:ds[h],cover:stands.filter(u=>f.dist(u.at,h)<=1).length})).filter(x=>x.cover);
   options.sort((x,z)=>x.dist-z.dist||z.cover-x.cover||x.h.localeCompare(z.h));
   return {id:g.no,from:g.at,to:options[0]?.h??null};
 });
}
const detail=b=>({r:b.round,s:b.step,side:b.side,active:b.active,stepPlan:oracle(b),crew:b.units.filter(f.alive).map(u=>[u.id,u.at,u.hp,u.ready]),traces:b.traces.map(t=>[t.id,t.start,t.end])});
function afterHostileMovement(b,cmd){
 let p=A.dispatch(b,cmd);
 if(p.round!==b.round||p.outcome)return null;
 if(p.active&&p.side==='player'){
  const c=A.legal(p).find(x=>x.type==='guard'&&x.actor===p.active);if(!c)return null;
  p=A.dispatch(p,c);
 }
 for(let i=0;p.side==='enemy'&&p.round===b.round&&!p.outcome&&i<12;i++){
  const c=A.choose(p),next=beforeAdvance(p,c);
  if(supported.has(c.type))return {c,before:oracle(p),after:oracle(next.state),next:detail(next.state)};
  // We intentionally don't invent future hit outcomes in the projection.
  // Stop when the actual next AI action is an attack rather than a movement.
  if(c.type==='attack')return null;
  if(next.ended)return null;
  p=next.state;
 }
 return null;
}
function checkProjection(b,u,c,steps){
 const choose=A.choose;
 checking=true;A.choose=()=>{throw Error('AI in pure preview');};
 try{return V.project(b,u,c,steps);}finally{checking=false;A.choose=choose;}
}
function sample(name,p){
 let g=F.open(B.create({name:'Pod wspólną banderą',seed:246013,homeMode:'mobile',stewardship:true})),n=0;
 const commands=JSON.parse(fs.readFileSync(path.resolve(__dirname,'../'+p+'.json'),'utf8'));
 const counts={move:0,return:0,disengage:0,pasteMove:0,tickAtActionEnd:0,projections:0,opens:0,noNecessity:0,removals:0,onlyLoss:0};
 const deprecated=[],opening=[],edge=[],ending=[];let artificial=null;
 for(const cmd of commands){
  const b=g.battle;
  if(b?.side==='enemy')a.deepEqual(A.choose(b),cmd);
  if(b?.side==='player'&&b.convoy){
   const current=V.steps(b),backup=JSON.stringify(b),before=oracle(b);
   a.deepEqual(current,before);
   for(const c of A.legal(b).filter(c=>supported.has(c.type))){
    const result=beforeAdvance(b,c);
    const u=A.unit(b,c.actor),copy=lock(structuredClone(b)),prev=checkProjection(copy,A.unit(copy,c.actor),c,lock(structuredClone(current)));
    a.deepEqual(checkProjection({...copy,seed:0},A.unit(copy,c.actor),c,current),prev);
    a.equal(JSON.stringify(copy),backup);
    a.equal(result.state.seed,b.seed);
    a.deepEqual(result.state.units.filter(u=>u.side==='enemy').map(u=>[u.at,u.hp]),b.units.filter(u=>u.side==='enemy').map(u=>[u.at,u.hp]));
    a.equal(result.state.round,b.round);
    const expected=oracle(result.state);
    counts[c.type]++;if(result.ended){counts.tickAtActionEnd++;ending.push({state:detail(b),c,expected,projection:prev?.detail??null,index:n});}
    if(!prev){a.deepEqual(expected,before);continue;}
    ++counts.projections;
    a.deepEqual(prev.next,expected);
    const gains=prev.different.filter(x=>x.to&&!before.find(z=>z.id===x.id)?.to),loss=prev.different.filter(x=>!x.to&&before.find(z=>z.id===x.id)?.to);
    const info={state:detail(b),c,prev,gains,loss,legalEndOfRound:result.ended,vanillaCurrent:cmd,index:n};
    if(result.ended||c.type==='return')edge.push(info);
    if(prev.opened){
     counts.opens++;
     const butClosed=oracle(result.state,c.to);
     if(eq(butClosed,expected)){counts.noNecessity++;info.noNecessity=butClosed;}
     if(!gains.length)counts.removals++;
     if(loss.length&&!gains.length)counts.onlyLoss++;
     opening.push(info);
     if(!artificial&&b.round<=4){
      // Synthetic countercase, not counted as a playthrough: keep all real units
      // and the legal order; move only the first family's previously spent step.
      for(const q of f.cells){
       if(f.terrain(b).blocked.includes(q)||f.coords[q][0]<1||f.coords[q][0]>4)continue;
       const altered={...b,convoy:{...b.convoy,families:Array.from({length:Math.min(b.round,3)},(_,i)=>({no:i+1,at:i===0?q:'B4'}))},progress:{...b.progress,done:0}};
       const p=V.project(altered,A.unit(altered,c.actor),c,V.steps(altered));
       if(!p?.opened||p.different.some(x=>x.to&&!V.steps(altered).find(z=>z.id===x.id)?.to))continue;
       const after=beforeAdvance(altered,c);
       a.deepEqual(p.next,oracle(after.state));
       artificial={at:q,state:detail(altered),c,projection:p,after:oracle(after.state),historyIndex:n};
       break;
      }
     }
    }
    const foe=afterHostileMovement(b,c);
    if(foe&&!eq(foe.before,foe.after)&&!eq(expected,foe.after))deprecated.push({...info,foe,actualOrder:eq(c,cmd)});
   }
   a.equal(JSON.stringify(b),backup);
  }
  g=F.transition(g,cmd);n++;
  if(b&&!g.battle)break;
 }
 return {name,counts,spiedRolls,ending,artificial,redundantIcon:opening.filter(x=>x.noNecessity).slice(0,3),report:g.campaign.completed.at(-1),edge:edge.slice(0,6),opening:opening.filter(x=>!x.gains.length).slice(0,8),
  openedExamples:opening.filter(x=>x.gains.length).slice(0,3),
  deprecated:deprecated.filter(x=>x.actualOrder).slice(0,4).concat(deprecated.filter(x=>!x.actualOrder).slice(0,3))};
}
for(const [i,p] of archives.entries())console.log(JSON.stringify(sample(i===0?'03a':'03b',p)));

