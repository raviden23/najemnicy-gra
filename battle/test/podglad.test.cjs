'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
const {fixture}=require('../example.cjs'),A=require('../core.cjs'),field=require('../field.cjs');
const rules=require('../data/rules.json');
const impact=require('../impact.cjs'),condition=require('../condition.cjs'),{card}=require('../podglad.cjs');
test('karta odczytuje sprzęt oraz koszt bez modyfikowania stanu',()=>{
 for(const enemyId of ['raiders','swarm']){
  const b=A.create({...fixture(),missionId:'ford',terrainId:'crossing',enemyId,offerId:'first-ford'});
  const before=structuredClone(b);
  for(const u of b.units){
   const w=field.weapon(u),armor=field.armor(u),data=card(b,u), odds=impact.chances(w.hit,w.graze,0);
   a.deepEqual(data,{min:w.min,max:w.range,full:odds.full,graze:odds.graze,damage:w.damage,chip:w.chip,effort:condition.spend(u,'attack',w.effort).effort-u.effort,moveEffort:condition.spend(u,'move',0,field.mass(b,u)).effort-u.effort,softExtra:field.mass(b,u)>=rules.heavy&&field.terrain(b).soft?.length?rules.softExtra:0,armorLeft:u.equipment.durability,armorMax:armor.durability,stride:condition.movement(u,armor.stride),baseStride:armor.stride,lightStride:field.armor({...u,equipment:{...u.equipment,armorId:'coat'}}).stride,mass:field.mass(b,u)});
  }
  a.deepEqual(b,before);
 }
});

test('powody nie odrzucają żadnego dozwolonego rozkazu i nie zmieniają stanu',()=>{
 const {refusal}=require('../podglad.cjs');
 const b=A.create({...fixture(),missionId:'ford',terrainId:'crossing',enemyId:'raiders',offerId:'first-ford'});
 const own=A.actors(b)[0],enemy=b.units.find(x=>x.side==='enemy');
 const why=(s,u,k,q={})=>refusal(s,u,k,q,A.legal(s));
 const before=structuredClone(b);
 for(const cmd of A.legal(b)){
   const {actor,type,...q}=cmd;
   a.equal(why(b,A.unit(b,actor),type,q),'',JSON.stringify(cmd));
 }
 a.match(why(b,own,'attack',{target:enemy.id}),/za daleko/);
 a.match(why(b,own,'move',{to:own.at}),/już stoi/);
 const water=field.terrain(b).blocked[0];
 a.match(why(b,own,'move',{to:water}),/nie można przekroczyć/);
 a.match(why(b,own,'return',{trace:'expired'}),/Nie ma już/);
 a.match(why(b,own,'rescue'),/powalonego/);
 a.match(why(b,own,'pickup'),/nie ma ładunku/);
 a.match(why(b,own,'relieve'),/nie zna/);
 a.match(why(b,own,'pasteMove'),/nie niesie/);
 a.deepEqual(b,before);
 const move=A.legal(b).find(c=>c.type==='move'&&c.actor===own.id);
 a.ok(move);
 const next=A.dispatch(b,move).battle??A.dispatch(b,move);
 a.match(why(next,A.unit(next,own.id),'move',{to:own.at}),/wykonała już ruch/);
 const other=next.units.find(x=>x.side==='player'&&x.id!==own.id);
 a.match(why(next,other,'guard'),/Najpierw dokończ/);
});

// Decisive positions are reached by normal dispatch, then the seeded blow is fired once.
test('pięć przebiegów: przewidywany pozostały stan zgadza się z wykonanym ciosem',()=>{
 const {afterHit}=require('../podglad.cjs'), kinds=new Set();
 let spear=false, protectedTarget=false;
 for(const seed of [36,40,501,521,246013]){
   let b=A.create(fixture(seed)), playerHits=0;
   while(!A.result(b)&&b.step<110&&playerHits<5){
     const rows=A.legal(b);
     const attacks=rows.filter(x=>x.type==='attack');
     const range2=x=>x.actor==='lena'&&field.dist(A.unit(b,x.actor).at,A.unit(b,x.target).at)===2;
     const c=b.side==='enemy'?A.choose(b):attacks.find(range2)||attacks[0]
         ||rows.filter(x=>x.type==='move').map(x=>{
           const actor=A.unit(b,x.actor),foes=field.opposed(b,actor);
           const distance=Math.min(...foes.map(v=>field.dist(x.to,v.at)));
           return {x,score:distance-(x.actor==='lena'&&foes.some(v=>field.dist(x.to,v.at)===2)?3:0)};
         }).sort((x,y)=>x.score-y.score)[0]?.x||rows.find(x=>x.type==='guard')||rows.find(x=>x.type==='retreat');
     if(!c)break;
     if(c.type==='attack'&&b.side==='player'){
       playerHits++;
       const v=A.unit(b,c.target), pred=A.preview(b,c);
       const next=A.dispatch(b,c),event=next.feed.findLast(e=>e.type==='attack'&&e.actor===c.actor);
       a.ok(pred.odds[event.hit]>0);
       a.deepEqual(event.effect,pred.effects[event.hit]);
       const actual=A.unit(next,v.id);
       a.deepEqual(afterHit(pred.effects[event.hit],v),{hp:actual.hp,armor:actual.equipment.durability});
       spear||=range2(c);protectedTarget||=v.equipment.durability>0;
       kinds.add(event.hit);b=next;
     }else b=A.dispatch(b,c);
   }
   a.ok(playerHits, String(seed));
 }
 a.equal(spear,true);
 a.equal(protectedTarget,true);
 a.deepEqual([...kinds].sort(),['full','graze','miss']);
});
