'use strict';
const path=require('node:path'),a=require('node:assert/strict');
const root=path.resolve(process.argv[2]||'.'),data=require('./wejscia.json');
const F=require(root+'/app/flow.cjs'),X=require(root+'/battle/field.cjs'),A=require(root+'/battle/core.cjs'),B=require(root+'/campaign/core.cjs'),R=require(root+'/battle/reply.cjs');
const eq=(a,b)=>a&&b&&JSON.stringify(a)===JSON.stringify(b),exp=g=>JSON.parse(B.exportSave(g.campaign));
const state=b=>b.units.map(u=>[u.id,u.name,u.at,u.hp,u.equipment.durability,u.saved,u.ready]);
const weak=u=>u?.hp>0&&u.hp<=3&&u.equipment.durability===0;
function base(b,L){
 const foes=X.standing(b,'enemy'),d=X.dist;
 const score=c=>{
  const u=A.unit(b,c.actor),v=A.unit(b,c.target);
  if(c.type==='rescue')return 2600;
  if(c.type==='attack')return 1450-v.hp;
  if(c.to&&foes.length)return 650-Math.min(...foes.map(v=>d(c.to,v.at)))*32+(foes.some(v=>X.reach(u,c.to,v.at))?200:0);
  return c.type==='guard'?350:-900;
 };
 return L.map((c,i)=>[c,score(c),i]).sort((a,b)=>b[1]-a[1]||a[2]-b[2])[0][0];
}
function hazard(b,preview){
 if(!preview?.body?.includes('atak →'))return null;
 const n=preview.body.split('atak →').at(-1).trim();
 return X.standing(b,'player').find(u=>u.name===n&&weak(u))??null;
}
function open(input){
 let g=F.recover(JSON.stringify(data.source));
 for(const c of input.sourceOrders){
   if(g.battle?.side==='enemy')a.deepEqual(A.choose(g.battle),c);
   if(g.battle)a(A.legal(g.battle).some(x=>eq(x,c)));
   g=F.transition(g,c);
 }
 a.deepEqual(exp(g),input.pre);
 return g;
}
function play(i,mode){
 let g=open(i),orders=[],beats=[],pivot,didMove;
 const go=c=>{
  const b=g.battle;if(b){a(A.legal(b).some(x=>eq(x,c)));if(b.side==='enemy')a.deepEqual(A.choose(b),c);}
  g=F.transition(g,c);orders.push(c);
  if(b){const q=g.battle??A.dispatch(b,c);beats.push({r:b.round,k:b.step,cmd:c,pre:state(b),after:state(q),progress:q.progress});}
 };
 const start=()=>{go({type:'begin'});if(orders.length===1)a.equal(g.campaign.pending.battleSeed,data.seed);};
 function fight(variant){
  let j=0;
  while(g.battle){
   a(j++<180);const b=g.battle,L=A.legal(b);
   if(b.side==='enemy'){go(A.choose(b));continue;}
   const c=base(b,L);
   if(didMove){const guard=L.find(x=>x.type==='guard'&&x.actor===didMove);a(guard);didMove=null;go(guard);continue;}
   if(variant==='kolejnosc'&&!pivot&&!b.active&&c.to){
    const threat=R.line(b,c),victim=hazard(b,threat);
    if(victim){
     const ms=L.filter(x=>x.type==='move'&&x.actor===victim.id).map(x=>[x,R.line(b,x)]);
     ms.sort((a,b)=>X.dist(a[0].to,'B3')-X.dist(b[0].to,'B3'));
     const alt=ms.find(([,p])=>p?.body&&!p.body.includes('wyniku')&&!hazard(b,p));
     if(alt){const [x,reply]=alt;pivot={r:b.round,k:b.step,old:c,threat,cmd:x,reply,people:state(b)};didMove=x.actor;go(x);continue;}
    }
   }
   if(variant==='odwrot'&&b.round>=2&&!b.progress.done&&c.type!=='rescue'){
    const own=X.standing(b,'player'),all=b.units.filter(u=>u.side==='player'&&!u.saved),down=all.some(u=>u.hp===0);
    if(own.length<=2||(down&&!L.some(x=>x.type==='rescue')&&own.filter(weak).length>=2)){
     const x=L.find(x=>x.type==='retreat');if(x){pivot={r:b.round,k:b.step,cmd:x,people:state(b)};go(x);continue;}
    }
   }
   go(c);
  }
 }
 start();fight(mode);
 const night=exp(g),nightOrders=orders.length;
 if(mode==='standard'){a.deepEqual(night,i.out);a.deepEqual(orders,i.tape);}
 let next,error;
 try{
  go({type:'closeReport'});const c={type:'accept',offerId:'southern-ford'},q=B.preview(g.campaign,c),r=(q.journey||q).rations;
  if(r>g.campaign.rations)go({type:'buyRation',qty:r-g.campaign.rations});
  go(c);while(g.campaign.travel)go(g.campaign.paused?{type:'waitHour'}:{type:'tick',hours:1});
  start();fight('standard');next=exp(g);
 }catch(e){if(!e.code)throw e;error=e.code;}
 return {id:i.mode,prep:i.prep,mode,pivot,night,nightOrders,orders,beats,next,error};
}
for(const i of data.controls)for(const mode of (['ira-z-brodu','ira-bez','runa-bez'].includes(i.mode)&&i.prep!=='pancerz'?['standard','kolejnosc','odwrot']:['standard'])) console.log(JSON.stringify(play(i,mode)));
