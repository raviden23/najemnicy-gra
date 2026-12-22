'use strict';
const riders=require('./hex-riders.cjs');
const {weaponText}=require('./hex-readout.cjs');
const dirs=[[1,0],[0,1],[-1,1],[-1,0],[0,-1],[1,-1]];
const key=(q,r)=>q+','+r;
const distance=(a,b)=>Math.max(Math.abs(a.q-b.q),Math.abs(a.r-b.r),Math.abs(a.q+a.r-b.q-b.r));
const weapons={
 hook:{name:'Hak',min:1,max:2,cost:2,power:4,armor:.5},
 sword:{name:'Miecz',min:1,max:1,cost:2,power:5,armor:.75},
 pike:{name:'Włócznia',min:1,max:2,cost:2,power:4,armor:.75},
 bow:{name:'Łuk',min:2,max:4,cost:2,power:4,armor:.75},
 dagger:{name:'Sztylet',min:1,max:1,cost:2,power:4,armor:0},
 hammer:{name:'Młot',min:1,max:1,cost:3,power:7,armor:1}
};
const copy=x=>JSON.parse(JSON.stringify(x));
const sample={width:8,height:6,units:[
 ['Lena','player',1,1,'sword',13,7,10],['Ira','player',1,2,'pike',12,3,12],
 ['Miran','player',1,3,'bow',10,1,13],['Nera','player',1,4,'hammer',14,6,10],
 ['Wit','enemy',5,1,'sword',12,5,12],['Ruda','enemy',5,2,'bow',10,2,12],
 ['Grot','enemy',6,1,'hammer',12,5,10],['Kuna','enemy',5,3,'pike',11,3,12],
 ['Sroka','enemy',6,3,'dagger',10,0,13],['Marek','enemy',5,4,'sword',11,3,12]
]};
function create({seed=36,name='Szkielet walki',scenario=sample,pool='shared',counterattack=false,comboFactory}={}){
 if(!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw Error('Nieprawidłowe ziarno.');
 if(!['shared','split'].includes(pool))throw Error('Nieznana pula.');
 const formations=scenario.formations===true, counterEnabled=formations&&counterattack===true, moraleEnabled=formations&&scenario.morale===true;
 const magicEnabled=formations&&scenario.magic===true, combo=magicEnabled&&scenario.magicCombo?(comboFactory?.(scenario)??null):null;
 const magicTurns={player:0,enemy:0}, ownTurns=new Map(), pending=new Map();
 const snapshots=typeof combo?.snapshot==='function'&&typeof combo?.restore==='function';
 if(combo?.onMove&&!snapshots)throw new TypeError('Adapter onMove wymaga snapshot i restore dla Cofnij.');
 const blocked=new Set(formations?scenario.obstacles??[]:[]);
 const cells=[],by=new Map();
 for(let r=0;r<scenario.height;r++)for(let q=0;q<scenario.width;q++){const id=key(q,r),p={id,q,r,moveCost:scenario.terrain?.[id]??1,elevation:scenario.elevation?.[id]??0,lowWall:scenario.lowWalls?.includes(id)??false,...(formations?{obstacle:blocked.has(id)}:{})};cells.push(p);by.set(id,p);}
 let units=scenario.units.map(([id,side,q,r,weapon,hp,armor,speed])=>({id,side,at:key(q,r),weapon,facing:scenario.facings?.[id]??(side==='player'?0:3),hp,maxHp:hp,armor,maxArmor:armor,initiative:Math.max(5,speed-Math.floor(armor/3)),misses:0,due:0,braceUntil:0,cooldownAt:0,moveStopped:false,...(formations?{equipment:[...(scenario.equipment?.[id]?.shield?['push']:[]),...(weapon==='hammer'&&!scenario.equipment?.[id]?.shield?['push']:[]),...(weapon==='hook'?['pull']:[])],skills:[...(scenario.skills?.[id]??[])],counterUsed:false}:{}),...(moraleEnabled?{morale:Math.max(1,Math.min(100,scenario.moraleStart?.[id]??100)),broken:false,retreated:false}:{})}));
 let events=[],draws=[],tape=[],roll=seed,tick=0,active=null,ap=null,finish=null,escaped=null,breakdown=null,finishCause=null,firstBreak={},last=null,streak=0,rollback=[];
 if(magicEnabled)for(const u of units){const d=scenario.mages?.[u.id];if(d){const maxMana=d.manaMax??5;u.magic={mana:maxMana,maxMana,cooldownLeft:0,preparing:null};}}
 const ids=new Map(),copyView=copy;
 const get=id=>units.find(u=>u.id===id),alive=(side)=>units.filter(u=>u.hp>0&&!u.escaped&&!u.retreated&&(!side||u.side===side));
 const cell=u=>by.get(u.at), dist=(a,b)=>distance(cell(a),cell(b));
 const weapon=u=>weapons[u.weapon], enemy=u=>alive().filter(v=>v.side!==u.side);
 const occupied=at=>alive().some(u=>u.at===at);
 const high=u=>by.get(u?.at)?.elevation??0;
 function face(u,v){const a=cell(u),b=cell(v);if(!a||!b||a.id===b.id)return u.facing;return [dirs[0],dirs[5],dirs[4],dirs[3],dirs[2],dirs[1]].map(([dq,dr],i)=>[i,distance({q:a.q+dq,r:a.r+dr},b)]).sort((x,y)=>x[1]-y[1])[0][0];}
 const rear=(u,v)=>Boolean(v&&face(v,u)===(v.facing+3)%6);
 const extent=(u,v,w)=>w.max+Number(u.weapon==='bow'&&high(u)>high(v));
 const targets=u=>enemy(u).filter(v=>{let d=dist(u,v),w=weapon(u);return d>=w.min&&d<=extent(u,v,w);});
 const spellRange=(u,v,d)=>d.range+Number(high(u)>high(v));
 function preparationReach(u,d){const extended=cells.some(p=>dist(u,{at:p.id})===d.range+1&&high(u)>p.elevation);return extended?{range:d.range+1,baseRange:d.range}:{range:d.range};}
 function bowPosition(u,v,base){
  const a=cell(u),b=cell(v),n=distance(a,b),wall=[],intercepts=[],projectileLine=[a.id]; let mass=10000,cursor=0;const slots=[];
  const add=(key,amount)=>{if(amount){slots.push({key,end:cursor+amount});cursor+=amount;}};
  function line(i){const q=a.q+(b.q-a.q)*i/n+1e-7,r=a.r+(b.r-a.r)*i/n+2e-7,z=-q-r;let Q=Math.round(q),R=Math.round(r),Z=Math.round(z);const x=Math.abs(Q-q),y=Math.abs(R-r),Z0=Math.abs(Z-z);if(x>y&&x>Z0)Q=-R-Z;else if(y>Z0)R=-Q-Z;return key(Q,R);}
  for(let i=1;i<n;i++){
   const at=line(i), who=alive().find(x=>x.at===at);projectileLine.push(at);
   if(by.get(at)?.lowWall)wall.push({at});
   if(who||by.get(at)?.obstacle){const weight=Math.floor(mass*0.3);mass-=weight;add(who?'unit:'+who.id:'terrain:'+at,weight);intercepts.push({kind:who?'unit':'terrain',...(who?{id:who.id}:{}),at,chancePct:weight/100});}
  }
  const elevation=Math.sign(high(u)-high(v)), direct=Math.max(0,Math.min(100-base.graze,base.hit+8*elevation-12*wall.length));
  const hit=Math.floor(mass*direct/100),graze=Math.floor(mass*base.graze/100);
  add('hit',hit);add('graze',graze);
  const beyond=line(n+1), extra=alive().find(x=>x.at===beyond);
  if(extra){const weight=Math.floor((mass-hit-graze)/4);add('unit:'+extra.id,weight);intercepts.push({kind:'unit',id:extra.id,at:beyond,chancePct:weight/100});}
  add('miss',10000-cursor);
  return {odds:{...base,hit:hit/100,graze:graze/100,miss:(10000-hit-graze)/100},slots,projectileLine:[...projectileLine,b.id],position:{rear:false,walls:wall,elevation:elevation?{relation:elevation>0?'higher':'lower',rangeBonus:elevation>0?1:0}:null,intercepts}};
 }
 const log=(type,data)=>events.push({type,tick,...data});
 const directives={shield:['Napór tarcz','Trzymaj linię'],bow:['Trzymaj dystans','Skupiony ostrzał'],riders:riders.order};
 const orderMeaning={...Object.fromEntries(riders.order.map((x,i)=>[x,riders.meaning[i]])),
  'Napór tarcz':'Skracają dystans do naszej linii, obchodząc przeszkody.',
  'Trzymaj linię':'Nie ruszają się z miejsca; wykorzystują dostępne ciosy.',
  'Trzymaj dystans':'Gdy mają bezpieczny krok w tył, odsuwają się i zachowują zasięg.',
  'Skupiony ostrzał':'Nie cofają się przed ciosem; jeśli nie sięgają, szukają dojścia.'
 };
 const groups=moraleEnabled?(scenario.enemyGroups??[]).map(g=>({id:g.id,name:g.name,members:[...g.members],style:g.style,index:0,acted:new Set()})):[];
 const groupOf=u=>groups.find(g=>g.members.includes(u.id));
 const orderOf=g=>directives[g.style]?.[g.index]??'Zwykły atak';
 function groupDone(u){
  const g=groupOf(u);if(!g||!directives[g.style])return;
  g.acted.add(u.id);
  const remaining=alive('enemy').filter(v=>g.members.includes(v.id));
  if(remaining.length&&remaining.every(v=>g.acted.has(v.id))){const previous=orderOf(g);g.index=(g.index+1)%directives[g.style].length;g.acted.clear();log('groupOrder',{actor:g.name,group:g.id,previous,order:orderOf(g),reason:'wszyscy pozostali w oddziale zakończyli swoje kolejki'});}
 }
 const wait=u=>Math.ceil(100/u.initiative);
 const peek=(list,prior,n)=>{let q=list.slice().sort((a,b)=>a.due-b.due||b.initiative-a.initiative||a.id.localeCompare(b.id));return n>=2&&q[0]?.id===prior&&q.length>1?q[1]:q[0];};
 const freshAP=()=>pool==='shared'?{mode:pool,shared:5}:{mode:pool,move:2,act:3};
 const category=t=>pool==='shared'?'shared':t==='move'?'move':'act';
 const pay=(t,n)=>{ap[category(t)]-=n;};
 const afford=(t,n)=>ap[category(t)]>=n;
 function queue(limit=7,coverLiving=false){
  const q=alive().map(u=>({...u})),seen=new Set(),ret=[];let p=last,n=streak,t=tick;
  const add=(row,at)=>{ret.push({id:row.id,tick:at});if(coverLiving)seen.add(row.id);};
  if(active){const row=q.find(x=>x.id===active);if(row){add(row,tick);row.due=t+wait(row);}}
  while(q.length&&(ret.length<limit||(coverLiving&&seen.size<q.length))){
   const u=peek(q,p,n);t=Math.max(t,u.due);add(u,t);n=u.id===p?n+1:1;p=u.id;u.due=t+wait(u);
  }
  return ret;
 }
 const spells={spark:{name:'Iskra',manaCost:1,cost:2,preparationTurns:0,range:3,cooldownTurns:1,power:2},bolt:{name:'Skupiony pocisk',manaCost:3,cost:2,preparationTurns:1,range:4,cooldownTurns:2,power:5},...(combo?.spells??{})};
 const opposite=s=>s==='player'?'enemy':'player';
 const hasShield=u=>scenario.equipment?.[u.id]?.shield===true;
 function shieldBetween(u,v){
  const a=cell(u),b=cell(v),n=distance(a,b);
  for(let i=1;i<n;i++){
   const x=a.q+(b.q-a.q)*i/n,y=a.r+(b.r-a.r)*i/n;
   function hexAt(d){
    const q=x+d,r=y+2*d,z=-q-r;let Q=Math.round(q),R=Math.round(r),Z=Math.round(z);
    const ds=[Math.abs(Q-q),Math.abs(R-r),Math.abs(Z-z)];
    if(ds[0]>ds[1]&&ds[0]>ds[2])Q=-R-Z;
    else if(ds[1]>ds[2])R=-Q-Z;
    return key(Q,R);
   }
   const band=new Set([hexAt(0.0000001),hexAt(-0.0000001)]);
   const near=alive().filter(t=>t.id!==u.id&&t.id!==v.id&&hasShield(t)&&band.has(t.at));
   if(near.length)return {type:'shield',id:near[0].id,at:near[0].at};
  }
  return null;
 }
 function ctx(u){
  const us=alive().map(x=>({...x}));
  const landings=combo?.needsLandings?us.flatMap(a=>positional(a,true).filter(c=>c.type==='push'||c.type==='pull').map(c=>{const p=effect(c);return {actor:a.id,side:a.side,from:p.from,to:p.to};}).filter(c=>c.from!==c.to)):[];
  return {u,actor:u,tick,scenario,units:us,landings,cells:cells.map(c=>({...c,...combo?.projectCell?.(c,tick)})),range:spells.bolt.range,dist:distance,distance:(a,b)=>distance(by.get(a),by.get(b)),free:at=>by.has(at)&&!by.get(at).obstacle&&!occupied(at)};
 }
 function spellInfo(u,v,id,to){
  const {name,manaCost,preparationTurns,cooldownTurns}=spells[id];
  const range=spellRange(u,v??{at:to},spells[id]);
  const blockedBy=v?shieldBetween(u,v):to&&spells[id].projectile?shieldBetween(u,{at:to}):null;
  return {name,manaCost,preparationTurns,range,cooldownTurns,blockedBy,aftereffect:null,beneficiaries:[],...(combo?.describe?.({...ctx(u),v,id,to,queue:()=>queue(32),alive,reach,blockedBy,prepTurns:preparationTurns})??{})};
 }
 function magicOptions(u){
  if(!u.magic||u.magic.preparing||u.magic.cooldownLeft)return [];
  const opts=Object.entries(spells).flatMap(([spell,d])=>!d.cellTarget&&u.magic.mana>=d.manaCost&&afford('spell',d.cost)?enemy(u)
   .filter(v=>dist(u,v)<=spellRange(u,v,d)).map(v=>({type:d.preparationTurns?'prepare':'cast',actor:u.id,target:v.id,spell,cost:d.cost})):[]);
  const seen=new Set();
  for(const {spell,to} of combo?.cellOptions?.(ctx(u))??[]){
   const d=spells[spell],p=by.get(to),k=JSON.stringify([spell,to]);
   if(!d?.cellTarget||!p||seen.has(k)||dist(u,{at:to})>spellRange(u,{at:to},d)||u.magic.mana<d.manaCost||!afford('spell',d.cost))continue;
   seen.add(k);opts.push({type:d.preparationTurns?'prepare':'cast',actor:u.id,to,spell,cost:d.cost});
  }
  return opts;
 }
 function release(u,v,id,to){
  const d=spells[id];
  if(d.cellTarget){
   const x={...ctx(u),spell:id,to};
   const legal=by.has(to)&&dist(u,{at:to})<=spellRange(u,{at:to},d)&&(combo?.cellLegal?.(x)??(combo?.cellOptions?.(x)??[]).some(c=>c.spell===id&&c.to===to));
   if(!legal){log('spellInterrupted',{actor:u.id,spell:id,reason:'range-or-absent'});return;}
   const blocker=d.projectile?shieldBetween(u,{at:to}):null;
   if(blocker){log('spellBlocked',{actor:u.id,spell:id,blocker:blocker.id,at:blocker.at});return;}
   if(combo?.onSpell?.({...x,v:null,id,log}))log('spellCast',{actor:u.id,spell:id,to,armorLoss:0,hpLoss:0,fallen:false});
   return;
  }
  if(!v||!alive(v.side).some(x=>x.id===v.id)||dist(u,v)>spellRange(u,v,d)){log('spellInterrupted',{actor:u.id,spell:id,reason:'range-or-absent'});return;}
  const blocker=shieldBetween(u,v);
  if(blocker){log('spellBlocked',{actor:u.id,target:v.id,spell:id,blocker:blocker.id,at:blocker.at});return;}
  if(combo?.onSpell?.({u,v,id,tick,log})){log('spellCast',{actor:u.id,target:v.id,spell:id,armorLoss:0,hpLoss:0,fallen:false});return;}
  const armorLoss=Math.min(v.armor,d.power),hpLoss=Math.min(v.hp,d.power-armorLoss);
  v.armor-=armorLoss;v.hp-=hpLoss;
  log('spellCast',{actor:u.id,target:v.id,spell:id,armorLoss,hpLoss,fallen:v.hp===0});
  if(!v.hp)deathShock(v);settle();
 }
 function interrupt(u,reason='displacement'){
  if(!u.magic?.preparing)return;
  log('spellInterrupted',{actor:u.id,spell:u.magic.preparing.spell,reason});
  pending.delete(u.id);u.magic.preparing=null;
 }
 function magicBegin(u){
  if(!u.magic)return;
  const own=ownTurns.get(u.id)??0;
  if(own&&own%2===0)u.magic.mana=Math.min(u.magic.maxMana,u.magic.mana+1);
  u.magic.cooldownLeft=Math.max(0,u.magic.cooldownLeft-1);
  const c=pending.get(u.id);if(!c)return;
  const p=u.magic.preparing;
  p.turnsRemaining=Math.max(0,p.turnsRemaining-1);
  p.waitingForOpponent=magicTurns[opposite(u.side)]<=c.opponent;
  if(p.turnsRemaining||p.waitingForOpponent)return;
  pending.delete(u.id);u.magic.preparing=null;
  release(u,get(c.target),p.spell,c.to);
 }
 function begin(){
  const u=peek(alive(),last,streak);if(!u)return;
  tick=Math.max(tick,u.due);
  if(formations)for(const v of alive())if(v.braceUntil&&v.braceUntil<=tick){log('braceExpired',{actor:v.id,used:!!v.braceUsed});v.braceUntil=0;}
  streak=u.id===last?streak+1:1;last=active=u.id;u.moveStopped=false;if(counterEnabled)u.counterUsed=false;ap=freshAP();rollback=[];
  log('turn',{actor:u.id});combo?.onTurn?.({u,tick,log});magicBegin(u);
 }
 function settle(){
  const side=!alive('player').length?'player':!alive('enemy').length?'enemy':null;
  if(!side)return;
  finish=side==='enemy'?'win':'loss';
  if(magicEnabled){
   const last=events.findLast(e=>e.type==='broken'&&get(e.actor)?.side===side||e.fallen&&get(e.target)?.side===side);
   if(last)finishCause={kind:last.type==='broken'?'retreat':'fall',actor:last.type==='broken'?last.actor:last.target,side};
  }
  if(moraleEnabled){
   const causes=units.filter(u=>u.side===side&&u.hp>0&&u.retreated).map(u=>u.breakCause);
   if(causes.length&&(!magicEnabled||finishCause?.kind==='retreat')){breakdown={side,tick,causes,firstCause:firstBreak[side]};log('breakdown',{side,firstCause:breakdown.firstCause});}
  }
  active=null;
 }
 function end(){const u=get(active);if(magicEnabled){magicTurns[u.side]++;if(u.magic)ownTurns.set(u.id,(ownTurns.get(u.id)??0)+1);}if(moraleEnabled&&u.hp&&!u.broken){const a=numbers(u);if(a.attackers-a.supporters>=2)moraleChange([[u,16,'surrounded',{attackers:a.attackers,supporters:a.supporters}]]);}groupDone(u);u.due=tick+wait(u);active=null;rollback=[];settle();if(!finish)begin();}
 function numbers(v,at=v.at,excluded=new Set(),positions={}){
  const spot=by.get(at),ring=alive().filter(x=>x.id!==v.id&&!excluded.has(x.id)&&distance(by.get(positions[x.id]??x.at),spot)===1);
  const attackers=ring.filter(x=>x.side!==v.side).length,supporters=ring.length-attackers;
  return {attackers,supporters,bonus:Math.min(12,Math.max(0,attackers-Math.max(1,supporters))*4)};
 }
 function odds(u,v,position=true){
  const protection=Math.min(15,u.misses*5),graze=22;
  const n=moraleEnabled&&v?numbers(v):null,bonus=n?Math.min(n.bonus,16-protection):0;
  const height=position&&v&&u.weapon!=='bow'?Math.sign(high(u)-high(v))*8:0;
  const hit=Math.max(0,Math.min(100-graze,62+protection+bonus+height+Number(position&&v&&u.weapon!=='bow'&&rear(u,v))*8));
  return {hit,graze,miss:100-hit-graze,protection,...(n?{numbers:{...n,bonus}}:{})};
 }
 function nearBreak(u,at=u.at,excluded=new Set(),positions={}){
  if(!moraleEnabled||u.retreated||!u.hp||excluded.has(u.id)||u.morale>breakThreshold+deathMorale)return null;
  const n=numbers(u,at,excluded,positions);
  if(n.attackers-n.supporters>=2)return {actor:u.id,morale:u.morale,reason:'surrounded',attackers:n.attackers,supporters:n.supporters};
  const e=events.findLast(x=>x.type==='morale'&&x.actor===u.id);
  return e?{actor:u.id,morale:u.morale,reason:e.reason,...(e.source?{source:e.source}:{}),...(e.attackers===undefined?{}:{attackers:e.attackers,supporters:e.supporters})}:null;
 }
 function moraleChange(changes){
  const direct=[];
  function apply(u,delta,reason,detail){
   if(!u.hp||u.escaped||u.broken)return false;
   const from=u.morale,to=Math.max(0,from-delta);
   u.morale=to;log('morale',{actor:u.id,reason,from,to,...detail});
   if(to>breakThreshold)return false;
   u.broken=true;u.retreated=true;combo?.onRemove?.({u,reason:'retreated',tick,log});u.breakCause={actor:u.id,reason,...detail};
   firstBreak[u.side]??={...u.breakCause,tick};
   log('broken',{actor:u.id,reason,...detail});
   interrupt(u,'retreated');
   return true;
  }
  for(const [u,delta,reason,detail] of changes)if(apply(u,delta,reason,detail))direct.push(u);
  // One bounded wave: new panics from the wave never seed this same shock.
  const neighbors=new Map();
  for(const u of direct)for(const v of alive(u.side))if(v.id!==u.id&&dist(u,v)===1&&!neighbors.has(v.id))neighbors.set(v.id,u.id);
  for(const [id,source] of neighbors)apply(get(id),20,'panic',{source});
 }
 const deathMorale=38, breakThreshold=25;
 function deathShock(v){
  interrupt(v,'fallen');combo?.onRemove?.({u:v,reason:'fallen',tick,log});
  if(moraleEnabled)moraleChange(alive(v.side).filter(u=>dist(u,v)===1).map(u=>[u,deathMorale,'death',{source:v.id}]));
 }
 function strikeDamage(u,v,outcome){
  if(outcome==='miss')return {armorLoss:0,hpLoss:0};
  const w=weapon(u),power=outcome==='hit'?w.power:Math.max(1,Math.floor(w.power/2));
  const armorLoss=Math.min(v.armor,Math.ceil(power*w.armor));return {armorLoss,hpLoss:Math.min(v.hp,power-armorLoss)};
 }
 function strike(u,v,reaction,kind){
  const chance=odds(u,v,!reaction||kind==='counterattack');roll=(Math.imul(1664525,roll)+1013904223)>>>0;draws.push(roll);
  const n=roll/4294967296*100;
  const pendingShot=u.weapon==='bow'&&(!reaction||kind==='counterattack')?bowPosition(u,v,chance):null;
  const result=pendingShot?.slots.find(x=>n*100<x.end)?.key;const intended=v;
  u.facing=face(u,intended);
  if(result?.startsWith('terrain:')){u.misses++;log('shotIntercepted',{actor:u.id,intended:intended.id,at:result.slice(8)});return 'miss';}
  if(result?.startsWith('unit:')){v=get(result.slice(5));log('shotIntercepted',{actor:u.id,target:v.id,intended:intended.id,at:v.at});}
  const outcome=pendingShot?(v!==intended?'hit':result):(n<chance.hit?'hit':n<chance.hit+chance.graze?'graze':'miss');
  combo?.onHit?.({u,v,outcome,reaction,log});
  let a=0,h=0;
  if(outcome==='miss')u.misses++;else {
   u.misses=0;const damage=strikeDamage(u,v,outcome);
   a=damage.armorLoss;h=damage.hpLoss;v.armor-=a;v.hp-=h;
  }
  log('attack',{actor:u.id,target:v.id,outcome,reaction,...(kind?{kind}:{}),armorLoss:a,hpLoss:h,fallen:v.hp===0});if(v.hp===0)deathShock(v);settle();return outcome;
 }
 function leaving(u,to){
  const a=cell(u),b=by.get(to);
  return enemy(u).flatMap(v=>{
   if(weapon(v).min!==1)return [];
   const braced=v.braceUntil>tick, radius=braced?2:1;
   const before=distance(a,cell(v)),after=distance(b,cell(v));
   if(before<=radius&&after>radius)return [{actor:v.id,odds:odds(v,u,false),...(formations?{kind:'departure'}:{})}];
   if(formations&&braced&&before>radius&&after<=radius)return [{actor:v.id,odds:odds(v,u,false),kind:'entry'}];
   return [];
  });
 }
 function counter(u,v){
  return counterEnabled&&!v.counterUsed&&targets(v).some(t=>t.id===u.id)?{actor:v.id,odds:v.weapon==='bow'?bowPosition(v,u,odds(v,u)).odds:odds(v,u),conditional:'survives'}:null;
 }
 const displaced=t=>t==='push'||t==='pull'||t==='swap';
 const collision=u=>({id:u.id,armorLoss:Math.min(u.armor,2),hpLoss:Math.min(u.hp,Math.max(0,2-u.armor))});
 function positional(u,geometryOnly=false){
  const p=cell(u),w=weapon(u),out=[];
  for(const v of alive().filter(v=>v.id!==u.id)){
   const q=cell(v),d=dist(u,v);
   if(v.side===u.side){
    if(d===1&&u.skills.includes('swap')&&afford('swap',1))out.push({type:'swap',actor:u.id,target:v.id,to:u.at,cost:1});
    continue;
   }
   if(d===1&&u.equipment.includes('push')&&(geometryOnly||afford('push',w.cost))){
    const to=key(2*q.q-p.q,2*q.r-p.r);
    if(by.has(to))out.push({type:'push',actor:u.id,target:v.id,to,cost:w.cost});
   }
   if(d===2&&u.equipment.includes('pull')&&(geometryOnly||afford('pull',w.cost))){
    for(const [dq,dr] of dirs){
     const to=by.get(key(q.q+dq,q.r+dr));
     if(to&&!to.obstacle&&!occupied(to.id)&&distance(p,to)===1)out.push({type:'pull',actor:u.id,target:v.id,to:to.id,cost:w.cost});
    }
   }
  }
  return out;
 }
 function effect(c){
  const u=get(c.actor),v=get(c.target),other=alive().find(x=>x.at===c.to);
  const blockedBy=c.type==='push'?(by.get(c.to).obstacle?{type:'obstacle',at:c.to}:other?{type:'unit',id:other.id,at:c.to}:null):null;
  const to=blockedBy?v.at:c.to,actorTo=c.type==='swap'?v.at:u.at;
  const impact=blockedBy?[collision(v),...(other?[collision(other)]:[])]:[];
  const falls=new Set(impact.filter(i=>i.hpLoss>=get(i.id).hp).map(i=>i.id));
  const alliesInRange=(c.type==='swap'||falls.has(v.id)?[]:alive(u.side).filter(x=>x.id!==u.id&&!falls.has(x.id))).filter(x=>{
   const w=weapon(x),d=distance(cell(x),by.get(to));return d>=w.min&&d<=extent(x,{at:to},w);
  }).map(x=>x.id);
  return {from:v.at,to,actorTo,blockedBy,impact,alliesInRange,...(moraleEnabled&&c.type!=='swap'?{numbers:numbers(v,to,falls),nearBreak:nearBreak(v,to,falls)}:{})};
 }
 function actions(){
  if(finish||!active)return [];const u=get(active),w=weapon(u),p=cell(u),list=[];
  if(u.magic?.preparing)return [{type:'end',actor:u.id,cost:0}];
  for(const [dq,dr] of dirs){const at=by.get(key(p.q+dq,p.r+dr));if(!u.moveStopped&&at&&stepPassable(at,u)&&!occupied(at.id)&&afford('move',at.moveCost))list.push({type:'move',actor:u.id,to:at.id,cost:at.moveCost,reactions:leaving(u,at.id)});}
  if(afford('attack',w.cost))for(const v of targets(u))list.push({type:'attack',actor:u.id,target:v.id,cost:w.cost,odds:u.weapon==='bow'?bowPosition(u,v,odds(u,v)).odds:odds(u,v),...(counterEnabled?{counterattack:counter(u,v)}:{})});
  if(formations)list.push(...positional(u));
  if(magicEnabled)list.push(...magicOptions(u));
  if(u.weapon==='pike'&&tick>=u.cooldownAt&&afford('special',2))list.push({type:'special',actor:u.id,cost:2});
  if(rollback.length&&u.side==='player')list.push({type:'undo',actor:u.id,cost:0});
  list.push({type:'end',actor:u.id,cost:0});return list;
 }
 const sig=c=>JSON.stringify([c.type,c.actor,c.to??null,c.target??null,...(c.spell?[c.spell]:[])]);
 // Index every legal action on committed transitions, never while reading the UI.
 function indexActions(){for(const c of actions()){const k=sig(c);if(!ids.has(k))ids.set(k,ids.size+1);}}
 function idFor(c){return ids.get(sig(c));}
 // Copy plugin snapshots together with the normal checkpoint so mutable references cannot alias it.
 function checkpoint(){return copy({units,events,draws,roll,ap,finish,active,...(snapshots?{comboState:combo.snapshot()??null}:{})});}
 function perform(c){
  const u=get(c.actor);
  if(c.type==='end'){end();return;}
  if(c.type==='undo'){const s=rollback.pop();({units,events,draws,roll,ap,finish,active}=s);if(snapshots)combo.restore(s.comboState);return;}
  if(c.type==='move'){
   if(c.reactions.length)rollback=[];
   else if(u.side==='player')rollback.push(checkpoint());
   pay('move',c.cost);const from=u.at;u.facing=face(u,{at:c.to});u.at=c.to;log('move',{actor:u.id,from,to:c.to,cost:c.cost,...(groupOf(u)?{groupOrder:orderOf(groupOf(u))}:{})});combo?.onMove?.({u,from,to:c.to,tick,log});
   for(const r of c.reactions){if(!u.hp)break;const v=get(r.actor);if(!v.hp)continue;
    if(formations&&v.braceUntil>tick)v.braceUsed=true;
    const out=strike(v,u,true,r.kind==='entry'?'entry':undefined);if(out==='hit'){u.moveStopped=true;log('stopped',{actor:u.id,by:v.id,at:u.at});break;}}
   if(!finish&&(!u.hp||u.retreated))end();
   return;
  }
  if(c.type==='cast'||c.type==='prepare'){
   const d=spells[c.spell];rollback=[];pay('spell',c.cost);u.magic.mana-=d.manaCost;u.magic.cooldownLeft=d.cooldownTurns;
   if(c.type==='cast'){release(u,get(c.target),c.spell,c.to);return;}
   u.magic.preparing={spell:c.spell,turnsRemaining:d.preparationTurns,...preparationReach(u,d),waitingForOpponent:true};
   pending.set(u.id,{target:c.target,to:c.to,opponent:magicTurns[opposite(u.side)]});
   log('spellPrepare',{actor:u.id,spell:c.spell,turnsRemaining:d.preparationTurns,...preparationReach(u,d)});
   end();return;
  }
  if(c.type==='attack'){
   rollback=[];pay('attack',c.cost);
   const v=get(c.target),reply=counter(u,v);
   strike(u,v,false);
   if(reply&&u.hp&&v.hp&&!u.retreated&&!v.retreated&&!finish){v.counterUsed=true;strike(v,u,true,'counterattack');if(!finish&&(!u.hp||u.retreated))end();}
   return;
  }
  if(displaced(c.type)){
   const e=effect(c),v=get(c.target);
   if(c.type==='swap'&&u.side==='player')rollback.push(checkpoint());
   else rollback=[];
   pay(c.type,c.cost);v.at=e.to;u.at=e.actorTo;
   if((c.type==='push'||c.type==='pull')&&e.from!==e.to)interrupt(v);
   log(c.type,{actor:u.id,target:v.id,from:e.from,to:e.to,actorTo:e.actorTo,blockedBy:e.blockedBy});
   for(const i of e.impact){
    const x=get(i.id);x.armor-=i.armorLoss;x.hp-=i.hpLoss;
    log('collision',{actor:u.id,target:x.id,at:c.to,armorLoss:i.armorLoss,hpLoss:i.hpLoss,fallen:x.hp===0});
   }
   for(const i of e.impact)if(get(i.id).hp===0)deathShock(get(i.id));
   if((c.type==='push'||c.type==='pull')&&e.from!==e.to&&v.hp&&!v.retreated){
    const result=combo?.onDisplace?.({kind:c.type,actor:u,subject:v,from:e.from,to:e.to,tick,log});
    if(Number.isFinite(result?.power)&&result.power>0){
     const armorLoss=Math.min(v.armor,result.power),hpLoss=Math.min(v.hp,result.power-armorLoss);
     v.armor-=armorLoss;v.hp-=hpLoss;
     log('comboDamage',{actor:u.id,target:v.id,armorLoss,hpLoss,fallen:v.hp===0,kind:c.type});
     if(!v.hp)deathShock(v);
    }
   }
   settle();if(!finish&&u.retreated)end();return;
  }
  if(c.type==='special'){pay('special',c.cost);u.braceUntil=tick+12;u.cooldownAt=tick+20;if(formations)u.braceUsed=false;log('brace',{actor:u.id,until:u.braceUntil,readyAt:u.cooldownAt});}
 }
 const stepPassable=(cell,u)=>!cell.obstacle||combo?.movementPassable?.({cell,u,tick,scenario})===true;
 function detour(u,legal){
  const starts=legal.filter(c=>c.type==='move'),w=weapon(u),foes=enemy(u);
  if(!starts.length)return null;
  const seen=new Map([[u.at,0]]), open=[];
  for(const first of starts){seen.set(first.to,first.cost);open.push({at:first.to,cost:first.cost,first});}
  while(open.length){
   open.sort((a,b)=>a.cost-b.cost||a.first.reactions.length-b.first.reactions.length);
   const part=open.shift(),p=by.get(part.at);
   if(seen.get(part.at)!==part.cost)continue;
   if(foes.some(v=>{const d=distance(p,cell(v));return d>=w.min&&d<=extent({...u,at:p.id},v,w);}))return part.first;
   for(const [dq,dr] of dirs){
    const c=by.get(key(p.q+dq,p.r+dr));
    if(!c||!stepPassable(c,u)||occupied(c.id))continue;
    const cost=part.cost+c.moveCost;
    if(cost>=(seen.get(c.id)??Infinity))continue;
    seen.set(c.id,cost);open.push({at:c.id,cost,first:part.first});
   }
  }
  return null;
 }
 function driveEnemy(){
  // Keep all timing, focus, regeneration and responses on the normal end() path.
  // Only skip when there is literally no other legal player command, including Undo.
  const seenIdle=new Set();let autoCount=0;
  while(!finish&&active){
   const u=get(active),legal=actions();
   if(u.side==='player'){
    if(!u.magic||legal.length!==1||legal[0].type!=='end')break;
    // A fully isolated battle can have no move, hit or resource change on either side.
    // Do not trap create()/step(): when the state repeats, keep the real End.
    const idle=JSON.stringify([u.id,last,streak,ap,draws.length,units.map(v=>({...v,due:v.due-tick,braceUntil:Math.max(0,v.braceUntil-tick),cooldownAt:Math.max(0,v.cooldownAt-tick)})),groups.map(g=>[g.index,[...g.acted]])]);
    if(!u.magic.preparing&&seenIdle.has(idle)||autoCount>=64)break;
    seenIdle.add(idle);autoCount++;
    log('mageAutoEnd',{actor:u.id,reason:u.magic.preparing?'preparing':'no-options'});
    perform(legal[0]);continue;
   }
   if(!magicEnabled&&!moraleEnabled&&alive('enemy').length===1&&!targets(u).length){u.escaped=true;escaped=u.id;log('flee',{actor:u.id});settle();break;}
   const magic=legal.filter(c=>c.spell&&(!c.target||!shieldBetween(u,get(c.target))));
   const preparations=magic.filter(c=>c.type==='prepare');
   const choice=combo?.scoring?preparations.map(c=>({c,score:combo.scoring({u,v:get(c.target),to:c.to,tick,preview:spellInfo(u,get(c.target),c.spell,c.to)})})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score)[0]?.c:preparations[0];
   const cast=magic.find(c=>c.type==='cast'&&c.target&&get(c.target).hp+get(c.target).armor<=spells[c.spell].power)??choice??magic.find(c=>c.type==='cast');
   if(cast){perform(cast);continue;}
   const attackPriority=c=>combo?.attackPriority?.({u,v:get(c.target)})??0;
   const attack=legal.filter(c=>c.type==='attack').sort((a,b)=>attackPriority(b)-attackPriority(a)||get(a.target).hp-get(b.target).hp)[0];
   const position=formations?legal.find(c=>c.type==='push'&&effect(c).impact.some(i=>get(i.id).side!==u.side)&&!effect(c).impact.some(i=>get(i.id).side===u.side))??legal.find(c=>c.type==='pull'&&effect(c).alliesInRange.length>0)??(!attack?legal.find(c=>c.type==='pull'||c.type==='push'):null):null;
   const group=groupOf(u);
   if(group?.style==='riders'&&scenario.riderWing){
    const c=riders.decide({u,phase:group.index,legal,units:alive(),...scenario.riderWing,dist:(a,b)=>distance(by.get(a),by.get(b)),cell:at=>by.get(at),neighbors:at=>{const {q,r}=by.get(at);return dirs.map(([dq,dr])=>key(q+dq,r+dr)).filter(x=>by.has(x));},clear:at=>stepPassable(by.get(at),u)&&!occupied(at),weapon,rear,extent});
    if(c){perform(c);continue;}
   }
   const chooseAttack=group?.style==='shield'&&group.index===1?attack??position:position??attack;
   if(group?.style==='bow'&&group.index===0&&attack){
    const w=weapon(u),foes=enemy(u),minRange=at=>Math.min(...foes.map(v=>distance(by.get(at),cell(v))));
    const current=minRange(u.at),away=legal.filter(c=>c.type==='move'&&!c.reactions.length&&minRange(c.to)>current&&foes.some(v=>{const d=distance(by.get(c.to),cell(v));return d>=w.min&&d<=extent({...u,at:c.to},v,w);})).sort((a,b)=>minRange(b.to)-minRange(a.to));
    if(current<=2&&away[0]){perform(away[0]);continue;}
   }
   if(chooseAttack){perform(chooseAttack);continue;}
   if(group?.style==='shield'&&group.index===1){perform(legal.find(c=>c.type==='end'));continue;}
   const d=at=>Math.min(...enemy(u).map(v=>{let n=distance(by.get(at),cell(v)),w=weapon(u);return Math.max(0,w.min-n,n-extent({...u,at},v,w));}));
   const moves=legal.filter(c=>c.type==='move').sort((a,b)=>d(a.to)-d(b.to)||a.reactions.length-b.reactions.length);
   const brace=formations?legal.find(c=>c.type==='special'):null;
   if(brace&&enemy(u).some(v=>dist(u,v)===3&&weapon(v).max<=2)){perform(brace);perform(legal.find(c=>c.type==='end'));continue;}
   // Recompute the same route criterion after every paid step; do not turn back to a geometric shortcut.
   const around=(magicEnabled||group?.style==='shield')&&d(u.at)>0?detour(u,legal):null;
   if(around){perform(around);continue;}
   if(group?.style!=='shield'&&moves[0]&&d(moves[0].to)<d(u.at)){perform(moves[0]);continue;}
   perform(legal.find(c=>c.type==='end'));
  }
 }
 function order(c){const a=actions().find(x=>c&&sig(x)===sig(c));if(!a||get(active)?.side!=='player')throw Error('To nie jest dostępny rozkaz.');tape.push(copy(a));perform(a);driveEnemy();indexActions();return fact();}
 function reach(id){const u=get(id);if(!u||!u.hp||u.escaped||u.retreated)return [];const w=weapon(u);return cells.filter(p=>{let d=distance(cell(u),p);return d>=w.min&&d<=extent(u,{at:p.id},w)}).map(p=>p.id);}
 function fact(){return copyView({name,tick,finish,cells:combo?.projectCell?cells.map(c=>({...c,...combo.projectCell(c,tick)})):cells,units:moraleEnabled||magicEnabled?units.map(u=>({...u,...(moraleEnabled?{nearBreak:nearBreak(u)}:{}),...(u.magic?.preparing?{magic:{...u.magic,preparing:{...u.magic.preparing,waitingForOpponent:magicTurns[opposite(u.side)]<=pending.get(u.id).opponent}}}:{})})):units,active,queue:finish?[]:queue(7,true),ap,events,escaped,undoable:rollback.length>0,...(magicEnabled?{finishCause}:{}),...(moraleEnabled?{breakdown,enemyGroups:groups.map(g=>({id:g.id,name:g.name,order:orderOf(g),movement:orderMeaning[orderOf(g)]??null,members:g.members}))}: {})});}
 function label(c){return c.spell?(c.type==='prepare'?'Przygotuj: ':'Rzuć: ')+spells[c.spell].name+' → '+(c.target??coord(c.to))+' · '+c.cost+' PA · '+spells[c.spell].manaCost+' many':displaced(c.type)?({push:'Odepchnij',pull:'Przyciągnij',swap:'Zamień miejsca z'})[c.type]+': '+c.target+' · '+c.cost+' PA · '+coord(effect(c).to):c.type==='move'?'Krok na '+coord(c.to)+' · '+c.cost+' PA'+(c.reactions.length?' · ryzyko ciosu: '+c.reactions.map(x=>x.actor).join(', ')+' · po ujawnieniu ciosu nie można cofnąć':''):
  c.type==='attack'?'Uderz: '+c.target+' · '+c.cost+' PA · odległość w polach: '+dist(get(c.actor),get(c.target))+' · trafienie '+c.odds.hit+'%, draśnięcie '+c.odds.graze+'%, pudło '+c.odds.miss+'%'+(c.odds.protection?' · ochrona przed pechem +'+c.odds.protection:''):
  c.type==='undo'?'Cofnij próbny krok i działania od niego':c.type==='special'?'Nastaw włócznię · '+c.cost+' PA · '+(formations?'przez chwilę grozi ciosem przy wejściu i odejściu na granicy dwóch pól':'przez chwilę zagrażasz odchodzącym również z dwóch pól'):'Zakończ kolej';}
 function commands(){return actions().map(c=>idFor(c)+'. '+label(c)).join('\n');}
 const coord=id=>{const p=by.get(id);return p?String.fromCharCode(65+p.q)+(p.r+1):id;};
 function explain(e){
  const pluginExplanation=combo?.explain?.(e);if(pluginExplanation)return pluginExplanation;
  if(e.type==='shotIntercepted')return e.actor+' → '+e.intended+': strzał trafił '+(e.target??('przeszkodę na '+coord(e.at)))+'.';
  if(e.type==='comboDamage')return e.actor+' → '+e.target+': skutek przesunięcia'+(e.armorLoss?' · pancerz −'+e.armorLoss:'')+(e.hpLoss?' · PŻ −'+e.hpLoss:'')+(e.fallen?' · poległ(a)':'')+'.';
  if(e.type==='mageAutoEnd')return e.actor+(e.reason==='preparing'?': podtrzymuje przygotowanie, kolejka mija bez rozkazu.':': brak dostępnego działania, kolejka mija bez rozkazu.');
  if(e.type==='spellPrepare')return e.actor+' przygotowuje '+spells[e.spell].name+' · zasięg '+(e.baseRange==null?e.range:e.baseRange+'; '+e.range+' tylko w dół')+'.';
  if(e.type==='spellInterrupted'&&e.reason==='range-or-absent'&&spells[e.spell]?.cellTarget)return e.actor+' · '+spells[e.spell].name+': czar nie zadziałał, bo wybranego pola nie dało się już użyć.';
  if(e.type==='spellInterrupted')return e.actor+' · przerwano '+spells[e.spell].name+({displacement:' po przesunięciu.',fallen:' — mag poległ.',retreated:' — mag opuścił pole.','range-or-absent':' — cel poza zasięgiem albo opuścił pole.'})[e.reason];
  if(e.type==='spellBlocked')return e.blocker+' zatrzymuje pocisk od '+e.actor+' tarczą.';
  if(e.type==='spellCast')return e.actor+' rzuca '+spells[e.spell].name+' → '+(e.target??coord(e.to))+(e.armorLoss?' · pancerz −'+e.armorLoss:'')+(e.hpLoss?' · PŻ −'+e.hpLoss:'')+(e.fallen?' · poległ(a)':'')+'.';
  if(e.type==='attack')return (e.kind==='counterattack'?'Kontratak: ':e.kind==='entry'?'Cios przy wejściu: ':e.reaction?'Cios przy odejściu: ':'')+e.actor+' → '+e.target+': '+({hit:'trafienie',graze:'draśnięcie',miss:'pudło'}[e.outcome])+(e.armorLoss?' · pancerz −'+e.armorLoss:'')+(e.hpLoss?' · PŻ −'+e.hpLoss:'')+(e.fallen?' · poległ(a)':'')+'.';
  if(moraleEnabled&&e.type==='push'&&e.blockedBy)return e.actor+' odpycha '+e.target+' '+(e.blockedBy.type==='unit'?'na '+e.blockedBy.id:'na skałę na '+coord(e.blockedBy.at))+'.';
  if(displaced(e.type))return e.actor+' → '+e.target+': '+({push:'odepchnięcie',pull:'przyciągnięcie',swap:'zamiana'})[e.type]+' · '+coord(e.from)+' → '+coord(e.to)+(e.blockedBy?' · zderzenie':'')+'.';
  if(moraleEnabled&&e.type==='collision')return e.target+' · zderzenie na '+coord(e.at)+(e.armorLoss?' · pancerz −'+e.armorLoss:'')+(e.hpLoss?' · PŻ −'+e.hpLoss:'')+(e.fallen?' · poległ(a)':'')+'.';
  if(e.type==='collision')return e.target+' · zderzenie na '+coord(e.at)+' · pancerz −'+e.armorLoss+' · PŻ −'+e.hpLoss+(e.fallen?' · poległ(a)':'')+'.';
  if(e.type==='groupOrder')return e.actor+' zmieniają rozkaz z „'+e.previous+'” na „'+e.order+'”, bo '+e.reason+'.';
  if(e.type==='morale')return e.actor+' · morale '+e.from+' → '+e.to+': '+(e.reason==='death'?'obok pada '+e.source:e.reason==='panic'?'udziela się panika '+e.source:'otoczenie: '+e.attackers+' wrogów, '+e.supporters+' sojuszników')+'.';
  if(e.type==='broken')return e.actor+' załamuje się i opuszcza pole.';
  if(e.type==='breakdown')return (e.side==='enemy'?'Wrogowie':'Nasz oddział')+' wycofują się. Pierwsze załamanie: '+e.firstCause.actor+'.';
  if(e.type==='move')return e.actor+' idzie na '+coord(e.to)+' ('+e.cost+' PA)'+(e.groupOrder?' · rozkaz: '+e.groupOrder:'')+'.';
  if(e.type==='braceExpired')return e.actor+' kończy nastawienie włóczni'+(e.used?'.':' bez ciosu.') ;
  if(e.type==='brace')return e.actor+' nastawia włócznię do chwili '+e.until+'; ponownie dostępna od '+e.readyAt+'.';
  if(e.type==='stopped')return e.by+' zatrzymuje '+e.actor+' na '+coord(e.at)+'.';
  if(e.type==='flee')return e.actor+' ucieka z pola.';
  return 'Kolej: '+e.actor+'.';
 }
 function preview(input){
  const found=actions().find(c=>typeof input==='object'?sig(c)===sig(input):String(idFor(c))===String(input));
  if(!found)throw Error('To nie jest dostępny rozkaz.');
  const u=get(found.actor),from=u.at,to=found.to??from;
  const e=displaced(found.type)?effect(found):null;
  if(e&&e.from!==e.to&&(found.type==='push'||found.type==='pull')){
   const desc=combo?.describeDisplacement?.({kind:found.type,actor:u,subject:get(found.target),from:e.from,to:e.to,tick});
   if(desc)e.combo=desc;
  }
  const v=found.target?get(found.target):null;
  const excluded=new Set((e?.impact??[]).filter(i=>i.hpLoss>=get(i.id).hp).map(i=>i.id));
  const positions=found.type==='move'?{[u.id]:to}:e?{[u.id]:e.actorTo,[v.id]:e.to}:{};
  const risks=moraleEnabled?[nearBreak(u,positions[u.id]??from,excluded,positions),...(v?[nearBreak(v,positions[v.id]??v.at,excluded,positions)]:[])].filter(Boolean):[];
  // A collision discloses certain injuries, not the outcome of an ordinary roll.
  // Show only direct, local death shocks that can break a surviving witness.
  if(moraleEnabled&&e?.impact.length){
   const byWitness=new Map(risks.map(r=>[r.actor,r]));
   for(const id of excluded){
    const fallen=get(id),where=by.get(positions[id]??fallen.at);
    for(const ally of alive(fallen.side)){
     if(excluded.has(ally.id)||ally.morale>breakThreshold+deathMorale||distance(by.get(positions[ally.id]??ally.at),where)!==1)continue;
     if(byWitness.get(ally.id)?.projected)continue;
     byWitness.set(ally.id,{actor:ally.id,morale:ally.morale,reason:'death',source:id,projected:true});
    }
   }
   risks.splice(0,risks.length,...byWitness.values());
  }
  const target=v??(found.to?{at:found.to}:null), h=target?Math.sign(high(u)-high(target)):0;
  const shot=found.type==='attack'&&v&&u.weapon==='bow'?bowPosition(u,v,odds(u,v)):null;
  const position=shot?shot.position:(found.spell||found.type==='attack')&&target?{rear:found.type==='attack'&&rear(u,v),walls:[],elevation:h?{relation:h>0?'higher':'lower',rangeBonus:Number(h>0&&Boolean(found.spell))}:null,intercepts:[]}:null;
  return copy({action:found,from,to,position,...(shot&&u.side==='player'?{projectileLine:shot.projectileLine}:{}),...(found.type==='attack'&&v?{directDamage:{hit:strikeDamage(u,v,'hit'),graze:strikeDamage(u,v,'graze')}}:{}),...(found.spell?{spell:spellInfo(u,v,found.spell,found.to)}:{}),irreversible:['attack','push','pull','cast','prepare'].includes(found.type)||Boolean(found.reactions?.length),...(e?{effect:e}:{}),...(counterEnabled&&found.type==='attack'?{counterattack:found.counterattack}:{}),...(moraleEnabled&&found.type==='attack'?{numbers:found.odds.numbers}:{}),...(moraleEnabled?{moraleRisk:risks}:{}),route:found.type==='move'?[from,to]:[],cost:found.cost,pool:ap,remaining:{...ap,[category(found.type)]:ap[category(found.type)]-found.cost}});
 }
 function previewText(c){
  const d=preview(c);return [label(d.action),...(d.spell?['Zasięg: '+d.spell.range+'; przygotowanie: '+d.spell.preparationTurns+'; odnowienie: '+d.spell.cooldownTurns+'.',...(d.spell.blockedBy?['Pocisk zatrzyma tarcza: '+d.spell.blockedBy.id+'.']:[]),...(d.spell.aftereffect?[(typeof d.spell.aftereffect==='string'?d.spell.aftereffect:d.spell.aftereffect.text??'')+'.','Może wykorzystać w obecnej kolejce: '+(d.spell.beneficiaries.join(', ')||'nikt')+'.']:[])]:[]),...(d.route.length?['Trasa: '+d.route.map(coord).join(' → ')]:[]),...(d.effect?['Cel: '+coord(d.effect.from)+' → '+coord(d.effect.to)+(d.effect.blockedBy?' · zderzenie':'')+'; potem dosięgną: '+(d.effect.alliesInRange.join(', ')||'nikt')+'.',...d.effect.impact.map(i=>i.id+': pancerz −'+i.armorLoss+', PŻ −'+i.hpLoss)]:[]),...(d.counterattack?['Kontratak po przeżyciu: '+d.counterattack.actor+', trafienie '+d.counterattack.odds.hit+'%, draśnięcie '+d.counterattack.odds.graze+'%, pudło '+d.counterattack.odds.miss+'%.']:[]),...((d.action.reactions??[]).map(r=>r.actor+(r.kind==='entry'?' (wejście)':r.kind==='departure'?' (odejście)':'')+': trafienie '+r.odds.hit+'%, draśnięcie '+r.odds.graze+'%, pudło '+r.odds.miss+'%')),d.action.type==='move'?'Po rozkazie pozostanie '+(d.remaining.shared??d.remaining.move)+' PA na krok.':''].filter(Boolean).join('\n');
 }
 function show({skipRecentGroupOrders=false}={}){
  const f=fact(),poolText=f.ap?.mode==='split'?'ruch '+f.ap.move+' PA, działania '+f.ap.act+' PA':f.ap?.shared+' PA';
  const head=f.finish?(f.finish==='win'?'Wygrana.':'Przegrana.')+(f.escaped?' Uciekł: '+f.escaped+'.':'')+(f.finishCause?' Ostatni '+(f.finishCause.kind==='retreat'?'wycofał się':'padł')+': '+f.finishCause.actor+'.':''):'Kolej: '+f.active+' · '+poolText;
  const map=Array.from({length:scenario.height},(_,r)=>(' '.repeat(r))+cells.filter(p=>p.r===r).map(p=>{let u=alive().find(v=>v.at===p.id);return coord(p.id)+':'+(u?.id??(p.obstacle?'#':'·'))}).join(' '));
  return [name,'Wygrywa strona, która zostanie na polu.',head,'Kolejka: '+f.queue.map(x=>x.id+' ('+x.tick+')').join(', '),...map,...(formations?['# = skała (pole niedostępne).']:[]),...f.units.filter(u=>u.hp&&!u.escaped&&!u.retreated).map(u=>(u.side==='player'?'Nasz: ':'Wróg: ')+u.id+' '+coord(u.at)+' · '+u.hp+' PŻ · '+u.armor+' pancerza · '+weaponText(weapon(u))+(u.cooldownAt>tick?' · włócznia gotowa od '+u.cooldownAt:'')),...f.events.slice(-7).filter(e=>!skipRecentGroupOrders||e.type!=='groupOrder').map(explain)].join('\n');
 }
 function step(k){const s=String(k).trim();if(s==='stan')return show();if(s==='rozkazy')return commands();
  if(s==='pomoc')return 'Wpisz numer rozkazu. „podgląd N” pokazuje koszt i szanse bez wykonania. „zasięg IMIĘ” pokazuje pola pod ostrzałem. „wyjdź” kończy grę.';
  const prev=s.match(/^podgl[ąa]d (\d+)$/i);if(prev)return previewText(prev[1]);
  const area=s.match(/^zasi[ęe]g (.+)$/i);if(area){const u=alive().find(u=>u.id.toLocaleLowerCase('pl')===area[1].toLocaleLowerCase('pl'));if(!u)throw Error('Brak takiej postaci na polu.');return u.id+' — '+weaponText(weapon(u))+' · pola w zasięgu: '+reach(u.id).map(coord).join(', ');}
  const a=actions().find(c=>String(idFor(c))===s);if(!a)throw Error('To nie jest dostępny rozkaz.');order(a);return finish?show():null;}
 begin();driveEnemy();indexActions();return {fact,actions,order,show,commands,step,idFor,audit:()=>copy({draws,events,tape}),reach,label,preview,previewText,explain};
}
module.exports={create,distance,weapons};
