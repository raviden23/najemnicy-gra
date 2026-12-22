'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {loadG4}=require('../tools/przeprawa-runtime.cjs');
const p=require('../tools/pomiar-g4-pary.cjs'),a=require('../tools/pomiar-g4-pary-adapter.cjs');
const {projection,decision,position}=require('../tools/pomiar-g4-pary-polityki.cjs');
const bad={down:['r/ira'],blows:['r/ira']}, good={down:[],blows:['r/ira']};
const option=(id,x)=>({id,key:id,risk:bad,rescue:[],family:[],earns:[],keepRescue:true,keepFamily:true,spent:1,...x});
test('W i R+ odróżniają ratunek teraz od odruchu bezpieczeństwa',()=>{
  const v={p4:'p',risk:bad,uniqueRescue:['miran'],uniqueFamily:[],actions:[
    option('p',{}),option('u',{risk:null}),option('a',{risk:good,keepRescue:false}),
    option('b',{rescue:['miran'],immediate:true})]};
  assert.equal(decision(v,'W'),'b');
  assert.equal(decision(v,'R+'),'a');
  v.actions=v.actions.filter(x=>x.id!=='b');
  assert.equal(decision(v,'W'),'p');
});
test('W nie liczy zmiany celu równie groźnego jako ochrony i nie traktuje ? jako zero',()=>{
  const v={p4:'p',risk:bad,uniqueRescue:[],uniqueFamily:[],actions:[
    option('p',{}),option('u',{risk:null}),option('a',{risk:{down:['r/lena'],blows:['r/lena']}})]};
  for(const name of ['W','R+'])assert.equal(decision(v,name),'p');
});
test('Jawna projekcja nie czyta ziarna/AI/dispatch, a niezmienione wejście daje ten sam wynik',()=>{
  const load=loadG4(),e=a.engine(load),s=p.inputs('testowe')[0],g=a.setup(load,e,s.seed,s.order);
  const before=structuredClone(g.battle);
  const q={...g.battle,get seed(){throw Error('seed');}};
  const trap={...e,A:{...e.A,choose(){throw Error('choose');},dispatch(){throw Error('dispatch');}}};
  const read=(e,b)=>{const {view,legal}=a.playerInterface(e,b,s.order);return projection(e,b,view,legal);};
  assert.deepEqual(read(trap,q),read(e,{...g.battle,seed:42}));
  assert.deepEqual(g.battle,before);
});
test('C2 kończy aktywację, B2 zachowuje osłonę i odbiera cios w tym samym R2/k10',()=>{
  const load=loadG4(),e=a.engine(load),{A}=e;
  let b=load('../app/solo.cjs').firstBattle().battle;
  for(const [type,actor,at]of [['move','lena','D5'],['attack','lena','F5'],['move','miran','C4'],['attack','miran','D4'],['move','ira','C3'],['guard','ira']]){
    const c=A.legal(b).find(c=>c.type===type&&c.actor===actor&&(!at||c.to===at||c.target&&A.unit(b,c.target)?.at===at));
    assert(c);b=A.dispatch(b,c);while(b.side==='enemy')b=A.dispatch(b,A.choose(b));
  }
  assert.deepEqual([b.round,b.step],[2,10]);
  for(const [at,type,spent]of [['C2','disengage',1],['B2','move',0]]){
    const c=A.legal(b).find(c=>c.type===type&&c.actor==='ira'&&c.to===at);
    assert.equal(position(e,b,c).spent,spent);
    const mid=position(e,b,c).g;
    assert.equal(A.legal(mid).some(x=>x.actor==='ira'&&x.type==='guard'),!spent);
    assert.equal(A.legal(mid).some(x=>x.actor==='ira'&&x.type==='attack'),false);
  }
});
test('C: bez rzeczywistego ratunku puste zachowanie nie porzuca jedynego terminalnego kroku',()=>{
  const low={down:[],blows:[]},high={down:['foe/lena'],blows:['foe/lena']};
  const opt=(id,x)=>({id,key:id,risk:low,rescue:[],family:[],earns:[],keepRescue:true,keepFamily:false,spent:1,immediate:true,conditional:false,...x});
  const v={api:'g4r-public/2-W-Rplus',p4:'p4',risk:low,uniqueRescue:[],uniqueFamily:['3/F3'],actions:[
    opt('p4',{}),opt('last',{risk:high,family:['3/F3'],earns:['3/F3'],keepFamily:true})]};
  assert.equal(decision(v,'R+'),'p4');
  assert.equal(decision(v,'W'),'last');
  v.actions[0].actualRescue=true;
  assert.equal(decision(v,'W'),'p4');
});
test('C native: R6/k35 naturalny zastępca; po odjęciu kolejki Iry jedyny Miran ruch i potem ratunek',()=>{
 const l=loadG4(),e=a.engine(l),{A}=e,order=['lena','miran','ira'];let b=l('../app/solo.cjs').firstBattle().battle;
 for(const r of [{"step":1,"side":"player","type":"move","actor":"Lena","to":"D5"},{"step":2,"side":"player","type":"attack","actor":"Lena","target":"Płotka"},{"step":3,"side":"enemy","type":"move","actor":"Rudy","to":"D4"},{"step":4,"side":"enemy","type":"attack","actor":"Rudy","target":"Lena"},{"step":5,"side":"player","type":"move","actor":"Miran","to":"B4"},{"step":6,"side":"player","type":"guard","actor":"Miran"},{"step":7,"side":"enemy","type":"move","actor":"Płotka","to":"D3"},{"step":8,"side":"enemy","type":"guard","actor":"Płotka"},{"step":9,"side":"player","type":"move","actor":"Ira","to":"C3"},{"step":10,"side":"player","type":"attack","actor":"Ira","target":"Płotka"},{"step":11,"side":"player","type":"attack","actor":"Lena","target":"Rudy"},{"step":12,"side":"enemy","type":"attack","actor":"Rudy","target":"Lena"},{"step":13,"side":"player","type":"guard","actor":"Miran"},{"step":14,"side":"enemy","type":"attack","actor":"Płotka","target":"Ira"},{"step":15,"side":"player","type":"attack","actor":"Ira","target":"Płotka"},{"step":16,"side":"player","type":"attack","actor":"Lena","target":"Rudy"},{"step":17,"side":"enemy","type":"attack","actor":"Rudy","target":"Lena"},{"step":18,"side":"player","type":"guard","actor":"Miran"},{"step":19,"side":"enemy","type":"attack","actor":"Płotka","target":"Ira"},{"step":20,"side":"player","type":"attack","actor":"Ira","target":"Płotka"},{"step":21,"side":"player","type":"attack","actor":"Lena","target":"Rudy"},{"step":22,"side":"enemy","type":"attack","actor":"Rudy","target":"Lena"},{"step":23,"side":"player","type":"guard","actor":"Miran"},{"step":24,"side":"enemy","type":"move","actor":"Łata","to":"F4"},{"step":25,"side":"enemy","type":"guard","actor":"Łata"},{"step":26,"side":"player","type":"attack","actor":"Ira","target":"Płotka"},{"step":27,"side":"enemy","type":"attack","actor":"Płotka","target":"Ira"},{"step":28,"side":"player","type":"attack","actor":"Lena","target":"Rudy"},{"step":29,"side":"enemy","type":"move","actor":"Łata","to":"D4"},{"step":30,"side":"enemy","type":"attack","actor":"Łata","target":"Lena"},{"step":31,"side":"player","type":"guard","actor":"Miran"},{"step":32,"side":"enemy","type":"attack","actor":"Płotka","target":"Ira"},{"step":33,"side":"player","type":"attack","actor":"Ira","target":"Płotka"},{"step":34,"side":"player","type":"attack","actor":"Lena","target":"Łata"},{"step":35,"side":"enemy","type":"attack","actor":"Łata","target":"Lena"}]){
  assert.equal(b.side,r.side);
  const c=A.legal(b).find(c=>c.type===r.type&&A.unit(b,c.actor)?.name===r.actor&&(!r.target||A.unit(b,c.target)?.name===r.target)&&(!r.to||c.to===r.to));
  assert(c,'Brak legalnego kroku '+r.step);if(r.side==='enemy')assert.deepEqual(A.choose(b),c);b=A.dispatch(b,c);
 }
 assert.deepEqual([b.round,b.step,b.side],[6,35,'player']);
 const read=b=>{const {view,legal}=a.playerInterface(e,b,order);return {view,legal,f:projection(e,b,view,legal)};};
 const n=read(b);
 for(const actor of ['ira','miran'])assert(n.f.actions.some(x=>x.actor===actor&&x.rescue.includes('lena')));
 assert(!n.f.uniqueRescue.includes('lena'));
 const fixed={...b,units:b.units.map(u=>u.id==='ira'?{...u,ready:false}:u)}, first=read(fixed);
 assert(first.f.actions.some(x=>x.actor==='miran'&&!x.immediate&&x.rescue.includes('lena')));
 assert(first.f.uniqueRescue.includes('lena'),'Nie oznaczono jedynego rzeczywistego ruchu z ratunkiem');
 first.f.p4=first.view.options.find(o=>o.actor==='miran'&&o.type==='guard').id;
 const select=x=>x.legal[x.view.options.findIndex(o=>o.id===decision(x.f,'W'))];
 const cmd=select(first);assert.equal(cmd.type,'move');assert.equal(cmd.actor,'miran');assert(['C4','C5'].includes(cmd.to));
 const next=A.dispatch(fixed,cmd);assert.deepEqual([next.round,next.step,next.side,next.active],[6,36,'player','miran']);
 const rescue=select(read(next));assert.deepEqual(rescue,{type:'rescue',actor:'miran',target:'lena'});
 assert(A.unit(A.dispatch(next,rescue),'lena').saved);
});
