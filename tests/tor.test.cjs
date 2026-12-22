'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const B=require('../campaign/core.cjs'),A=require('../battle/core.cjs'),F=require('../app/flow.cjs'),f=require('../battle/field.cjs');
const dir=path.join(__dirname,'fixtures','tor');
const samples=require('./fixtures/tor/rozkazy.json');
const pre=key=>fs.readFileSync(path.join(dir,key+'.json'),'utf8');
test('Koleina: ciężar i droga po jednej żyle do ostatniego pola',()=>{
 const tr=A.wheelPath('first-recover'),route=f.data.millTrace.route,terrain=f.data.terrains.mill;
 assert.equal(tr.start,route[0]);assert.equal(tr.end,route.at(-1));
 assert.equal(tr.expires,2);
 assert.equal(tr.start,f.data.missions.recover.gates.player);
 for(let k=0;k<route.length;k++){
   assert(terrain.vein.includes(route[k]));assert(!terrain.blocked.includes(route[k]));
   if(k)assert(f.adjacent(route[k-1],route[k]));
 }
});
test('Koleina: obecność platformy przed bitwą, nie model wąskiego okna na zegarze',()=>{
 let c=B.importSave(pre('Olin-pusto'));
 assert.equal(c.hour,20);
 const base=B.exportSave(c);
 assert.equal(B.preview(c,{type:'accept',offerId:'first-recover'}).intelligence.house,true);
 assert.equal(B.exportSave(c),base);
 const normal=B.dispatch(c,{type:'begin'}), special=B.dispatch(c,{type:'begin',houseTrace:true});
 assert.notEqual(normal.pending.battleId,special.pending.battleId);
 assert.equal(normal.pending.battleSeed,special.pending.battleSeed);
 assert.deepEqual(A.create(normal.pending).units,A.create(special.pending).units);
 assert.throws(()=>A.create({...special.pending,offerId:'salt-return'}),{code:'BATTLE_SUPPLY'});
 c=B.dispatch(B.dispatch(c,{type:'pause',paused:false}),{type:'tick',hours:1});
 assert.equal(c.hour,21);assert.equal(B.dispatch(c,{type:'begin',houseTrace:true}).pending.houseTrace,true);
 const away=B.importSave(pre('przed-mlynem'));
 assert.notEqual(away.home.place,away.place);
 assert.throws(()=>B.dispatch(away,{type:'begin',houseTrace:true}),{code:'NO_HOUSE_PATH'});
 assert.equal(B.dispatch(away,{type:'begin'}).pending.houseTrace,undefined);
 const elsewhere=B.importSave(fs.readFileSync(path.join(__dirname,'fixtures','razem-na-umowie.json'),'utf8'));
 assert.throws(()=>B.dispatch(elsewhere,{type:'begin',houseTrace:true}),{code:'NO_HOUSE_PATH'});
});
for(const sample of samples)test('Młyn '+sample.key+' · '+sample.mode+' · '+(sample.trace?'przejazd':'zwyczajnie')+' · '+(sample.swap||'bez zmiany'),()=>{
 let g=F.recover(pre(sample.key)),who=null,noMore=false,attempt=false;
 let delivered=0,end=null;
 const entry=g.campaign;
 for(const order of sample.orders){
   if(g.battle){
     const b=g.battle;
     if(b.side==='enemy')assert.deepEqual(order,A.choose(b));
     const trail=b.traces.find(t=>t.id==='trace:house');
     if(noMore)assert.equal(trail,undefined);
     if(order.trace==='trace:house'){
       assert(trail);assert(!who);who=order.actor;noMore=true;assert(b.round<=2);
       const parcel=f.carried(b,A.unit(b,order.actor));
       if(parcel?.id==='seal')attempt=true;
     }
     if(order.type==='deliver'&&b.side==='player')delivered++;
     end=b;
   }
   g=F.transition(g,order,true);
   if(order.type==='begin'){
     const sight=B.preview(entry,{type:'accept',offerId:'first-recover'}).intelligence;
     assert.equal(sight.house,true);
     assert.deepEqual(sight.formation,g.battle.units.filter(u=>u.side==='enemy').map(u=>({at:u.at,name:u.name,weaponId:u.equipment.weaponId,armorId:u.equipment.armorId})));
     assert.equal(g.battle.traces.length,Number(sample.trace));
   }
 }
 assert.equal(g.battle,null);
 const c=g.campaign,r=c.completed.at(-1);
 assert.deepEqual([r.progress.done,r.payout,r.hour],sample.score);
 assert.deepEqual(r.units.map(u=>u.hp),sample.hp);
 assert.equal(who,sample.who);
 if(sample.trace)assert.match(g.receipt.text,/ślad|śladu/i);
 if(sample.trace&&sample.key==='Olin-pusto'&&!sample.swap){
   assert(attempt);assert.equal(delivered,2);assert.equal(f.standing(end,'enemy').length,2);
 }
 assert.deepEqual(B.importSave(B.exportSave(c)),c);
});

test('Spotkanie przy młynie od nowej gry i obu potwierdzonych przebiegów',()=>{
 const {route}=require('./diag/przy-mlynie.cjs');
 for(const key of ['D3-dom','Olin-dom','Olin-pusto']){
   const {save}=route(key);
   const migrated=B.importSave(pre(key)),today=B.importSave(save);
   assert.equal(migrated.quay.from,migrated.completed.length+1);assert.equal(today.quay.from,1);
   assert.deepEqual(migrated,{...today,quay:{from:migrated.completed.length+1,boat:null}});
 }
});
