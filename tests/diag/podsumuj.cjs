'use strict';
const fs=require('node:fs');
const firstJob='first-ford',secondJob='second-ford';
const fin=(r,job)=>r.state.find(v=>v.job===job&&v.stage==='after');
const hp=r=>r?.crew.reduce((n,v)=>n+v[1],0)??0,group=r=>r?.report?.progress.done,d=r=>r?.report?.units.filter(u=>u.dead).length;
const tri=v=>[v.filter(x=>x<0).length,v.filter(x=>x===0).length,v.filter(x=>x>0).length];
const sum=(v,k)=>v.reduce((n,x)=>n+(k(x)??0),0);
for(const file of process.argv.slice(2)){
 const rows=fs.readFileSync(file,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse);
 const base=new Map(rows.filter(r=>r.policy==='base').map(r=>[r.seed,r]));
 const fixed=new Map(rows.filter(r=>r.policy==='fixed').map(r=>[r.seed,r]));
 console.log(file);
 for(const p of ['base','d5','fixed','rule']){
  const s=rows.filter(r=>r.policy===p),first=s.map(r=>fin(r,firstJob)),second=s.map(r=>fin(r,secondJob));
  const contrast=against=>tri(s.filter(x=>fin(x,secondJob)&&fin(against.get(x.seed),secondJob)).map(r=>group(fin(r,secondJob))-group(fin(against.get(r.seed),secondJob))));
  const trigger=s.filter(r=>r.decision?.changed);
  console.log(JSON.stringify({p,n:s.length,d5:s.filter(x=>x.history.some(c=>c.round===1&&c.job===firstJob&&c.actor==='miran'&&c.to==='D5')).length,
    dec:s.filter(r=>r.decision).length,actually:trigger.length,
    lostAct:trigger.filter(r=>r.decision.order.type==='disengage').length,
    exposed:trigger.filter(r=>r.decision.exposed.length).length,
    lostAttack:trigger.filter(r=>r.decision.original.type==='attack').length,
    first:[0,1,2,3].map(k=>first.filter(r=>group(r)===k).length),second:[0,1,2,3].map(k=>second.filter(r=>group(r)===k).length),
    blocked:s.filter(r=>r.blocked).length,HP:sum(first,hp),repair:sum(first,r=>r?.repair),dead2:sum(second,d),gold2:sum(second,r=>r?.gold),
    baseDelta:contrast(base),fixedDelta:contrast(fixed),
    improved:s.filter(r=>group(fin(r,secondJob))>group(fin(base.get(r.seed),secondJob))).map(r=>r.seed),
    worsened:s.filter(r=>group(fin(r,secondJob))<group(fin(base.get(r.seed),secondJob))).map(r=>r.seed)}));
  if(s.length===1){const x=s[0];console.log(JSON.stringify(x.state.map(v=>[v.job,v.stage,v.hour,v.gold,v.repair,hp(v),group(v)])),JSON.stringify(x.decision));}
 }
}
