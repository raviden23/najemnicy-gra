'use strict';
const assert=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),path=require('node:path');
const B=require('../campaign/core.cjs'),Road=require('../platform/crossroads.cjs');
const Meal=require('../platform/meal.cjs'),Watch=require('../platform/watch.cjs'),Cli=require('../tools/cli.cjs');
const file=n=>path.resolve(__dirname,'fixtures/rozstaje/'+n+'.json');
const state=n=>B.importSave(fs.readFileSync(file(n),'utf8'));
const act=(s,type,p={})=>B.dispatch(s,{type,...p});
const read=(s,id='sealed-recovery')=>B.preview(s).offers.find(o=>o.id===id);
const time=(s,h)=>{for(;s.hour<h;){if(s.paused)s=act(s,'pause',{paused:false});const n=act(s,'tick',{hours:1});assert.equal(n.hour,s.hour+1);s=n;}return s;};
const early='wczesny-przystanek-h51',late='pozny-przystanek-h51';
function variant(s,q,take){
 const offer=read(s,s.hour===38?'late-toll':'sealed-recovery');
 let x=s;
 if(!q.here)x=act(x,'travel',{to:q.via});
 x=time(x,q.first.at);
 assert.ok(!x.travel&&!x.undertaking);
 if(!q.here)assert.equal(x.paused,true);
 if(q.wait){
  assert.throws(()=>act(x,'houseCollect'),{code:'NOT_HOME'});
  x=time(x,q.meetAt);
 }
 assert.equal(x.home.place,x.place);
 assert.equal(x.rations,q.onHand);
 assert.equal(x.home.stock.food,q.stock);
 if(take){x=act(x,'houseCollect');assert.equal(x.home.stock.food,0);}
 const y=act(x,'accept',{offerId:offer.id});
 const z=time(y,(take?q.collected:q.next).at);
 assert.ok(!z.travel&&z.undertaking);
 assert.equal(z.rations,(take?q.collected:q.next).food);
 assert.equal(z.undertaking.early,!!q.earned);
 return z;
}
test('Szarobrody Bród: przejście nie jest postojem; odbiór jest oddzielnym, fizycznym rozkazem',()=>{
 const c=state(early),original=B.exportSave(c),of=read(c);
 const q=Road.encounter(c,of);
 assert.deepEqual([q.first.at,q.meetAt,q.next.at,q.direct.food,q.next.food,q.collected.food,q.earned],[58,58,62,1,1,13,6]);
 assert.equal(q.viaDirect,true);assert.equal(q.extra,0);assert.equal(q.stock,12);
 const gone=act(c,'accept',{offerId:of.id}),mid=time(gone,58);
 assert.ok(mid.travel&&mid.undertaking&&!mid.paused);assert.equal(mid.travel.elapsed,7);
 assert.equal(Road.compare(mid,of),null);
 assert.throws(()=>act(mid,'houseCollect'),{code:'NOT_HOME'});
 const final=time(mid,62);assert.equal(final.home.stock.food,12);assert.equal(final.rations,1);
 assert.equal(variant(c,q,false).home.stock.food,12);// A second pair of hands has produced two NEW batches by hour 62; neither
 // has been consumed in the field after leaving at 58.
 assert.equal(variant(c,q,true).home.stock.food,6);
 assert.equal(B.exportSave(c),original);
});
test('kurs dopiero o 51: nie ogłaszaj zapasu ani wspólnego postoju godzinę za wcześnie',()=>{
 const c=state(late),o=read(c),u=Road.encounter(c,o);
 assert.ok(u.proposed);assert.equal(u.stock,0);
 const m=act(c,'moveHome',{to:'ford',pause:true}),q=Road.compare(m,o);
 assert.deepEqual([q.first.at,q.houseAt,q.wait,q.meetAt,q.next.at,q.next.food,q.earned],[58,59,1,59,63,1,6]);
 assert.equal(variant(m,q,false).hour,63);
 const h58=time(act(m,'travel',{to:'ford'}),58);
 const restored=B.importSave(B.exportSave(h58)),r=Road.encounter(restored,read(restored));
 assert.ok(r.here&&r.wait===1&&restored.home.travel);
 assert.equal(variant(restored,r,false).hour,63);
});
test('przed pierwszą pracą: godzina powrotu domu nie jest godziną oddziału',()=>{
 const c=state('h38'),j=read(c,'late-toll'),u=Road.encounter(c,j);
 assert.deepEqual([u.reason,u.missing,u.first.at],['fuel',5,42]);
 assert.equal(Road.compare(c,j,'ford'),null);
 const filled=act(c,'houseRefuel');
 assert.equal(B.exportSave(filled),B.exportSave(state('h38-po-paliwie')));
 const q=Road.encounter(filled,j);
 assert.deepEqual([q.first.at,q.houseAt,q.wait,q.stock,q.next.at,q.direct.at],[42,46,4,0,53,49]);
 assert.equal(variant(act(filled,'moveHome',{to:'ford',pause:true}),q,false).hour,53);
 assert.equal(Road.compare(c,undefined),null);
});
test('inny węzeł, brak racji i prawdziwy objazd nie przyznają korzyści z Brodu',()=>{
 const c=state('inny-cel-przystanek-h51'),x=Road.encounter(c,read(c));
 assert.equal(x.via,'north');assert.ok(x.here);assert.equal(x.wait,9);assert.equal(x.earned,0);
 const s=state('brak-posilku-przystanek-h51'),o=read(s),u=Road.compare(s,o);
 assert.equal(u.direct.food,-4);assert.equal(u.reason,'short');assert.ok(!u.collected);
 const y=time(act(s,'travel',{to:'ford'}),58);assert.equal(y.rations,1);
 assert.throws(()=>act(y,'accept',{offerId:o.id}),{code:'INSUFFICIENT_RATIONS'});
 const e=state(early),q=Road.encounter(e,read(e,'southern-ford'));
 assert.deepEqual([q.viaDirect,q.extra,q.next.at],[false,2,64]);
});
test('podgląd w CLI i po przeniesieniu pierwszego odcinka nadal wymaga jawnego odbioru',()=>{
 const cli=Cli.create({load:file(early)});
 cli.step('select-offer sealed-recovery');assert.match(cli.show(),/Szarobrody Bród o 58/);
 assert.doesNotMatch(cli.commands(),/Wróć do Suchej Łachy/);
 cli.step('travel ford');cli.step('dojazd');assert.match(cli.commands(),/house-collect/);
 cli.step('house-collect');assert.doesNotMatch(cli.commands(),/house-collect/);
 const p=Cli.create({load:file('h38')});p.step('select-offer late-toll');p.step('plan-home ford');
 assert.match(p.commands(),/house-refuel/);
 p.step('house-refuel');assert.match(p.show(),/o 53 zamiast 49/);
 p.step('move-house-paused ford');p.step('contracts-tab');assert.match(p.commands(),/travel ford/);
});
test('podjęcie opieki może przenieść gotową partię za posiłek mimo dwóch pracownic',()=>{
 const c=state('dwie-domyslnie-postoj-przed'),f=Meal.forecast(c),before=B.exportSave(c);
 assert.deepEqual([f.ready,f.short,f.meal,f.at],[59,3,5,60]);
 const shift=Watch.describe(c,B.preview(c,{type:'jobs'}),'stay:ira');
 assert.match(shift.text,/Partia o 60/);
 const a=act(c,'swapHome',{stay:'ira',join:null});
 const g=Meal.forecast(a);assert.ok(g.late);assert.equal(g.ready,null);assert.equal(g.missing,3);
 const b=time(a,60);assert.equal(b.home.stock.food,3);assert.equal(b.arrears-a.arrears,3);
 const z=act(time(c,59),'houseCollect');assert.equal(z.rations,5);
 const p=time(act(z,'swapHome',{stay:'ira',join:null}),60);
 assert.equal(p.arrears,c.arrears);assert.equal(p.rations,0);
 const m=state('jedna-domyslnie-postoj-przed'),j=Meal.forecast(m);
 assert.deepEqual([j.late,j.missing],[true,2]);assert.equal(time(m,60).arrears-m.arrears,2);
 assert.equal(B.exportSave(c),before);
});
test('źródło posiłku: osoba w Izbie Wdów i Maryna liczą się, żołd nie dotyczy Maryny',()=>{
 const c=state('stan-remis-staly-przydzial-h46'),q=Meal.forecast(c);
 assert.deepEqual([q.stock,q.ready,q.at,q.meal,q.pay],[6,46,48,5,9]);
 const x=act(c,'houseCollect'),y=time(x,48);
 assert.equal(Meal.forecast(x),null);assert.equal(y.rations,1);assert.equal(c.gold-y.gold,9);
 assert.equal(y.arrears,c.arrears);assert.equal(time(c,48).arrears-c.arrears,5);
 assert.equal(Meal.forecast(act(c,'travel',{to:c.place})).meal,5);
});

