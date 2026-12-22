'use strict';
const {test}=require('node:test'),assert=require('node:assert/strict');
const {boot}=require('../app/hex-screen.cjs');
const legacy=require('../app/hex-scene.cjs');
function surface(){
 class E{
  constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.style={};}
  append(x){this.children.push(x);}
  setAttribute(){}
  replaceChildren(){this.children=[];}
  addEventListener(k,f){if(k==='click')this.click=f;}
  querySelector(){return null;}
 }
 return {root:new E('main'),document:{createElement:tag=>new E(tag)}};
}
const flat=e=>[e,...e.children.flatMap(flat)];
const view=e=>flat(e).map(x=>x.textContent??'').join('\n');
const press=(root,txt)=>{const b=flat(root).find(x=>x.tag==='button'&&x.textContent?.startsWith(txt));assert.ok(b,txt);b.click();};
const has=(root,txt)=>flat(root).some(x=>x.tag==='button'&&x.textContent?.startsWith(txt));
test('ten sam start obu pul; pokazywanie szans i zasięgu nie wykonuje rozkazów',()=>{
 const prev=global.document, starts=[];
 try{
 for(const pool of ['shared','split']){
  const {root,document}=surface();global.document=document;
  const g=boot({root,scenario:legacy,pool,seed:36});starts.push(g.fact().units);
  const snapshot=()=>JSON.stringify([g.fact(),g.audit()]);
  let before=snapshot();
  assert.match(view(root),/Kolejka/);assert.match(view(root),/PŻ · [0-9]+ pancerza/);
  press(root,'Zasięg: Ruda');assert.match(view(root),/To nie zapowiedź celu/);assert.equal(snapshot(),before);
  press(root,'Ukryj zasięg');press(root,'Podgląd: Krok na B4');assert.match(view(root),/Trasa: A4 → B4/);
  assert.match(view(root),pool==='split'?/Ruch: 1 PA · działania: 3 PA/:/4 PA na ruch i działania/);
  press(root,'Anuluj podgląd');assert.equal(snapshot(),before);
  press(root,'Podgląd: Krok na B4');press(root,'Zatwierdź: Krok na B4');
  press(root,'Podgląd: Cofnij próbny krok i działania od niego');assert.match(view(root),/Wrócisz do stanu sprzed ostatniego próbnego kroku/);assert.doesNotMatch(view(root),/Po zatwierdzeniu:/);press(root,'Zatwierdź: Cofnij próbny krok i działania od niego');assert.deepEqual(g.fact().units,starts.at(-1));
  press(root,'Podgląd: Krok na B4');press(root,'Zatwierdź: Krok na B4');before=snapshot();
  press(root,'Podgląd: Atak: Ruda');assert.match(view(root),/Trafienie 62% · draśnięcie 22% · pudło 16%/);assert.equal(snapshot(),before);
  press(root,'Zatwierdź: Atak: Ruda');assert.equal(g.audit().draws.length,1);assert(!has(root,'Podgląd: Cofnij próbny krok i działania od niego'));
 }
 assert.deepEqual(starts[0],starts[1]);
 }finally{global.document=prev;}
});
test('ryzykowny odwrót ostrzega przed rozkazem i nie oferuje cofania po reakcji',()=>{
 const prev=global.document,{root,document}=surface();global.document=document;
 try{
 const g=boot({root,scenario:legacy,seed:36});
 for(const at of ['B4','C4','D4','E4']){press(root,'Podgląd: Krok na '+at);press(root,'Zatwierdź: Krok na '+at);}
 const before=JSON.stringify(g.audit());press(root,'Podgląd: Krok na D4');
 assert.match(view(root),/Cios przy odejściu — Kuna: Trafienie 62% · draśnięcie 22% · pudło 16%/);
 assert.match(view(root),/Po zatwierdzeniu i ujawnieniu odpowiedzi wroga nie cofniesz tego kroku/);
 assert.equal(JSON.stringify(g.audit()),before);
 press(root,'Zatwierdź: Krok na D4');
 assert.equal(g.audit().draws.length,1);
 assert.match(view(root),/Cios przy odejściu: Kuna → Miran/);assert(!has(root,'Podgląd: Cofnij próbny krok i działania od niego'));
 }finally{global.document=prev;}
});


