'use strict';

const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const {join} = require('node:path');
const test = require('node:test');
const {createFord:create} = require('../tools/przeprawa.cjs');
const {loadG4} = require('../tools/przeprawa-runtime.cjs');
const {surface, terrain, media} = require('../tools/console-view.cjs');

test('G4 od razu pokazuje pole bitwy i wystawia legalne rozkazy', () => {
  const ui = create({seed: 36, name: 'Kompania próbna'});
  assert.match(ui.show(), /^Drugie przejście • Kompania próbna\n/);
  assert.match(ui.show(), /Na drugim brzegu: 0 z 3\b[\s\S]*Teraz działasz ty[\s\S]*Runda 1:/);
  assert.match(ui.show(), /Do zmroku: 8 rund, licząc bieżącą\./);
  assert.match(ui.commands(), /\bguard lena\b/);
  assert.match(ui.commands(false), /Osłoń się/);
  assert.throws(() => ui.step('hire ira'), /Niedostępny rozkaz/);
});

test('to samo ziarno i rozkazy dają identyczny ekran przed i po odpowiedzi wroga', () => {
  const a = create({seed: 36}), b = create({seed: 36});
  const initial = a.show();
  assert.equal(initial, b.show());
  for (const command of ['?D5', 'move lena D5', 'guard lena', 'log']) {
    assert.equal(a.step(command), b.step(command), command);
    assert.equal(a.show(), b.show(), command);
    assert.equal(a.commands(), b.commands(), command);
  }
  assert.notEqual(a.show(), initial);
  assert.match(a.show(), /Runda 1\. Rudy pudłuje, próbując uderzyć Lenę\./);
  assert.doesNotMatch(a.show(), /Rudy wybiera za cel Lenę|Rudy może przejść na [A-I][1-7], a potem/);
});

test('ekran to publiczny widok solo; nie zawiera ziarna bitwy ani przyszłego wyniku', () => {
  const load = loadG4();
  const g = load('../app/solo.cjs').firstBattle();
  const view = surface();
  load('../battle/view.cjs').render(view, g.battle, {...media, ui: {}});
  const ui = create({seed: 36}), screen = ui.show();
  // Standalone shows possible contact, not a projected enemy path.
  // Keep the entire remaining public view equal to the independent renderer.
  const excluded = [
    'Rudy może przejść na C3, a potem zaatakować Irę.',
    'Jeśli osłonisz się bez ruchu Rudy może przejść na C3, a potem zaatakować Irę.'
  ];
  const publicLines = view.words.split('\n');
  for (const forecast of excluded) {
    assert.equal(publicLines.filter(line => line === forecast).length, 1, 'Expected one exact legacy prediction.');
  }
  const conditional = 'Rudy może dojść i uderzyć Irę.';
  const expected = [
    'Drugie przejście • Pierwsza przeprawa', terrain(view),
    ...publicLines.filter(line => !excluded.includes(line)), conditional
  ].join('\n');
  assert.equal(screen, expected);
  assert.equal(screen.split('\n').filter(line => line === conditional).length, 1);
  const privateData = /Ziarno świata|rng|losowanie|roll|battleId|foe:\d/i;
  assert.doesNotMatch(screen, privateData);
  assert(!screen.includes(String(g.battle.seed)));
  const hover = ui.step('?D5');
  assert.match(hover, /D5/);
  assert.doesNotMatch(hover, privateData);
  for (const forecast of excluded) {
    assert(!screen.includes(forecast));
    assert(!hover.includes(forecast));
  }
  assert.equal(ui.show(), screen, 'Podgląd nie wydaje rozkazu ani nie przesuwa bitwy.');
});

test('--przeprawa --batch używa tego samego ekranu i kończy na rzeczywistym raporcie', () => {
  const cli = join(__dirname, '..', 'tools', 'cli.cjs');
  const batch = spawnSync(process.execPath, [cli, '--przeprawa', '--seed', '36', '--batch'], {
    input: 'stan\nrozkazy\nretreat\ntak\nstan\n', encoding: 'utf8'
  });
  assert.equal(batch.status, 0, batch.stderr);
  const api = create({seed: 36});
  const expected = [api.show(), api.commands(), api.step('retreat')];
  assert.equal(api.step('tak'), null);
  expected.push(api.show());
  assert.equal(batch.stdout, expected.join('\n') + '\n');
  assert.match(api.show(), /^Drugie przejście • Pierwsza przeprawa\nWynik przeprawy Wycofałeś się; na drugi brzeg dotarło 0 z 3 grup rodzin\.\nNikt nie poległ ani nie został na polu\.\nCo przesądziło/);
  assert.equal(api.commands(), '');
  assert.throws(() => api.step('close-report'), /Niedostępny rozkaz/);
  assert.throws(() => api.step('zapisz gra.json'), /nie tworzy zapisu kampanii/);
});


test('G4-D: ekran i publiczny terminal wskazują tę samą rodzinę, pole i prawdziwy termin prowadzenia', () => {
  const load=loadG4(), A=load('../battle/core.cjs'), C=load('../battle/convoy.cjs'),
    H=load('../battle/busy-hands.cjs'), F=load('../app/flow.cjs'), field=load('../battle/field.cjs');
  const cli=require('../tools/przeprawa.cjs'),{createSession}=require('../tools/cli.cjs');
  const {policy}=require('../tools/g4d-a-plan.cjs');
  let g=load('../app/solo.cjs').firstBattle();
  assert.deepEqual(cli.start(load).battle,g.battle);
  assert(H.active(g.battle));
  let command,steps=0;
  while(g.battle&&steps++<45){
    const b=g.battle,{seed,...publicBattle}=b;
    command=b.side==='enemy'?A.choose(b):policy({A,C,field},publicBattle,'lead-first');
    if(command.type==='lead'&&H.leadTiming(b,A.unit(b,command.actor))>b.round)break;
    g=F.transition(g,command,true);
  }
  assert(g.battle&&command?.type==='lead','Publiczna taśma nie doprowadziła do narażonego legalnego prowadzenia.');
  const actor=A.unit(g.battle,command.actor), due=H.leadTiming(g.battle,actor);
  assert.equal(due,g.battle.round+1);
  const expected='Prowadź rodzinę '+command.group+' na '+command.to+' (runda '+due+')';
  const view=surface();
  load('../battle/view.cjs').render(view,g.battle,{...media,ui:{btId:g.battle.battleId,btStep:g.battle.step,btSelected:actor.id}});
  assert.equal(view.querySelectorAll('[data-bt]').filter(el=>el.dataset.bt==='lead'&&el.textContent===expected).length,1);
  assert(!view.words.includes('Osłoń pole'));
  const session=createSession(g,load,true);
  assert(session.commands().includes(expected));
  const next=F.transition(g,command,true);
  assert(next.battle.hands.guides.some(x=>x.no===command.group&&x.actor===actor.id&&x.to===command.to&&x.due===due),
    'Jawny termin różni się od rzeczywistego stanu zapisanego po rozkazie.');
});
