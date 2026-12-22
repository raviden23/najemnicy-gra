'use strict';
const assert=require('node:assert/strict');
const {create,dist}=require('../app/przy-mnie.cjs');
const seeds=[36,109,246013,246017,1930174656,2075733936,3085202694,2433035293];
function score(p,c,smart){
 const a=p.units.find(x=>x.id===c.actor),v=p.units.find(x=>x.id===c.target);
 const mine=p.units.filter(x=>x.hp&&x.side==='player'),foes=p.units.filter(x=>x.hp&&x.side==='enemy');
 const near=(at)=>Math.min(...foes.map(x=>dist(x.at,at)));
 const nowThreat=p.threats.filter(x=>x.ready&&x.target===a.id).length;
 const canHit=(x,at)=>{const d=dist(x.at,at);return d>=x.range[0]&&d<=x.range[1];};
 if(c.type==='attack'){
   const t=p.units.find(x=>x.hp&&x.cover===v.id&&dist(x.at,v.at)===1)??v;
   return smart?60+(t.hp<=a.force-(t.guard?2:0)?25:0)+(t.role==='hammer'?8:0)-Number(t.guard)*12+0.5*a.chance:
     100-dist(a.at,v.at);
 }
 if(c.type==='move'){
   const approach=near(a.at)-near(c.to);
   if(!smart)return 20+approach*3-near(c.to);
   const exposed=foes.filter(x=>x.ready&&canHit(x,c.to)).length;
   return (foes.some(x=>canHit({...a,at:c.to},x.at))?51:31)+approach*5
       +(a.hp<=3?(nowThreat-exposed)*23:-exposed*3);
 }
 if(!smart)return -100;
 if(c.type==='cover'){
   const threats=p.threats.filter(x=>x.ready&&x.target===v.id);
   return threats.length&&a.hp>v.hp?(v.hp<=4?117:84)+2*threats.length:6;
 }
 if(c.type==='blind'){
   const targets=p.threats.filter(x=>x.ready&&x.actor===v.id);
   return targets.some(x=>mine.find(y=>y.id===x.target).hp<=3)?111:targets.length>=2?94:9;
 }
 if(c.type==='push'){
   const gap=(v.cover&&dist(p.units.find(x=>x.id===v.cover).at,c.to)!==1);
   return gap?130:6;
 }
 return 10+(a.hp<=3?nowThreat*20:0);
}
function play(seed,smart){
 const g=create({seed});
 for(let i=0;i<130&&!g.fact().finish;i++){
   const choices=g.actions(),p=g.fact();
   let index=0, best=-Infinity;
   choices.forEach((c,j)=>{const n=score(p,c,smart);if(n>best){best=n;index=j;}});
   g.order(choices[index]);
 }
 return g.audit();
}
function run(){
 const outcomes=seeds.map(seed=>{
   const a=play(seed,true),b=play(seed,false), n=Math.min(a.draws.length,b.draws.length);
   assert.deepEqual(a.draws.slice(0,n),b.draws.slice(0,n));
   return {seed,smart:a.finish,near:b.finish,smartCommands:a.tape.length,nearCommands:b.tape.length,smartWounds:a.events.filter(e=>e.side==='enemy'&&e.damage>0).length,
     nearWounds:b.events.filter(e=>e.side==='enemy'&&e.damage>0).length,smartChoices:a.tape.filter(c=>['cover','push','blind'].includes(c.type)).length};
 });
 console.log('PARY PRZY MNIE: waż '+outcomes.filter(x=>x.smart==='win').length+'/'+seeds.length+', najbliższy '+outcomes.filter(x=>x.near==='win').length+'/'+seeds.length);
 console.log(JSON.stringify(outcomes));
}
if(require.main===module)run();
module.exports={play,run};
