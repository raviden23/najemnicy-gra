'use strict';
const test=require('node:test'),a=require('node:assert/strict'),path=require('node:path');
const req=p=>require(path.join(process.env.G4_SOURCE,p));
const {firstBattle}=req('app/solo.cjs'), V=req('battle/view.cjs'), A=req('battle/core.cjs'), {card}=req('battle/podglad.cjs');
const {surface,media}=require('../../../tools/console-view.cjs');
test('s: dane broni i skutki ciężkiego pancerza są widoczne bez rozwijania',()=>{
 const g=firstBattle(), b=g.battle, condition=req('battle/condition.cjs'),rules=req('battle/data/rules.json');
 for(const u of A.actors(b)){
   const el=surface();
   V.render(el,b,{...media,ui:{btId:b.battleId,btStep:b.step,btSelected:u.id},send(){},render(){},retreatLines(){return [];}});
   const c=card(b,u), w=el.innerHTML.match(/data-bt-weapon>(.*?)<\/small>/)?.[1], armor=el.innerHTML.match(/data-bt-armor>(.*?)<\/small>/)?.[1];
   a.ok(w);a.ok(armor);a.doesNotMatch(el.innerHTML,/<details\b(?![^>]*\bopen\b)/);
   a.ok(w.includes(c.damage+' '));a.ok(w.includes(c.chip+' '));a.ok(w.includes('Atak dodaje '+c.effort+' '));
   a.doesNotMatch(w,/bazowe|%|muśnięc|wysiłk|siłę/i);
   a.ok(armor.includes(c.baseStride+' '));a.ok(armor.includes(c.mass+' '));
   const cost=condition.spend(u,'move',0,c.mass).effort-u.effort;
   if(cost){a.ok(armor.includes('ruch dodaje '+cost+' '));a.equal(c.moveEffort,cost);if(req('battle/field.cjs').terrain(b).soft?.length)a.ok(armor.includes('dodatkowo '+rules.softExtra+' '));else a.doesNotMatch(armor,/miękkie pole/);}
   else a.doesNotMatch(armor,/ruch dodaje/);
 }
 const fallen=A.unit(b,'miran');fallen.hp=0;fallen.ready=false;fallen.at='H6';
 const out=surface();
 V.render(out,b,{...media,ui:{btId:b.battleId,btStep:b.step,btSelected:'ira'},send(){},render(){},retreatLines(){return [];}});
 a.doesNotMatch(out.innerHTML,/<details\b(?![^>]*\bopen\b)/);
 a.match(out.innerHTML,/data-bt-rescue-urgent>[^<]*Musisz stać na polu obok powalonego sojusznika/);
});

test('t: rzeczywisty podgląd zachowuje utratę opanowania, zatrzymane obrażenia i przestraszonych sąsiadów',()=>{
 for(const kind of ['stress','stopped','shaken']){
  const b=firstBattle().battle, lena=A.unit(b,'lena'), enemy=b.units.find(u=>u.side==='enemy'), neighbor=b.units.find(u=>u.side==='enemy'&&u!==enemy);
  lena.at='D3';enemy.at='F3';neighbor.at='F2';neighbor.stats.resolve=0;neighbor.stress=0;neighbor.skills=[];
  enemy.equipment.durability=0;enemy.guarding=kind==='stopped';enemy.hp=kind==='shaken'?1:10;
  const order=A.legal(b).find(c=>c.type==='attack'&&c.actor===lena.id&&c.target===enemy.id);
  a.ok(order,kind);const effect=A.preview(b,order).effects.full;
  a.ok(kind==='shaken'?effect.shaken.includes(neighbor.id):effect[kind]>0,JSON.stringify(effect));
  const el=surface();
  V.render(el,b,{...media,ui:{btId:b.battleId,btStep:b.step,btSelected:lena.id,btTarget:enemy.id},send(){},render(){},retreatLines(){return [];}});
  const p=el.innerHTML.split('<div class="bt-chances">')[1]?.split('data-bt="attack"')[0];
  a.ok(p,kind);
  if(kind==='stress')a.match(p,/opanowania/i);
  if(kind==='stopped')a.match(p,new RegExp('Osłona zatrzymuje '+effect.stopped+' punkt'));
  if(kind==='shaken')a.ok(p.includes(neighbor.name),p);
 }
});

