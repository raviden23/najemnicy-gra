'use strict';
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict');
const {launch}=require('./rider.cjs'),{create}=require('../tools/cli.cjs');
const A=require('../battle/core.cjs'),R=require('../battle/reply.cjs'),history=require('./diag/ostatni-krok.cjs').run();
const tag='powtorka',isNew=true;
const here=process.env.NJ_PROOF||fs.mkdtempSync(path.join(require('node:os').tmpdir(),'nj-ostatni-'));
fs.mkdirSync(here,{recursive:true});const filename=path.join(here,'przed.json');fs.writeFileSync(filename,history.save);
const metrics=(p)=>p.evaluate(()=>{
 const e=s=>document.querySelector(s), rect=n=>{const r=n?.getBoundingClientRect();return r&&[r.x,r.y,r.width,r.height].map(x=>Math.round(x*100)/100);};
 const inside=n=>{if(!n)return null;const p=e('.bt-panel').getBoundingClientRect(),r=n.getBoundingClientRect(),at=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
  return r.top>=p.top&&r.bottom<=Math.min(p.bottom,innerHeight)&&!!at&&n.contains(at);};
 const wrap=(s)=>{const n=e(s);if(!n)return null;const t=document.createRange();t.selectNodeContents(n);return [...t.getClientRects()].map(r=>[r.y,r.bottom]);};
 const counts=e('.bt-chances'),fight=e('[data-bt=attack]'),guard=e('[data-bt=guard]'),reply=e('[data-reply-body]');
 return {field:rect(e('.bt-field')),hex:rect(e('[data-hex="E4"] polygon')),traces:!!e('.bt-trace-list'),
  effort:e('[data-attack-effort]')?.innerText,math:wrap('[data-attack-effort] small'),
  reply:reply?.innerText,forecast:!!reply&&reply.scrollHeight<=reply.clientHeight+1,
  odds:counts&&[...counts.querySelectorAll('strong')].map(n=>n.textContent),fitOdds:!counts||counts.scrollWidth<=counts.clientWidth,
  attack:inside(fight),guard:inside(guard),rescue:inside(e('[data-bt=rescue]')),geometry:[rect(fight),rect(guard)]};
});
(async()=>{
 for(const [width,height] of [[1152,648],[1280,720]]){
  const x=await launch(path.join(here,String(width)),{width,height});const cli=create({load:filename,seed:0}),rows=[];
  try{
   await x.load(filename);await x.begin();
   cli.step(cli.commands().split('\n').find(l=>/Wejdź|Rozpocznij walkę/i.test(l)).match(/^\s*(\d+)/)[1]);
   for(const t of history.rows){
    const c=t.c,b=t.before;
    await x.wait('[data-step="'+t.step+'"][data-bt-side=player]');
    if(!await x.exists('[data-pick="'+c.actor+'"][aria-pressed=true]'))await x.click('[data-pick="'+c.actor+'"]');
    if(cli.commands().includes('. pick '+c.actor+' :'))cli.step('pick '+c.actor);
    const plain=await metrics(x.p),aim=c.target&&A.unit(b,c.target)?.at;
    if(t.frame===64){
     await x.click('[data-nj=help]');await x.wait('#nj-dialog[open]');
     const d=x.first('#nj-dialog[open]'),help=await d.innerText(),consoleHelp=cli.step('instrukcja battle');
     await x.shot('pomoc');
     for(const v of [help,consoleHelp]){
      for(const part of ['Lista z młyna · 1/2 · runda 4/7','Wypłata: 12 mon.','B3','C1','zginie','−5 pp','Najpóźniej: 45'])a(v.includes(part),part+'\n'+v);
      a.doesNotMatch(v,/rodzin|F2/);
     }
     const top=await d.evaluate(el=>[...el.querySelectorAll('.nj-instruction')].slice(0,4).map(node=>Math.floor(node.getBoundingClientRect().bottom)));
     a.equal(top.length,4);a(top[1]<=height,JSON.stringify(top));console.log(JSON.stringify({width,pomoc:top}));
     await x.p.keyboard.press('Escape');await x.wait('[data-step="'+t.step+'"][data-bt-side=player]');
     a.deepEqual((await metrics(x.p)).hex,plain.hex);
    }
    let targeted=null;
    if(c.type==='attack'){
     if(t.frame===77&&isNew){const n=x.first('[data-hex="'+aim+'"]');await n.focus();await n.press('Enter');}
     else await x.click('[data-hex="'+aim+'"]');
     cli.step(aim);
     targeted=await metrics(x.p);
     const cliState=cli.show();
     a.deepEqual(targeted.odds,['full','graze','miss'].map(k=>t.plan.odds[k]+'%'));
     a(targeted.fitOdds);
     const forecast=R.attackLine(b,c).body;
     if(isNew&&[31,61,66,73,75,77].includes(t.frame)){
      a.equal(targeted.reply,forecast);a(targeted.forecast,JSON.stringify(targeted));for(const line of forecast.split('\n'))a(cliState.includes(line));
     }
     if(isNew&&[66,73,77].includes(t.frame)){
      a(targeted.effort.includes('zadyszka −8 · hart −5 pp'));a(cliState.includes('zadyszka −8 · hart −5 pp'));
      a(new Set(targeted.math.map(r=>r[0])).size===1);
     }
     if(isNew&&t.frame===77){
      a(targeted.attack&&targeted.guard,JSON.stringify(targeted));
      await x.first('[data-bt=guard]').click({trial:true});
      await x.first('[data-bt=attack]').click({trial:true});
      // Three independent lines stress layout only. No injected outcomes or AI in the live test.
      const stress=await x.first('[data-reply-body]').evaluate(el=>{
       const old=el.textContent;el.textContent='Pełne: następna runda\nMuśnięcie: Rójka · atak → Miran\nPudło: Płotka · atak → Dobek';
       const fits=el.scrollHeight<=el.clientHeight+1;el.textContent=old;return fits;
      });
      a(stress);
     }
     if([31,37,43,66,73,75,77].includes(t.frame))await x.shot('cel-'+t.frame);
     await x.click('[data-bt=attack]');cli.step('attack');
    }else if(c.to){
     if(t.frame===29&&isNew){
      await x.first('[data-hex="'+c.to+'"]').hover();
      const f=await metrics(x.p);a.deepEqual(f.field,plain.field);a.deepEqual(f.hex,plain.hex);
      await x.shot('ruch-29');
     }
     await x.click('[data-hex="'+c.to+'"]');cli.step(c.to);
    }else{
     let sel='[data-bt='+c.type+']',cmd=c.type;
     if(c.type==='pickup'){sel+='[data-parcel='+c.parcel+']';cmd+=' '+c.parcel;}
     if(c.type==='rescue'){sel+='[data-id='+c.target+']';cmd+=' '+c.target;}
     if(t.frame===78&&isNew)a(plain.rescue&&plain.guard,JSON.stringify(plain));
     if([41,51,78].includes(t.frame))await x.shot('rozkaz-'+t.frame);
     await x.click(sel);cli.step(cmd);
    }
    rows.push({frame:t.frame,plain,targeted});
   }
   await x.wait('.cp-result');const r=await x.first('.cp-result').innerText();a.match(r,/1\s*\/\s*2/);a.match(r,/12/);
   a.match(cli.show(),/Częściowy sukces/);
   await x.shot('otrzymane');
   for(const screen of [r,cli.show()])a(screen.replace(/\s+/g,' ').includes(history.receipt),screen);
   const out=await x.save('po');a.deepEqual(out.state,history.result);
   if(isNew){
    const view=new Set(rows.map(t=>JSON.stringify([t.plain.field,t.plain.hex])));
    a.equal(view.size,1,JSON.stringify([...view]));
    a(rows.some(t=>t.plain.traces)&&rows.some(t=>!t.plain.traces));
   }
   console.log(JSON.stringify({tag,width,height,rows,result:r}));
  }finally{await x.close();}
 }
})().catch(e=>{console.error(e);process.exitCode=1;});

