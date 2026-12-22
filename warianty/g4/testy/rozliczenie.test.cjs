'use strict';
const {test}=require('node:test'),a=require('node:assert/strict'),path=require('node:path');
const load=f=>require(path.resolve(process.env.G4_SOURCE,f.replace(/^\.\.\//,'')));
const A=load('battle/core.cjs'), B=load('campaign/core.cjs'), F=load('battle/field.cjs');
const {moments}=load('battle/rozliczenie.cjs'), {firstBattle}=load('app/solo.cjs');
const V=load('campaign/view.cjs'),{surface,media}=require('../../../tools/console-view.cjs');
const {createSession}=require('../../../tools/cli.cjs');
function fixture(kind){
 const g=firstBattle(), b=g.battle;
 if(kind==='withdraw')return {g,b:A.dispatch(b,{type:'retreat'}),order:null};
 b.round=8;b.convoy.reserveUnit=null;
 const u=A.unit(b,'ira');
 for(const x of b.units)x.ready=x===u;
 b.convoy.families=[1,2,3].map((no,i)=>({no,at:kind==='completed'?(i===2?'E3':['F2','F4'][i]):'B4',done:kind==='completed'&&i<2}));
 if(kind==='completed'){
  b.progress.done=2;u.at='F3';
  let n=0;for(const x of b.units.filter(x=>x.side==='enemy'))x.at=['I1','I2','I3'][n++];
 }
 if(kind==='noEscort'){
  const e=b.units.find(x=>x.side==='enemy');e.at='C3';e.ready=true;b.side='enemy';u.at='B3';u.hp=1;u.equipment.durability=0;
  for(const x of b.units.filter(x=>x.side==='player'&&x!==u)){x.hp=0;x.ready=false;}
  const order={type:'attack',actor:e.id,target:u.id};
  for(let seed=1;seed<=64;seed++){
   b.seed=seed;const end=A.dispatch(b,order);
   if(end.outcome)return {g,b:end,order};
  }
  throw Error('Brak rzeczywistego powalenia po trafieniu');
 }
 const order={type:'guard',actor:u.id};
 return {g,b:A.dispatch(b,order),order};
}
test('v/w: pierwsza chwila odpowiada czterem osiągalnym końcom; funkcja nie zmienia stanu ani nie odczytuje seed',()=>{
 for(const kind of ['completed','dusk','noEscort','withdraw']){
  const {b}=fixture(kind),before=structuredClone(b);
  a.equal(b.convoy.reason.kind,kind);
  const expected={completed:'cross',dusk:'dusk',noEscort:'down',withdraw:'withdraw'}[kind], m=moments(b);
  a.equal(m[0].kind,expected,kind);a.ok(m.length>=1&&m.length<=3);
  a.deepEqual(b,before);a.deepEqual(m,moments(b));
  const guarded=new Proxy(b,{get(o,k){if(k==='seed')throw Error('Odczyt ziarna');return o[k];}});
  a.deepEqual(m,moments(guarded));
  if(kind==='completed'){
   const last=b.feed.findLast(e=>e.type==='familyCross');
   a.equal(m[0].at,last.to);a.equal(m[0].round,last.round);a.equal(m[0].family,last.no);
   a.equal(m[0].near.distance,F.dist(A.unit(b,'ira').at,last.to));a.equal(m[0].near.action.type,'guard');
  }
  if(kind==='noEscort'){
   const last=b.feed.findLast(e=>e.effect?.down);
   a.equal(m[0].at,last.to);a.equal(m[0].round,last.round);
   a.equal(m[0].who,A.unit(b,last.target).name);
   a.equal(m[0].foe,A.unit(b,last.actor).name);
  }
  if(kind==='dusk'){
   a.equal(m[0].round,8);a.equal(m[0].family,1);const step=b.feed.findLast(e=>e.type==='familyStep'&&e.no===1);
   a.ok(step);a.equal(m[0].at,step.to);a.equal(m[0].at,b.convoy.reason.remaining.find(e=>e.no===1).at);
  }
  if(kind==='withdraw')a.equal(m[0].observed,true);
 }
 const input={...load('battle/example.cjs').fixture(36),offerId:'southern-ford',enemyId:'swarm'};
 const swarm=A.dispatch(A.create(input),{type:'retreat'});
 a.equal(swarm.convoy.moving,undefined);a.deepEqual(moments(swarm),[]);
});
test('x/y/z: raport, zapis i tryb tekstowy zachowują rozliczenie po czterech zakończeniach',()=>{
 for(const kind of ['completed','dusk','noEscort','withdraw']){
   const {g,b}=fixture(kind),end=A.result(b);
   const c=B.dispatch(g.campaign,{type:'settle',result:end});
   const last=c.completed.at(-1);
   a.deepEqual(last.reckoning,moments(b));
   a.deepEqual(B.importSave(B.exportSave(c)).completed.at(-1).reckoning,last.reckoning);
   const el=surface();V.render(el,c,{...media,ui:{},send(){},render(){},retreatLines(){return [];}});
   const paragraphs=[...el.innerHTML.matchAll(/<li data-g4-moment>(.*?)<\/li>/g)].map(m=>m[1]);
   a.equal(paragraphs.length,last.reckoning.length);
   const cli=createSession({campaign:c,battle:null},load,true);
   for(const [i,line] of paragraphs.entries()){
     a.ok(line.includes('Runda '+last.reckoning[i].round));
     a.ok(cli.show().includes(line),line);
   }
   a.ok(el.innerHTML.indexOf('data-g4-end-advice')<el.innerHTML.indexOf('data-g4-reckoning'));
 }
});

// The arranged geometry from (e), after an actual fourth-round arrival.
function marchBattle({round=4,positions=['C3','C3','C3'],safeGroups=0}={}){
 const g=firstBattle();let b=g.battle;
 while(b.round<4){
  const guard=A.legal(b).find(c=>c.type==='guard');
  a.ok(guard);b=A.dispatch(b,guard);
 }
 a.ok(b.feed.some(e=>e.type==='fordReserve'&&e.round===4));
 b.round=round;b.progress.done=safeGroups;
 b.convoy.families=[1,2,3].map((no,i)=>({no,at:i<safeGroups?['F2','F4'][i]:positions[i],done:i<safeGroups}));
 for(const u of b.units.filter(x=>x.side==='enemy')){u.hp=0;u.ready=false;}
 const lena=A.unit(b,'lena'),foe=b.units.find(u=>u.fordReserve);
 lena.at='B4';lena.ready=true;foe.at='C4';foe.hp=1;foe.equipment.durability=0;
 const attack=A.legal(b).find(c=>c.type==='attack'&&c.actor===lena.id&&c.target===foe.id);
 a.ok(attack);
 // (e) also uses the legal full-hit branch without reading a future roll.
 const {b:end}=A.attackBranches(b,attack).find(x=>x.hit==='full');
 a.equal(end.convoy.clear.start,b.round);
 return {g,b:end,lena,foe};
}
function checkMarchReport({g,b,lena,foe},outcome,text){
 a.equal(b.outcome,outcome);
 const snapshot=structuredClone(b),m=moments(b);
 a.deepEqual(m[0],{kind:'lastRaider',round:b.convoy.clear.start,at:foe.at,who:lena.name,foe:foe.name,near:null});
 a.deepEqual(m[1],{kind:'march',round:b.round,at:null,remaining:b.progress.total-b.progress.done,near:null});
 a.equal(m.length,2);a.ok(m.every(row=>row.near?.action?.type!=='none'));a.deepEqual(b,snapshot);
 const c=B.dispatch(g.campaign,{type:'settle',result:A.result(b)});
 const r=B.importSave(B.exportSave(c));
 a.deepEqual(r.completed.at(-1).reckoning,m);
 const el=surface();V.render(el,c,{...media,ui:{},send(){},render(){},retreatLines(){return [];}});
 const lines=[...el.innerHTML.matchAll(/<li data-g4-moment>(.*?)<\/li>/g)].map(x=>x[1]);
 const cli=createSession({campaign:c,battle:null},load,true).show();
 a.equal(lines.length,2);a.ok(lines[0].startsWith('Runda '+m[0].round+', '+m[0].at+': Lena powala'));
 a.equal(lines[1],text);for(const line of lines)a.ok(cli.includes(line),line);
 a.doesNotMatch(el.innerHTML,/nie działa jeszcze/);a.doesNotMatch(cli,/nie działa jeszcze/);
}
test('32/r1: świadek ostatniego ciosu przed samodzielnym marszem; ekran i CLI są zgodne',()=>{
 const sample=marchBattle();
 a.ok(sample.b.round>sample.b.convoy.clear.start);
 checkMarchReport(sample,'win','Potem rodziny poszły same i ostatnia grupa dotarła na brzeg w rundzie '+sample.b.round+'.');
 const b=structuredClone(sample.b);
 b.feed=b.feed.filter(e=>e.type!=='attack');
 a.deepEqual(moments(b),[{kind:'march',round:b.round,at:null,remaining:0,near:null}]);
});
test('32/r1: zmrok po marszu nie wymyśla rozkazu, także przy ostatnim ciosie w R8',()=>{
 const r7=marchBattle({round:7,safeGroups:2});
 a.equal(r7.b.round,8);
 checkMarchReport(r7,'partial','Potem rodziny ruszyły same, ale przed zmrokiem po tej stronie została jedna grupa.');
 const r8=marchBattle({round:8,positions:['E3','C3','C3']});
 a.equal(r8.b.progress.done,1);
 checkMarchReport(r8,'partial','Potem rodziny ruszyły same, ale przed zmrokiem po tej stronie zostały 2 grupy.');
 const lost=marchBattle({round:8});
 a.equal(lost.b.progress.done,0);
 checkMarchReport(lost,'loss','Potem rodziny ruszyły same, ale przed zmrokiem po tej stronie zostały 3 grupy.');
});