// The panel quotes existing orders, not a hidden action at the future hour.
const Fuel=require('../platform/fuel-plan.cjs');
function checkFuel(s,to,mode,at,expect){
 const before=B.exportSave(s),p=Fuel.plan(s,to),x=p[mode];
 assert.equal(B.exportSave(s),before);
 let c=s;
 if(mode==='rush'&&c.home.work.reserveFuelTo!==to)c=act(c,'reserveFuel',{to});
 if(mode==='regular'){
   if(c.home.work.reserveFuelTo)c=act(c,'reserveFuel',{to:null});
   if(c.home.jobs.levels.fuel!==2)c=act(c,'priority',{job:'fuel',level:2});
 }
 c=time(c,at-1);
 assert.equal(B.preview(c,{type:'moveHome',to}).canMove,false);
 c=time(c,at);
 assert.equal(B.preview(c,{type:'moveHome',to}).canMove,true);
 assert.equal(x.hour,c.hour);
 assert.deepEqual([x.gold,x.rations,x.food,x.fuel],[c.gold,c.rations,c.home.stock.food,c.home.fuel]);
 assert.deepEqual(x.ready,expect);
 assert.ok(!c.home.travel);
 const left=act(c,'moveHome',{to,pause:true});
 assert.equal(left.home.travel.duration+c.hour,x.arrival);
 const there=time(left,x.arrival);
 assert.equal(there.home.place,to);assert.equal(there.home.travel,null);
 return c;
}
test('Cel kursu czy Pilne paliwo: ten sam zbiornik, ale inne osoby czekają po opiece',()=>{
 const s=state('dwa-kursy-h16');
 assert.equal(s.home.work.reserveFuelTo,'mill');
 const early=checkFuel(s,'mill','rush',24,[]);
 const late=checkFuel(s,'mill','regular',32,['Miran','Dobek']);
 assert.equal(early.roster.miran.hp,1);assert.equal(late.roster.miran.hp,10);
 assert.equal(late.home.jobs.levels.fuel,2);assert.equal(late.home.work.reserveFuelTo,null);
 assert.equal(early.home.jobs.levels.fuel,1);
 assert.equal(Fuel.plan(late,'mill'),null);
 assert.equal(Fuel.plan(early,'mill'),null);
 const pay=act(s,'houseRefuel');assert.equal(pay.home.fuel,15);assert.equal(Fuel.plan(pay,'mill'),null);
});
test('Pilne racje przed Pilnym paliwem: odroczony kurs aż do zapełnienia magazynu',()=>{
 const s=act(state('dwa-kursy-h16'),'priority',{job:'food',level:2});
 checkFuel(s,'mill','rush',24,[]);
 assert.equal(checkFuel(s,'mill','regular',48,['Miran','Lena','Dobek']).home.stock.food,12);
});
test('Drugi brzeg: kurs nie zleca sam wyjazdu ani nie teleportuje Toli',()=>{
 const s=state('dwa-kursy-h62');
 assert.deepEqual([s.home.place,s.place,s.home.crew],['ford','ford',['miran']]);
 checkFuel(s,'home','rush',69,[]);
 const slow=checkFuel(s,'home','regular',74,['Miran']);
 assert.equal(Fuel.plan(act(slow,'moveHome',{to:'home'}),'mill'),null);
 assert.equal(Fuel.plan(act(s,'travel',{to:'home'}),'home'),null);
});
test('Zmiana osady na raporcie opisuje tylko godziny tej walki',()=>{
 const k=Cli.create({load:file('dzialo-sie-h67')});
 assert.match(k.show(),/66 · Szarobrody Bród: Ira po opiece/);
 k.step('care-from-report');
 assert.doesNotMatch(k.show(),/66 · Szarobrody Bród: Ira po opiece/);
});

