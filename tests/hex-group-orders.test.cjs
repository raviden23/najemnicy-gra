'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {create}=require('../tools/przeprawa.cjs');
test('Dwie chorągwie: jeden rozkaz oddziału zmienia kroki wszystkich jego członków',()=>{
 const g=create({scenario:'heksy-102',seed:36});
 const holds='Trzymaj linię',press='Napór tarcz';
 const phase={};let held=false,pressAgain=false;
 for(let i=0;i<25&&!g.fact().finish;i++){
  const fact=g.fact(), group=fact.enemyGroups.find(x=>x.id==='brod');
  const legal=g.actions().find(x=>x.type==='end');assert.ok(legal);
  if(group.order===holds){assert.match(g.show(),/Trzymaj linię · Nie ruszają się z miejsca/);held=true;}
  if(held&&group.order===press){assert.match(g.show(),/Napór tarcz · Skracają dystans/);pressAgain=true;}
  const start=g.audit().events.length;
  g.step(String(g.idFor(legal)));
  for(const e of g.audit().events.slice(start)){
   if(e.type==='groupOrder'&&e.group==='brod'){
    assert.notEqual(e.previous,e.order);assert.match(g.explain(e),/bo wszyscy pozostali w oddziale/);
    if(!phase.hold&&e.previous===press&&e.order===holds)phase.hold={turn:new Set(),moved:new Set()};
    if(phase.press&&e.previous===press&&e.order===holds)phase.finished=true;
    if(phase.hold&&!phase.press&&e.previous===holds&&e.order===press)phase.press={turn:new Set(),moved:new Set()};
   }
   if(!group.members.includes(e.actor)||phase.finished)continue;
   const current=phase.press||phase.hold;if(!current)continue;
   if(e.type==='turn')current.turn.add(e.actor);
   if(e.type==='move'){assert.equal(e.groupOrder,current===phase.press?press:holds);current.moved.add(e.actor);}
  }
 }
 assert.equal(held,true);assert.equal(pressAgain,true);assert.equal(g.fact().finish,'loss');
 assert.equal(phase.hold.turn.size,4);assert.equal(phase.hold.moved.size,0);assert.equal(phase.press.moved.size,4);
});

test('Nieprzechodnia ściana: Napór tarcz nie udaje dojścia w żadnej orientacji',()=>{
 for(const rotated of [false,true]){
  const turn=(q,r)=>rotated?[7-q,5-r]:[q,r];
  const unit=(id,side,q,r,initiative)=>[id,side,...turn(q,r),'sword',20,0,initiative];
  const scenario={name:'Kontrpróba ściany',width:8,height:6,formations:true,morale:true,
   obstacles:Array.from({length:6},(_,r)=>turn(4,r).join(',')),
   units:[unit('Obserwator','player',1,2,100),unit('Żan','enemy',6,2,30),unit('Lew','enemy',6,3,30)],
   enemyGroups:[{id:'t',name:'Tarcze',style:'shield',members:['Żan','Lew']}]};
  const g=create({scenario,seed:36});
  assert.match(g.show(),/Tarcze — Napór tarcz · Skracają dystans/);
  const before=g.fact(),audit=g.audit(), cmds=g.commands(false);
  assert.match(cmds,/Zakończ kolej/);
  assert.deepEqual(g.fact(),before);assert.deepEqual(g.audit(),audit);
  assert.ok(!('target' in before.enemyGroups[0]));
  const id=g.idFor(g.actions().find(c=>c.type==='end'));
  g.step(String(id));
  const e=g.audit().events.slice(audit.events.length);
  assert.equal(e.filter(x=>x.type==='move').length,0);
  assert.equal(e.filter(x=>x.type==='groupOrder').length,1);
  assert.match(g.show(),/Tarcze — Trzymaj linię/);
 }
});
test('Nieaktualny rozkaz nie zmienia pozycji, zwrotu, dziennika ani kolejki',()=>{
 const scenario={name:'Próba ważności rozkazu',width:8,height:6,formations:true,morale:true,
  units:[['Nasza','player',3,2,'sword',20,0,100],['Wróg','enemy',7,4,'sword',20,0,10]]};
 const g=create({scenario,seed:36});
 const before=g.fact();
 const right=g.actions().find(c=>c.type==='move'&&c.to==='4,2');
 const stale=g.actions().find(c=>c.type==='move'&&c.to==='2,2');
 assert.ok(right&&stale,'oba wybory muszą być legalne przed krokiem');
 g.order(right);
 const actual=g.fact(), mover=actual.units.find(u=>u.id==='Nasza'), audit=g.audit(),list=g.commands(false);
 assert.equal(mover.at,'4,2');
 assert.equal(audit.events.filter(e=>e.type==='move'&&e.actor==='Nasza'&&e.to==='4,2').length,1);
 if(Object.hasOwn(mover,'facing'))assert.equal(mover.facing,0,'jawny zwrot po rzeczywistym własnym kroku +q');
 assert.ok(!g.actions().some(c=>c.type==='move'&&c.to===stale.to),'stary drugi kierunek po kroku nie jest już legalny');
 assert.throws(()=>g.order(stale),/To nie jest dostępny rozkaz/);
 assert.deepEqual(g.fact(),actual);assert.deepEqual(g.audit(),audit);assert.equal(g.commands(false),list);
});

