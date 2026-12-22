'use strict';
// Jedno ciągłe przejście dyżur → wyposażenie → umowa → rozliczenie, bez iniekcji.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {first,standard}=require('./diag/dyzur.cjs'),{launch}=require('./rider.cjs'),B=require('../campaign/core.cjs'),cli=require('../tools/cli.cjs');
const here=process.env.NJ_PROOF||fs.mkdtempSync(path.join(os.tmpdir(),'nj-poranek-'));
const initial=path.join(__dirname,'fixtures/cut/01-lekcja-bez-nauczyciela.json');
const wanted=first('shift',standard).state();
const commands='map;deck;jobs join:dobek;jobs stay:nera;jobs level:teach:2;jobs level:care:1;step;step;step;step;step;step;step;step;step;step;step;step;jobs join:miran;jobs join:lena;jobs join:nera;tak;prepare;repair nera;pick-prep dobek;repair dobek;pick-prep lena;slot 0;pick-prep dobek;slot 1;pick-prep miran;slot 3;pick-prep nera;slot 5;swap-armor lena;deck;map;accept first-recover;dojazd;begin;C4;relay dobek ledger;pick dobek;return trace:1;deliver;retreat;tak'.split(';');
function checkCLI(){
 const g=cli.create({load:initial});
 for(const cmd of commands)g.step(cmd);
 const data=path.join(here,'koniec-'+Date.now()+'.json');g.save(data);
 assert.deepEqual(B.importSave(fs.readFileSync(data,'utf8')),wanted);
 console.log(g.show().slice(0,290));
}
async function test(width,height){
 const q=await launch(path.join(here,String(width)),{width,height}),{p,c,cp,wait,save,shot,click}=q;
 let current='';
 try{
  await q.load(initial);
  for(const full of commands){
   current=full;
   const [kind,key]=full.split(' ');
   if(kind==='tak')await click('[data-nj=confirm]');
   else if(kind==='step')await click('[data-nj=step]');
   else if(kind==='dojazd')await wait(cp('begin'));
   else if(kind==='begin')await q.begin();
   else if(kind==='C4')await click('[data-hex=C4]');
   else if(kind==='pick')await click('[data-pick=dobek]');
   else if(kind==='relay')await click('[data-bt=relay][data-id=dobek]');
   else if(kind==='return')await click('[data-bt=return][data-trace="trace:1"]');
   else if(kind==='deliver'||kind==='retreat')await click('[data-bt='+kind+']');
   else await c(kind,key);
   if(full==='jobs level:care:1'){
     await shot('dyzur');
     const job=B.preview(B.importSave(JSON.stringify(await save('dyzur'))),{type:'jobs'});
     assert.deepEqual(job.tasks.filter(t=>!t.reason).map(t=>t.workers),[['nera','miran'],['tola','lena']]);
   }
   if(full==='accept first-recover')await shot('droga');
   if(full==='relay dobek ledger')await shot('nauka');
  }
  await wait(cp('close-report'));await shot('wynik');
  const result=B.importSave(JSON.stringify(await save('wynik')));
  assert.deepEqual(result,wanted);
  console.log(width,result.hour,result.gold,result.rations,result.completed.at(-1).progress);
 }catch(error){
   console.error('przy',current,await p.locator('body').innerText().then(x=>x.slice(0,300)));await shot('blad');throw error;
 }finally{await q.close();}
}
(async()=>{fs.mkdirSync(here,{recursive:true});checkCLI();await test(1280,720);await test(1152,648);console.log(here);})().catch(e=>{console.error(e);process.exitCode=1});

