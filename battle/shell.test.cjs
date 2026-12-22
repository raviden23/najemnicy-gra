'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const A=require('./core.cjs'),F=require('./field.cjs'),P=require('./proof.cjs'),{armorAt}=require('./gear.cjs');
const {ocean,loose}=require('./a4.cjs'),{nextBattle}=require('./a3.cjs');
const withShell=(input,id,durability)=>({...input,units:input.units.map(u=>u.id===id?{...u,equipment:{...u.equipment,armorId:'shell',durability}}:u)});
test('Shell lookup preserves max protection while changing the current load and stride',()=>{
 assert.deepEqual(Array.from({length:7},(_,i)=>{const a=armorAt('shell',i);return [a.durability,a.mass,a.stride];}),
  [[6,1,3],[6,1,3],[6,1,3],[6,2,2],[6,2,2],[6,3,2],[6,3,2]]);
 assert.equal(armorAt('plate',0).mass,3);
 assert.equal(armorAt('shell').mass,3);
});
test('Real incoming hit agrees with preview; the now lighter load can use the existing trail',()=>{
 const input=nextBattle(ocean(),'salt-return').pending;
 const b=A.create({...withShell(input,'olin',6),supply:{pasteCarrierId:'lena'}});
 const opening=[...loose.slice(0,2),{type:'pasteMove',actor:'lena',to:'C4'},...loose.slice(3)];
 let s=b,hit;
 for(const order of opening){
   s=A.dispatch(s,order);
   while(!s.outcome&&s.side==='enemy'){
    const c=A.choose(s);
    if(c.type==='attack'&&c.target==='olin'){
      const before=s.seed,p=A.preview(s,c);
      assert.equal(s.seed,before);
      assert.deepEqual(p.effects.full.massShift,{from:4,to:2,stride:3});
      assert(!p.effects.miss.massShift);
      const after=A.dispatch(s,c);hit=after.feed.at(-1);
      assert.deepEqual(hit.effect,p.effects[hit.hit]);
      s=after;
    }else s=A.dispatch(s,c);
   }
 }
 assert.equal(hit?.hit,'full');
 assert.equal(F.mass(s,A.unit(s,'olin')),2);
 const ret=A.legal(s).find(x=>x.type==='return'&&x.actor==='olin'&&x.trace==='trace:5');
 assert(ret);assert.equal(A.preview(s,ret).capacity,3);
 const result=A.result(P.play(s,[ret,P.give,P.retreat]));
 assert.equal(result.units.find(u=>u.id==='olin').armorLeft,1);
 assert.deepEqual(result.supply,{pasteUsed:true});
});
