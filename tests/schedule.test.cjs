'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const B=require('../campaign/core.cjs'),F=require('../app/flow.cjs'),{compare}=require('../platform/schedule.cjs');
const start=(homeMode='mobile')=>{
 let c=B.create({settlement:'legacy',seed:246013,name:'Przewoźnicy',stewardship:true,homeMode});
 const apply=cmd=>{c=B.dispatch(c,cmd);};
 apply({type:'hire',id:'ira'});apply({type:'deck',op:'build',kind:'still',x:1,y:0,rot:0});
 apply({type:'housePolicy',policy:'food'});return c;
};
function time(c,hours){
 let g=F.open(c);
 for(let i=0;i<hours;i++){
  if(g.campaign.paused)g=F.transition(g,{type:'pause'});
  g=F.transition(g,{type:'tick',hours:1});
 }
 return g.campaign;
}
function match(branch,c){
 for(const k of ['food','brine','compound'])assert.equal(branch[k],c.home.stock[k]);
 for(const k of ['place','fuel'])assert.equal(branch[k],c.home[k]);
 for(const k of ['hour','rations','arrears'])assert.equal(branch[k],c[k]);
 assert.equal(branch.cash,c.gold);
}
test('Mapa: koszt spotkania to prawdziwy kurs i produkcja utracona na tym samym zegarze',()=>{
 const c=start(),old=B.exportSave(c),o=compare(c,'ford',{location:'ford'});
 assert.equal(o.late,6);assert.equal(o.hours,12);assert.equal(o.base.food,3);
 assert.equal(o.alt.food,0);assert.equal(o.alt.fuel,2);
 assert.equal(old,B.exportSave(c));
 match(o.base,time(c,o.hours));
 match(o.alt,time(B.dispatch(c,{type:'moveHome',to:'ford'}),o.hours));
 assert.equal(old,B.exportSave(c));
});
test('Mapa: bez paliwa lub bez napędu nie ma fikcyjnej prognozy wyjazdu',()=>{
 const fail=compare(start(),'mill',{location:'ford'});
 assert.equal(fail.cost.canMove,false);assert.equal(fail.alt,null);
 const stay=compare(start('fixed'),'mill',{location:'ford'});
 assert.equal(stay.target,null);assert.equal(stay.alt,null);assert.equal(stay.base.food,3);
});
test('Mapa: dojazd w toku, powtórny odczyt, dalsza praca i kredyt żywności',()=>{
 let c=start();
 c=B.dispatch(c,{type:'moveHome',to:'ford',pause:true});
 c=B.dispatch(c,{type:'accept',offerId:'first-ford'});
 c=F.recover(B.exportSave(time(c,5))).campaign;
 const a=compare(c,'south',{location:'south'});assert.equal(a.target,'ford');assert.equal(a.party,1);assert.equal(a.ride,7);
 assert.equal(a.late,6);assert.equal(a.alt,null);assert.equal(a.base.food,3);
 match(a.base,time(c,a.hours));
 c=B.dispatch(time(c,7),{type:'leaveOffer'});
 c=time(c,59);const b=compare(c,null);
 match(b.base,time(c,b.hours));assert(b.base.arrears>c.arrears);
});


for(const mode of ['mobile','fixed'])test('Osada: mapa porównuje prawdziwe odjazdy, obrót ludzi i ciężar szkoły ('+mode+')',()=>{
 let c=B.create({settlement:'crew',name:'Dyżur',stewardship:true,seed:246013,homeMode:mode});
 const apply=cmd=>{c=B.dispatch(c,cmd);};
 for(const id of ['ira','olin'])apply({type:'hire',id});
 apply({type:'swapHome',stay:'lena',join:null});
 const before=B.exportSave(c),o=compare(c,'ford',{location:'ford'});
 assert.equal(o.party,6);assert.equal(o.base.food,6);
 assert.equal(B.exportSave(c),before);
 match(o.base,time(c,o.hours));
 assert.deepEqual(o.base.health,{lena:10});
 if(mode==='mobile'){
  assert.equal(o.ride,12);assert.equal(o.alt.fuel,2);assert.equal(o.alt.food,0);
  match(o.alt,time(B.dispatch(c,{type:'moveHome',to:'ford'}),o.hours));
  apply({type:'deck',op:'build',kind:'yard'});
  const second=compare(c,'ford',{location:'ford'});
  assert.equal(second.alt,null);assert.equal(second.ride,14);assert.equal(second.cost.fuel,11);
 }else{
  assert.equal(o.alt,null);assert.equal(o.ride,null);
  assert.throws(()=>apply({type:'priority',job:'fuel',level:2}));
 }
});

