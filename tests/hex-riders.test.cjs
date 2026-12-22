'use strict';
const {test}=require('node:test'),A=require('node:assert/strict');
const {create}=require('../tools/przeprawa.cjs');
test('Jawne północne skrzydło przechodzi tylko E3; jego zajęcie realnie redukuje pierwszą falę',()=>{
 const outcomes=[];
 for(const route of [['2,5'],['2,3','3,2','4,2']]){
  const g=create({seed:36}), members=new Set(g.fact().enemyGroups.find(x=>x.id==='skrzydlo').members);
  const order=g.fact().enemyGroups.find(x=>x.id==='skrzydlo');
  A.match(order.movement,/północną bramkę przy E3/);
  A.ok(!Object.hasOwn(order,'target'));
  const step=(type,to)=>{const c=g.actions().find(c=>c.type===type&&(!to||c.to===to));A.ok(c);g.step(g.idFor(c));return c.cost;};
  const cost=route.reduce((n,to)=>n+step('move',to),0);step('end');
  const e=g.audit().events,k=e.findIndex(x=>x.type==='groupOrder'&&x.group==='skrzydlo');
  A.ok(k>=0);
  const crossings=e.slice(0,k).filter(x=>x.type==='move'&&members.has(x.actor)&&Number(x.from.split(',')[0])>4&&Number(x.to.split(',')[0])<=4);
  A.ok(crossings.every(x=>x.to==='4,2'&&x.groupOrder===order.order));
  for(let i=0;i<100&&!g.fact().finish;i++){const c=g.actions().find(c=>c.type==='attack')??g.actions().find(c=>c.type==='end');g.step(g.idFor(c));}
  A.ok(['win','loss'].includes(g.fact().finish));A.equal(g.commands(true),'');
  outcomes.push({cost,n:crossings.length});
 }
 A.deepEqual(outcomes,[{cost:1,n:1},{cost:3,n:0}]);
});

test('Wybór żywej bitwy: Jeźdźcy, Dwie chorągwie i Kamienny dziedziniec',()=>{
 const {boot}=require('../app/hex-screen.cjs');
 const node=tag=>({tag,children:[],dataset:{},style:{},textContent:'',
  append(i){this.children.push(i);},replaceChildren(){this.children=[];},setAttribute(){},
  querySelector(){return null;},addEventListener(n,f){if(n==='click')this.click=f;}});
 const root=node('main'),old=global.document,all=n=>[n,...n.children.flatMap(all)];
 try{
  global.document={createElement:node};boot({root,seed:36});
  A.equal(all(root).find(n=>n.tag==='h1').textContent,'Jeźdźcy skrzydeł');
  for(const title of ['Dwie chorągwie','Kamienny dziedziniec','Jeźdźcy skrzydeł']){
   const command=all(root).find(n=>n.textContent==='Rozpocznij osobno: '+title);A.ok(command);command.click();
   A.equal(all(root).find(n=>n.tag==='h1').textContent,title);
   A.ok(all(root).some(n=>n.dataset.order));
  }
 }finally{global.document=old;}
});
