'use strict';
// Two portable, real campaign fixtures. Usage: node tests/diag/warta/droga-ui.cjs . output
const fs=require('node:fs'),p=require('node:path'),a=require('node:assert/strict'),D=p.join(__dirname,'tasmy'),r=p.resolve(process.argv[2]||'.'),outDir=p.resolve(process.argv[3]||'przystanek');
const B=require(r+'/campaign/core.cjs'),CLI=require(r+'/tools/cli.cjs'),{launch,cp}=require(r+'/tests/rider.cjs');
process.argv[2]=p.join(r,'dist','Najemnicy.html');
(async()=>{for(const key of (process.env.CASES||'36,40').split(',')){
 const partial=key==='40', medial=partial?'miran':'ira',source=p.join(D,partial?'40-ira-h15.json':'36-ira-h14.json'),dir=p.join(outDir,(process.env.PREFIX||'odbior')+'-'+(process.env.NJ_WIDTH||1280)+'-'+key);
 const t=await launch(dir),c=CLI.create({load:source}),out={key,actions:[],screens:[]};
 const compare=async(tag)=>{const ui=await t.save(tag),f=p.join(dir,tag+'-cli.json');c.step('zapisz '+f);a.deepEqual(ui,JSON.parse(fs.readFileSync(f,'utf8')));return ui.state};
 const read=async(s)=>await t.p.locator(s).count()?await t.first(s).innerText():null;
 const hit=async(s)=>t.first(s).evaluate(e=>{const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;return {visible:e.contains(document.elementFromPoint(x,y)),x,y}});
 const click=async(name,id='')=>{const sel=cp(name,id),loc=t.first(sel);await loc.waitFor({state:'visible'});const old=await hit(sel);if(!old.visible)await loc.scrollIntoViewIfNeeded();a((await hit(sel)).visible);await loc.click();c.step(name+(id?' '+id:''));out.actions.push({name,id,visible:old.visible});};
 const button=async(s,cmd)=>{const loc=t.first(s);await loc.waitFor({state:'visible'});await loc.click();c.step(cmd);out.actions.push({name:cmd});};
 const confirm=async()=>{if(await t.first('[data-nj=confirm]').isVisible())await button('[data-nj=confirm]','tak');};
 const finish=async()=>{c.step('dojazd');await t.wait('[data-nj=step]');};
 const offersel='[data-cp-offer^="relief-"]';
 const plan='[data-nj-plan] .ps-explain';
 try{
 await t.load(source);a.equal(await t.p.locator('[data-road-role]').count(),1);const start=await compare('00-start'),h=start.hour;
 await click('deck');await click('house-refuel');
 if(partial){await click('hire-scene');await click('hire','runa');await click('map');await click('deck');}
 await click('jobs','stay:lena');await confirm();if(partial){await click('jobs','stay:ira');await confirm();}
 await click('jobs','stay:'+medial);await confirm();
 if(partial){await click('jobs','level:care:0');await confirm();}
 await click('map');await click('house-route');await click('house-target','mill');
 if(!partial){out.full=await read(plan);a.match(out.full,/Ira.*Lena.*8 h/);}
 await click('move-house-paused','mill');
 if(partial){
  for(let i=0;i<2;i++)await button('[data-nj=step]','step');
  await click('deck');await click('jobs','level:care:2');await confirm();await click('map');await click('house-route');
  out.short=await read(plan);a.match(out.short,/Miran.*Ira.*6 z brakujących 8 h/);
  await t.shot('01-szesc-z-osmiu');
 }
 const launched=await compare('02-wyslany');
 a.equal(launched.home.travel.to,'mill');a.equal(launched.undertaking,null);a.equal(B.living(launched).length,1);
 await click('contracts-tab');
 // Do not select Lista or use the destination marker; the new shortcut must come from the relief card.
 const relief=t.first(offersel);await relief.waitFor({state:'visible'});out.relief=await relief.getAttribute('data-cp-offer');
 const note=await read(offersel+' [data-cp-meet-home]');const q=B.preview(launched,{type:'travel',to:'mill'}),eta=launched.hour+q.hours,house=h+8;
 a.match(note,new RegExp('dom o '+house+', oddział o '+eta+' \\('+q.rations+' racji\\)'));
 out.note=note;out.road=q;await t.shot('03-skrot-pod-Pomoca');
 await click('travel','mill');await finish();
 const waiting=await compare('04-czekanie');a.equal(waiting.hour,eta);a.equal(waiting.place,'mill');a.equal(waiting.undertaking,null);
 a(waiting.home.travel);a.deepEqual(waiting.home.crew,launched.home.crew);a.equal(B.living(waiting).length,1);a.equal(waiting.rescue.attempts,start.rescue.attempts);
 out.waitNote=await read('[data-cp-meet-home]');a(out.waitNote.includes('Oddział na miejscu. Dom dotrze o '+house+'.'));
 await t.shot('04-na-miejscu-bez-domu');await click('deck');a.equal(await t.exists(cp('jobs','join:'+medial)),false);
 await click('pause');await finish();const touched=await compare('05-spotkanie');
 a.equal(touched.hour,house);a.equal(touched.home.place,'mill');a.equal(touched.undertaking,null);a.equal(B.living(touched).length,1);
 if(partial){a.equal(touched.roster.ira.hp,1);a.equal(touched.home.jobs.care.ira,6);}
 else a.equal(touched.roster.lena.hp,10);
 if(!await t.exists('[data-crew-home]')) await click('deck');
 await click('jobs','join:'+(partial?'ira':'lena'));await confirm();await click('jobs','join:'+medial);await confirm();
 const team=await compare('06-dobor');a.equal(B.living(team).length,3);a.equal(team.undertaking,null);
 await click('map');if(!await t.exists(cp('accept','first-recover'))){if(!await t.exists(cp('select-offer','first-recover')))await click('contracts-tab');await click('select-offer','first-recover');}
 await click('accept','first-recover');const accepted=await compare('07-umowa');a.equal(accepted.undertaking.offerId,'first-recover');
 out.final={h:accepted.hour,bonus:accepted.undertaking.early,field:B.living(accepted).map(u=>[u.id,u.hp]),reserve:accepted.home.crew,m:accepted.gold,r:accepted.rations};
 console.log(JSON.stringify(out));
 }catch(e){await t.shot('blad');console.log(JSON.stringify({...out,error:e.stack,screen:(await t.p.locator('body').innerText()).slice(-3700)}));process.exitCode=1;}
 finally{await t.close();}
}})();
