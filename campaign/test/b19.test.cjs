'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const B=require('../core.cjs'),A=require('../../battle/core.cjs'),F=require('../../app/flow.cjs');
const {pilot}=require('../proof/b17.cjs');
const act=(s,type,props={})=>B.dispatch(s,{type,...props});
const atFord=settlement=>{
 let s=B.create({name:'Stara tożsamość',seed:246013,...(settlement?{settlement}:{})});
 for(const c of [{type:'hire',id:'ira'},{type:'accept',offerId:'first-ford'},{type:'tick',hours:6},{type:'begin'}])s=B.dispatch(s,c);
 return s;
};
test('default company has crew and new ford; explicit legacy stays classic and keeps its authentic input identity',()=>{
 const c=atFord();assert(c.home.jobs);
 assert.equal(c.pending.classicFord,undefined);assert(A.create(c.pending).convoy);
 const p=atFord('legacy').pending,legacy=A.create(p);
 const {classicFord,...without}=p;
 assert.equal(classicFord,true);assert.equal(legacy.convoy,undefined);
 assert.deepEqual(without,require('../proof/B19-classic-pending.json'));
});
test('late escort settlement uses R8 not last order R6 and persists its actual cause in CLI',()=>{
 let g=F.open(B.create({name:'Próba wsparcia',seed:521}));
 for(const cmd of require('../proof/B19-owner-521-orders.json')){
   g=F.transition(g,cmd);
   while(g.battle?.side==='enemy')g=F.transition(g,A.choose(g.battle));
 }
 const s=g.campaign, rep=s.completed.at(-1);
 assert.equal(s.hour,9);assert.equal(rep.rounds,8);assert.equal(rep.payout,14);
 {const {groups,...facts}=rep.fordSummary;assert.deepEqual(facts,{lastRound:6,clocked:0,cleared:2,stranded:1,enemyCleared:true});assert.deepEqual(groups,[1,2]);}
 const folder=fs.mkdtempSync(path.join(os.tmpdir(),'nj-b19-test-'));
 try{
   const save=path.join(folder,'save.json');
   fs.writeFileSync(save,B.exportSave(s));
   assert.deepEqual(B.importSave(fs.readFileSync(save,'utf8')),s);
   const view=require('../../tools/cli.cjs').create({load:save}).show();
   assert.match(view,/Doprowadzone po walce: 2/);
   assert.match(view,/Ostatni przeciwnik pokonany/);
 }finally{fs.rmSync(folder,{recursive:true,force:true});}
});
test('the real full escort and an instant withdrawal cannot masquerade as other outcomes',()=>{
 const live=pilot({mode:'mobile',stop:'meeting'}), result=live.completed[0];
 assert.equal(result.outcome,'win');assert.equal(result.fordSummary.enemyCleared,true);
 const before=atFord(), a=A.create(before.pending);
 const valid=A.result(A.dispatch(a,{type:'retreat'}));
 assert.equal(valid.fordSummary.stranded,3);
 const wrong=structuredClone(valid);wrong.fordSummary.enemyCleared=true;
 assert.throws(()=>act(before,'settle',{result:wrong}),{code:'INVALID_RESULT'});
 const none=act(before,'settle',{result:valid}).completed[0];
 assert.equal(none.outcome,'retreat');assert.deepEqual(none.fordSummary,valid.fordSummary);
});
test('authentic crew v8 remains crew and keeps original past records without invented details',()=>{
 const raw=fs.readFileSync(path.join(__dirname,'../proof/B19-archived-v8.json'),'utf8'),old=JSON.parse(raw),s=B.importSave(raw);
 assert(s.home.jobs);assert.equal(s.fordFromBattle,old.state.serials.battle+1);
 assert.deepEqual(s.completed,old.state.completed);
 assert(!s.completed.some(e=>e.fordSummary));assert.deepEqual(B.importSave(B.exportSave(s)),s);
 const edit=JSON.parse(B.exportSave(pilot({mode:'mobile',stop:'meeting'})));
 delete edit.state.completed[0].fordSummary;
 assert.throws(()=>B.importSave(JSON.stringify(edit)),{code:'SAVE_FORMAT'});
});