test('Paliwo gotowe mimo długu tej samej godziny; brak obietnic po wcześniejszym alarmie',()=>{
 let x=state('dwa-kursy-h16');
 for(let i=0;i<2;i++)x=act(x,'buyRation',{qty:12});
 assert.equal(x.gold,0);
 const q=Fuel.plan(x,'mill');assert.equal(q.rush.hour,24);
 assert.equal(q.rush.alarm,8);assert.equal(q.rush.arrival,44);
 assert.equal(q.regular.alarm,8);assert.equal(q.regular.arrival,undefined);
 const at24=time(x,24);
 assert.equal(at24.arrears,8);assert.equal(at24.home.fuel,15);
 assert.equal(act(at24,'moveHome',{to:'mill'}).home.travel.duration,20);
 const regular=time(act(act(x,'reserveFuel',{to:null}),'priority',{job:'fuel',level:2}),24);
 assert.equal(regular.arrears,8);assert.equal(regular.home.fuel,10);
 assert.throws(()=>act(regular,'moveHome',{to:'mill'}),{code:'HOUSE_MOVE'});
});
test('za próbę bez zawężenia nie można już oddać monety ani godziny; dawne pokwitowanie zostaje',()=>{
 const fresh=state('dwa-kursy-h16'),prev=B.exportSave(fresh);
 const who=(c,id)=>B.preview(c).recruits.find(x=>x.id===id);
 const card=who(fresh,'wika');
 assert.deepEqual(card.ranges.skill,[5,6]);assert.equal(card.trialUseful,false);
 assert.throws(()=>act(fresh,'trial',{id:'wika'}),{code:'NO_INFORMATION'});
 assert.equal(B.exportSave(fresh),prev);
 const archived=fs.readFileSync(file('przyjeta-proba-v07-h17'),'utf8');
 const loaded=B.importSave(archived);assert.equal(B.exportSave(loaded),archived);
 assert.deepEqual(loaded.trials.wika,{stat:'skill',revealed:[5,6],useful:false});
 assert.deepEqual([loaded.hour,loaded.gold],[17,23]);
 assert.throws(()=>act(loaded,'trial',{id:'wika'}),{code:'ALREADY_TRIED'});
 assert.ok(act(loaded,'hire',{id:'wika'}).roster.wika);
 const next=act(fresh,'trial',{id:'olin'});assert.ok(who(next,'olin').trial);
 assert.notDeepEqual(who(next,'olin').ranges.skill,who(fresh,'olin').ranges.skill);
});

