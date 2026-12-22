const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict');
const root=path.resolve(process.argv[2]||'.'),F=require(root+'/app/flow.cjs'),A=require(root+'/battle/core.cjs'),B=require(root+'/campaign/core.cjs');
const get=k=>fs.readFileSync(path.join(__dirname,k+'.json'),'utf8').trim();
for(const [id,prefix,tape] of [['D6','D6-pre','D6-walka-rozkazy'],['jak-D6','D6-po','jak-D6-rozkazy'],['kolejnosc','D6-po','kolejnosc-rozkazy']]){
 let g=F.recover(get(prefix));let ai=0;
 for(const c of JSON.parse(get(tape))){
  if(g.battle?.side==='enemy'){a.deepEqual(A.choose(g.battle),c);ai++;}
  g=F.transition(g,c);
 }
 a.equal(B.exportSave(g.campaign),get(id+'-po'));
 const r=g.campaign.completed.at(-1);
 console.log(id,ai,r.outcome,r.progress.done+'/'+r.progress.total,r.payout,r.hour);
}
