'use strict';
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const B=require('../campaign/core.cjs'),F=require('../app/flow.cjs'),A=require('../battle/core.cjs');
const {landing}=require('./diag/przystan/postoj.cjs');
const get=(id)=>landing(id,false).campaign;
const fresh=get(),q=s=>B.preview(s,{type:'quay'}),go=(s,type,fields={})=>B.dispatch(s,{type,...fields});
const house=s=>go(s,'boatCare',{id:'olin'}),resume=s=>go(s,'pause',{paused:false});
function advance(c,hours){for(let i=0;i<hours;i++)c=go(resume(c),'tick',{hours:1});return c;}
const restore=s=>B.importSave(B.exportSave(s));
const denied=(s,type,data,code='NO_BERTH')=>{const original=B.exportSave(s);
 a.throws(()=>go(s,type,data),{code});a.equal(B.exportSave(s),original);};
function malformed(s,change){
 const raw=JSON.parse(B.exportSave(s));change(raw.state);
 a.throws(()=>B.importSave(JSON.stringify(raw)),{code:'SAVE_FORMAT'});
}
test('Dwa takie same 1/2 z tego samego wejścia dają inne uprawnienia, bez rozpoznawania po marks',()=>{
 const bed=get('D5-ledger'),voyage=get('D5-A65');
 const r=s=>s.completed.at(-1);
 a.equal(r(bed).battleId,r(voyage).battleId);
 a.deepEqual([r(bed).payout,r(voyage).payout],[12,12]);
 a.deepEqual([q(bed).bed,q(bed).ferry,q(voyage).bed,q(voyage).ferry],[true,false,false,true]);
 a.deepEqual(r(bed).manifest.map(m=>m.disposition),['hand','lost']);
 a.equal(r(bed).manifest[0].courier,'miran');a.equal(r(voyage).manifest[1].courier,'miran');
 denied(bed,'boatTrip');denied(voyage,'boatCare',{id:'ira'});
 const none=get('D5-slot');a.equal(q(none),null);denied(none,'boatTrip');
});
function specialCase(key){
 const raw=name=>fs.readFileSync(path.join(__dirname,'diag/przystan',key+'-'+name+'.json'),'utf8');
 let g=F.recover(raw('pre'));
 for(const cmd of JSON.parse(raw('rozkazy'))){
   if(g.battle?.side==='enemy')a.deepEqual(A.choose(g.battle),cmd);
   g=F.transition(g,cmd);
 }
 a(!g.battle&&g.campaign.report);
 return restore(g.campaign);
}
test('Odwrót z przesyłką w ręku i po upuszczeniu nie stanowi dostawy',()=>{
 for(const k of ['dropped','held']){
   const s=specialCase(k),r=s.completed.at(-1);
   a.equal(r.outcome,'retreat');a.equal(q(s),null);
   a.deepEqual(r.manifest.map(x=>x.disposition),['left','left']);
 }
});
test('Wybicie przejmuje obie nieoddane rzeczy, nie odbiera już wywiezionej',()=>{
 const full=get('Olin-odbior-auto'),one=specialCase('postLoss');
 a.deepEqual(get('D3-pusto-both').completed.at(-1).manifest.map(m=>m.disposition),['hand','lost']);
 a.deepEqual(full.completed.at(-1).manifest.map(m=>m.disposition),['secured','secured']);
 a.deepEqual(one.completed.at(-1).manifest.map(m=>m.disposition),['secured','lost']);
 a(q(full).bed&&q(full).ferry);a(q(one).bed&&!q(one).ferry);
 a.deepEqual(fresh.completed.at(-1).manifest.map(m=>m.courier),['ira','ira']);
});
test('Zajęcie izby zabiera z pola, zachowuje żołd i posiłki, nie daje wcześniejszego ani ponownego odbioru',()=>{
 const x=house(fresh);
 a.equal(q(x).patient.left,8);a.equal(B.living(x).length,3);
 a.equal(B.preview(x).mealSize,4);a.equal(q(fresh).careBill.gold,9);
 denied(x,'boatTrip');denied(x,'boatCare',{id:'ira'});denied(x,'boatJoin',{id:'olin'});
 for(const [cmd,fields] of [['heal',{id:'olin'}],['place',{id:'olin',slot:0}],['swapHome',{stay:'olin'}],['swap',{id:'miran',kind:'armor',other:'olin'}]])
   denied(x,cmd,fields,'IN_BOAT');
 const morning=restore(advance(x,7));a.equal(morning.roster.olin.hp,1);a.equal(q(morning).patient.left,1);
 const end=go(resume(morning),'tick',{hours:8});a.equal(end.hour,30);a(end.paused);
 a.deepEqual([end.gold,end.rations,end.roster.olin.hp,end.roster.olin.injury],[50,6,10,null]);
 const back=go(restore(end),'boatJoin',{id:'olin'});a.equal(B.living(back).length,4);
 a.equal(restore(back).quay.boat.returned,30);denied(back,'boatTrip');denied(back,'boatJoin',{id:'olin'});
});
test('Izba i Tola pracują równolegle. Pole może wyruszyć samodzielnie, ale nie zabrać człowieka na odległość',()=>{
 const x=go(house(fresh),'swapHome',{stay:'lena'});
 const mid=restore(advance(x,4));a.equal(q(mid).patient.left,4);a.equal(mid.home.jobs.care.lena,4);
 const end=restore(advance(mid,4));a.equal(end.roster.lena.hp,10);a.equal(end.roster.olin.hp,10);
 let far=go(house(fresh),'travel',{to:'north'});far=restore(advance(far,11));
 a.equal(far.place,'north');a.equal(far.roster.olin.hp,10);a.equal(B.living(far).length,3);denied(far,'boatJoin',{id:'olin'});
});
test('Skład osiem plus pacjent: dziewięć posiłków i osiem slotów, żaden nie zniknie',()=>{
 let c=house(fresh);
 for(const id of ['runa','wika','sil','dobek','nera'])c=go(c,'hire',{id});
 a.equal(B.preview(c).mealSize,9);a.equal(B.living(c).length,8);
 c=restore(advance(c,8));a.equal(c.rations,1);denied(c,'boatJoin',{id:'olin'},'FULL_ROSTER');
 c=go(c,'swapHome',{stay:'runa'});c=restore(go(c,'boatJoin',{id:'olin'}));
 a.equal(new Set(B.living(c).map(u=>u.startSlot)).size,8);a.equal(B.preview(c).mealSize,9);
});
test('Kurs nie przesuwa domu ani nie przyjmuje umowy. Zapis po godzinie, dopłynięcie, dalsza umowa i odmowa drugiego kursu',()=>{
 const c=go(fresh,'boatTrip'),start=Object.keys(c.travel);
 a.equal(c.place,'mill');a.equal(c.travel.duration,4);a(start.includes('ferry'));
 const mid=restore(advance(c,1));a.equal(mid.travel.elapsed,1);a.equal(mid.travel.ferry,true);
 const end=restore(advance(mid,3));
 a.deepEqual([end.place,end.home.place,end.undertaking,end.hour,end.gold,end.rations],['north','mill',null,26,50,6]);
 denied(end,'boatTrip');denied(end,'boatCare',{id:'ira'});
 const legal=go(end,'accept',{offerId:'late-toll'});a(legal.undertaking.early);a.equal(legal.travel,null);
 a.equal(go(legal,'begin').pending.offerId,'late-toll');
});
test('Odbiór pacjenta usuwa pozorną potrzebę pomocy tylko na miejscu, nie przy głodzie bez dojścia',()=>{
 const load=n=>fs.readFileSync(path.join(__dirname,'diag/przystan',n+'.json'),'utf8');
 let g=F.recover(load('D3-wczesny-pre'));
 for(const o of JSON.parse(load('D3-pusto-both-rozkazy'))){
  if(g.battle?.side==='enemy')a.deepEqual(A.choose(g.battle),o);
  g=F.transition(g,o);
 }
 let c=go(g.campaign,'boatCare',{id:'nera'});
 c=restore(advance(c,269-c.hour));a.equal(c.gold+c.rations,0);
 a.equal(B.preview(c).recovery,false);a.equal(q(c).patient.left,0);
 a.equal(B.preview(advance(c,4)).recovery,true);
 const ford=advance(go(c,'travel',{to:'ford'}),4);a.equal(ford.place,'ford');a.equal(B.preview(ford).recovery,true);
 a.equal(go(go(c,'boatJoin',{id:'nera'}),'accept',{offerId:'second-ford'}).undertaking.offerId,'second-ford');
});
test('Archiwalne 1/2 i 2/2 bez rachunku nie nadają wymyślonych praw. Wczytanie przed wyprawą działa prospektywnie',()=>{
 for(const e of require('./diag/przystan/oczekiwania.json')){
  const legacy=JSON.stringify(require('./diag/przystan/'+e.id+'-powrot.json'));
  const old=B.importSave(legacy);a.equal(q(old),null);
  a.equal(old.quay.from,old.serials.battle+1);a.equal(restore(old).quay.boat,null);
 }
 a.equal(fresh.quay.from,2);a(q(fresh).bed&&q(fresh).ferry);
});
test('Odrzuć niespójny kwit, sfałszowany kurs, podwójną obecność, podmienioną osobę i przyspieszone zdrowienie',()=>{
 for(const change of [
  s=>{delete s.quay;},s=>{s.quay.from=3;},s=>{s.quay.from=0;},
  s=>{delete s.completed[1].manifest;},s=>{s.completed[1].manifest.reverse();},
  s=>{s.completed[1].manifest[0].courier='foe:1';},
  s=>{s.completed[1].manifest[0].id='seal';},
  s=>{s.completed[1].manifest[0]={id:'ledger',disposition:'lost',courier:null};},
  s=>{s.completed[0].manifest=[];}
 ])malformed(fresh,change);
 const x=house(fresh);
 for(const change of [
  s=>{s.quay.boat.id='runa';},s=>{s.quay.boat.source='invalid';},
  s=>{s.quay.boat.returned=23;},s=>{s.roster.olin.hp=10;},
  s=>{s.home.crew.push('olin');},s=>{s.quay.boat.at--;}
 ])malformed(x,change);
 const y=go(fresh,'boatTrip');
 for(const change of [
  s=>{s.travel.elapsed++;},s=>{s.travel.path=['mill','ford'];},s=>{s.travel.to='home';},
  s=>{s.travel.duration=1;},s=>{delete s.travel.ferry;},s=>{s.quay.boat=null;},
  s=>{s.quay.boat.at++;}
 ])malformed(y,change);
});
test('Prawdziwy zapis v0.1 po przeprawie: pacjent w Młynie jest czwartą osobą przy posiłku, ale nie na polu',()=>{
 const raw=fs.readFileSync(path.join(__dirname,'fixtures/v3-archive-after.json'),'utf8');
 a.equal(require('node:crypto').createHash('sha256').update(raw).digest('hex'),'b8d87e9ace0bd8c4ffafdc63ab6c9c6ae8c94e2beb38d5c697c43365645883f3');
 let g=F.recover(raw);
 a.equal(g.campaign.fordFromBattle,null);a.equal(g.campaign.quay.from,2);
 for(const cmd of require('./fixtures/v3-archive-lodz.json')){
   if(g.battle?.side==='enemy')a.deepEqual(A.choose(g.battle),cmd);
   g=F.transition(g,cmd);
 }
 const s=restore(g.campaign);
 a.equal(q(s).patient.id,'olin');a.equal(s.hour,13);a.equal(B.living(s).length,3);
 a.equal(B.preview(s).mealSize,4);
 const healthy=restore(advance(s,8));a.equal(healthy.roster.olin.hp,10);
 a.equal(B.preview(healthy).mealSize,4);a.equal(B.living(healthy).length,3);
 const after=restore(advance(healthy,3));
 a.equal(after.hour,24);a.equal(after.rations,s.rations-B.preview(s).mealSize);
 a.equal(B.living(go(after,'boatJoin',{id:'olin'})).length,4);
});