test('Zwykła lista pokazuje wpływ murku, toru i wysokości z rzeczywistego preview',()=>{
 const units=[['Łuk','player',1,2,'bow',20,0,100],['Osłona','player',3,2,'dagger',20,0,10],['Cel','enemy',5,2,'sword',20,0,10]];
 const createAt=(actors,extra={})=>create({seed:36,scenario:{width:9,height:6,formations:true,units:actors,...extra}});
 const w=createAt(units,{lowWalls:['2,2']}), line=g=>g.commands().split('\n').find(s=>s.includes('Uderz: Cel'));
 assert.match(line(w),/Niski murek/); assert.match(line(w),/Wśród pudeł w cel.*Osłona/);
 const far=[units[0],['Cel','enemy',6,2,'sword',20,0,10]];
 assert.equal(line(createAt(far)),undefined);
 assert.match(line(createAt(far,{elevation:{'1,2':1}})),/Większy zasięg z góry: \+1 pole/);
});

test('Jawny zwrot nie zmienia tożsamości wybranej postaci',()=>{
 const {boot}=require('../app/hex-screen.cjs');
 const prior=global.document;
 class E{
  constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.style={};this.attrs={};}
  append(c){this.children.push(c);}
  replaceChildren(){this.children=[];}
  setAttribute(k,v){this.attrs[k]=v;}
  addEventListener(k,f){if(k==='click')this.click=f;}
  querySelector(){return null;}
 }
 const root=new E('main'),all=n=>[n,...n.children.flatMap(all)];
 global.document={createElement:tag=>new E(tag)};
 try{
  const game=boot({root,seed:36,scenario:require('../app/hex-scene.cjs')});
  const ruda=all(root).find(n=>n.tag==='button'&&n.children.some(c=>c.tag==='strong'&&c.textContent==='Ruda'));
  assert.ok(ruda);assert.match(ruda.attrs['aria-label'],/zwrot [→↗↖←↙↘]/);
  assert.ok(ruda.children.some(c=>c.tag==='span'&&/[→↗↖←↙↘]/.test(c.textContent??'')));
  const before=game.fact();ruda.click();assert.deepEqual(game.fact(),before);
 }finally{global.document=prior;}
});

test('Pozycja zmienia zasięg pewnego czaru, lecz zwykła lista nie obiecuje innej celności',()=>{
 const units=[['Mag','player',1,2,'dagger',20,0,100],['Cel','enemy',5,2,'sword',20,3,10]];
 const scenarios=[{}, {'1,2':1}, {'5,2':1}];
 for(const [i,elevation] of scenarios.entries()){
  const g=create({seed:36,scenario:{width:9,height:6,formations:true,magic:true,mages:{Mag:{manaMax:5}},units,elevation}});
  const cmd=g.actions().find(x=>x.type==='prepare'&&x.spell==='bolt'&&x.target==='Cel');
  assert.ok(cmd);
  const line=g.commands().split('\n').find(row=>row.startsWith(g.idFor(cmd)+'. '));
  assert.ok(line);
  assert.equal(/łatwiej trafić|trudniej trafić/.test(line),false);
  assert.equal(/Większy zasięg z góry: \+1 pole/.test(line),i===1);
  assert.equal(g.preview(cmd).spell.range,i===1?5:4);
  assert.equal(g.preview(cmd).action.odds,undefined);
 }
});
