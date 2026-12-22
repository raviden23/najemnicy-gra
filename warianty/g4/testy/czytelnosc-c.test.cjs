'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const {spawnSync}=require('node:child_process');
const proto=process.env.G4_SOURCE;
const req=p=>require(path.join(proto,p));
const S=req('battle/ford-screen.cjs'),V=req('battle/view.cjs'),A=req('battle/core.cjs'),B=req('campaign/core.cjs'),F=req('battle/field.cjs');
const {surface,media}=require('../../../tools/console-view.cjs');
const {firstBattle}=req('app/solo.cjs');
const {startFord}=require('../../../tools/przeprawa-runtime.cjs');
const legacyBattle=()=>startFord(p=>req(p.replace(/^\.\.\//,'')),{seed:36,name:S.say('title')}).battle;
const {onlyReady,order}=require('./przybory.cjs');
const api={...media,ui:{},send(){},render(){},retreatLines(){return [];}};
const forbidden=['rodziny poza brzegiem nie zaliczą się','naciska ira','hart 2/2','porównaj ciężar','nośność śladu','brak aktywnej osłony','możliwy krok grupy przy aktualnej osłonie','ochrona w tej walce −13','naprawa ze starszymi brakami'];
const fresh=()=>firstBattle().battle;
const own=b=>b.units.filter(x=>x.side==='player'),foes=b=>b.units.filter(x=>x.side==='enemy');
function render(b,ui={}){
 const el=surface();V.render(el,b,{...api,ui});return el;
}
function renderedEnd(b){
 assert(b.outcome);
 const g=firstBattle(),el=surface();
 const c=B.dispatch(g.campaign,{type:'settle',result:A.result(b)});
 req('campaign/view.cjs').render(el,c,api);
 assert(el.innerHTML.includes('data-g4-report'));
 const cause=el.innerHTML.match(/<h2 data-g4-end-cause>([^<]+)<\/h2>/)?.[1];
 const advice=el.innerHTML.match(/<p data-g4-end-advice>([^<]+)<\/p>/)?.[1];
 assert(cause&&advice!==undefined);
 if(!b.hands)assert(advice);
 assert(!/data-cp-repair-report|data-cp-heal-bill|class="cp-top-values"|class="cp-loot"|data-cp-action=/.test(el.innerHTML));
 return {cause,advice,words:el.words};
}
function atRound(round,groups=0,clear=false,source=fresh){
 const b=source(),leader=own(b)[0];
 b.round=round;
 if(round>=4)b.convoy.reserveUnit=null;
 b.convoy.families=[1,2,3].map((no,i)=>({no,at:i<groups?['F2','F3','F4'][i]:'B4',done:i<groups}));
 b.progress.done=groups;
 if(clear)for(const e of foes(b))e.hp=0;
 onlyReady(b,leader.id);
 return b;
}
const closeRound=b=>order(b,c=>c.type==='guard');
test('i: wyrenderowany trwały cel i licznik odzwierciedlają publiczny stan G4 w rundach 1, 4 i 8',()=>{
 for(const [b,r,count] of [[fresh(),1,0],[atRound(4,1),4,1],[atRound(8,2),8,2]]){
  const el=render(b);
  assert.match(el.innerHTML,/data-g4-goal>Przeprowadź trzy grupy rodzin na drugi brzeg do końca rundy 8\./);
  assert.match(el.innerHTML,new RegExp('data-g4-progress="'+count+'">Na drugim brzegu: '+count+' z 3'));
  assert.ok(el.innerHTML.includes('data-g4-clock="'+(9-r)+'"'));
 }
});
test('j: legalny ostatni rozkaz przechodzi przez naliczenie wyniku i widok dla osiągalnych gałęzi G4',()=>{
 const history=(round,groups=0,clear=false)=>atRound(round,groups,clear,legacyBattle);
 const win=history(8,2);win.convoy.families[2].at='E3';own(win)[0].at='F3';
 for(const [i,e] of foes(win).entries())e.at=['I1','I2','I3'][i];
 const victory=closeRound(win);assert.equal(victory.outcome,'win');
 assert.match(renderedEnd(victory).cause,/^Wygrałeś, bo wszystkie trzy grupy/);
 const loss=closeRound(history(8,0,true));
 assert.equal(loss.outcome,'loss');assert.match(renderedEnd(loss).cause,/^Przegrałeś, bo do końca ósmej rundy/);
 const part=closeRound(history(8,1));
 assert.equal(part.outcome,'partial');assert.match(renderedEnd(part).cause,/^Nie ukończyłeś przeprawy:.*1 z 3/);
 const impossible=history(7,0,true);
 const convoy=req('battle/convoy.cjs');
 // Marsz wymaga prawdziwego przybycia rezerwy. Dawny sztuczny stan
 // po prostu usuwał jeszcze nieprzybyłą postać i mylił to z jej pokonaniem.
 impossible.convoy.reserveUnit=fresh().convoy.reserveUnit;
 assert(convoy.arrive(impossible));
 const reserve=foes(impossible).find(u=>u.fordReserve);assert(reserve);
 reserve.hp=0;reserve.ready=false;
 assert(convoy.safePassage(impossible));
 assert(convoy.unreachableBeforeDusk(impossible));
 const early=closeRound(impossible);assert(early.outcome&&early.round===8);
 assert.match(renderedEnd(early).cause,/^Przegrałeś, bo do końca ósmej rundy/);
 for(const groups of [0,1]){
  const b=history(4,groups);const t=order(b,c=>c.type==='retreat');
  assert.equal(t.outcome,'retreat');assert.match(renderedEnd(t).cause,/^Wycofałeś się/);
  const x=history(5,groups);x.side='enemy';
  const victim=own(x)[0],attacker=foes(x)[0];attacker.at='E4';victim.at='D4';
  victim.hp=1;victim.equipment.durability=0;
  for(const u of own(x).slice(1))u.hp=0;
  onlyReady(x,attacker.id);
  const c=A.legal(x).find(cmd=>cmd.type==='attack'&&cmd.target===victim.id);assert(c);
  x.seed=0; // Fixed fixture before the last legal enemy order, not a played campaign.
  const hit=A.dispatch(x,c);
  assert.equal(hit.feed.at(-1).hit,'full');
  assert.equal(hit.convoy.reason.kind,'noEscort');
  assert.match(renderedEnd(hit).cause,groups?/^Bitwa się skończyła, bo żaden najemnik/:/^Przegrałeś, bo żaden najemnik/);
 }
});
test('j2: w G4-D widoczna przyczyna, liczba rodzin i termin odpowiadają rzeczywistemu zmrokowi',()=>{
 for(const [groups,outcome] of [[0,'loss'],[1,'partial']]){
  const b=atRound(8,groups,groups===0);
  const el=render(b);
  assert.match(el.innerHTML,/data-g4-goal>Przeprowadź trzy grupy rodzin na drugi brzeg do końca rundy 8\./);
  assert.match(el.innerHTML,/data-g4-clock="1"/);
  const end=closeRound(b);
  assert.equal(end.outcome,outcome);
  assert.equal(end.round,8);
  assert.equal(end.progress.done,groups);
  const report=renderedEnd(end);
  assert.equal(report.cause,'Zapadł zmrok, zanim wszystkie rodziny dotarły na drugi brzeg: '+groups+' z 3.');
  assert.equal(report.advice,'Po walce gra rozlicza tylko czas, który pozostał do zmroku.');
  assert.doesNotMatch(report.cause,/osłoń|wybiera|zaplanował/i);
 }
 const b=atRound(7,0,true),C=req('battle/convoy.cjs');
 b.convoy.reserveUnit=fresh().convoy.reserveUnit;
 assert(C.arrive(b));
 const last=foes(b).find(u=>u.fordReserve);
 assert(last);last.hp=0;last.ready=false;
 assert(C.safePassage(b));
 assert(C.unreachableBeforeDusk(b));
 const end=closeRound(b);
 assert.equal(end.outcome,'loss');assert.equal(end.round,8);assert.equal(end.progress.done,0);
 assert.equal(renderedEnd(end).cause,'Zapadł zmrok, zanim wszystkie rodziny dotarły na drugi brzeg: 0 z 3.');
});
test('j3: zwykły render przeprawy i prognoza legalnego ruchu nie czytają RNG w żadnym wariancie',()=>{
 for(const source of [legacyBattle,fresh]){
  const b=source(),actor=own(b).find(x=>x.id==='ira');
  const moves=A.legal(b).filter(c=>c.actor===actor.id&&c.type==='move');
  assert(moves.length>0,'Kontrola musi rzeczywiście renderować legalne ruchy.');
  const ui={btId:b.battleId,btStep:b.step,btSelected:actor.id};
  const expected=render(b,{...ui}).innerHTML;
  let accesses=0;
  Object.defineProperty(b,'seed',{enumerable:true,get(){accesses++;throw Error('Widok nie może odczytywać RNG.');}});
  assert.equal(render(b,{...ui}).innerHTML,expected);
  assert.equal(accesses,0);
 }
});
test('k: podpowiedź nie znika po wybiciu wrogów i nie pojawia się przed rezerwą, przy wrogu lub po komplecie',()=>{
 const pre=fresh();for(const e of foes(pre))e.hp=0;assert(!render(pre).innerHTML.includes('data-g4-quiet'));
 const live=atRound(4);assert(!render(live).innerHTML.includes('data-g4-quiet'));
 const clear=atRound(4,0,true);assert.match(render(clear).innerHTML,/data-g4-quiet>Nie ma już wrogów\./);
 const done=atRound(4,3,true);assert(!render(done).innerHTML.includes('data-g4-quiet'));
});
test('l: stare skróty z uwag nie występują w odpowiadających widokach ani przy natywnym wejściu CLI',()=>{
 const b=fresh(),e=foes(b)[0],u=own(b)[0];
 const displays=[render(b).innerHTML,render(b,{btId:b.battleId,btStep:b.step,btSelected:u.id,btTarget:e.id}).innerHTML,
  renderedEnd(closeRound(atRound(8,0,true))).words];
 const cli=spawnSync(process.execPath,['tools/cli.cjs','--przeprawa','--seed','36','--batch'],{
  cwd:path.resolve(__dirname,'../../..'),input:'stan\nrozkazy\ndymki\ninstrukcja battle\nwyjdz\n',encoding:'utf8',timeout:30000,maxBuffer:4e6
 });
 assert.equal(cli.status,0,cli.stderr+'\n'+cli.stdout.slice(0,250));
 assert.match(cli.stdout,/Przeprowadź trzy grupy rodzin/);
 displays.push(cli.stdout);
 for(const t of displays)for(const f of forbidden)assert(!t.toLowerCase().includes(f),f);
});
test('p: funkcja celów nie wymaga DOM; wymienia legalne cele albo prawdziwy powód odmowy',()=>{
 const b=fresh(),u=own(b).find(x=>x.id==='ira'),[rudy,plotka]=foes(b);
 u.at='C3';rudy.at='D3';plotka.at='C2';
 const near=V.attackChoices(b,u.id);
 assert(near.targets.includes(rudy.id)&&near.targets.includes(plotka.id));assert.match(near.text,/Rudego.*Płotkę/);
 plotka.at='I1';const one=V.attackChoices(b,u.id);assert.deepEqual(one.targets,[rudy.id]);assert.match(one.text,/Możesz uderzyć Rudego/);
 b.active=u.id;b.fordWithdrawal=true;
 const no=V.attackChoices(b,u.id);assert.deepEqual(no.targets,[]);assert.match(no.text,/od wroga stojącego obok.*nie może uderzyć/);
});
test('q: pełny cios, słabszy cios i pudło mają osobne zdania, nie pokazują zer i odmieniają liczbę pól',()=>{
 assert.deepEqual([S.fieldCount(1),S.fieldCount(2),S.fieldCount(5),S.fieldCount(2,1)],['1 pole','2 pola','5 pól','1–2 pola']);
 const a={actor:'Rudy',target:'Ira'};
 assert.equal(S.attackSentence({...a,hit:'full',hp:3,escorts:[1]}),'Rudy trafia Irę w pełni. Cel traci 3 punkty życia. Rudy wybiera ten cel, bo cel osłania krok grup rodzin: 1.');
 assert.equal(S.attackSentence({...a,hit:'graze',armor:1,wounded:true}),'Rudy tylko muska Irę. Cel traci 1 punkt pancerza. Rudy wybiera ten cel, bo cel jest ranny.');
 assert.equal(S.attackSentence({...a,hit:'miss'}),'Rudy pudłuje, próbując uderzyć Irę.');
});
