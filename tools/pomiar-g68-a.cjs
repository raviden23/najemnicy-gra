'use strict';
const {create,dist}=require('../app/przy-mnie.cjs');
const seeds=[3369045227,2047556386,3026034510,809366779,3117960303,1000291049,2963784732,1222878987];
function run(seed,plan){
 const g=create({scenario:'dwa-przesmyki',seed}), nums=[];
 let moves=0,opening=0,ordersInRound={},counts={};
 while(!g.fact().finish&&nums.length<120){
  const view=g.fact(), legal=g.actions(), live=view.units.filter(x=>x.hp), get=id=>live.find(x=>x.id===id);
  const own=live.filter(x=>x.side==='player'),foes=live.filter(x=>x.side==='enemy'),north=plan==='polnoc';
  const inRange=(u,at)=>{let d=dist(u.at,at);return d>=u.range[0]&&d<=u.range[1]};
  const nearest=at=>Math.min(...foes.map(v=>dist(v.at,at)));
  const zone=c=>Number((c.to??get(c.actor).at)[1]);
  const s=c=>{let u=get(c.actor),v=get(c.target);
   if(plan==='polnoc'&&zone(c)>3){
    if(c.type==='move'&&Number(c.to[1])<Number(u.at[1]))return 55+(Number(u.at[1])-Number(c.to[1]));
    if(c.type!=='guard')return -10;
   }
   if(plan==='wazony'){
    const coverOf=(v)=>live.find(o=>o.side===v.side&&o.cover===v.id&&dist(o.at,v.at)===1);
    const focus=foes.find(v=>v.id===(Number(u.at[1])<=4?'Ruda':'Sroka'));
    const exit=(at,enemy)=>Math.max(0,dist(at,enemy.at)-u.range[1],u.range[0]-dist(at,enemy.at));
    if(c.type==='attack'){
     const defended=coverOf(v), t=defended??v, dmg=Math.max(1,u.force-(t.guard?2:0)-(defended?1:0));
     return 53+(t.hp<=dmg?26:0)+dmg*3 -v.hp*.7 +(v.id===focus?.id?32:0)
       +(t.role==='bow'?8:t.role==='caster'?5:0)-(defended?8:0);
    }
    if(focus&&c.type==='move'&&exit(u.at,focus)>0&&exit(c.to,focus)===0&&dist(c.to,u.at)>0)return 88;
    if(focus&&c.type==='push'&&coverOf(focus)?.id===v.id&&dist(c.to,focus.at)!==1&&own.some(x=>x.ready&&x.id!==u.id&&inRange(x,focus.at)))return 95;
    if(c.type==='move')return 10+(focus?(exit(u.at,focus)-exit(c.to,focus))*6:Math.max(...foes.map(v=>exit(u.at,v)-exit(c.to,v)))*3)-foes.filter(x=>x.ready&&inRange(x,c.to)).length;
   }
   if(c.type==='attack'){
    if(plan!=='wazony')return 40-dist(u.at,v.at);
    let enemyGuard=view.threats.find(t=>t.target===v.id&&t.cover)?.cover;
    return 40+(v.hp<=u.force&&!v.guard&&!enemyGuard?29:0)+(v.role==='bow'?8:0)+(v.role==='caster'?5:0)-(v.guard?13:0)-(enemyGuard?13:0)+(v.ready?3:0);
   }
   if(plan==='wazony'){
    if(c.type==='cover'&&v.hp<=5&&view.threats.some(t=>t.ready&&t.target===v.id))return 52;
    if(c.type==='blind'&&v.ready&&view.threats.some(t=>t.ready&&t.actor===v.id&&get(t.target).hp<=4))return 55;
    if(c.type==='push'&&v.ready&&own.some(x=>x.hp<=4&&inRange(v,x.at)&&!inRange({...v,at:c.to},x.at)))return 51;
    if(c.type==='move'){
     const attackDist=at=>Math.min(...foes.map(x=>Math.max(0,dist(at,x.at)-u.range[1],u.range[0]-dist(at,x.at))));
     const threats=at=>foes.filter(x=>x.ready&&inRange(x,at)).length;
     return 10+4*(attackDist(u.at)-attackDist(c.to))-(u.hp<=4?3:1.2)*threats(c.to);
    }
   }
   if(c.type==='move')return nearest(c.to)<nearest(u.at)?10+nearest(u.at)-nearest(c.to):0;
   return c.type==='guard'?1:-1;
  };
  let best=0; for(let i=1;i<legal.length;i++) if(s(legal[i])>s(legal[best]))best=i;
  let c=legal[best];if(c.type==='move'){moves++;if(view.round===1)opening++;}
  ordersInRound[view.round]=(ordersInRound[view.round]??0)+1;counts[c.type]=(counts[c.type]??0)+1;
  nums.push(g.idFor(c));g.order(c);
 }
 const v=g.fact(),a=g.audit();
 return {seed,plan,finish:v.finish,round:v.round,fallen:v.units.filter(x=>x.side==='player'&&!x.hp).length,moves,opening,counts,ordersInRound,n:nums.length,hitsR1:a.events.filter(e=>e.round===1&&e.side==='enemy'&&e.damage>0).length,ownR1:a.events.filter(e=>e.round===1&&e.side==='player'&&e.damage>0).length,nums,last:v.last.map(x=>x.text),final:v.units.map(u=>[u.id,u.at,u.hp]),covers:a.events.filter(e=>e.kind==='cover'&&e.target==='Ruda').map(e=>[e.round,e.actor]),intercepts:a.events.filter(e=>e.kind==='attack'&&e.aim==='Ruda'&&e.target!=='Ruda').map(e=>[e.round,e.actor,e.target,e.damage])};
}
console.log(JSON.stringify(seeds.flatMap(seed=>['odruch','wazony','polnoc'].map(plan=>run(seed,plan)))));
