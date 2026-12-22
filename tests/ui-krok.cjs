'use strict';
// Both diaries were independently collected against earlier builds. This is
// a mechanical replay, not an independent playthrough of this variation.
const a=require('node:assert/strict'),p=require('node:path'),fs=require('node:fs');
const dir=p.resolve(__dirname,'..'),out=p.resolve(process.env.NJ_PROOF||fs.mkdtempSync(p.join(require('node:os').tmpdir(),'nj-krok-')));
const F=require(dir+'/app/flow.cjs'),B=require(dir+'/campaign/core.cjs'),A=require(dir+'/battle/core.cjs');
const L=require(dir+'/battle/escort-view.cjs'),{launch}=require(dir+'/tests/rider.cjs'),{create}=require(dir+'/tools/cli.cjs');
process.argv[2]=process.argv[2]||dir+'/dist/Najemnicy.html';
async function replay(label,width,height){
 const folder=p.join(out,label+'-'+width),source=p.resolve(__dirname,label==='03b'?'fixtures/druga-sesja.json':'first-session.json');
 const events=JSON.parse(fs.readFileSync(source,'utf8'));
 let g=F.open(B.create({name:'Pod wspólną banderą',seed:246013,homeMode:'mobile',stewardship:true}));
 const client=await launch(folder,{width,height}),{first,exists,click,p:page,wait}=client;let cli,seen=0,alerts=0,manual=0;
 try{
   for(const c of events){
     const b=g.battle;
     if(c.type==='begin'){
       const f=p.join(folder,'wejscie.json');fs.writeFileSync(f,B.exportSave(g.campaign));
       await client.load(f);await client.begin();
       cli=create({load:f});
       cli.step(cli.commands().split('\n').find(l=>/Wejdź|Rozpocznij walkę/i.test(l)).match(/^\s*(\d+)/)[1]);
     }
     if(b?.side==='enemy')a.deepEqual(c,A.choose(b));
     if(b?.side==='player'){
       await wait('[data-step="'+b.step+'"][data-bt-side=player]');
       const x=first('[data-pick="'+c.actor+'"]');
       if((await x.getAttribute('aria-pressed'))!=='true')await x.click();
       cli.step('pick '+c.actor);
       const dest=c.target?A.unit(b,c.target)?.at:c.to,m=first('[data-hex="'+dest+'"]');
       const before=await first('.bt-field').boundingBox();
       const expected=c.to&&L.project(b,A.unit(b,c.actor),c,L.steps(b));
       if(c.type==='return'&&expected){
         a(cli.commands().includes(expected.detail),cli.commands().split('\n').find(s=>s.includes(c.trace)));
         const tr=first('[data-bt="return"][data-trace="'+c.trace+'"]');
         await tr.hover();
         a.equal((await first('[data-reply-reach]').innerText()).trim(),expected.detail);
         a.equal(await first('[data-escort="'+c.to+'"]').getAttribute('visibility'),'visible');
         a.deepEqual(await first('.bt-field').boundingBox(),before);
         await client.shot('r'+b.round+'-'+b.step+'-slad');
         await first('.bt-head').hover();
         console.log(label,width,'powrót R'+b.round,c.actor,c.to,expected.detail);
       }
       if(c.to&&c.type!=='return'){
         const line=cli.step('?'+c.to);
         const html=await m.getAttribute('aria-label');
         if(expected){
           alerts++;a(html.includes(expected.detail),html);a(line.includes(expected.detail),line);
           await m.hover();
           a.equal((await first('[data-reply-reach]').innerText()).trim(),expected.detail);
           a.equal(await first('[data-escort="'+c.to+'"]').getAttribute('visibility'),'visible');
           const tip=await first('.bt-tip span').innerText();
           a(tip.startsWith(expected.detail),tip);
           a.deepEqual(await first('.bt-field').boundingBox(),before);
           await client.shot('r'+b.round+'-'+b.step+'-'+c.to);
           await first('.bt-head').hover();
           a.equal(await first('[data-escort="now"]').getAttribute('visibility'),'visible');
           await m.focus();
           a.equal(await first('[data-escort="'+c.to+'"]').getAttribute('visibility'),'visible');
           const dim=await first('[data-reply-reach]').evaluate(node=>({w:node.clientWidth,sw:node.scrollWidth,h:node.clientHeight,sh:node.scrollHeight}));
           a(dim.sw<=dim.w+1&&dim.sh<=dim.h+1,JSON.stringify(dim));
           await m.evaluate(e=>e.blur());
           console.log(label,width,'R'+b.round,c.actor,c.to,expected.detail);
         }else a(!line.includes('Po ruchu, przed reakcją:'));
       }
       if(label==='03b'&&b.round===2&&manual===0&&await exists('[data-loss="E5"]')){await first('.bt-head').hover();await client.shot('odciecie');manual++;}
       await client.order({...c,round:b.round,aim:dest});
       if(c.to)cli.step(c.type==='return'?'return '+c.trace:c.to);
       else if(c.type==='attack'){cli.step(dest);cli.step('attack');}
       else if(c.type==='rescue')cli.step('rescue '+c.target);
       else cli.step(c.type);
       seen++;
     }
     g=F.transition(g,c);if(b&&!g.battle)break;
   }
   const r=g.campaign.completed[0];
   a.equal(r.progress.done,3);a.equal(r.rounds,7);a.equal(r.fordSummary.enemyCleared,false);
   a(!!alerts);if(label==='03b')a(manual>0);
   await wait('[data-cp-action=close-report]');
   a(cli.show().includes('Postęp 3 / 3')); console.log(label+' '+width+' OK',seen,alerts,r.fordSummary);
 }finally{await client.close();}
}
(async()=>{await replay('03b',1152,648);await replay('03a',1280,720);})().catch(err=>{console.error(err);process.exitCode=1;});


