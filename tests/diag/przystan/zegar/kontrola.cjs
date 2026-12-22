'use strict';
const fs=require('node:fs'),p=require('node:path'),a=require('node:assert/strict'),d=__dirname,root=p.resolve(process.argv[2]);
const B=require(root+'/campaign/core.cjs'),F=require(root+'/app/flow.cjs'),R=require(root+'/platform/rally.cjs');
const old=process.argv[3]?require(p.resolve(process.argv[3])+'/platform/rally.cjs'):null;
const read=n=>F.recover(fs.readFileSync(p.join(d,n+'.json'),'utf8').trim()),results={};
const go=(g,type,t)=>F.transition(g,{type,...t});
const tick=(g,h)=>{if(g.campaign.paused)g=go(g,'pause',{paused:false});while(g.campaign.hour<h&&!g.campaign.paused)g=go(g,'tick',{hours:1});return g;};
const inspect=(name,g)=>{const c=g.campaign,r=R.plan(c),q=B.preview(c,{type:'quay'});results[name]={h:c.hour,plan:r,old:old?.plan(c),q,gold:c.gold,rations:c.rations};if(process.env.WRITE)fs.writeFileSync(p.join(d,'stan-'+name+'.json'),B.exportSave(c)+'\n');return r};
function check(name,g,h,boat,healed,nextHp){
 if(!g.campaign.paused)g=go(g,"pause",{paused:true});
 const v=inspect(name,g),t=v.targets.at(-1);a.equal(t.at,h);
 if(boat)a.deepEqual(t.stop,{kind:'boat',id:boat,at:h,healed});
 else a.equal(t.stop,undefined);
 const control=tick(g,h), actual=tick(go(g,'rallyWait',{from:g.campaign.hour,at:h}),h);
 a(control.campaign.paused);a.deepEqual(actual.campaign,control.campaign);
 a.equal(actual.rallyUntil,undefined);
 if(boat){a.equal(B.preview(actual.campaign,{type:'quay'}).patient.id,boat);a(!B.living(actual.campaign).some(u=>u.id===boat));}
 if(nextHp)a.equal(actual.campaign.roster[nextHp[0]].hp,nextHp[1]); 
 return actual;
}
let g=read('d6-h30');check('D6',g,38,'ira',['lena'],['lena',10]);
g=read('h26');a.equal(B.living(g.campaign).length,2);check('h26',g,30,'olin',['lena'],['lena',10]);
const start=()=>go(read('start'),'closeReport');
g=start();g=go(g,'boatCare',{id:'ira'});g=tick(g,24);g=go(g,'swapHome',{stay:'lena'});check('najpierw-Wdowy',g,30,'ira',[],['lena',3]);
g=start();g=go(g,'swapHome',{stay:'lena'});g=tick(g,24);g=go(g,'boatCare',{id:'ira'});check('najpierw-Tola',g,30,null,null,['lena',10]);
g=go(start(),'swapHome',{stay:'lena'});g=go(g,'pause',{paused:true});check('bez-izby',g,30,null,null,['lena',10]);
g=read('zdalny');a.equal(inspect('zdalny',g),null);a.throws(()=>B.dispatch(g.campaign,{type:'boatJoin',id:'nera'}),{code:'NO_BERTH'});
for(const mode of ['glod','zold']){
 g=start();g=go(g,'joinMaryna');g=tick(g,42);
 if(mode==='zold')while(g.campaign.gold)g=go(g,'buyRation',{qty:1});
 a.equal(mode==='zold'?g.campaign.gold:g.campaign.rations,0);
 g=go(g,'boatCare',{id:'ira'});g=go(g,'swapHome',{stay:'lena'});
 const r=inspect(mode,g);a.equal(r.cut,48);a.equal(r.targets.length,0);a.equal(r.stop,undefined);
 a.throws(()=>go(g,'rallyWait',{from:42,at:50}),/STALE_REST/);
}
console.log(JSON.stringify(results,null,2));
