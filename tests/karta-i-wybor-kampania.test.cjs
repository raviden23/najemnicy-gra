'use strict';
const {test}=require('node:test');
const {strict:a}=require('node:assert'), {surface,media}=require('../tools/console-view.cjs'), F=require('../app/flow.cjs'),B=require('../campaign/core.cjs'),A=require('../battle/core.cjs'),V=require('../battle/view.cjs'),K=require('../battle/podglad.cjs');
test('s: karty żywej drużyny w bitwie kampanii',()=>{
let g=F.open(B.create({name:'Test karty',seed:246013}));
for(const c of [{type:'hire',id:'ira'},{type:'hire',id:'olin'},{type:'accept',offerId:'first-ford'},...Array(6).fill({type:'tick',hours:1}),{type:'begin'}])g=F.transition(g,c);
const b=g.battle;a.ok(b);for(const u of A.actors(b)){const el=surface();V.render(el,b,{...media,ui:{btId:b.battleId,btStep:b.step,btSelected:u.id},send(){},render(){},retreatLines(){return [];}});const x=K.card(b,u),we=el.innerHTML.match(/data-bt-weapon>(.*?)<\/small>/)?.[1],arm=el.innerHTML.match(/data-bt-armor>(.*?)<\/small>/)?.[1];a.ok(we);a.ok(arm);a.doesNotMatch(el.innerHTML,/<details\b(?![^>]*\bopen\b)/);a.ok(we.includes(x.damage+' '));a.ok(we.includes(x.chip+' '));a.ok(we.includes('Atak dodaje '+x.effort+' '));a.ok(arm.includes('najwyżej '+x.baseStride+' '));}a.equal(A.actors(b).length,4);a.equal(g.campaign.hour,6);
});

test('u: ładunek w kampanii — szkolenie, stan rąk, podanie i brama',()=>{
 const {fixture}=require('../battle/example.cjs');
 function start(trained){
   const input={...fixture(2864413022),missionId:'recover',terrainId:'mill',offerId:'first-recover'};
   const ira=input.units.find(x=>x.id==='ira');
   ira.skills=trained?['relay']:[];
   input.units.push({...ira,id:'olin',name:'Olin',startSlot:1,skills:[],equipment:{weaponId:'bow',armorId:'coat',durability:2}});
   return A.create(input);
 }
 const enter={type:'move',actor:'ira',to:'C4'};
 const relay={type:'relay',actor:'ira',target:'olin',parcel:'ledger'};
 const html=(b,id)=>{
   const e=surface();V.render(e,b,{...media,ui:{btId:b.battleId,btStep:b.step,btSelected:id},send(){},render(){},retreatLines(){return [];}});
   a.doesNotMatch(e.innerHTML,/<details\b(?![^>]*\bopen\b)/);return [...e.innerHTML.matchAll(/<p data-bt-work-reason="[^"]+">([^<]*)<\/p>/g)].map(x=>x[1]).join(' ');
 };
 const before=A.dispatch(start(false),enter);
 a.ok(A.legal(before).some(c=>c.type==='pickup'&&c.actor==='ira'));
 a.ok(!A.legal(before).some(c=>c.type==='relay'&&c.actor==='ira'));
 a.match(html(before,'ira'),/Ta postać nie zna Wolnej ręki/);
 const passed=A.dispatch(A.dispatch(A.dispatch(start(true),enter),relay),{type:'guard',actor:'foe:1'});
 const list=A.legal(passed).filter(c=>c.actor==='olin');
 a.ok(!list.some(c=>['pickup','handoff','deliver'].includes(c.type)));
 const info=html(passed,'olin');
 a.match(K.refusal(passed,A.unit(passed,'olin'),'pickup',{},A.legal(passed)),/Ta postać niesie już jeden ładunek/);
 a.doesNotMatch(info,/Podnieś ładunek/);
 a.match(info,/Ładunek już przekazano w tej rundzie/);
 a.match(info,/Zanieś ładunek do wyjścia swojego oddziału/);
});

test('u: granice zasięgu, ruchu, wyboru aktora, ratunku, powrotu i zaprawy',()=>{
 const {fixture}=require('../battle/example.cjs'),F=require('../battle/field.cjs');
 const start=()=>A.create(fixture(36));
 const explanation=(b,id,type,q)=>K.refusal(b,A.unit(b,id),type,q,A.legal(b));
 const check=(b,id,type,q,text)=>{
   a.ok(!A.legal(b).some(c=>c.actor===id&&c.type===type&&Object.entries(q).every(([k,v])=>c[k]===v)),JSON.stringify({id,type,q,text}));
   a.match(explanation(b,id,type,q),text);
 };
 let b=start(),u=A.unit(b,'lena'),v=A.unit(b,'foe:0');
 // Ustawiona pozycja testowa, nie taśma: łucznik musi być co najmniej dwa pola od celu.
 u.equipment.weaponId='bow';v.at=Object.keys(F.routes(b,u)).find(x=>F.adjacent(u.at,x));
 a.ok(v.at); A.unit(b,'foe:1').at='I7';
 check(b,u.id,'attack',{target:v.id},/za blisko.*2 pola/);
 check(b,u.id,'attack',{target:'foe:1'},/za daleko.*4 pola/);
 check(b,u.id,'move',{to:v.at},/stoi inna postać/);
 check(b,u.id,'move',{to:u.at},/już stoi/);
 check(b,u.id,'move',{to:'I6'},/tylko na sąsiednie pole/);
 check(b,u.id,'move',{to:F.terrain(b).blocked[0]},/nie można przekroczyć/);
 check(b,u.id,'pasteMove',{to:'A5'},/nie niesie pasty/);
 const other=A.unit(b,'miran');
 other.hp=0;other.ready=false;other.at='A1';
 check(b,u.id,'rescue',{target:other.id},/obok powalonego/);
 check(b,other.id,'guard',{},/nie stoi na nogach/);
 b=start();u=A.unit(b,'lena');u.skills=['relieve'];
 check(b,u.id,'relieve',{},/osłonę.*skończył/);
 b.traces.push({id:'test:blocked',owner:'ira',start:'B3',end:u.at,capacity:3,expires:2});
 check(b,u.id,'return',{trace:'test:blocked'},/początku śladu stoi inna postać/);
 check(b,u.id,'return',{trace:'test:gone'},/Nie ma już/);
 b.supply={pasteCarrierId:u.id,pasteUsed:true};
 check(b,u.id,'pasteMove',{to:'A5'},/została już zużyta/);
 b=A.dispatch(start(),{type:'move',actor:'ira',to:'C3'});
 check(b,'lena','guard',{},/Najpierw dokończ/);
 check(b,'ira','move',{to:'D3'},/wykonała już ruch/);
});
