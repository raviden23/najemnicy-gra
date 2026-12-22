'use strict';
const D=require('./layout.cjs'),B=require('../campaign/core.cjs'),p=require('./pl.json');
const kinds=Object.keys(D.frame.types);
const icons={still:'FlaskConical',forge:'Anvil',yard:'GraduationCap'};
const pos=(x,y)=>'ABCDE'[x]+(y+1);
const key=(x,y)=>[x,y].join(',');
const slot=(x,y,dx=1,dy=1)=>'grid-column:'+(x+1)+' / span '+dx+';grid-row:'+(y+1)+' / span '+dy;
const coords=k=>[k.charCodeAt(0)-65,Number(k[1])-1];
function renderDeck(el,c,api){
 const {art,icon,h,ui}=api;
 const d=c.home.deck,now=D.evaluate(d);
 const chosen=ui.deck||(ui.deck={kind:'still',rot:0,cell:null,remove:false});
 const {kind,rot,cell,remove}=chosen;
 const room=d.modules.find(m=>m.kind===kind);
 const op=remove?'remove':room?'shift':'build';
 const action=(a,title,attrs='',disabled=false)=>'<button type="button" class="pk-button" data-deck="'+a+'" '+attrs+(disabled?' disabled':'')+'>'+title+'</button>';
 const cmdAt=k=>{const [x,y]=coords(k||'A1');return {type:'deck',kind,op,x,y,rot};};
 const option=(k)=>{
  const cmd=cmdAt(k);
  try{return D.propose(d,cmd);}
  catch(e){return {reason:e.code||'DECK_LAYOUT'};}
 };
 const pending=(cell||remove)?option(cell):null;
 const cmd=pending&&cmdAt(cell);
 const effect=pending?.effect, q=effect&&B.preview(c,cmd);
 const reason=pending?.reason||q?.reason;
 const after=effect||now;
 const hot=after.active.includes(kind);
 const list=kinds.map(k=>{
  const stat=now.by[k]?(now.by[k].power?p.active:p.cold):D.frame.types[k].len+' '+p.cells+' · '+p.mass.toLowerCase()+' '+D.frame.types[k].mass;
  const labels='<span>'+icon(icons[k],19)+'<b>'+h(p.modules[k])+'</b></span><small>'+h(stat)+'</small>';
  return action('kind',labels,'data-kind="'+k+'" aria-pressed="'+(k===kind)+'"'+(now.by[k]?.power?' data-powered="'+k+'"':'')+' title="'+h(p.description[k])+'"');
 }).join('');
 let terrain='',rooms='';
 const show=after;
 for(const [k,entry] of Object.entries(show.by)){
  const cells=entry.cells, [x,y]=cells[0],end=cells.at(-1), w=end[0]-x+1,height=end[1]-y+1;
  rooms+='<div class="pk-house'+(!entry.power?' pk-off':'')+(k===kind&&effect?' pk-ghost':'')+'" style="'+slot(x,y,w,height)+'" aria-hidden="true"><img src="'+art('deck-'+k)+'" alt=""><span>'+h(p.modules[k])+'</span></div>';
 }
 for(let y=0;y<D.frame.rows;y++)for(let x=0;x<D.frame.cols;x++){
  const place=pos(x,y),heart=key(...D.frame.heart)===key(x,y);
  const vent=D.frame.steam.some(a=>key(...a)===key(x,y));
  const installed=now.occupied[key(x,y)],candidate=option(place);
  const title=[place,installed?p.modules[installed]:heart?p.drive:vent?p.socket:p.empty];
  if(!remove)title.push(candidate.effect?(candidate.effect.active.includes(kind)?p.active:p.cold):p.reasons[candidate.reason]);
  const target=show.occupied[key(x,y)]===kind;
  const cls='pk-cell'+(vent?' pk-vent':'')+(target?' pk-placement':'')+(heart?' pk-engine':'')+(place===cell&&reason?' pk-error':'');
  terrain+='<button type="button" class="'+cls+'" style="'+slot(x,y)+'" data-cell="'+place+'" aria-pressed="'+(place===cell)+'" aria-label="'+h(title.join(' · '))+'" title="'+h(title.join(' · '))+'"><b>'+place+'</b>'+(vent?icon('Flame',17):'')+'</button>';
 }
 let notes='',prediction='';
 if(effect){
  const off=now.active.filter(k=>!effect.active.includes(k)).map(k=>p.modules[k]);
  const cost=q.reason==='NOT_HOME'?pending.cost:q;
  notes=h(p.fee+' '+cost.gold+' '+p.gold+' · '+cost.hours+' '+p.hour);
  if(q.upkeep?.gold||q.upkeep?.rations)notes+=' · '+h(p.wages+' '+q.upkeep.gold+', '+q.upkeep.rations+' '+p.rations);
  if(!remove&&!hot)prediction=p.powerDown;
  else if(off.length)prediction=p.off+': '+off.join(', ')+'.';
  if(remove)prediction+=' '+p.noRefund;
 }else notes=h((d.charter?p.free+' ':'')+p.pick);
 const summary='<span title="'+h(p.balanceInfo)+'">'+icon('Scale',15)+' '+after.loads.join(' : ')+(after.surcharge?' · '+h(p.surcharge):'')+'</span><b data-deck-mass>'+h(p.mass)+' '+now.mass+(effect&&after.mass!==now.mass?' → '+after.mass:'')+'</b>';
 let course='';
 if(c.home.mode!=='fixed'&&!c.home.travel){
  const locations=Object.keys(B.region.locations).filter(p=>c.home.place!==p);
  const to=locations.includes(ui.routeCheck)?ui.routeCheck:locations.includes('ford')?'ford':locations[0];
  const quote=m=>B.preview({...c,home:{...c.home,mass:m}},{type:'moveHome',to});
  const before=quote(now.mass),future=quote(after.mass);
  const variants=locations.map(k=>'<option value="'+h(k)+'"'+(k===to?' selected':'')+'>'+h(B.region.locations[k].name)+'</option>').join('');
  const amount=before.fuel+(before.fuel!==future.fuel?' → '+future.fuel:'');
  course='<label class="pk-trip" title="'+h(p.service)+'">'+icon('Route',15)+h(p.trip)+' <select data-deck-trip>'+variants+'</select><span>'+h(before.hours+' '+p.hour)+'</span><b class="'+(future.fuel>c.home.fuel?'pk-costly':'')+'">'+h(amount+' '+p.fuel)+'</b></label>';
 }
 const orientation=action('rotate',icon('RotateCw',15)+' '+h(p.rotate)+' · '+h(p.rot[rot]),'',remove);
 const cancel=remove||cell?action('cancel',h(p.close)):room?action('remove',h(p.remove)):'';
 const why=reason?(p.reasons[reason]||p.reasons.DECK_LAYOUT):prediction||(!effect?p.activeHelp:(!remove?p.modules[kind]+' · '+p.active:''));
 el.innerHTML='<div class="pk-wrap"><div class="pk-tabs">'+list+'</div>'+
  '<div class="pk-info">'+h(p.description[kind])+'</div>'+
  '<div class="pk-plate"><img class="pk-base" alt="" src="'+art('deck')+'"><div class="pk-grid">'+terrain+rooms+'</div></div>'+
  '<div class="pk-meta">'+orientation+summary+'</div>'+
  course+'<div class="pk-confirm"><div class="pk-price"><b>'+notes+'</b><small aria-live="polite" class="'+(reason||prediction?'pk-warn':'')+'">'+h(why)+'</small></div>'+cancel+
     action('commit',h(p.commit[op]),'',!effect||!!reason)+'</div></div>';
 el.onchange=e=>{
  if(!e.target.matches('[data-deck-trip]'))return;
  ui.routeCheck=e.target.value;renderDeck(el,c,api);el.querySelector('[data-deck-trip]')?.focus({preventScroll:true});
 };
 el.onclick=e=>{
  const btn=e.target.closest('button');if(!btn||btn.disabled||!el.contains(btn))return;
  e.stopPropagation();
  const a=btn.dataset.deck;
  if(a==='commit'&&effect&&!reason){
    ui.deck={kind,rot,cell:null,remove:false};
    if(!api.send(cmd)){ui.deck=chosen;api.render();}return;
  }
  if(a==='kind')ui.deck={kind:btn.dataset.kind,rot:d.modules.find(x=>x.kind===btn.dataset.kind)?.rot||0,cell:null,remove:false};
  else if(a==='cancel')ui.deck={kind,rot:room?.rot||0,cell:null,remove:false};
  else if(a==='remove')ui.deck={kind,rot,cell:null,remove:true};
  else if(a==='rotate')ui.deck={kind,rot:1-rot,cell,remove:false};
  else if(btn.dataset.cell)ui.deck={kind,rot,cell:btn.dataset.cell,remove:false};
  else return;
  const back=btn.dataset.cell?'[data-cell="'+btn.dataset.cell+'"]':a==='kind'?'[data-kind="'+btn.dataset.kind+'"]':'[data-deck="'+a+'"]';
  if(a==='kind'){api.render();return;}
  renderDeck(el,c,api);el.querySelector(back)?.focus({preventScroll:true});
 };
}
module.exports={renderDeck};

