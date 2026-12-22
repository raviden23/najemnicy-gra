'use strict';
// Smoke, privacy and parity. No headless browser or simulated campaign state.
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const {create}=require('../tools/cli.cjs'),F=require('../app/flow.cjs'),B=require('../campaign/core.cjs'),A=require('../battle/core.cjs');
const start={name:'Nowa Kompania',seed:246013},enter=['hire ira','hire olin','map','accept first-ford',...Array(6).fill('tick 1'),'begin'];
function play(s,commands){for(const k of commands)s.step(k);return s;}
test('Tekst: poza ekranem nie ujawnia rekruta, ziarna bitwy ani nielegalnych przycisków',()=>{
 const s=create(start);
 assert.match(s.show(),/Opanowanie 3–8/);
 assert.doesNotMatch(s.show()+s.commands(),/battleSeed|talentId|pending|\\.stats|\\u00|roster|\\broll\\b|trial nera/);
 assert.match(s.commands(),/hire ira/);assert(!s.commands().includes('begin :'));
 const before=s.show();assert.throws(()=>s.step('settle'));assert.throws(()=>s.step('promote-relay ira'));
 assert.equal(s.show(),before);
 assert.match(s.step('instrukcja gear'),/Kolczuga/);
 s.step('trial ira');assert(!s.commands().includes('trial ira'));
 assert(s.show().includes('31'));
});
test('Tekst: obsada, priorytet i postęp pracy korzystają z tego samego widoku',()=>{
 const s=play(create(start),['map','deck','jobs stay:lena']);
 assert.doesNotMatch(s.commands(),/commit :|kind still |cell B1|jobs stay:lena/);
 assert.match(s.commands(),/jobs join:lena/);assert.match(s.show(),/Tola.*szykuje racje/);
 play(s,['jobs level:fuel:2',...Array(4).fill('step')]);
 assert.match(s.show(),/15\/24/);assert.match(s.commands(),/jobs level:fuel:0/);
});
test('Tekst: bezpłatne oglądanie, anulowanie, ukryty stan generatora, tylko F.transition',()=>{
 const a=play(create(start),enter),b=play(create(start),enter);
 assert.match(a.step('opis D3'),/D3/);assert.match(a.commands(),/guard ira/);
 assert.doesNotMatch(a.show()+a.commands(),/battleSeed|foe:|pending|worldSeed|safetyRoll/);
 a.step('retreat');assert.match(a.commands(),/tak :/);assert.throws(()=>a.step('guard'));a.step('nie');
 a.step('D3');b.step('move ira D3');assert.equal(a.show(),b.show());
 a.step('guard');b.step('guard ira');assert.equal(a.show(),b.show());
 for(const k of ['log','log'])a.step(k);
 assert.equal(a.show(),b.show());
});
test('Tekst: skrypt wsadowy, odrzucenie nielegalnego działania i zatrzymanie bez kolejnych kroków',()=>{
 const cli=path.join(__dirname,'../tools/cli.cjs');
 const r=spawnSync(process.execPath,[cli,'--batch','--seed','246013'],{input:'hire ira\nstan\nsettle\nhire olin\nrozkazy\n',encoding:'utf8'});
 assert.equal(r.status,1);assert.match(r.stdout,/Monety 24/);assert.match(r.stdout,/Błąd/);
 assert(!r.stdout.includes('Nera :'));assert(!r.stdout.includes('hire olin :'));
});


test('Tekst: marsz rodzin, drugi brzeg i odwrót po jednym kroku',()=>{
 const s=play(create(start),enter);
 const board=s.show();
 assert.match(board,/R rodzina/);assert.match(board,/B4/);assert.match(board,/R8/);
 assert.doesNotMatch(board,/foe:|battleSeed|pending|worldSeed|safetyRoll/);
 play(s,['D3','guard']);
 assert.match(s.show(),/Grup/);
 play(s,['retreat','tak']);
 assert.match(s.show(),/Doprowadzone po walce: 0/);
});

test('Tekst: instrukcja i rozliczenia odpowiadają nowej przeprawie, bez stałego D3',()=>{
 const s=play(create(start),enter);
 assert.match(s.step('instrukcja battle'),/F2–F6/);
 assert.doesNotMatch(s.step('instrukcja battle'),/postaw najemnika na D3/i);
 play(s,['retreat','tak']);
 const line=s.step('ksiega');
 for(const note of ['Przeprawione pod osłoną','Doprowadzone po walce','Pozostały na brzegu','koniec przeprawy'])assert(line.includes(note),note);
});

test('Tekst: dojazd to te same ticki, podgląd heksa nie wydaje rozkazu',()=>{
 const a=play(create(start),enter.slice(0,4)),b=play(create(start),enter);
 assert.match(a.commands(),/dojazd .*6 h/);
 assert.match(a.step('dojazd'),/0 → 6.*pauza/);
 assert.throws(()=>a.step('dojazd'));
 a.step('begin');
 assert.equal(a.show(),b.show());
 assert.match(a.show(),/N:Ira/);assert.match(a.show(),/W:Rudy/);
 assert.match(a.commands(false),/Ruch od razu: .*D3/);
 assert.match(a.commands(false),/Wskaż wroga \(nie atak\): .*F3/);
 const s=a.show(),commands=a.commands();
 assert.equal(a.step('?D3'),a.step('opis D3'));assert.equal(a.step('? d3'),a.step('opis D3'));
 assert.equal(a.show(),s);assert.equal(a.commands(),commands);
 a.step('D3');assert.notEqual(a.show(),s);
 assert.throws(()=>a.step('dojazd'));
});
