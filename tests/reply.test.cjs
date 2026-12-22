'use strict';
// Real sequences, initial saves and incremental state digests from the published 0.4, not guesses about a new rollout.
const {test}=require('node:test'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const F=require('../app/flow.cjs'),A=require('../battle/core.cjs'),Reply=require('../battle/reply.cjs');
const runs=require('./fixtures/reakcje-v04.json');
const locked=x=>{if(x&&typeof x==='object'){Object.values(x).forEach(locked);Object.freeze(x);}return x;};
function outcome(b,round){
 if(b.outcome)return {kind:'end'};
 if(b.round!==round)return {kind:'round'};
 if(b.side!=='enemy')return {kind:'quiet'};
 const first=A.choose(b),kind='enemy';
 if(first.type==='attack')return {kind,first,attack:first};
 let attack=null;
 if(first.type==='move'||first.type==='return'){
   const after=A.dispatch(b,first);
   if(after.side==='enemy'&&!after.outcome){
     const c=A.choose(after);
     if(c.type==='attack')attack=c;
   }
 }
 return {kind,first,attack};
}
const attackOf=b=>b.feed.findLast(e=>e.type==='attack');
function eraseRoll(b){
 const v=structuredClone(b);
 delete v.seed;delete attackOf(v).roll;
 return v;
}
function guards(b,c,ctl){
 const publicBoard=structuredClone(b);
 delete publicBoard.seed;
 Object.values(publicBoard).forEach(locked);
 Object.defineProperty(publicBoard,'seed',{enumerable:true,get(){throw Error('Podgląd czyta przyszły los');}});
 Object.freeze(publicBoard);
 const cases=Reply.attackReply(publicBoard,c),variants=A.attackBranches(publicBoard,c);
 const odds=A.preview(b,c).odds,keys=['full','graze','miss'].filter(id=>odds[id]>0);
 assert.deepEqual(cases.map(r=>r.hit),keys);assert.deepEqual(variants.map(r=>r.hit),keys);
 const message=Reply.attackLine(publicBoard,c);
 assert.doesNotMatch(message.body,/undefined|\{.+\}|NaN/);
 assert(message.body.split('\n').length<=3);
 // For the oracle we move only a private COPY of the test generator. No shortcut in production code.
 const left=new Set(keys);
 for(let i=0;i<=512&&left.size;i++){
    const sample=i?{...b,seed:Math.imul(i,0x9e3779b1)>>>0}:b;
    const after=A.dispatch(sample,c),hit=attackOf(after).hit;
    if(!left.delete(hit))continue;
    const {hit:label,...given}=cases.find(o=>o.hit===hit),branch=variants.find(o=>o.hit===hit).b;
    assert(!Object.hasOwn(branch,'seed'));
    assert.deepEqual(eraseRoll(after),branch);
    assert.deepEqual(given,outcome(after,b.round));
    ctl.branches++;if(!i)ctl.real++;
 }
 assert.equal(left.size,0);
 return message.body;
}
test('Trzy oryginalne rozgrywki 0.4: podgląd odpowiedzi jest warunkowy i nie zna następnego rzutu',()=>{
 const ctl={orders:0,real:0,branches:0};const checks=new Set();
 for(const run of runs){
   let g=F.recover(JSON.stringify(run.save));
   const hash=createHash('sha256');
   for(const cmd of run.orders){
      const b=g.battle;
      if(b?.side==='enemy')assert.deepEqual(A.choose(b),cmd);
      if(b?.side==='player')for(const c of A.legal(b).filter(x=>x.type==='attack')){
        const body=guards(b,c,ctl);
        if(run.name==='501'&&b.offerId==='first-ford'&&b.step===34&&c.actor==='miran'&&c.target==='foe:0'){
          assert.match(body,/koniec starcia/);assert.match(body,/Pudło: Rudy · atak → Miran/);checks.add('ryzyko');
        }
        if(run.name==='D3'&&b.step===1&&c.actor==='lena'&&body.includes('Każdy wynik'))checks.add('remis');
        if(run.name==='A37'&&b.step===14&&c.actor==='lena'&&body.includes('wraca na E5')){
          assert.match(body,/idzie na D2/);checks.add('powrót');
        }
      }
      g=F.transition(g,cmd);
      // A37 and the second job of sequence 501 used labels from 0.4. Check the new names independently,
      // then compare every byte including the old labels on a copy.
      const original=structuredClone(g);
      // Project only the additive v11 record fields before checking the historical digest.
      original.campaign=require('./version10.cjs').state10(original.campaign);
      for(const p of original.battle?.parcels||[])delete p.deliveredBy;
      if(g.battle&&['first-recover','second-ford'].includes(g.battle.offerId)){
        assert.equal(g.battle.offerId,run.name==='A37'?'first-recover':'second-ford');
        for(const u of original.battle.units.filter(x=>x.side==='enemy')){
          const i=+u.id.split(':')[1];
          assert.equal(u.name,require('../battle/data/callsigns.json')[g.battle.offerId][i]);
          u.name=require('../battle/data/opposition.json')[g.battle.enemyId].names[i];
        }
      }
      hash.update(JSON.stringify(original)+'\n');ctl.orders++;
   }
   assert.equal(hash.digest('hex'),run.digest,run.name);
 }
 assert.deepEqual(ctl,{orders:164,real:114,branches:342});
 assert.deepEqual([...checks].sort(),['powrót','remis','ryzyko']);
});
