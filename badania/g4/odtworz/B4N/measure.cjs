'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const {run,start,sha,canon,seeds,adapter,html}=require('./engine-n.cjs');
const phase=process.argv[2];assert(['main','holdout'].includes(phase));
const names=['K-T','N-L','N-S','N-K'];
let arena=names,I=[1,2,3,4,5,6,7,8],lock=null;
if(phase==='holdout'){
 lock=JSON.parse(fs.readFileSync('selected-naive.json'));
 assert.equal(lock.adapter,adapter);assert.equal(lock.html,html);
 assert.equal(sha(fs.readFileSync('main/rows.json')),lock.rowSHA);
 assert(names.includes(lock.chosen)&&lock.chosen!=='K-T');
 arena=['K-T',lock.chosen];I=[9,10,11,12,13,14];
}
const dir=phase;fs.mkdirSync(dir);fs.mkdirSync(dir+'/trace');
const put=(p,o)=>fs.writeFileSync(dir+'/'+p,JSON.stringify(o)+'\n');
const rows=[],checks=[],errors=[];
function score(i,k,arm){
 const {trace,summary}=run(i,k,arm);
 if(arm==='K-T'&&phase==='main'){
  const baseline=JSON.parse(fs.readFileSync('../odbior-najemnicy-b4/v2/trace/'+summary.id+'.json'));
  assert.equal(sha(canon(baseline)),JSON.parse(fs.readFileSync('../odbior-najemnicy-b4/v2/rows.json')).find(r=>r.id===summary.id).traceHash);
  for(const field of ['startHash','rng','clicks','steps','end','strikeLoss','finalDead'])assert.deepEqual(trace[field],baseline[field]);
  summary.originalReplay=true;
 }else summary.originalReplay=null;
 const guard=trace.actions.filter(x=>x.mode==='N');const press=trace.actions.filter(x=>x.mode!=='N');
 const c=(s,p)=>s.filter(p).length;
 assert(guard.every(x=>x.action?.type==='guard'));
 const heldShadow=trace.actions.some(x=>x.action?.type==='guard'&&x.necessary.length&&x.directAtGuard.length);
 const pressNoAttack=c(press,x=>x.noAttackAnyPosition);
 Object.assign(summary,{phase,simpleActs:guard.length,noAttackAny:pressNoAttack,noGuardAny:c(guard,x=>x.noGuardAnyPosition),
  guardPrecluded:c(guard,x=>x.naiveReason==='out-of-reach'||x.naiveReason==='blocked-or-covered'),
  noQUnknown:c(guard,x=>x.naiveReason==='no-displayed-step'),noFamily:c(guard,x=>x.naiveReason==='no-family'),
  alreadyCovered:c(guard,x=>x.naiveReason==='already-covered'),pureApproach:c(guard,x=>x.naiveReason==='approach-only'),
  optionGuardAtSamePlace:c(guard,x=>x.naiveReason==='cover-here'),optionGuardAfterMove:c(guard,x=>x.naiveReason==='move-cover'),
  actOfGuardChoice:c(trace.actions,x=>x.action?.type==='guard'&&x.directAtGuard.length>0&&x.necessary.length>0),
  onlyGuardOccurred:Number(heldShadow),silentRoundsNoDecision:summary.silenceZRounds});
 return {trace,summary};
}
for(const i of I)for(const k of [1,3]){
 const a=[];
 for(const n of arena)try{
  const {trace,summary}=score(i,k,n);
  put('trace/'+summary.id+'.json',trace);
  a.push(summary);
 }catch(e){errors.push({i,k,n,error:e.stack});}
 const same=a.length===arena.length&&new Set(a.map(x=>x.startHash+'|'+x.rng)).size===1;
 for(const x of a)rows.push({...x,match:same});
}
for(const n of arena){
 try{
 const {trace,summary}=score(I[0],1,n);
 checks.push({id:summary.id,same:JSON.stringify(trace)+'\n'===fs.readFileSync(dir+'/trace/'+summary.id+'.json','utf8')});
 }catch(e){errors.push({repeat:true,n,error:e.stack});}
}
put('rows.json',rows);put('checks.json',checks);put('errors.json',errors);
put('manifest.json',{phase,names:arena,seeds:I.map(i=>seeds[i-1]),html,adapter,lock,baselineVerified:rows.filter(r=>r.originalReplay).length});
console.log({phase,rows:rows.length,matched:rows.filter(x=>x.match).length,rechecks:checks.filter(x=>x.same).length,errors:errors.length,firstError:errors[0]});
