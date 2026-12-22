'use strict';
const path=require('node:path'),root=require.main===module?path.resolve(process.argv[2]||'.'):path.resolve(__dirname,'../../..');
const B=require(root+'/campaign/core.cjs'),A=require(root+'/battle/core.cjs'),F=require(root+'/app/flow.cjs'),X=require(root+'/battle/field.cjs'),a=require('node:assert').strict;
function run(seed,offerId,id,approach){
 let g=F.open(B.create({name:'Pod innym dachem',seed,stewardship:true}));
 const commands=[],act=cmd=>{commands.push(cmd);g=F.transition(g,cmd);};
 act({type:'hire',id});act({type:'moveHome',to:'ford',pause:true});act({type:'accept',offerId});act({type:'tick',hours:g.campaign.travel.duration});while(g.campaign.hour<12){if(g.campaign.paused)act({type:'pause',paused:false});act({type:'tick',hours:1});}act({type:'begin'});
 let rescues=0,steps=0;
 while(g.battle){
  const b=g.battle;a(++steps<200);
  if(b.side==='enemy'){act(A.choose(b));continue;}
  const foes=X.standing(b,'enemy'),d=X.dist;
  const score=c=>{
   const u=A.unit(b,c.actor),v=A.unit(b,c.target);
   if(c.type==='rescue')return 2600;
   if(c.type==='attack')return 1450-v.hp;
   if(c.to&&foes.length&&approach)return 650-Math.min(...foes.map(v=>d(c.to,v.at)))*32+(foes.some(v=>X.reach(u,c.to,v.at))?200:0);
   return c.type==='guard'?350:-900;
  };
  const cmd=A.legal(b).map((c,i)=>[c,score(c),i]).sort((a,b)=>b[1]-a[1]||a[2]-b[2])[0][0];
  if(cmd.type==='rescue')rescues++;
  act(cmd);
 }
 const e=g.campaign.completed.at(-1),c=g.campaign;
 const medics=e.units.filter(u=>u.marks.includes('rescued')&&!u.dead);
 const staff=medics.filter(u=>!u.injury);
 const pair=staff.some(u=>e.units.some(v=>!v.dead&&v.id!==u.id&&(v.injury||v.hp<10)));

 a(pair);
 act({type:'closeReport'});
 const crew=g.campaign;
 a.equal(crew.hour,c.hour);
 const start=B.exportSave(crew);
 return {start,commands,medic:staff[0].id,victim:'lena',id,seed};
}
const scenes=[[36,'ira'],[40,'ira'],[40,'dobek']].map(([seed,id])=>run(seed,'first-ford',id,true));

function from(scene,mode){
 let g=F.recover(scene.start);const commands=[],c=()=>g.campaign;
 const go=(type,o={})=>{const cmd={type,...o};commands.push(cmd);g=F.transition(g,cmd);if(!g.battle)a.deepEqual(B.importSave(B.exportSave(c())),{...c(),paused:true});};
 const wait=h=>{while(c().hour<h){if(c().paused)go('pause',{paused:false});go('tick',{hours:1})}};
 const snap=()=>({h:c().hour,g:c().gold,r:c().rations,d:c().arrears,f:c().home.fuel,b:c().home.place,party:B.living(c()).map(u=>[u.id,u.hp,u.equipment.durability,u.startSlot]),crew:[...c().home.crew],care:B.preview(c(),{type:'jobs'}).tasks[0]});
 const base=snap(),{medic,victim}=scene;
 const stay=id=>go('swapHome',{join:null,stay:id}),join=id=>go('fieldJoin',{id});
 const x={seed:scene.seed,id:scene.id,medic,mode,base};
 if(['ride','off','delayed'].includes(mode)){
   go('houseRefuel');
   stay(victim);stay(medic);
   if(mode==='off')go('priority',{job:'care',level:0});
   if(mode==='delayed')wait(base.h+1);
   go('moveHome',{to:'mill',pause:true});x.launch=snap();
   go('travel',{to:'mill'});wait(base.h+4+(mode==='delayed'?1:0));x.mid=snap();x.midfile=B.exportSave(c());
   wait(base.h+8+(mode==='delayed'?1:0));
   a.equal(c().home.place,'mill');
   join(victim);join(medic);
 }else if(mode==='rest'){
   stay(victim);wait(base.h+8);join(victim);
 }else if(mode==='hire'){
   stay(victim);go('hire',{id:'runa'});
 }else if(mode==='paid')go('heal',{id:victim});
 go('accept',{offerId:'first-recover'});
 if(c().travel)wait(c().hour+c().travel.duration);
 x.entry=snap();x.pre=B.exportSave(c());go('begin');x.early=c().undertaking.early;
 x.commands=commands;return x;
}

module.exports={scenes,from};
if(require.main===module&&process.argv[3]){
const fs=require('node:fs'),dest=path.resolve(process.argv[3]);
fs.mkdirSync(dest,{recursive:true});const write=(f,s)=>fs.writeFileSync(path.join(dest,f),typeof s==='string'?s:JSON.stringify(s));
const all=[];
for(const z of scenes){
 const k=z.seed+'-'+z.id;
 write(k+'-first.json',z.commands);write(k+'-h'+JSON.parse(z.start).state.hour+'.json',z.start);
 for(const m of ['ride','off','rest','hire','paid','direct','delayed']){
 const {midfile,pre,commands,...t}=from(z,m);if(midfile) write(k+'-'+m+'-mid.json',midfile);
 write(k+'-'+m+'-pre.json',pre);write(k+'-'+m+'-cmd.json',commands);all.push(t);}
}
write('wyniki.json',all);
}
else if(require.main===module){
 for(const q of scenes)for(const mode of ['ride','off','rest','hire','paid','direct','delayed']){
  const x=from(q,mode);console.log(JSON.stringify([q.seed,q.id,mode,x.entry.h,x.entry.party,x.entry.g,x.entry.r,x.early]));
 }
}
