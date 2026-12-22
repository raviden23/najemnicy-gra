'use strict';
const B=require('../core.cjs'),R=require('./b3.cjs');
function compareLoads(){
 const initial=R.issue(R.fresh(246013),R.hire('ira'),R.hire('olin'));
 const atBank=R.shortFord(R.go(initial,'southern-ford')).state;
 const raw=B.exportSave(atBank);
 function pass(standard){
   let c=B.importSave(raw);
   if(!standard) c=R.issue(c,{type:'swap',id:'lena',other:'miran',kind:'armor'},
     {type:'swap',id:'olin',other:'ira',kind:'armor'});
   const t=R.makeFight(R.go(c,'salt-return'));
   const go=(k,a,d)=>{t.act(x=>x.type===k&&x.actor===a&&(!d||x.to===d||x.target===d||x.parcel===d));t.ai();};
   go('move','olin','D5');go('pickup','olin','barrel');
   go('move','lena','C5');go('guard','lena');
   go('guard','ira');go('guard','miran');
   const returns=t.orders().filter(x=>x.type==='return'&&x.actor==='olin');
   if(standard){go('return','olin','B5');go('deliver','olin');}
   else {go('handoff','olin','lena');go('move','lena','B5');go('deliver','lena');}
   t.cmd({type:'retreat'});return {...t.finish(),returns};
 }
 return {atBank,heavyLight:pass(true),doubleMedium:pass(false)};
}
if(require.main===module){
 const fs=require('node:fs'),path=require('node:path');
 const r=compareLoads();
 const output=Object.fromEntries(['heavyLight','doubleMedium'].map(k=>[k,{state:R.summary(r[k].state),commands:r[k].commands,returns:r[k].returns}]));
 if(process.argv.includes('--write')){
   fs.writeFileSync(path.join(__dirname,'B4-loads-start.json'),B.exportSave(r.atBank)+'\n');
   fs.writeFileSync(path.join(__dirname,'B4-loads-results.json'),JSON.stringify(output,null,2)+'\n');
 }else process.stdout.write(JSON.stringify(output,null,2)+'\n');
}
module.exports={compareLoads};