// Both hour-58 task meters are 2/4. Same patient and cure time, different jobs an instant later.
test('Przydział Iry jest prognozą na koniec czekania, nie dzisiejszą wolną ręką',()=>{
 const R=require('../platform/rally.cjs');
 let c=act(state(early),'priority',{job:'fuel',level:2});
 c=time(act(c,'travel',{to:'ford'}),58);
 c=act(c,'swapHome',{stay:'ira',join:null});
 for(const [i,role,free,rations] of [[0,'food',0,1],[1,'idle',1,1],[2,'food',0,7]]){
   if(i===1)c=act(c,'priority',{job:'fuel',level:0});
   if(i===2)c=act(c,'houseCollect');
   const before=B.exportSave(c),[t]=R.plan(c).targets;
   assert.equal(B.exportSave(c),before);
   assert.deepEqual([t.at,t.patient,t.afterCare,t.free.length,t.gold,t.rations],[66,'ira',role,free,48,rations]);
   const end=time(c,t.at);
   assert.equal(B.preview(end,{type:'jobs'}).people.find(p=>p.id==='ira').job,role);
   assert.deepEqual([end.home.crew,end.roster.ira.hp,end.gold,end.rations],[['ira'],10,t.gold,t.rations]);
 }
});
test('Powrót do domu po południowym brodzie nie sprzedaje leczenia ani nie zmienia obsady',()=>{
 const p=Cli.create({load:file('poludnie-66')});
 assert.match(p.commands(),/home-from-report/);
 p.step('home-from-report');p.step('dojazd');
 assert.match(p.commands(),/jobs join:ira/);assert.match(p.commands(),/services/);
 assert.match(p.show(),/Monety 61 Racje 4 Czas 72/);
});
test('Przed atakiem: domarsz rodzin jest policzony do zmroku, ostatni wróg nie daje automatycznie kompletu',()=>{
 const F=require('../app/flow.cjs'),A=require('../battle/core.cjs'),R=require('../battle/reply.cjs');
 const dir=path.join(__dirname,'diag/rozstaje/zmrok');
 const scene=(g,cmd,expect,done)=>{
   const b=g.battle,original=JSON.stringify(b),blocked={...b,get seed(){throw Error('podgląd nie czyta losu');}};
   assert.equal(R.attackLine(blocked,cmd).body,expect);
   const branches=A.attackBranches(b,cmd);
   assert.deepEqual(branches.map(q=>q.b.outcome?q.b.progress.done:null),done);
   assert.equal(JSON.stringify(b),original);
 };
 let g=F.recover(fs.readFileSync(path.join(dir,'D7-pre.json'),'utf8')),seen=false;
 for(const c of require(path.join(dir,'D7-rozkazy.json'))){
   if(g.battle?.step===21){
     assert.equal(g.battle.round,4);assert.equal(c.actor,'lena');
     scene(g,c,'Pełne: koniec starcia · rodziny 3/3\nMuśnięcie + pudło: Mętna · atak → Lena',[3,null,null]);seen=true;
   }
   if(g.battle?.side==='enemy')assert.deepEqual(A.choose(g.battle),c);
   g=F.transition(g,c);
 }
 assert.ok(seen);assert.equal(g.campaign.completed.at(-1).fordSummary.enemyCleared,false);
 g=F.open(B.create({name:'Kontrola A13',seed:521}));seen=false;
 for(const {cmd} of require(path.join(dir,'521-archiwum.json')).orders){
   if(g.battle?.step===41){
     assert.equal(g.battle.round,6);assert.equal(cmd.actor,'miran');
     scene(g,cmd,'Pełne + muśnięcie: koniec starcia · rodziny 2/3\nPudło: następna runda',[2,2,null]);seen=true;
   }
   g=F.transition(g,cmd);
   while(g.battle?.side==='enemy')g=F.transition(g,A.choose(g.battle));
   if(seen)break;
 }
 assert.ok(seen);const r=g.campaign.completed.at(-1);
 assert.equal(r.fordSummary.enemyCleared,true);assert.equal(r.progress.done,2);assert.equal(r.payout,14);
});

