'use strict';
const assert=require('node:assert/strict'),{run}=require('./reakcja.cjs');
for(const job of ['first-ford','southern-ford']){
 const score={job,paired:0,fullVsMissWinChanges:0,fullVsMissDeathChanges:0,missing:0};
 const start=Number(process.argv[4])||1;
 const count=Number(process.argv[5])||100;
 for(let i=start;i<start+count;i++){
  const x=run(i,job,process.argv[3]||'lateBranch','full'),y=run(i,job,process.argv[3]||'lateBranch','miss');
  if(!x.edited||!y.edited){score.missing++;continue;}
  assert.deepEqual(x.edited,y.edited);
  score.paired++;
  score.fullVsMissWinChanges+=x.full!==y.full;
  score.fullVsMissDeathChanges+=x.dead!==y.dead;
 }
 console.log(JSON.stringify({start,count,...score}));
}