test('wskazanie postaci pokazuje sprzęt bez zmiany stanu, atak pokazuje odległość osiową',()=>{
 const prev=global.document,{root,document}=surface();global.document=document;
 try{
 const g=boot({root,scenario:legacy,seed:36});const snapshot=()=>JSON.stringify([g.fact(),g.audit()]);
 const before=snapshot();
 function inspect(name){
  const button=flat(root).find(x=>x.tag==='button'&&x.children.some(c=>c.tag==='strong'&&c.textContent===name));
  assert.ok(button,name);button.click();assert.equal(snapshot(),before);
 }
 inspect('Ruda');assert.match(view(root),/Łuk · zasięg 2–4 pola · cios 2 PA · część ciosu może przejść przez pancerz/);
 inspect('Sroka');assert.match(view(root),/Sztylet · zasięg 1 pole · cios 2 PA · omija pancerz/);
 inspect('Grot');assert.match(view(root),/Młot · zasięg 1 pole · cios 3 PA · najpierw rozbija pancerz/);
 press(root,'Podgląd: Krok na B4');press(root,'Zatwierdź: Krok na B4');
 press(root,'Podgląd: Atak: Ruda');assert.match(view(root),/Odległość do celu w polach: 4/);
 }finally{global.document=prev;}
});

test('nowa scena: odczyt lądowania, kolizji i zamiany zgodny z CLI, bez mutacji',()=>{
 const prev=global.document,{root,document}=surface();global.document=document;
 try{
  const open=require('../tools/przeprawa.cjs').create;
  const cli=open({seed:36,scenario:'heksy-93'}), gui=boot({root,seed:36,scenario:legacy.formationsScene});
  const get=(g,type,target,to)=>g.actions().find(c=>c.type===type&&(target===undefined||target===c.target)&&(to===undefined||to===c.to));
  const signature=g=>JSON.stringify([g.fact(),g.audit()]);
  const replay=(type,target,to)=>{
   const c=get(cli,type,target,to), ui=get(gui,type,target,to);assert.ok(c,type);assert.ok(ui,type);
   const id=cli.idFor(c);
   const b=flat(root).find(x=>x.dataset.order===String(id));assert.ok(b,type);b.click();
   if(['push','pull','swap'].includes(type)){
    const before=signature(cli);
    const label=cli.step('podgląd '+id);
    for(const line of label.split('\n').slice(1))assert.ok(view(root).includes(line),line);
    assert.equal(signature(cli),before);assert.equal(signature(gui),before);
   }
   const confirm=flat(root).find(x=>x.dataset.confirm==='true');assert.ok(confirm);confirm.click();
   cli.step(String(id));assert.equal(signature(gui),signature(cli));
  };
  assert.equal(get(cli,'attack'),undefined);
  replay('move',undefined,'1,3');
  assert.ok(get(cli,'attack','Wit'));
  replay('attack','Wit');replay('attack','Wit');replay('end');
  assert.ok(get(cli,'attack','Wit'));replay('pull','Wit','4,3');replay('attack','Wit');replay('end');
  replay('attack','Wit');replay('attack','Wit');replay('end');
  assert.ok(get(cli,'attack','Grot'));replay('push','Grot','4,5');replay('attack','Grot');replay('end');
  assert.match(cli.step('postać Nera'),/Umiejętności postaci: Zamiana miejsc/);
  replay('swap','Lena','1,5');
 }finally{global.document=prev;}
});

test('pełna nowa odpowiedź nie gubi haka przed zwykłym ciosem',()=>{
 const prev=global.document,{root,document}=surface();global.document=document;
 try{
  const open=require('../tools/przeprawa.cjs').create;
  const cli=open({seed:36,scenario:'heksy-93'}), gui=boot({root,seed:36,scenario:legacy.formationsScene});
  for(const [index,id] of ['1','9','9','5','18','18','25','26','34','34','31'].entries()){
   const before=cli.audit().events.length;
   const b=flat(root).find(x=>x.dataset.order===id);assert.ok(b,id);b.click();
   const confirm=flat(root).find(x=>x.dataset.confirm==='true');assert.ok(confirm);confirm.click();
   cli.step(id);
   assert.deepEqual(cli.audit(),gui.audit());
   if(index===10){
    const events=cli.audit().events.slice(before).map(cli.explain);
    assert.ok(events.length>12);
    const hook=events.findIndex(line=>/Borys → Ada: przyciągnięcie/.test(line));
    assert.ok(hook>=0&&hook<events.length-7,events.join('\n'));
    const log=view(root),shown=cli.step('stan');
    assert.match(log,/Ostatni rozkaz i odpowiedzi/);assert.match(shown,/Ostatni rozkaz i odpowiedzi/);
    for(const line of events){assert.ok(log.includes(line),line);assert.ok(shown.includes(line),line);}
   }
  }
 }finally{global.document=prev;}
});
test('tylko wariant pokazuje aktywne kontrataki i jawny brak riposty',()=>{
 const prev=global.document;
 try{
  for(const counterattack of [false,true]){
   const {root,document}=surface();global.document=document;
   boot({root,seed:36,scenario:legacy.formationsScene,counterattack});
   assert.equal(view(root).includes('Kontrataki włączone.'),counterattack);
   press(root,'Podgląd: Krok na B4');press(root,'Zatwierdź: Krok na B4');
   press(root,'Podgląd: Atak: Wit');
   assert.equal(view(root).includes('Bez kontrataku.'),counterattack);
  }
 }finally{global.document=prev;}
});
