'use strict';
// Authentic v9 bytes (plus a final LF) from the owner's v0.3 source archive,
// SHA256 37c4858fa798e1a42661b41d8ed31b8763426a2762b91b12fbeb09d4712b5417.
// F.open(B.create({name:'Pod wspólną banderą',seed:246013,
// homeMode:'mobile',stewardship:true})), before/after tests/first-session.json.
const {test}=require('node:test');
const a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const B=require('../campaign/core.cjs'),F=require('../app/flow.cjs');
const archived=label=>fs.readFileSync(path.join(__dirname,'fixtures','v9-escort-'+label+'.json'),'utf8');
const order=require('./first-session.json');
function replay(start){let g=F.open(start);for(const c of order)g=F.transition(g,c);a.equal(g.battle,null);return g.campaign;}
const reject=(snapshot,bad)=>{const s=JSON.parse(snapshot);bad(s,s.state);a.throws(()=>B.importSave(JSON.stringify(s)),{code:'SAVE_FORMAT'});};
test('authentic v9: a future ford may prove a group; an earlier ford cannot retroactively prove it',()=>{
 const raw=JSON.parse(archived('before'));
 const wanted=JSON.parse(archived('after'));
 a.equal(raw.version,9);a.equal(wanted.version,9);
 a.equal(raw.state.completed.length,0);a.equal(wanted.state.completed.length,1);
 const before=B.importSave(archived('before')), after=B.importSave(archived('after'));
 for(const [x,original] of [[before,raw],[after,wanted]]){
  a.equal(x.format,11);a.equal(x.quay.from,original.state.serials.battle+1);a.equal(x.fordGroupsFromBattle,original.state.serials.battle+1);
  a.equal(x.fordFromBattle,original.state.fordFromBattle);
  a.equal(x.maryna,null);
  a.deepEqual(x.completed,original.state.completed);
  a.deepEqual(B.importSave(B.exportSave(x)),x);
 }
 a.equal(after.completed[0].progress.done,3);
 a(!Object.hasOwn(after.completed[0].fordSummary,'groups'));
 a.equal(B.preview(after,{type:'maryna'}).status,'unavailable');
 const modern=replay(before), rep=modern.completed[0];
 const {groups,...v9}=rep.fordSummary;
 a.deepEqual(v9,wanted.state.completed[0].fordSummary);
 a.deepEqual(groups,[1,2,3]);a.equal(rep.progress.done,3);
 a.equal(modern.fordGroupsFromBattle,1);
 a.equal(B.preview(modern,{type:'maryna'}).status,'available');
 a.deepEqual(B.importSave(B.exportSave(modern)),modern);
});
test('group proof rejects inconsistent IDs, version crossovers and Maryna without source',()=>{
 const modern=B.exportSave(replay(B.importSave(archived('before'))));
 for(const invalid of [
  (_f,s)=>s.completed[0].fordSummary.groups=[1,2,2],
  (_f,s)=>{delete s.completed[0].fordSummary.groups;},
  (_f,s)=>s.completed[0].fordSummary.groups=[1,2,4],
  (_f,s)=>s.completed[0].fordSummary.groups=[1,3,2],
  (_f,s)=>s.completed[0].fordSummary.groups=['1',2,3],
  (_f,s)=>s.completed[0].fordSummary.groups=[1,2],
  (_f,s)=>s.completed[0].fordSummary.groups={0:1,1:2,2:3,length:3},
  (_f,s)=>s.format=9,
  f=>{f.version=f.data=f.state.format=9;}
 ]) reject(modern,invalid);
 const oldImported=B.exportSave(B.importSave(archived('after')));
 reject(oldImported,(_f,s)=>s.maryna='joined');
 reject(oldImported,(_f,s)=>s.completed[0].fordSummary.groups=[1,2,3]);
 reject(archived('after'),(_f,s)=>s.maryna='joined');
 const realNone=B.exportSave(B.importSave(archived('before')));
 reject(realNone,(_f,s)=>s.maryna='joined');
 reject(realNone,(_f,s)=>s.maryna='released');
});
