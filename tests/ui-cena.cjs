'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),a=require('node:assert/strict');
const root=path.resolve(__dirname,'..'), A=require(root+'/battle/core.cjs'), F=require(root+'/app/flow.cjs');
const {create}=require(root+'/tools/cli.cjs'),{launch}=require(root+'/tests/rider.cjs');
const {cases,check,replay}=require('./diag/cena-odwrotu.cjs');
if(!process.argv[2])process.argv[2]=root+'/dist/Najemnicy.html';
const out=process.env.NJ_PROOF||fs.mkdtempSync(path.join(os.tmpdir(),'nj-cena-'));
(async()=>{
 for(const size of [[1152,648],[1280,720]])for(const s of cases().filter(s=>!process.env.A43_CASE||s.key===process.env.A43_CASE)){
  const [width,height]=size,folder=path.join(out,width+'-'+s.key);
  const x=await launch(folder,{width,height});x.p.on('pageerror',e=>{throw e;});
  const file=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'nj-a43-')),'entry.json');fs.writeFileSync(file,s.save);
  const cli=create({load:file,seed:0});let g=F.recover(s.save);
  try{
   await x.load(file);
   for(const c of s.orders.slice(0,s.orders.findIndex(c=>c.type==='begin'))){
     const [name,id]=c.type==='closeReport'?['close-report']:['accept',c.offerId];
     await x.c(name,id);cli.step([name,id].filter(Boolean).join(' '));g=F.transition(g,c);
   }
   await x.begin();
   const begin=cli.commands().split('\n').find(l=>/Wejdź|Rozpocznij walkę/i.test(l)).match(/^\s*(\d+)/)[1];
   cli.step(begin);g=F.transition(g,{type:'begin'});
   for(const c of s.orders.slice(s.orders.findIndex(c=>c.type==='begin')+1)){
    if(g.battle.side==='player'){
     const aim=c.target&&A.unit(g.battle,c.target)?.at;
     await x.order({...c,round:g.battle.round,aim});
     const play=c.type==='handoff'?'handoff '+c.target:c.type==='pickup'?'pickup '+c.parcel:c.type==='return'?'return '+c.trace:c.type==='attack'?'attack '+c.actor+' '+aim:c.to?c.to:c.type;
     if(cli.commands().includes('. pick '+c.actor+' :'))cli.step('pick '+c.actor);
     if(c.type==='attack'){cli.step(aim);cli.step('attack');}else cli.step(play);
    }
    g=F.transition(g,c);
   }
   await x.wait('[data-step="'+g.battle.step+'"][data-bt-side=player]');
   const snap=cli.show();await x.click('[data-bt=retreat]');await x.wait('#nj-dialog[open]');
   const dialog=await x.first('#nj-dialog .nj-message').innerText(),cmd=cli.step('retreat');
   const expected=check(g);
   a(expected.left.every(name=>dialog.includes(name)&&dialog.indexOf(name)<dialog.indexOf('Wypłata:')));a(cmd.includes(dialog),JSON.stringify({dialog,cmd}));a(expected.lines.every(line=>dialog.includes(line)));
   const box=await x.first('#nj-dialog').evaluate(e=>{
    const yes=e.querySelector('[data-nj=confirm]'),r=yes.getBoundingClientRect(),p=e.querySelector('.nj-message'),ps=p.getBoundingClientRect();
    return {visible:r.top>=0&&r.right<=innerWidth&&r.bottom<=innerHeight&&ps.top>=0&&ps.bottom<=innerHeight,clip:p.scrollWidth>p.clientWidth||p.scrollHeight>p.clientHeight,focus:document.activeElement?.dataset?.nj};
   });
   a(box.visible&&!box.clip);a.equal(box.focus,'cancel');
   await x.shot('potwierdzenie');
   await x.click('[data-nj=cancel]');cli.step('nie');
   a.equal(cli.show(),snap);await x.wait('[data-step="'+g.battle.step+'"][data-bt-side=player]');
   console.log(JSON.stringify({key:s.key,size,dialog,box,cmd}));
  }finally{await x.close();}
 }
})().catch(e=>{console.error(e);process.exitCode=1;});


