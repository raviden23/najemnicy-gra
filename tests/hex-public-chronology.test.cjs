'use strict';
const {test}=require('node:test'),a=require('node:assert/strict');
const {create}=require('../tools/przeprawa.cjs');
const {boot}=require('../app/hex-screen.cjs');
const {moraleScene}=require('../app/hex-scene.cjs');
class Element{
 constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.style={};this.attrs={};this.textContent='';}
 append(n){this.children.push(n);}replaceChildren(){this.children=[];}
 setAttribute(k,v){this.attrs[k]=v;}addEventListener(k,fn){if(k==='click')this.click=fn;}
 querySelector(){return null;}
}
const all=n=>[n,...n.children.flatMap(all)], title='Zmiany rozkazów oddziałów';
const living=f=>f.units.filter(u=>u.hp>0&&!u.retreated&&!u.escaped).map(u=>u.id).sort();
const queueIds=f=>[...new Set(f.queue.map(x=>x.id))].sort();
test('Zwykła kolejka pokazuje wszystkie żywe osoby obu stron bez dodawania aktywacji',()=>{
 for(const scenario of [undefined,'heksy-85','heksy-93','heksy-102']){
  const g=create({scenario,seed:36}), before=g.fact(), journal=g.audit();
  a.deepEqual(queueIds(before),living(before));
  a.equal(before.queue[0].id,before.active);
  a.ok(before.queue.every((e,i,rows)=>!i||e.tick>=rows[i-1].tick));
  const text=g.show().split('\n').find(l=>l.startsWith('Kolejka:'));
  for(const id of living(before))a.ok(text.includes(id+' ('),id);
  g.commands();g.show();g.fact();a.deepEqual(g.audit(),journal);a.deepEqual(g.fact(),before);
 }
});
test('Naturalny finał pokazuje każdą prawdziwą zmianę raz, chronologicznie i tak samo w CLI i HTML',()=>{
 const prev=global.document;global.document={createElement:t=>new Element(t)};
 try{
  const root=new Element('main'), cli=create({scenario:'heksy-102',seed:36}),html=boot({root,scenario:moraleScene,seed:36});
  a.deepEqual(html.fact(),cli.fact());
  const starting=all(root).filter(n=>n.tag==='li');
  for(const id of living(cli.fact()))a.ok(starting.some(n=>n.textContent.startsWith(id+' ·')));
  a.ok(!cli.show().includes(title));a.ok(!all(root).some(n=>n.attrs['aria-label']===title));
  for(let i=0;i<100&&!cli.fact().finish;i++){
   const end=cli.actions().find(c=>c.type==='end');a.ok(end);
   const id=cli.idFor(end),button=all(root).find(n=>n.dataset.order===String(id));a.ok(button);
   button.click();all(root).find(n=>n.dataset.confirm==='true').click();cli.step(id);
   a.deepEqual(html.fact(),cli.fact());
  }
  const f=cli.fact();a.ok(f.finish);a.deepEqual(f.queue,[]);
  const events=f.events.filter(e=>e.type==='groupOrder');a.ok(events.length>2);
  const wanted=events.map(e=>'Chwila '+e.tick+': '+cli.explain(e));
  const endView=cli.show().split('\n');
  a.deepEqual(endView.slice(endView.indexOf(title+':')+1),wanted);
  const section=all(root).find(n=>n.attrs['aria-label']===title);a.ok(section);
  a.deepEqual(section.children.filter(x=>x.tag==='p').map(x=>x.textContent),wanted);
  for(const event of events)a.equal(endView.filter(l=>l==='Chwila '+event.tick+': '+cli.explain(event)).length,1);
 }finally{global.document=prev;}
});
