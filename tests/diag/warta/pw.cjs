'use strict';
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict');
const root=path.resolve(process.argv[2]||'.'),out=path.resolve(process.argv[3]||'pw');
const F=require(root+'/app/flow.cjs'),A=require(root+'/battle/core.cjs'),B=require(root+'/campaign/core.cjs'),{create}=require(root+'/tools/cli.cjs');
process.argv[2]=root+'/dist/Najemnicy.html';
const {launch,cp}=require(root+'/tests/rider.cjs');
const name='Pod innym dachem',badge='[data-road-care]';
const hours=s=>s.hour;
function metrics(sel){return [ ...document.querySelectorAll(sel)].map(e=>{
 const r=e.getBoundingClientRect(),R=document.createRange();R.selectNodeContents(e);
 const text=[...R.getClientRects()].filter(t=>t.width>0&&t.height>0);
 function valid(k){for(let el=e;el&&el!==document.body;el=el.parentElement){const cs=getComputedStyle(el),b=el.getBoundingClientRect();
   if(/auto|scroll|clip|hidden/.test(cs.overflowY)&&(k.top<b.top-1||k.bottom>b.bottom+1))return false;
   if(/auto|scroll|clip|hidden/.test(cs.overflowX)&&(k.left<b.left-1||k.right>b.right+1))return false;
 }
 return k.left>=0&&k.right<=innerWidth+1&&k.top>=0&&k.bottom<=innerHeight+1;}
 return {text:e.innerText,fit:text.length>0&&text.every(valid),clipped:e.scrollWidth>e.clientWidth+1,xy:[r.x,r.y,r.width,r.height],hit:!!e.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2)),parent:e.closest('[data-cp-result-unit]')?.dataset.cpResultUnit,title:e.title};
});}
async function run(seed,width,height){
 const id=seed+'-ira',dir=path.join(out,width+'-'+seed);
 const q=await launch(dir,{width,height});const {p,c,wait,exists,shot}=q,cli=create({seed,name});
 const era=new Date('2026-12-15T12:00:00Z');let g=F.open(B.create({name,seed,homeMode:'mobile',stewardship:true,settlement:'crew'})),evidence=[],last;
 const ui=async(action,arg)=>{
  const k=[action,arg].filter(Boolean).join(' ');
  await c(action,arg);cli.step(k);
 };
 const map=async()=>{if(!await exists('[data-cp-scene=map]'))await ui('map');};
 const deck=async()=>{if(!await exists('[data-jobs-panel]')&&await exists(cp('deck')))await ui('deck');};
 const reportSaved=async(tag)=>{const s=await q.save(tag);a.deepEqual(s.state,g.campaign);};
 async function go(c0){const {type,id,to,offerId}=c0,b=g.battle;last=c0;
  if(b){if(b.side==='enemy'){a.deepEqual(A.choose(b),c0);}
    else{
     a(A.legal(b).some(u=>JSON.stringify(u)===JSON.stringify(c0)));
     await wait('[data-step="'+b.step+'"][data-bt-side=player]');
     const aim=c0.target&&A.unit(b,c0.target).at;
     if(type==='rescue'){
      if(!await exists('[data-pick="'+c0.actor+'"][aria-pressed=true]'))await q.click('[data-pick="'+c0.actor+'"]');
      const sel='[data-bt=rescue][data-id="'+c0.target+'"]';const m=await p.evaluate(metrics,sel);
      await shot('ratunek-'+b.step);
      a.equal(m.length,1);a(m[0].fit&&!m[0].clipped,JSON.stringify(m));
      await q.first(sel).click({trial:true});evidence.push({type:'rescue',r:b.round,k:b.step,html:m,cli:cli.commands().split('\n').filter(l=>l.includes('rescue '+c0.actor+' '+aim))});
     }
     await q.order({...c0,aim});const k=[type,c0.actor,c0.target?aim:c0.to,c0.parcel,c0.trace].filter(Boolean).join(' ');
     cli.step(k);
     for(let i=0;i<20&&await exists('[data-bt-side=enemy]');i++)await p.clock.runFor(280);
    }
  }else if(type==='hire'){await ui('hire',id);await map();}
  else if(type==='moveHome'){await map();await ui('house-route');await ui('house-target',to);await ui('move-house-paused',to);}
  else if(type==='accept'){await map();if(await exists(cp('contracts-tab')))await ui('contracts-tab');if(!await exists(cp('accept',offerId)))await ui('select-offer',offerId);await ui('accept',offerId);}
  else if(type==='tick'){
   for(let i=0;i<c0.hours;i++){await p.clock.runFor(480);cli.step('tick 1');}
  }else if(type==='pause')await ui('pause');
  else if(type==='begin'){await q.begin();cli.step('begin');}
  else if(type==='closeReport'){await ui('close-report');}
  else if(type==='houseRefuel'){await map();await ui('deck');await ui('house-refuel');}
  else if(type==='swapHome'){await deck();await ui('jobs','stay:'+c0.stay);}
  else throw Error(type);
  g=F.transition(g,c0);
 }
 try{
 await p.clock.install({time:era});await p.clock.pauseAt(new Date(era.getTime()+60000));
 await q.start({seed,name,homeMode:'mobile',stewardship:true});
 const orders=require('./tasmy/'+id+'-first.json');for(const t of orders.slice(0,-1))await go(t);
 await wait('[data-cp-scene=report]');await reportSaved('raport');
 const medic=seed===36?'ira':'miran',m=await p.evaluate(metrics,badge),report=cli.show();
 a.deepEqual(m.map(x=>x.parent),[medic]);a.match(report,/Ratunek · opieka w drodze/);
 await shot('raport');
 evidence.push({type:'report',m,buttons:await p.evaluate(metrics,'[data-cp-action=close-report],[data-cp-action=care-from-report]'),cli:report});
 await go(orders.at(-1));if(!await exists(cp('prepare')))await map();await ui('prepare');await ui('pick-prep',medic);
 const prep=await p.evaluate(metrics,badge);a.equal(prep.length,1);a.match(cli.show(),/Po ratunku w walce może leczyć inną osobę/);await shot('przygotowanie');evidence.push({type:'prep',m:prep,buttons:await p.evaluate(metrics,'[data-cp-action=slot],[data-cp-action=repair]'),cli:cli.show()});
 if(seed===40){
  await map();await go({type:'houseRefuel'});
  for(const k of ['lena','ira','miran'])await go({type:'swapHome',stay:k});
  await map();await go({type:'moveHome',to:'mill',pause:true});await ui('deck');
  const get=()=>B.preview(g.campaign,{type:'jobs'});
  const j=get();a.deepEqual([j.onRoad.lead,j.onRoad.target],['miran','ira']);
  const f=await p.locator('[data-worker=ira]').innerText(),l=await p.locator('[data-worker=lena]').innerText(),doc=cli.show();
  a.match(f,/odzyskuje siły/);a.doesNotMatch(l,/odzyskuje siły/);a.match(doc,/Miran 10\/10 PŻ · ratunek Izba · leczy · Ira/);a.match(doc,/Miran → Ira/);
  await shot('dwie-pacjentki');
  evidence.push({type:'care',j,f,l,cli:doc,html:await p.evaluate(metrics,'[data-worker=ira],[data-worker=lena],[data-worker=miran]')});
  const oneHour=async()=>{await q.click('[data-nj=step]');cli.step('step');g=F.transition(g,{type:'waitHour'});};
  await oneHour();await reportSaved('jedna-opieka');a.equal(g.campaign.home.jobs.care.ira,1);a.equal(g.campaign.home.jobs.care.lena,undefined);
  await shot('pierwsza-godzina');
  for(let i=1;i<8;i++)await oneHour();
  await reportSaved('przyjazd');a.equal(g.campaign.roster.ira.hp,10);a.equal(g.campaign.roster.lena.hp,1);
  a.equal(g.campaign.home.jobs.care.lena,undefined);
  const cfile=path.join(dir,'cli-przyjazd.json');cli.save(cfile);a.deepEqual(JSON.parse(fs.readFileSync(cfile)).state,g.campaign);
  await shot('przyjazd');
 }
 fs.writeFileSync(path.join(dir,'dowod.json'),JSON.stringify(evidence,null,2));
 }catch(e){console.error({seed,width,last,clock:hours(g.campaign),visible:(await p.locator('body').innerText()).slice(0,2000),cli:cli.commands()});await shot('blad');throw e;}
 finally{await q.close();}
}
(async()=>{for(const [w,h] of [[1152,648],[1280,720]])for(const seed of [36,40])if((!process.env.SEED||String(seed)===process.env.SEED)&&(!process.env.WIDTH||String(w)===process.env.WIDTH))await run(seed,w,h);})().catch(e=>{console.error(e);process.exitCode=1;});
