'use strict';
const test=require('node:test'),assert=require('node:assert/strict'), B=require('../core.cjs');
const P=require('../proof/b7.cjs'),{run,wait,still}=require('../proof/b6.cjs');
test('grant belongs to a nominated ward, full delivery reserves 1 iron once, no retroactive output',()=>{
 let s=P.preparation(true,'mobile');
 s=wait(s,23);
 s=run(s,{type:'housePolicy',policy:'food'});
 s=run(s,P.pledge('home'));
 s=B.importSave(B.exportSave(s));assert.equal(s.h2.pledge.place,'home');
 // Three first completed withdrawals would have been available by hour 24;
 // the third did not happen and cannot appear retroactively at settlement.
 const back=P.ford(s).state;
 const row=back.completed.at(-1);
 assert.equal(row.wardGiven,true);assert.equal(row.wardPledge,'home');
 assert.equal(back.h2.sites.ford.right,null);assert.equal(back.h2.sites.home.right,row.battleId);
 assert.equal(back.cargo.salvage,0);assert.equal(back.home.stock.food,0);
 assert.throws(()=>run(back,P.pledge('ford')),{code:'WARD_AGREEMENT'});
 const raw=JSON.parse(B.exportSave(back));
 raw.state.h2.sites.ford.right=row.battleId;
 assert.throws(()=>B.importSave(JSON.stringify(raw)),{code:'SAVE_FORMAT'});
});
test('no grant for a safe 1/3; rights persist after removal and reinstall; never mandatory',()=>{
 let s=P.preparation();
 s=run(s,P.pledge('home'));
 const partial=P.ford(s,true).state;
 assert.equal(partial.completed.at(-1).wardGiven,false);assert.equal(partial.h2.sites.home.right,null);
 s=P.at(partial,'home');s=wait(s,16-s.hour);
 assert.equal(s.h2.sites.home.used,2);
 const before=s.gold;
 s=run(s,{type:'deck',op:'remove',kind:'still'},still);
 assert.equal(s.gold,before-8);
 s=wait(s,4);assert.equal(s.home.stock.brine,2);assert.equal(s.h2.sites.home.used,2);
 s=run(s,{type:'sell',itemId:'buckle'},{type:'wardPay'});assert.equal(s.h2.sites.home.right,'paid');
 assert.throws(()=>run(s,{type:'wardPay'}),{code:'WARD_AGREEMENT'});
 assert.equal(P.create(false).h2.active,false);
});
test('local cash or service makes one mixed plan feasible; no production still admissible',()=>{
 const n=P.mixed('stay-none'), m=P.mixed('river-serve'), c=P.mixed('river-cash');
 assert.equal(n.upfront.stock.brine,2);assert.equal(n.armorAllowed,true);
 assert.equal(m.armorAllowed,false);assert(m.join);
 assert.equal(c.armorAllowed,true);assert(!c.join);
 assert(m.end.rations>n.end.rations);assert(m.end.fuel>n.end.fuel);
 assert(m.continuation.canMove);assert(!P.mixed('river-none').continuation.canMove);
});
test('first missed portion stops the ordinary clock, charge in existing debt, reserves do not block local relief',()=>{
 const s=P.shortage();
 assert.equal(s.hour,48);assert.equal(s.debt,14);assert.equal(s.rations,0);
 const x=P.reserveRecovery();
 assert.deepEqual(x.wipe.crew,[]);
 assert.equal(x.aid.rations,12);assert(x.aid.gold>=26);assert.equal(x.rejoined.crew.length,3);
});
test('format v5 starts with H2 off and stays off at identical old locations',()=>{
 const raw=JSON.parse(B.exportSave(P.preparation(false)));
 delete raw.state.quay; delete raw.state.fordFromBattle; delete raw.state.fordGroupsFromBattle; delete raw.state.maryna; delete raw.state.h2;raw.version=raw.state.format=raw.data=5;
 const s=B.importSave(JSON.stringify(raw));
 assert.equal(s.h2.active,false);assert.equal(s.home.place,'home');
});
test('a full downstream warehouse does not consume a trial and no trial regenerates after return',()=>{
 let n=P.at(P.ford(P.preparation(true,'mobile')).state,'home');
 n=run(n,{type:'wardPay'});
 n=wait(n,48-n.hour);assert.equal(n.home.stock.brine,6);
 n=run(n,{type:'moveHome',to:'ford',pause:true});
 n=wait(n,n.home.travel.duration+4);
 assert.equal(n.home.place,'ford');assert.equal(n.h2.sites.ford.used,0);
 n=B.importSave(B.exportSave(n));assert.equal(n.h2.sites.ford.used,0);
});
test('one explicit hour at a pause ticks both routes but does not start an unattended clock',()=>{
 let s=run(P.create(false,'mobile'),{type:'moveHome',to:'ford',pause:true},{type:'travel',to:'north'},{type:'pause',paused:true});
 s=require('../../app/flow.cjs').transition({campaign:s,battle:null},{type:'waitHour'}).campaign;
 assert.equal(s.hour,1);assert.equal(s.travel.elapsed,1);assert.equal(s.home.travel.elapsed,1);assert(s.paused);
 assert.strictEqual(run(s,{type:'tick',hours:1}),s);
});
