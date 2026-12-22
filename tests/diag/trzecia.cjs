'use strict';
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const root=path.resolve((require.main===module&&process.argv[2])||path.resolve(__dirname,'../..'));
const F=require(root+'/app/flow.cjs'),A=require(root+'/battle/core.cjs'),B=require(root+'/campaign/core.cjs');
const init={name:'Pod wspólną banderą',seed:246013,homeMode:'mobile',stewardship:true,settlement:'crew'};
let g=F.open(B.create(init));const orders=[];
const apply=c=>{orders.push(c);g=F.transition(g,c);};
apply({type:'hire',id:'nera'});apply({type:'accept',offerId:'first-ford'});for(let i=0;i<6;i++)apply({type:'tick',hours:1});
const pre=B.exportSave(g.campaign);apply({type:'begin'});
const input=g.campaign.pending;
const mouse=[
['lena','D5',11],['lena','foe:1',13],['miran','C4',15],['miran','guard',16],['nera','B4',17],['nera','foe:1',19],
['miran','C5',22],['nera','foe:1',25],['lena','foe:1',27],
['lena','E5',29],['nera','guard',32],['miran','D5',34],['miran','foe:1',36],
['lena','F5',41],['miran','foe:1',43],['nera','guard',45],
['lena','guard',46],['nera','guard',52],['miran','guard',53],
['lena','guard',54],['nera','guard',56],['miran','guard',57]];
const states=[];
for(const [actor,target,img] of mouse){
 const moves=A.legal(g.battle,actor);const c=moves.filter(c=>c.actor===actor).find(c=>target==='guard'?c.type==='guard':target.startsWith('foe:')?c.type==='attack'&&c.target===target:c.to===target&&['move','disengage'].includes(c.type));
 assert(c,JSON.stringify({actor,target,img,moves}));const n=orders.length;apply(c);
 while(g.battle?.side==='enemy')apply(A.choose(g.battle));
 states.push({img,orders:orders.slice(n),state:g.battle});
}
assert.equal(g.battle,null);const result=g.campaign.completed.at(-1);
assert.equal(result.progress.done,3);assert.equal(result.rounds,6);assert.equal(g.campaign.gold,45);
assert.deepEqual(Object.values(g.campaign.roster).filter(x=>["lena","miran","nera"].includes(x.id)).map(x=>[x.id,x.hp]),[['lena',6],['miran',7],['nera',1]]);
module.exports={init,input,pre,orders,result,states,end:g};
if(require.main===module) console.log([ {type:'create',options:init},...orders ].map(o=>JSON.stringify(o)).join('\n'));
