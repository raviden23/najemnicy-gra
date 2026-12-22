'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const B=require('../core.cjs'),V=require('../view.cjs'),{pilot}=require('../proof/b17.cjs'),{sample}=require('../proof/b21.cjs');
const {surface,media}=require('../../tools/console-view.cjs');
const act=(s,type,p={})=>B.dispatch(s,{type,...p});
const quote=s=>B.preview(s,{type:'repairSquad'});
test('batch equals individual repair, requires quoted price, never draws credit or fixes reserve',()=>{
 let s=sample();s=act(s,'swapHome',{stay:'ira'});
 const q=quote(s),before=B.exportSave(s);
 a.equal(q.repairs.length,3);
 a.throws(()=>act(s,'repairSquad'),{code:'REPAIR_CONFIRM'});
 a.throws(()=>act(s,'repairSquad',{cost:q.cost-1}),{code:'REPAIR_CONFIRM'});
 a.throws(()=>act({...s,gold:q.cost-1},'repairSquad',{cost:q.cost}),{code:'INSUFFICIENT_FUNDS'});
 const walk=act(s,'travel',{to:'mill'});
 a.throws(()=>act(walk,'repairSquad',{cost:q.cost}),{code:'NOT_HERE'});
 a.equal(B.exportSave(s),before);
 const all=act(s,'repairSquad',{cost:q.cost});
 a.deepEqual(all,q.repairs.reduce((n,r)=>act(n,'repair',{id:r.id}),s));
 a.equal(all.roster.ira.equipment.durability,0);
 a.equal(quote(all).reason,'NO_REPAIR_SQUAD');
});
test('report shows only retained loot and keeps the separate right row without changing history',()=>{
 const s=pilot({mode:'mobile',stop:'meeting',stewardship:true,pledge:true});
 const r=s.completed.at(-1),v=surface();
 a.equal(r.wardGiven,true);a.equal(s.cargo.salvage,0);a.ok(r.loot.some(l=>l.itemId==='salvage'));
 s.report=r.battleId;
 const before=JSON.stringify(s);
 V.render(v,s,{...media,ui:{scene:'report'},render(){},renderDeck(){}});
 const loot=v.innerHTML.match(/<div class="cp-loot">.*?<\/div>/)?.[0];
 a.ok(loot);a.ok(!loot.includes(B.market.items.salvage.name));a.ok(loot.includes(B.market.items.buckle.name));
 a.match(v.innerHTML,/data-cp-ward-result/);a.equal(JSON.stringify(s),before);
});

test('CLI reuses the visible batch control and asks for the exact sum, cancel leaves the state untouched',()=>{
 const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),'nj-repair-'));
 try{
   const s=sample(), input=path.join(dir,'sample.json');
   fs.writeFileSync(input,B.exportSave(s));
   const cli=require('../../tools/cli.cjs').create({load:input});
   const click=label=>{
     const row=cli.commands().split('\n').find(l=>label.test(l));a.ok(row,cli.commands());
     cli.step(row.trim().split('.')[0]);
   };
   click(/\. services\b/);click(/\. prepare\b/);
   click(/Napraw cały oddział/);a.match(cli.show(),/20 monet/);
   cli.step('nie');
   const canceled=path.join(dir,'cancel.json');cli.save(canceled);
   a.equal(fs.readFileSync(canceled,'utf8'),B.exportSave(s));
   click(/Napraw cały oddział/);cli.step('tak');
   const saved=path.join(dir,'repaired.json');cli.save(saved);
   a.deepEqual(B.importSave(fs.readFileSync(saved,'utf8')),act(s,'repairSquad',{cost:20}));
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
