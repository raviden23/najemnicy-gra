'use strict';
const {test}=require('node:test');
const A=require('node:assert/strict');
const {interruptionLine,magicFinishLine,groupIdentity,ownMagic,preparingMagic,spellLines}=require('../app/hex-magic-readout.cjs');
test('projekcja wrogiego przygotowania nie odczytuje celu ani przyszłej decyzji',()=>{
 const preparing={spell:'bolt',turnsRemaining:1,range:4,waitingForOpponent:true};
 Object.defineProperty(preparing,'target',{enumerable:true,get(){throw Error('prywatny cel')}});
 const w={side:'enemy',magic:{mana:3,maxMana:5,cooldownLeft:1,preparing}};
 A.deepEqual(ownMagic(w),[]);
 A.match(preparingMagic(w),/Skupiony pocisk.*1 własna kolejka.*zasięg: 4.*czeka na kolej przeciwnika/);
});
test('gracz widzi koszt i czas powrotu, a zatrzymująca pocisk tarcza jest nazwana',()=>{
 const rows=spellLines({spell:{manaCost:2,preparationTurns:1,range:4,cooldownTurns:2,blockedBy:{type:'shield',id:'Lena'}}});
 A.match(rows.join(' '),/Koszt many: 2.*zasięg: 4.*zmieni pole.*Tarcza blokuje drogę pocisku: Lena/);
 A.deepEqual(ownMagic({side:'player',magic:{mana:2,maxMana:5,cooldownLeft:1}}),['Mana: 2/5.','Czar wróci za 1 własną kolejkę.']);
});

test('oznaczenie oddziału obejmuje maga, a wcześniejszy odwrót nie podmienia końcowej przyczyny',()=>{
 const f={enemyGroups:[{name:'Straż',members:['Wrona']}]};
 A.deepEqual(groupIdentity(f,{side:'enemy',id:'Wrona'}),{mark:'G1',name:'Straż'});
 const fall=magicFinishLine({breakdown:{side:'enemy'},finishCause:{kind:'fall',side:'enemy',actor:'Wrona'}});
 A.equal(fall,'Ostatni wróg poległ: Wrona.');
 A.match(magicFinishLine({finishCause:{kind:'retreat',side:'enemy',actor:'Wrona'}}),/Wrogowie się załamali.*Wrona/);
});

test('na wejściu CLI tylko nowa scena pokazuje imię maga, jego manę i oddział wrogiego maga',()=>{
 const {create}=require('../tools/przeprawa.cjs');
 const fresh=create({seed:36,variant:'fracture'}), text=fresh.show();
 A.match(text,/^Kamienny dziedziniec/);
 A.match(text,/Maja · Mana: 5\/5/);
 A.match(text,/Wróg: Wrona [^\n]+G2 Łucznicy z muru/);
 const control=create({seed:36,scenario:require('../app/hex-scene.cjs').magicScene}).show();
 A.match(control,/^Dwa brzegi rozpadliny/);
 A.match(control,/Ada · Mana: 5\/5/);
 A.match(control,/Wróg: Wrona [^\n]+G2 Łucznicy spod Muru/);
 const previous=create({seed:36,scenario:'heksy-102'}).show();
 A.match(previous,/^Dwie chorągwie/);
 A.doesNotMatch(previous,/Magowie:|G[12] ·/);
});

test('tylko rzeczywiste przesunięcie przerywa przygotowanie; śmiertelne zderzenie ma osobną przyczynę',()=>{
 const unit={id:'Wrona',hp:2,magic:{preparing:{spell:'bolt'}}};
 const p={action:{type:'push'},effect:{from:'3,2',to:'4,2',impact:[]}};
 A.match(interruptionLine(p,unit),/^Przerwie przygotowanie/);
 A.match(interruptionLine({...p,effect:{from:'3,2',to:'3,2',impact:[]}},unit),/^Samo pchnięcie nie przerwie/);
 A.match(interruptionLine({...p,effect:{from:'3,2',to:'3,2',impact:[{id:'Wrona',hpLoss:2}]}},unit),/polegnie w zderzeniu/);
 A.equal(interruptionLine({...p,action:{type:'swap'}},unit),'');
});
