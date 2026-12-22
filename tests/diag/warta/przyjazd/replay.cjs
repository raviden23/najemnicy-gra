'use strict';
// node replay.cjs <rozpakowane źródła> <nowy katalog na wyniki>
const fs=require('node:fs'),p=require('node:path'),a=require('node:assert/strict'),r=p.resolve(process.argv[2]),out=p.resolve(process.argv[3]||'przyjazd-wyniki');
const {launch,cp}=require(r+'/tests/rider.cjs'),CLI=require(r+'/tools/cli.cjs'),F=require(r+'/app/flow.cjs');
process.argv[2]=p.join(r,'dist','Najemnicy.html');
const sel='.cp-offer-card[data-cp-offer="first-recover"]';
(async()=>{for(const k of process.env.ONLY?.split(',')||['014','doplata']){
 const late=k==='doplata',file=p.join(__dirname,k+'.json'),dir=p.join(out,k),t=await launch(dir),cli=CLI.create({load:file}),log=[],z={k,log};
 const hit=async s=>await t.first(s).evaluate(e=>{const b=e.getBoundingClientRect(),pts=[.1,.5,.9].map(k=>e.contains(document.elementFromPoint(b.left+b.width*k,b.top+b.height/2)));return {top:b.top,bottom:b.bottom,ok:pts.every(Boolean)};});
 const text=async s=>t.first(s).innerText();
 const click=async(name,id='')=>{
  const s=cp(name,id);await t.wait(s);const h=await hit(s);a(h.ok,[name,id,h.top,h.bottom].join(' '));
  await t.click(s);cli.step(name+(id?' '+id:''));
  log.push([name,id,h]);
 };
 const save=async n=>{const aui=await t.save(n),f=p.join(dir,n+'-cli.json');cli.step('zapisz '+f);a.deepEqual(aui,JSON.parse(fs.readFileSync(f)));return aui;};
 const geometry=async s=>t.first(s).evaluate(e=>{
  const clip=e.closest('.cp-offers'),range=new Range();range.selectNodeContents(e);
  return {scroll:clip?.scrollTop,clip:clip?.getBoundingClientRect().bottom,rects:[...range.getClientRects()].map(b=>({top:b.top,bottom:b.bottom,
   hit:[.04,.50,.96].map(f=>e.contains(document.elementFromPoint(b.left+b.width*f,b.top+b.height/2)))}))};
 });
 try{
  await t.load(file);z.note=await text(sel+' .cp-house-away');z.noteGeometry=await geometry(sel+' .cp-house-away');z.commands=cli.step('stan');
  const start=(await save('00-przed')).state;const startFuel=start.home.fuel;
  a.equal(start.undertaking.early,late);a.match(z.note,new RegExp('6 paliwa.*o '+(late?26:34)+'.*Umowa zostaje'));
  a.match(z.note,/opcjonalny ślad.*dla obu stron/i);a(z.noteGeometry.rects.length&&z.noteGeometry.rects.every(t=>t.hit.every(Boolean))&&!z.noteGeometry.scroll);
  if(late){a.match(z.note,/przepadnie dopłata \+7/);a.match(z.commands,/przepadnie dopłata \+7/);}
  z.beforeButtons=await Promise.all([hit(cp('house-route')),hit(cp('begin'))]);a(z.beforeButtons.every(b=>b.ok));
  a(!(await t.exists(cp('begin-wheel'))));await t.shot('00-przed');
  await click('house-route');await click('house-target','mill');await click('move-house-paused','mill');
  const left=(await save('01-wyslano')).state;a.equal(left.hour,start.hour);a.equal(left.home.fuel,startFuel-6);a(left.home.travel);a(!left.pending);a.equal(left.undertaking.offerId,'first-recover');
  await click('pause');cli.step('dojazd');await t.p.waitForFunction(sel=>document.querySelector(sel)?.textContent.includes('Puść czas'),cp('pause'));
  await click('contracts-tab');
  const dock=await save('02-przyjazd');a.equal(dock.state.hour,late?26:34);a.equal(dock.state.home.fuel,startFuel-6);a(!dock.state.home.travel&&!dock.state.pending);a.equal(dock.state.undertaking.offerId,'first-recover');
  z.arrival={hour:dock.state.hour,cash:dock.state.gold,food:dock.state.rations,fuel:dock.state.home.fuel,oldEarly:dock.state.undertaking.early};
  z.choice=await text(sel+' [data-mill-brief]');a.match(z.choice,/dla obu stron/i);a.match(z.choice,/bez paliwa/i);
  z.buttons=await Promise.all([hit(cp('begin')),hit(cp('begin-wheel')),hit(cp('leave-offer'))]);a(z.buttons.every(b=>b.ok));await t.shot('02-dwa-wejscia');
  const god=F.recover(JSON.stringify(dock)),g=F.transition(god,{type:'begin',...(late?{}:{houseTrace:true})});
  a.equal(!!g.campaign.pending.houseTrace,!late);a.equal(g.campaign.undertaking.early,false);
  await click(late?'begin':'begin-wheel');await t.wait('[data-bt-side=player][data-bt-round="1"]');await t.shot('03-R1');
  await t.order({type:'retreat',round:1});cli.step('retreat');cli.step('tak');
  await t.wait(cp('home-from-report')+','+cp('services-from-report')+',[data-cp-scene="report"]');
  const end=(await save('04-kontrolny-odwrot')).state;
  a.equal(end.home.fuel,startFuel-6);a.equal(end.completed.at(-1).progress.done,0);
  a.equal(end.completed.at(-1).punctual,0);
  z.after={hour:end.hour,fuel:end.home.fuel,marks:end.completed.at(-1).progress};
 }catch(e){z.error=e.stack;z.body=(await t.p.locator('body').innerText()).slice(-3500);await t.shot('blad');process.exitCode=1;}finally{await t.close();}
 console.log(JSON.stringify(z));
}})().catch(e=>{console.error(e);process.exitCode=1});
