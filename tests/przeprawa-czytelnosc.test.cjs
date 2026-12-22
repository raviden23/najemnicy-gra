'use strict';
const assert = require('node:assert/strict');
const test = require('node:test');
const {createFord:create} = require('../tools/przeprawa.cjs');
const {createSession} = require('../tools/cli.cjs');
const {loadG4,startFord} = require('../tools/przeprawa-runtime.cjs');
const {interactiveSurface,publicItems} = require('../tools/console-view.cjs');

test('pomoc przeprawy podaje tylko polecenia działające na starcie',()=>{
 const p=create({seed:36});
 const listed=p.step('pomoc').split('\n');
 assert.deepEqual(listed.map(line=>line.split(' — ')[0]),
   ['stan','rozkazy','dymki','opis D3','?D3','instrukcja battle','wybierz F3 albo wybierz Rudy','wyjdz']);
 for(const line of listed){
   const [examples,desc]=line.split(' — ');
   assert.match(desc,/^[^.!?]+\.$/u,line);
   for(const command of examples.split(' albo '))assert.doesNotThrow(()=>p.step(command),command);
 }
});

test('opis pola uruchamia podpowiedź jak na ekranie, ale nie wydaje rozkazu',()=>{
 const p=create({seed:36});
 const initial=p.show(), d=p.step('opis B4');
 assert.match(d,/B4/);
 assert.match(d,/Po ruchu|Podejdź/);
 const enemy=p.step('opis F3');
 assert.match(enemy,/Rudy/);
 assert.doesNotMatch(enemy,/^(F|8|Rudy)$/m);
 assert.equal(p.step('?B4'),d);
 assert.equal(p.show(),initial);
 assert.throws(()=>p.step('wybierz B4'),/Niedostępny rozkaz/);
 assert.equal(p.show(),initial);
});

test('kliknięcie wroga według imienia albo pola ujawnia tę samą kartę bez ciosu',()=>{
 const a=create({seed:36}),b=create({seed:36});
 const m=a.step('wybierz Rudy');
 assert.match(m,/Rudy · F3/);
 assert.equal(b.step('wybierz F3'),m);
 assert.match(a.show(),/Na drugim brzegu: 0 z 3\b[\s\S]*Runda 1:/);
 assert.match(a.step('opis Rudy'),/Rudy/);
 assert.match(a.commands(),/guard lena : Osłoń się/);
 assert.doesNotMatch(a.commands(),/ · Osłona\b/);
});

test('powód z nieaktywnego przycisku zostaje opisem, nie czynnością do wykonania',()=>{
 const load=loadG4(),F=load('../app/flow.cjs');
 let game=startFord(load,{seed:36,name:'Pierwsza przeprawa'});
 for(const action of [{type:'move',actor:'lena',to:'D5'},{type:'guard',actor:'lena'}])game=F.transition(game,action,true);
 assert.equal(game.battle.side,'enemy');
 const p=createSession(game,load,true);
 assert.match(p.commands(),/^— \[niedostępne\] Wycofaj się…/m);
 assert.doesNotMatch(p.commands(),/\.\s+retreat/);
 assert.throws(()=>p.step('retreat'),/Niedostępny rozkaz/);
});

test('nowe teksty i semantyka SVG przechodzą bez znajomości klas wariantu',()=>{
 const v=interactiveSurface();
 v.innerHTML='<p class="nowy-panel"><span data-tip>Wskazówka</span></p>'+
   '<button>Widoczna etykieta <span hidden>Nie wyświetlaj mnie</span></button>'+
   '<svg><g data-hex="C3" aria-label="Nowa etykieta" data-hint="Nowy dymek">'+
   '<title>Tytuł znaku</title><text>×4</text></g></svg>'+
   '<button hidden title="Jeszcze niewidoczne">Ukryty</button>';
 const el=v.querySelector('[data-hex="C3"]');
 const text=publicItems(v,{visibleText:true});
 for(const t of ['Wskazówka','Nowa etykieta','Nowy dymek','Tytuł znaku','×4'])assert(text.includes(t),t);
 assert(!text.includes('Jeszcze niewidoczne'));
 assert(!text.some(x=>x.includes('Nie wyświetlaj mnie')));
 el.addEventListener('pointerenter',()=>{v.querySelector('.nowy-panel span').textContent='Reakcja kursora';});
 el.dispatch('pointerenter');
 assert(publicItems(v,{visibleText:true}).includes('Reakcja kursora'));
});

test('audyt liczy ukryty tekst po stronie widoku, lecz nie zwalnia prawdziwego nadmiaru',()=>{
 const {compare,report}=require('../tools/zgodnosc-przeprawy.cjs');
 const load=loadG4(), g=startFord(load,{seed:36,name:'Pierwsza przeprawa'});
 const text='Przeprowadź trzy grupy rodzin na drugi brzeg do końca rundy 8.', source='p.proba (display:none na p.proba)';
 assert(createSession(g,load,true).show().split('\n').includes(text));
 const frame={g,id:'kontrola',kind:'start',round:1,step:0};
 const browser={records:[],lines:[],queries:['stan'],clicks:[],count:{hover:0,click:0,orders:0}};
 const bare=compare(frame,browser,load);
 assert(bare.extra.some(x=>x.text===text));
 const hiddenText=[{text,source}];
 const hidden=compare(frame,{...browser,hiddenText},load);
 assert(!hidden.extra.some(x=>x.text===text));
 assert.equal(hidden.extra.length,bare.extra.length-1);
 assert.deepEqual(hidden.view,[{kind:'ukryte-stylem',text,source}]);
 assert.match(report([hidden],'kontrola').summary,/ukryte stylem: 1$/);
 const visible=compare(frame,{...browser,hiddenText,lines:[text]},load);
 assert.deepEqual(visible.view,[]);
 assert(!visible.extra.some(x=>x.text===text));
});
