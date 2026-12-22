const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve(process.argv[2]||'.'),F=require(root+'/app/flow.cjs'),A=require(root+'/battle/core.cjs'),B=require(root+'/campaign/core.cjs');
const start=fs.readFileSync(path.join(__dirname,'brzeg-start.json'),'utf8');
for(const t of require('./brzeg-tasmy.json')){
 let g=F.recover(start),physical=[],last=null;
 for(const c of t.orders){
  const b=g.battle;if(b?.side==='enemy')assert.deepEqual(A.choose(b),c,t.name);
  g=F.transition(g,c);
  if(b){last=g.battle??A.dispatch(b,c);if(c.type==='deliver'){const e=last.feed.at(-1);physical.push([e.actor,e.parcel,e.round]);}}
 }
 assert(!g.battle);assert.deepEqual(physical,t.physical);
 assert.deepEqual(last.parcels.filter(x=>x.delivered==='player'&&!physical.some(y=>y[1]===x.id&&!y[0].startsWith('foe:'))).map(x=>x.id),t.automatic);
 assert.equal(g.campaign.completed.at(-1).payout,t.payout);assert.equal(require('../../version10.cjs').save10(B.exportSave(g.campaign)),t.save);
 const manifest=g.campaign.completed.at(-1).manifest;
 assert.deepEqual(manifest.filter(u=>u.disposition==='secured').map(x=>x.id),t.automatic);
 for(const [person,id] of t.physical){
   const item=manifest.find(m=>m.id===id);
   if(person.startsWith('foe:'))assert.equal(item.disposition,'lost');
   else assert.equal(item.courier,person);
 }
 console.log(JSON.stringify({name:t.name,physical,automatic:t.automatic,hour:g.campaign.hour,payout:t.payout}));
}
