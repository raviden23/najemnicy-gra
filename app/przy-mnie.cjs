'use strict';
const {timing,turnText,unitStatus}=require('./przy-mnie-kolejnosc.cjs');
const DWA_PRZESMYKI=require('./przy-mnie-dwa-przesmyki.cjs');
const stats={
  shield:{weapon:'Miecz i tarcza',range:[1,1],force:3,skill:'Zasłoń'},
  pike:{weapon:'Włócznia',range:[1,2],force:3},
  bow:{weapon:'Łuk',range:[2,4],force:3},
  hammer:{weapon:'Młot',range:[1,1],force:4,skill:'Odepchnij'},
  caster:{weapon:'Laska',range:[1,1],force:2,skill:'Oślep'},
  sword:{weapon:'Miecz',range:[1,1],force:3}
};
const SMALL_SETUP=[
 ['Lena','shield','C2',10],['Ira','pike','C3',9],['Miran','bow','B1',7],['Nera','hammer','C5',9],['Ada','caster','B5',7],
 ['Wit','shield','F1',8],['Ruda','bow','F2',7],['Grot','hammer','D2',8],['Kuna','pike','F5',8],['Sroka','caster','G5',6],['Borys','sword','E5',8]
];
function coords(at){return [at.charCodeAt(0)-65,Number(at[1])-1];}
function dist(a,b){const [x,y]=coords(a),[v,w]=coords(b);return Math.abs(x-v)+Math.abs(y-w);}
const SMALL_NOUN={Lena:'Lenę',Ira:'Irę',Miran:'Mirana',Nera:'Nerę',Ada:'Adę',Wit:'Wita',Ruda:'Rudą',Grot:'Grota',Kuna:'Kunę',Sroka:'Srokę',Borys:'Borysa'};
const same=(a,b)=>a.type===b.type&&a.actor===b.actor&&a.target===b.target&&a.to===b.to;
const SMALL={width:8,height:6,playerCount:5,name:'Przy mnie',walls:['D3','E4'],setup:SMALL_SETUP,noun:{}};
function create({seed=36,scenario='mala',name}={}){
 const fireMode=scenario==='ogien';
 const arena=fireMode?{...DWA_PRZESMYKI,name:'Ogień na polu',setup:DWA_PRZESMYKI.setup.map(row=>row[0]==='Tola'?[row[0],row[1],'D8',row[3]]:row[0]==='Jan'?[row[0],row[1],'C2',row[3]]:row)}:scenario==='mala'?SMALL:scenario==='dwa-przesmyki'?DWA_PRZESMYKI:null;
 if(!arena)throw Error('Nieznana bitwa.');
 const {width,height,walls,setup,playerCount}=arena;
 if(name===undefined)name=arena.name;
 const noun={...SMALL_NOUN,...arena.noun};
 const cells=Array.from({length:width*height},(_,i)=>String.fromCharCode(65+i%width)+(1+Math.floor(i/width)));
 const cell=(x,y)=>x>=0&&x<width&&y>=0&&y<height?String.fromCharCode(65+x)+(y+1):null;
 const stepToward=(u,v)=>{
  const [x,y]=coords(u),[q,t]=coords(v);return cell(q+q-x,t+t-y);
 };
 const around=at=>cells.filter(x=>dist(x,at)===1);
 if(!Number.isInteger(seed)||seed<0||seed>0xffffffff)throw Error('Ziarno: 0–4294967295.');
 if(typeof name!=='string')throw Error('Nazwa musi być tekstem.');
 let rollState=seed,round=1,finish=null,lastOrderOffset=null,fireResolution=null,escaped=null;
 const terrain=new Map(), burnDamage=2;
 const events=[],draws=[],tape=[],units=setup.map(([id,role,at,hp],i)=>({id,role,at,hp,max:hp,side:i<playerCount?'player':'enemy',ready:true,misses:0,blind:false,guard:false,cover:null}));
 const live=side=>units.filter(u=>u.hp>0&&u.id!==escaped&&(!side||u.side===side));
 const get=id=>units.find(u=>u.id===id);
 const blocked=at=>!at||walls.includes(at)||live().some(u=>u.at===at);
 const inRange=(u,v)=>{const [a,b]=stats[u.role].range,d=dist(u.at,v.at);return d>=a&&d<=b;};
 function covering(v){
  return live(v.side).find(u=>u.cover===v.id&&dist(u.at,v.at)===1)||null;
 }
 function movement(u, stopAtFire=true){
  const result=[],seen=new Set([u.at]),pending=[[u.at,0]];
  for(const [at,n] of pending){
   if(n===2)continue;
   for(const to of around(at)){
    if(seen.has(to)||blocked(to))continue;
    seen.add(to);
    if(!stopAtFire||terrain.get(to)?.kind!=='fire')pending.push([to,n+1]);
    result.push(to);
   }
  }
  return result;
 }
 const canIgnite=(u,tile,to)=>u.hp>0&&u.role==='caster'&&tile?.kind==='oil'&&tile.actor!==u.id&&dist(u.at,to)<=3;
 function departure(u){
  if(!u.ready)return u.id+': kolej już wykorzystana; teraz nie może wyjść.';
  const exits=movement(u), blockedBeyond=movement(u,false).filter(at=>!exits.includes(at));
  if(!exits.length){
   const wallsNear=around(u.at).filter(at=>walls.includes(at)),occupied=around(u.at).filter(at=>live().some(x=>x.at===at));
   const why=[wallsNear.length?'ściany '+wallsNear.join(', '):'',occupied.length?'zajęte '+occupied.join(', '):''].filter(Boolean).join('; ');
   return u.id+': brak legalnego wyjścia'+(why?' ('+why+')':' (brzeg planszy)')+'.';
  }
  return u.id+': może wyjść na '+exits.join(', ')+'.'+(blockedBeyond.length?' Ogień odcina dalsze pola: '+blockedBeyond.join(', ')+'.':'');
 }
 function oilPreview(u,to){
  const candidate={kind:'oil',actor:u.id};
  const list=side=>live(side).filter(v=>v.ready&&canIgnite(v,candidate,to)).map(v=>v.id).join(', ')||'nikt';
  const v=live().find(x=>x.at===to);
  return 'Gdyby stan się nie zmienił, mogą podpalić — nasi: '+list('player')+'; wrogowie: '+list('enemy')+'. '+
   (v?'Jeśli '+v.id+' zostanie, zapłon zabierze '+burnDamage+' PŻ'+(v.hp<=burnDamage?' (postać polegnie)':'')+'. '+departure(v):
    'Pole puste; zapłon nie zrani nikogo od razu.');
 }
 function terrainReadout(t,to){
  const v=live().find(x=>x.at===to);
  if(!v)return '';
  return (t.kind==='oil'?'Zapłon: −'+burnDamage+' PŻ, jeśli pozostanie na polu. ':'Z ognia można wyjść; wejście kończy ruch na tym polu. ')+departure(v);
 }
 function legal(side,all=false){
  if(finish)return [];
  const choices=[];
  for(const u of live(side).filter(x=>all||x.ready)){
   const add=(type,extra={})=>choices.push({type,actor:u.id,...extra});
   for(const to of movement(u))add('move',{to});
   for(const v of live().filter(x=>x.side!==u.side)){
    if(inRange(u,v))add('attack',{target:v.id});
    if(u.role==='hammer'&&dist(u.at,v.at)===1&&!blocked(stepToward(u.at,v.at)))add('push',{target:v.id,to:stepToward(u.at,v.at)});
    if(u.role==='caster'&&dist(u.at,v.at)<=3&&!v.blind)add('blind',{target:v.id});
   }
   if(u.role==='shield')for(const v of live(side).filter(x=>dist(u.at,x.at)===1&&!covering(x)))add('cover',{target:v.id});
   if(fireMode)for(const to of cells){
    const tile=terrain.get(to), reach=dist(u.at,to);
    if(walls.includes(to))continue;
    if(u.role==='pike'&&!tile&&reach<=1&&reach>0)add('oil',{to});
    if(canIgnite(u,tile,to))add('ignite',{to});
   }
   add('guard');
  }
  return choices;
 }
 const chance=u=>Math.max(35,Math.min(95,76+Math.min(19,u.misses*10)-(u.blind?25:0)));
 const log=(kind,actor,target,text,data={})=>events.push({round,kind,actor,target,text,...data});
 function brokenBy(v,to){
  return live().flatMap(x=>{
   const target=x.cover&&get(x.cover);
   return target?.hp&&(x===v||target===v)&&dist(x===v?to:x.at,target===v?to:target.at)!==1?[[x,target]]:[];
  });
 }
 function clean(){
  for(const u of units)if(u.cover&&(!u.hp||!get(u.cover).hp||dist(u.at,get(u.cover).at)!==1))u.cover=null;
 }
 function burn(v,why){
  const tile=terrain.get(v.at);
  if(!v.hp||tile?.kind!=='fire')return;
  v.hp=Math.max(0,v.hp-burnDamage);
  log('fire',tile.lighter,v.id,'Ogień na '+v.at+' ('+why+'): '+v.id+' traci '+burnDamage+' PŻ.'+(!v.hp?' Poległ(a): '+v.id+'.':''),{to:v.at,damage:burnDamage,origin:tile.actor});
 }
 function finishIfNeeded(){
  if(!live('player').length&&!live('enemy').length&&fireMode)finish='draw';
  else if(!live('player').length)finish='loss';
  else if(!live('enemy').length)finish='win';
 }
 function perform(c){
  const u=get(c.actor),v=get(c.target);
  if(c.type==='flee'){
   escaped=u.id;
   log('flee',u.id,null,u.id+' ucieka z pola.');
   finish='win';
   return;
  }
  u.ready=false;
  if(c.type==='move'){u.at=c.to;log('move',u.id,null,u.id+' idzie na '+c.to+'.');burn(u,'wejście');}
  if(c.type==='oil'){
   terrain.set(c.to,{kind:'oil',actor:u.id,side:u.side});
   log('oil',u.id,null,u.id+' rozlewa olej na '+c.to+'.',{to:c.to});
  }
  if(c.type==='ignite'){
   const tile=terrain.get(c.to);
   terrain.set(c.to,{...tile,kind:'fire',lighter:u.id});
   log('ignite',u.id,null,u.id+' podpala olej na '+c.to+'. Olej rozlał(a): '+tile.actor+'.',{to:c.to,origin:tile.actor});
   for(const target of live().filter(x=>x.at===c.to))burn(target,'zapłon');
  }
  if(c.type==='cover'){u.cover=v.id;log('cover',u.id,v.id,u.id+' osłania '+noun[v.id]+'.');}
  if(c.type==='guard'){u.guard=true;log('guard',u.id,null,u.id+' zasłania się.');}
  if(c.type==='blind'){v.blind=true;log('blind',u.id,v.id,u.id+' rzuca Oślep na '+noun[v.id]+'.');}
  if(c.type==='push'){
   const old=v.at, opened=v.cover??(covering(v)?.id?v.id:null);
   const broken=brokenBy(v,c.to);
   v.at=c.to;clean();
   const notes=broken.map(([x,target])=>' '+x.id+' przestaje osłaniać '+noun[target.id]+': po odepchnięciu nie stoją już obok siebie.');
   log('push',u.id,v.id,u.id+' odpycha '+noun[v.id]+' z '+old+' na '+c.to+'.'+notes.join(''),{from:old,to:c.to,opened:opened&&!covering(get(opened))?opened:null});
   burn(v,'odepchnięcie');
  }
  if(c.type==='attack'){
   const to=covering(v)??v, odds=chance(u);
   rollState=(Math.imul(1664525,rollState)+1013904223)>>>0;
   const hit=(rollState/4294967296)*100<odds;
   draws.push(rollState);
   const dealt=hit?Math.max(1,stats[u.role].force-(to.guard?2:0)-(to!==v?1:0)):0;
   if(hit){to.hp=Math.max(0,to.hp-dealt);to.guard=false;u.misses=0;}
   else u.misses++;
   u.blind=false;
   log('attack',u.id,to.id,u.id+' uderza '+noun[to.id]+' ('+stats[u.role].weapon+') '+(hit?'−'+dealt+' PŻ':'pudło')+(to!==v?' — przejmuje cios za: '+v.id:'')+'.'+(!to.hp?' Poległ(a): '+to.id+'.':''),
     {aim:v.id,damage:dealt,side:u.side});
  }
  clean();
  finishIfNeeded();
 }
 function rankedEnemy(){
  const choices=legal('enemy'), enemies=live('enemy');
  if(enemies.length===1&&enemies[0].ready&&!choices.some(c=>c.type==='attack'||(fireMode&&c.type==='ignite')))return {type:'flee',actor:enemies[0].id};
  const lastEnemy=events.findLast(e=>get(e.actor)?.side==='enemy');
  const exposed=lastEnemy?.kind==='push'?lastEnemy.opened:null;
  const score=c=>{
   const u=get(c.actor),v=get(c.target);
   if(c.type==='attack'){
    const a=covering(v)??v;
    return 40+(v.id===exposed&&a===v?35:0)+(a.hp<=stats[u.role].force&&!a.guard?18:0)+(a.role==='bow'?5:0)-(a.guard?12:0)-(a!==v?15:0)+(chance(u)-76)/8;
   }
   if(c.type==='oil'){
    const occupant=live().find(x=>x.at===c.to);
    if(occupant?.side==='enemy')return -10;
    const ally=live('enemy').some(x=>x.ready&&x.role==='caster'&&dist(x.at,c.to)<=3);
    const lining=live('enemy').some(x=>x.ready&&x.role==='hammer'&&live('player').some(y=>dist(x.at,y.at)===1&&stepToward(x.at,y.at)===c.to));
    return ally?(occupant?64:lining?57:2):-4;
   }
   if(c.type==='ignite'){
    const occupant=live().find(x=>x.at===c.to);
    if(occupant?.side==='enemy')return -12;
    const lining=live('enemy').some(x=>x.ready&&x.role==='hammer'&&live('player').some(y=>dist(x.at,y.at)===1&&stepToward(x.at,y.at)===c.to));
    return occupant?74:lining?68:-3;
   }
   if(c.type==='push'){
    if(terrain.get(c.to)?.kind==='fire')return 82;
    // A real shove removes mutual adjacency and lets a ready ally use the opening.
    const protects=v.cover&&get(v.cover).hp>0&&dist(c.to,get(v.cover).at)!==1;
    const sheltered=covering(v)&&dist(c.to,covering(v).at)!==1;
    const exposed=protects?get(v.cover):sheltered?v:null;
    return exposed&&live('enemy').some(x=>x.id!==u.id&&x.ready&&inRange(x,exposed))?75:0;
   }
   if(c.type==='cover')return live('player').some(x=>x.ready&&inRange(x,v))&&v.hp<=5?51:7;
   if(c.type==='blind')return v.ready&&live('enemy').some(x=>inRange(v,x))&&(v.role==='bow'||v.role==='hammer')?45:9;
   if(c.type==='move'){
    const foes=live('player');
    const best=foes.reduce((s,x)=>Math.min(s,dist(x.at,c.to)),99);
    const reach=foes.some(x=>inRange({...u,at:c.to},x));
    const danger=foes.filter(x=>x.ready&&inRange(x,{at:c.to})).length;
    return (reach?22:14)-best-(u.hp<4?danger*2:0)-(terrain.get(c.to)?.kind==='fire'?26:0);
   }
   return 4;
  };
  return choices.map((c,i)=>[c,score(c),i]).sort((a,b)=>b[1]-a[1]||a[2]-b[2])[0]?.[0];
 }
 function order(c){
  const current=legal('player').find(a=>c&&same(a,c));
  if(!current)throw Error('To nie jest dostępny rozkaz.');
  const offset=events.length;
  tape.push(current);perform(current);
  const take=from=>events.slice(from).map(x=>x.text).join(' ');
  const resolution={round,own:fireMode?take(offset):null,replies:[],aftermath:null};
  const respond=c=>{const from=events.length;perform(c);if(fireMode)resolution.replies.push(take(from));};
  if(!finish){
   const response=rankedEnemy();if(response)respond(response);
  }
  if(!finish&&!live('player').some(x=>x.ready)){
   for(let c=rankedEnemy();c&&!finish;c=rankedEnemy())respond(c);
   if(!finish){
    const beforeFire=events.length;
    for(const u of live())burn(u,'koniec rundy');
    if(fireMode&&events.length>beforeFire)resolution.aftermath=take(beforeFire);
    clean();finishIfNeeded();
    if(!finish)round++;
    for(const u of live()){u.ready=true;u.cover=null;u.guard=false;}
   }
  }
  if(fireMode)fireResolution=resolution;
  lastOrderOffset=offset;
  numbered();
 }
 function label(c){
  const u=get(c.actor),v=get(c.target);
  if(c.type==='attack'){const t=covering(v);return 'Uderz: '+v.id+' · '+stats[u.role].weapon+' · '+chance(u)+'%'+(t?' · przejmie cios: '+t.id:'');}
  if(c.type==='oil')return 'Rozlej olej: '+c.to+' · zamiast ciosu. '+oilPreview(u,c.to);
  if(c.type==='ignite'){
   const v=live().find(x=>x.at===c.to);
   return 'Podpal olej: '+c.to+' · zamiast ciosu. '+(v?v.id+' straci '+burnDamage+' PŻ przy zapłonie'+(v.hp<=burnDamage?' i polegnie':'')+'.':'Pole puste; nikt nie odczuje zapłonu.')+' Ogień rani obie strony.';
  }
  if(c.type==='move'){
   const broken=brokenBy(u,c.to);
   return 'Idź na '+c.to+' · bez ciosu w tej rundzie'+(terrain.get(c.to)?.kind==='fire'?' · wejście w ogień':'')+(broken.length?' · osłona się zerwie: '+broken.map(([x,t])=>x.id+' → '+t.id).join(', '):'');
  }
  if(c.type==='cover')return 'Zasłoń: '+v.id+' · zamiast ataku przejmujesz ciosy; celność bez zmiany, −1 PŻ obrażeń (minimum 1); rozdzielenie zrywa osłonę';
  if(c.type==='push'){
   const broken=brokenBy(v,c.to);
   const out=live(u.side).filter(x=>inRange(v,x)&&!inRange({...v,at:c.to},x)).map(x=>x.id);
   const exposed=live(u.side).filter(x=>!inRange(v,x)&&inRange({...v,at:c.to},x)).map(x=>x.id);
   return 'Odepchnij: '+v.id+' na '+c.to+' · zamiast ataku, bez obrażeń'+(terrain.get(c.to)?.kind==='fire'?' · pole płonie':'')+
     (broken.length?' · osłona się zerwie: '+broken.map(([x,t])=>x.id+' → '+t.id).join(', '):'')+
     (out.length?' · z nowego pola nie dosięgnie: '+out.join(', '):'')+
     (exposed.length?' · z nowego pola w zasięgu: '+exposed.join(', '):'')+
     (out.length||exposed.length?' (jeśli nie zmieni pola)':'');
  }
  if(c.type==='blind')return 'Oślep: '+v.id+' · −25 pkt proc. celności następnego ciosu';
  return 'Zasłoń się · bez własnego ataku; następny trafiony cios: −2 PŻ obrażeń (minimum 1)';
 }
 function earlierLosses(){
  if(!finish)return [];
  const visibleFrom=lastOrderOffset ?? events.length;
  const old=units.filter(u=>u.side==='player'&&!u.hp).map(u=>
   events.findLastIndex(e=>(e.kind==='attack'||e.kind==='fire')&&e.target===u.id&&e.damage>0)
  ).filter(i=>i>=0&&i<visibleFrom).sort((a,b)=>a-b);
  return old.map(i=>{
   const e=events[i], attacker=get(e.actor);
   if(e.kind==='fire')return 'Runda '+e.round+': '+ e.target+' · ogień na '+e.to+' · podpalił(a): '+e.actor+'.';
   return 'Runda '+e.round+': '+e.target+' · śmiertelny cios: '+e.actor+' · broń: '+stats[attacker.role].weapon+'.';
  });
 }
 function fact(){
  const [own,...replies]=lastOrderOffset===null?[]:events.slice(lastOrderOffset);
  const lastResolution=fireMode?fireResolution:own?{round:own.round,own:own.text,replies:replies.map(e=>e.text)}:null;
  return {name,round,finish,...(fireMode?{terrain:[...terrain].map(([at,data])=>({at,...data,exit:terrainReadout(data,at)}))}:{}),walls:[...walls],cells:[...cells],units:units.filter(u=>u.id!==escaped).map(u=>({...u,...stats[u.role],range:[...stats[u.role].range],chance:chance(u)})),
    threats:legal('enemy',true).filter(c=>c.type==='attack').map(c=>({...c,ready:get(c.actor).ready,cover:covering(get(c.target))?.id??null})),
    last:events.slice(-7).map(e=>({...e})),lastResolution,...(escaped?{escaped}:{}),earlierLosses:earlierLosses()};
 }
 function show(){
  const p=fact();
  const resolve=finish?[finish==='win'?'Wygrana: żaden wróg nie pozostał na polu.':finish==='draw'?'Remis: nikt nie pozostał na polu.':'Przegrana: nikt z oddziału nie pozostał na polu.',...(p.escaped?['Uciekł: '+p.escaped+'.']:[]),
    'Polegli: '+(units.filter(x=>x.side==='player'&&!x.hp).map(x=>x.id).join(', ')||'nikt')+'.']:[];
  const turn=turnText(p);
  let view=[name+' · runda '+round,'Wygra drużyna, która zostanie na polu. Każdy nasz rozkaz zużywa kolej osoby.',timing];
  if(fireMode){
   view.push('Olej nie rani. Ogień rani przy zapłonie, wejściu, odepchnięciu i na koniec rundy. Nie przejdziesz przez ogień jednym ruchem: możesz wejść i zatrzymać się.');
   for(const t of p.terrain)view.push(t.at+': '+(t.kind==='oil'?'Olej · rozlał(a) '+t.actor:'Ogień · olej: '+t.actor+' · podpalił(a) '+t.lighter)+(t.exit?' · '+t.exit:''));
  }
  if(turn.before)view.push(turn.before);
  view.push(...turn.after);
  for(let y=1;y<=height;y++)view.push(cells.slice((y-1)*width,y*width).map(at=>{const u=live().find(x=>x.at===at);return at+':'+(u?u.id:walls.includes(at)?'■':'·');}).join(' '));
  view.push(...p.units.filter(u=>u.hp).map(u=>{
    const danger=p.threats.filter(x=>x.actor===u.id&&x.ready).map(x=>x.target),state=unitStatus(u);
    return (u.side==='enemy'?'Wróg: ':'Nasz: ')+u.id+' '+u.at+' · '+u.hp+' PŻ · '+u.weapon+' ('+u.range.join('–')+' pól)'+
      (u.skill?' · '+u.skill:'')+(u.ready?' · gotowy':' · już działał')+(state?' · '+state:'')+
      (danger.length?' · teraz może uderzyć w: '+danger.join(', '):'');
   }),...resolve,...(p.earlierLosses.length?['Wcześniejsze straty:',...p.earlierLosses]:[]));
  return view.join('\n');
 }
 const actions=()=>legal('player');
 const slots=new Map();
 function numbered(){
  return actions().map(c=>{
   const key=JSON.stringify([c.actor,c.type,c.target,c.to]);
   if(!slots.has(key))slots.set(key,slots.size+1);
   return {id:slots.get(key),command:c};
  });
 }
 numbered(); // Reserve the first screen's IDs, even when the caller uses order().
 const idFor=c=>numbered().find(x=>same(x.command,c))?.id;
 const commands=()=>numbered().map(({id,command:c})=>id+'. '+c.actor+' · '+label(c)).join('\n');
 function step(text){
  const s=String(text).trim().toLowerCase();
  if(['stan','s'].includes(s))return show();
  if(['rozkazy','r'].includes(s))return commands();
  if(s==='pomoc')return 'Wpisz numer widocznego rozkazu albo stan, rozkazy, wyjdź.';
  if(!/^[1-9]\d*$/.test(s))throw Error('To nie jest dostępny rozkaz.');
  const c=numbered().find(x=>x.id===Number(s))?.command;
  if(!c)throw Error('To nie jest dostępny rozkaz.');
  order(c);return finish?show():null;
 }
 function audit(){return {finish,draws:[...draws],events:events.map(x=>({...x})),tape:tape.map(x=>({...x}))};}
 return {show,commands,step,actions,order,fact,label,audit,idFor};
}
module.exports={create,dist};
