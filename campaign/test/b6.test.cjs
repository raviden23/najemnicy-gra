'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const B=require('../core.cjs'), A=require('../../battle/core.cjs');
const P=require('../proof/b6.cjs'), G=require('../../battle/proof.cjs');
const {firstCargo,comparison,shellCase,create,run,still,yard}=P;
test('actual first batch travels only after production; reload two routes and reject double collection',()=>{
 const {both,end}=firstCargo();
 assert(both.home.travel&&both.partyTravel&&both.home.work.elapsed===2);
 assert.equal(end.home.fuel,7);assert.equal(end.rations,11);
});
test('valid deck costs actual resources and requires a simultaneous stop',()=>{
 let s=run(create('mobile'),still);
 assert.equal(s.gold,32);assert.deepEqual(B.preview(s,yard),{gold:8,hours:2,upkeep:{gold:0,rations:0},reason:null});
 s=run(s,yard);assert.equal(s.gold,24);assert.equal(s.hour,2);
 s=run(s,{type:'travel',to:'north'});
 assert.equal(B.preview(s,{type:'deck',op:'remove',kind:'still'}).reason,'NOT_HOME');
 assert.throws(()=>run(s,{type:'forgeArmor',id:'lena',armorId:'shell',allowance:0}),{code:'NOT_HOME'});
 assert.throws(()=>run(s,{type:'assignPaste',id:'lena'}),{code:'NOT_HOME'});
 assert.throws(()=>run(s,{type:'houseCollect'}),{code:'NOT_HOME'});
});
test('actual lessons at a fixed, staying and moving home alter next battle orders, not necessarily for the better',()=>{
 const {fixed,parked,mobile,immediate}=comparison();
 assert.deepEqual([fixed.entry.hour,parked.entry.hour,mobile.entry.hour,immediate.entry.hour],[36,36,46,12]);
 assert(fixed.relay&&parked.relay&&mobile.relay&&!immediate.relay);
 assert(immediate.early&&!mobile.early);assert.equal(mobile.entry.home.fuel,1);
});
test('legal crafted protection and prepared trail work through settlement; paid raw material is not duplicated',()=>{
 const {paste,normal}=shellCase();
 assert.deepEqual(paste.result.supply,{pasteUsed:true});
 assert.equal(normal.result.supply,undefined);
 assert.equal(paste.result.units.find(u=>u.id==='olin').hp,7);
 assert.equal(normal.result.units.find(u=>u.id==='olin').hp,4);
});
test('v4 travels with empty schema 1 migrate without rewriting the clock',()=>{
 let s=create('mobile');
 s=run(s,{type:'moveHome',to:'ford'},{type:'travel',to:'north'},{type:'tick',hours:2});
 const v=JSON.parse(B.exportSave(s));Object.assign(v,{version:4,data:4});
 delete v.state.quay; delete v.state.fordFromBattle; delete v.state.fordGroupsFromBattle; delete v.state.maryna; v.state.format=4;v.state.home.deck={schema:1,modules:[]};
 delete v.state.home.work;delete v.state.home.stock.food;
 delete v.state.dispositions.crafted;delete v.state.dispositions.abandonedLessons;
 const loaded=B.importSave(JSON.stringify(v));
 assert.equal(loaded.format,JSON.parse(B.exportSave(s)).version);assert.equal(loaded.home.deck.schema,2);assert.deepEqual(loaded.home.travel,s.home.travel);
 assert.deepEqual(loaded.travel,s.travel);assert.equal(loaded.paused,true);
 v.state.home.stock.brine=1;
 assert.throws(()=>B.importSave(JSON.stringify(v)),{code:'SAVE_FORMAT'});
});
test('wipe with an unused paste ration loses that ration on carrier death and preserves local relief',()=>{
 const r=P.wipeWithStill();
 assert.equal(r.post.roster.length,3);assert.equal(r.post.home.deck.modules[0].kind,'still');
 assert(r.offers.includes('first-ford'));
});
