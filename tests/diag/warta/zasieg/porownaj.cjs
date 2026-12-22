'use strict';
const assert=require('node:assert/strict'),path=require('node:path');
const {after,movers,clean}=require('./zasieg.cjs');
function run(root=path.resolve(process.argv[2]||'.')){
 const A=require(root+'/battle/core.cjs'),H=require(root+'/battle/field.cjs'),F=require(root+'/app/flow.cjs'),B=require(root+'/campaign/core.cjs'),R=require(root+'/battle/reply.cjs');
 const specs=[...require('./tasmy.json')],d4=require(root+'/tests/diag/ostatni-krok.cjs').run();
 specs.push(['D4',d4.save,d4.orders]);
 const histories={}, stats={},best={},discrepancies=[];
 for(const [id,save,tape] of specs){
  let g=F.recover(save),pre,begin,orders=[], history=[],n={moves:0,round:0,ret:0,foeRet:0,quiet:0};
  histories[id]=history;stats[id]=n;
  for(const c of tape){
   const b=g.battle;
   if(c.type==='begin'){pre=B.exportSave(g.campaign);begin=c;orders=[];}
   if(b){
    assert(A.legal(b).some(x=>JSON.stringify(x)===JSON.stringify(c)));
    if(b.side==='enemy')assert.deepEqual(A.choose(b),c);
    if(b.side==='player'&&b.parcels.length){
     const x=clean(b),snapshot=JSON.stringify(x);
     Object.defineProperty(x,'seed',{get(){throw Error('READ_SEED');},enumerable:true});
     for(const cmd of A.legal(b).filter(x=>movers.has(x.type))){
      const or=after(A,H,x,cmd),got=R.exposure(x,cmd);
      const ref=new Map();
      for(const row of or.now){if(!ref.has(row.actor))ref.set(row.actor,new Set());ref.get(row.actor).add(row.kind==='return'?'trace':row.kind==='pasteMove'?'move':row.kind);}
      assert(got);
      n.moves++;if(or.terminal==='runda')n.round++;if(or.terminal==='cisza')n.quiet++;
      if(cmd.type==='return')n.ret++;
      if(or.now.some(t=>t.kind==='return'))n.foeRet++;
      assert.equal(new Set(got.sources.map(s=>s.id)).size,got.sources.length);
      assert.deepEqual([...got.sources.map(s=>s.id)].sort(),[...ref.keys()].sort(),JSON.stringify({id,k:b.step,cmd,or,got}));
      for(const s of got.sources){
       assert(ref.get(s.id).has(s.how));assert.equal(s.name,A.unit(or.frame,s.id).name);assert.equal(s.at,A.unit(or.frame,s.id).at);
      }
      if(or.terminal==='runda')assert.equal(got.body,'następna runda');
      if(or.terminal!=='odpowiedź')assert(!got.reach);
      if(id==='D8'&&b.step===9&&cmd.actor==='ira'&&cmd.to==='D4')assert(or.now.some(t=>t.kind==='return'&&t.actor==='foe:1'&&t.to==='C4'));
      const row={id,step:b.step,r:b.round,cmd,got,or:or.terminal,pre,begin,orders:[...orders]};
      const cost=s=>s.got.body.length+s.got.reach.length;
      const put=(key)=>{if(!best[key]||cost(row)>cost(best[key]))best[key]=row;};
      put('long');put(id);
      if(cmd.type==='return')put('return');
      if(or.terminal==='runda')put('round');
      if(or.now.some(t=>t.kind==='return'))put('foeReturn');
      if(id!=='D8'&&b.units.filter(u=>u.ready&&u.side==='enemy').length===1)put('only');
     }
     assert.equal(JSON.stringify(clean(x)),snapshot);
     history.push({step:b.step,c,b,pre,begin,orders:[...orders]});
    }
    orders.push(c);
   }
   g=F.transition(g,c);
  }
  assert(!g.battle);
 }
 return {histories,stats,best};
}
if(require.main===module){
 const {stats,best}=run();
 console.log(JSON.stringify({stats,best},null,2));
}
module.exports={run};