const {fixture}=req('battle/example.cjs'),field=req('battle/field.cjs');
// Decisive positions are reached by normal dispatch, then the seeded blow is fired once.
test('pięć przebiegów: przewidywany pozostały stan zgadza się z wykonanym ciosem',()=>{
 const {afterHit}=req('battle/podglad.cjs'), kinds=new Set();
 const {surface,media}=require('../../../tools/console-view.cjs'), V=req('battle/view.cjs');
 let spear=false, protectedTarget=false, heavyTarget=false;
 for(const seed of [36,40,501,521,246013]){
   let b=A.create(fixture(seed)), playerHits=0;
   if(seed===246013)for(const v of b.units.filter(x=>x.side==='enemy')){
     v.equipment.armorId='plate'; v.equipment.durability=field.armor(v).durability;
   }
   while(!A.result(b)&&b.step<110&&playerHits<5){
     const rows=A.legal(b);
     const attacks=rows.filter(x=>x.type==='attack');
     const range2=x=>x.actor==='lena'&&field.dist(A.unit(b,x.actor).at,A.unit(b,x.target).at)===2;
     const c=b.side==='enemy'?A.choose(b):attacks.find(range2)||attacks[0]
         ||rows.filter(x=>x.type==='move').map(x=>{
           const actor=A.unit(b,x.actor),foes=field.opposed(b,actor);
           const distance=Math.min(...foes.map(v=>field.dist(x.to,v.at)));
           return {x,score:distance-(x.actor==='lena'&&foes.some(v=>field.dist(x.to,v.at)===2)?3:0)};
         }).sort((x,y)=>x.score-y.score)[0]?.x||rows.find(x=>x.type==='guard')||rows.find(x=>x.type==='retreat');
     if(!c)break;
     if(c.type==='attack'&&b.side==='player'){
       playerHits++;
       const v=A.unit(b,c.target), pred=A.preview(b,c);
       const el=surface();
       V.render(el,b,{...media,ui:{btId:b.battleId,btStep:b.step,btSelected:c.actor,btTarget:c.target},send(){},render(){},retreatLines(){return [];}});
       const panel=el.innerHTML.match(/<div class="bt-chances">([\s\S]*?)<\/div><p|<div class="bt-chances">([\s\S]*?)<\/div>\s*<p class="bt-math/)?.[0]||el.innerHTML;
       for(const hit of ['full','graze']){
         const count=afterHit(pred.effects[hit],v);
         a.ok(panel.includes('<strong>'+pred.odds[hit]+'%</strong>'));
         a.ok(panel.includes('Po ciosie: '+count.hp+' życia i '+count.armor+' pancerza.'));
       }
       const next=A.dispatch(b,c),event=next.feed.findLast(e=>e.type==='attack'&&e.actor===c.actor);
       a.ok(pred.odds[event.hit]>0);
       a.deepEqual(event.effect,pred.effects[event.hit]);
       const actual=A.unit(next,v.id);
       a.deepEqual(afterHit(pred.effects[event.hit],v),{hp:actual.hp,armor:actual.equipment.durability});
       spear||=range2(c);protectedTarget||=v.equipment.durability>0;
       heavyTarget||=field.armor(v).mass>=3&&v.equipment.durability>0;
       kinds.add(event.hit);b=next;
     }else b=A.dispatch(b,c);
   }
   a.ok(playerHits, String(seed));
 }
 a.equal(spear,true);
 a.equal(protectedTarget,true);
 a.equal(heavyTarget,true);
 a.deepEqual([...kinds].sort(),['full','graze','miss']);
});

test('u: po prawdziwym ruchu ślad o limicie 2 ma widoczny powód odmowy dla ciężaru 3',()=>{
 let b=firstBattle().battle;
 for(const [actor,type,to] of [['ira','move','C3'],['ira','guard'],['lena','move','C4'],['lena','guard'],['miran','guard']]){
   while(b.side==='enemy')b=A.dispatch(b,A.choose(b));
   const cmd=A.legal(b).find(c=>c.actor===actor&&c.type===type&&(!to||c.to===to));
   a.ok(cmd, actor+' '+type+' '+to);
   b=A.dispatch(b,cmd);
 }
 while(b.side==='enemy')b=A.dispatch(b,A.choose(b));
 const u=A.unit(b,'lena'),path=field.readyPaths(b,u).find(x=>x.capacity===2&&x.weight===3&&x.reason==='heavy');
 a.ok(path);
 a.ok(!A.legal(b).some(x=>x.type==='return'&&x.trace===path.id&&x.actor===u.id));
 const el=surface();
 V.render(el,b,{...media,ui:{btId:b.battleId,btStep:b.step,btSelected:u.id},send(){},render(){},retreatLines(){return [];}});
 a.match(el.innerHTML,/Ciężar wyposażenia i ładunku to 3 pkt\. Droga udźwignie najwyżej 2 pkt\./);
});

test('u: próba kliknięcia wody trafia do tego samego widoku w terminalu i nie wydaje rozkazu',()=>{
 const {createSession}=require('../../../tools/cli.cjs');
 const g=firstBattle(),before=JSON.stringify(g.battle),cli=createSession(g,p=>req(p.replace(/^\.\.\//,'')),true);
 const response=cli.step('wybierz D1');
 a.match(response,/D1: Tego pola nie można przekroczyć\./);
 a.match(cli.show(),/D1: Tego pola nie można przekroczyć\./);
 a.equal(JSON.stringify(g.battle),before);
 cli.step('pick lena');
 a.doesNotMatch(cli.show(),/D1: Tego pola nie można przekroczyć\./);
});
