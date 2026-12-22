'use strict';
const f=require('./field.cjs');
const core=require('./core.cjs');
const pl=require('./pl.json');
const {afterWork}=require('./reply.cjs');
const g4=require('../app/pl.json').g4Battle;
const polish=(key,values={})=>g4[key].replace(/\{(\w+)\}/g,(_,k)=>String(values[k]??''));
const t=(id,vars={})=>pl[id].replace(/\{(\w+)\}/g,(_,k)=>String(vars[k]??''));
const tag=p=>t('parcelName',{name:t(p.id),mass:p.mass});
function previewGround(b,c,u){
  const p=b.parcels.find(x=>x.at===c);
  if(!p)return '';
  return f.carried(b,u)?tag(p):t('parcelForecast',{name:t(p.id),added:p.mass,total:f.armor(u).mass+p.mass});
}
function paths(ctx){
  const {b,u}=ctx;
  return f.readyPaths(b,u).sort((a,d)=>Number(!!a.reason)-Number(!!d.reason)||Number(d.near)-Number(a.near)||d.expires-a.expires);
}
function labels(ctx,tr){
  const {b,u}=ctx;
  const reasons={heavy:t('trackHeavy',{mass:tr.weight,capacity:tr.capacity}),blocked:t('trackBlocked',{name:tr.blocker}),
    moved:t('trackMoved'),spent:t('trackSpent'),far:t('trackFar',{at:tr.end})};
  const fits=x=>(x.at===tr.end||f.adjacent(x.at,tr.end))&&f.mass(b,x)<=tr.capacity;
  const who=side=>f.standing(b,side).filter(fits).map(x=>x.ready&&b.active!==x.id?x.name:t('readyLater',{name:x.name})).join(', ');
  const ours=who('player'),theirs=who('enemy');
  const list=!tr.blocker?[ours?t('myGroup',{names:ours}):'',theirs?t('hostile',{names:theirs}):''].filter(Boolean).join(' · '):'';
  const overweight=tr.weight>tr.capacity;
  const status=overweight?(b.convoy?.moving?t('trackHeavy',{mass:tr.weight,capacity:tr.capacity}):u.name+': za ciężko ('+tr.weight+' > '+tr.capacity+'), nawet z bliska.'):
    (reasons[tr.reason]||t('trackReady'));
  return {label:(tr.owner==='home'?t('wagonThread')+' · ':'')+t('trailMeta',tr),status,list:list||(tr.blocker||overweight?'':t('trackStand'))};
}
function trackRows(ctx){
  const {b,moves,api}=ctx,{h,icon}=api;
  const tracks=paths(ctx);
  if(!tracks.length)return '';
  return `<div class="bt-trace-list" aria-label="${t('track')}">${tracks.map(tr=>{
    const {label,status,list}=labels(ctx,tr);
    const cmd=moves.find(m=>m.trace===tr.id);
    const r=cmd&&ctx.reply?.traces.get(cmd.trace),title=r?[r.prefix+': '+r.body,r.detail].filter(Boolean).join(' · '):t('trackReady');
    return `<div class="bt-trace-line ${cmd?'bt-trace-live':''}">
      <div><b>${h(label)}</b><small>${h(status)}</small></div>
      <span>${h(list)}</span>
      ${cmd?`<button type="button" data-bt="return" data-trace="${h(tr.id)}" title="${h(title)}">${icon('CornerUpLeft',16)} ${h(t('trackTo',{to:tr.start}))}</button>`:''}
    </div>`;
  }).join('')}</div>`;
}
function traceLayer(ctx,center){
  const {api,moves}=ctx,{h}=api;
  return paths(ctx).reverse().map(tr=>{
    if(!tr.near)return '';
    const [fromX,fromY]=center(tr.end),[toX,toY]=center(tr.start);
    const d=Math.hypot(toX-fromX,toY-fromY),nx=(toX-fromX)/d,ny=(toY-fromY)/d;
    const px=-ny*14,py=nx*14;
    const startX=fromX+nx*32+px,startY=fromY+ny*32+py,endX=toX-nx*22+px,endY=toY-ny*22+py;
    const cmd=moves.find(c=>c.trace===tr.id);
    const {label,status,list}=labels(ctx,tr);
    const r=cmd&&ctx.reply?.traces.get(cmd.trace);
    const intro=ctx.b.convoy?.moving?polish(cmd?'symbolReturn':'symbolReturnUnavailable',{from:tr.end,to:tr.start})+' ':'';
    const txt=h(intro+label+' · '+status+' '+list+(r?' · '+[r.prefix+': '+r.body,r.detail].filter(Boolean).join(' · '):''));
    const ang=Math.atan2(ny,nx)*180/Math.PI;
    return `<g class="bt-arrow ${cmd?'bt-arrow-live':''}" aria-label="${txt}" data-hint="${txt}" ${cmd?`role="button" tabindex="0" data-arrow="${h(cmd.trace)}"`:''}>
      <title>${txt}</title>
      <path class="bt-arrow-bg" d="M${startX},${startY} L${endX},${endY}"/>
      <path class="bt-arrow-line" d="M${startX},${startY} L${endX},${endY}"/>
      <g transform="translate(${endX} ${endY}) rotate(${ang})"><path class="bt-arrow-end" d="M0 0L-12 -7V7Z"/></g>
    </g>`;
  }).join('');
}
function badge(ctx,c,actor){
  const {b,api}=ctx;
  const mission=f.mission(b);
  const cargo=actor?f.carried(b,actor):null;
  const ground=b.parcels.filter(p=>p.at===c);
  const gate=mission.gates?.player===c?'player':mission.gates?.enemy===c?'enemy':null;
  const land=f.terrain(b);

  let out='';
  if(land.vein.includes(c))out+='<path class="bt-vein" d="M-31 -17 l6 4 -3 4 9 4M-21 -11l5 -4"/>';
  if(land.soft?.includes(c))out+='<path class="bt-soft" d="M-22 13h13m-10 4h4M13 8h11m-14 4h10"/>';
  if(gate){
    const label=gate==='player'?t('gateOur'):t('gateFoe');
    out+=`<g class="bt-base ${gate==='enemy'?'bt-base-foe':''}"><title>${api.h(label)}</title>
      <polygon points="0,-48 41.55,-24 41.55,24 0,48 -41.55,24 -41.55,-24" fill="none" stroke="currentColor" stroke-width="3" stroke-dasharray="8 4"/>
      <g transform="${actor?'translate(-28 -19) scale(.6)':'translate(0 -4)'}">
      <path d="M-14 9V-12H14V9H8V-5H-8V9Z" fill="currentColor" stroke="#172820" stroke-width="2"/>
      <path d="M0 14V1M-5 6L0 0L5 6" fill="none" stroke="currentColor" stroke-width="2.5"/>
      </g></g>`;
  }
  if(cargo)out+=`<g class="bt-bag" data-load="${api.h(cargo.id)}" data-cargo="borne" data-mass="${cargo.mass}" transform="translate(-28 -15) scale(.67)">
    <title>${api.h(tag(cargo)+' · niesie '+actor.name)}</title>
    <circle r="18" fill="#f8ca79" stroke="#2e221a" stroke-width="2.5"/>
    <g transform="translate(-12 -12)" style="color:#372718">${api.icon(cargo.icon,24)}</g>
  </g>`;
  for(const [i,p] of ground.entries()){
    const x=actor?(i===0?29:-29):ground.length>1?(i===0?-19:19):gate?24:0;
    out+=`<g class="bt-bag" data-load="${api.h(p.id)}" data-cargo="ground" data-mass="${p.mass}" transform="translate(${x} ${actor?1:gate?5:-5}) scale(${actor ? .59 : gate ? .68 : .88})">
      <title>${api.h(tag(p)+' · leży na '+c)}</title>
      <rect x="-16" y="-16" width="32" height="31" rx="3" fill="#152722" stroke="#f7d18e" stroke-width="2.5"/>
      <g transform="translate(-12 -13)" style="color:#ffe09b">${api.icon(p.icon,24)}</g>
      <path d="M-19 19h38" stroke="#f7d18e" stroke-width="3"/>
    </g>`;
  }
  return out;
}
function commands(ctx){
  const {b,moves,u,api}=ctx;
  if(!b.parcels.length||b.side!=='player')return '';
  const {h,icon}=api;
  const carried=f.carried(b,u);
  const relay=moves.filter(c=>c.type==='relay'),pick=moves.filter(c=>c.type==='pickup');
  const deliver=moves.find(c=>c.type==='deliver');
  const button=(c,label,primary=false,tooltip='')=>`<button type="button" data-bt="${c.type}" data-id="${h(c.target||'')}" data-response="${h(afterWork(b,c))}" data-parcel="${h(c.parcel||'')}" class="${primary?'bt-commit':''}" title="${h(tooltip||label)}">${icon(c.target?'HandCoins':b.parcels.find(p=>p.id===c.parcel)?.icon||carried?.icon||'Package',17)} ${h(label)}</button>`;
  let out='';
  if(deliver)out+=button(deliver,t('cargoDeliver',{name:t(carried.id)}),true);
  if(carried&&!deliver&&(!b.active||!moves.some(c=>c.type==='handoff')))out+=`<p class="bt-carrying">${h(t('cargoDirection',{gate:f.mission(b).gates.player}))}</p>`;
  for(const c of relay){
    const target=core.unit(b,c.target);
    out+=button(c,t('cargoRelayBrief',{name:target.name,weight:core.preview(b,c).mass}),true,t('cargoRelayTip'));
  }
  if(relay.length)out+=`<p class="bt-caption">${h(t('cargoRelayTip',{weight:core.preview(b,relay[0]).mass}))}</p>`;
  for(const c of pick){
    const info=core.preview(b,c);
    const exceeded=paths(ctx).find(x=>x.near&&x.capacity<info.mass&&x.capacity>=f.mass(b,u));
    const desc=exceeded?'Z ładunkiem: '+info.mass+'. Ślad do '+exceeded.start+' uniesie tylko '+exceeded.capacity+'.':t('parcelCarried',{weight:info.mass});
    out+=button(c,t('parcelPickup',{name:t(c.parcel),added:info.cargoMass}),!relay.length,desc);
    out+=`<p class="bt-caption" data-pickup-mass="${info.mass}">${h(desc)}</p>`;
  }
  if(pick.length&&!relay.length&&!b.active)out+=`<p class="bt-caption">${t('blindPickup')}</p>`;
  for(const c of moves.filter(x=>x.type==='handoff')){
    const vars={name:core.unit(b,c.target).name,weight:core.preview(b,c).mass};
    out+=button(c,t('handoffDetail',vars),false,t('transferLabel',vars));
  }
  return out;
}
function summary(ctx){
  const {b,api}=ctx;
  if(b.missionId==='toll')return `<div class="bt-cargo-strip">${f.objectives(b).map(at=>{
    const person=f.standing(b).find(x=>x.at===at);
    return `<span class="${person?.side==='player'?'bt-positive':person?'bt-warning':''}">${api.icon('Flag',14)} ${api.h(t('heldPost',{at,name:person?.name||t('freePost')}))}</span>`;
  }).join('')}</div>`;
  if(!b.parcels.length)return '';
  return `<div class="bt-cargo-strip">${b.parcels.map(p=>{
    const at=p.at?'na ziemi: '+p.at:(p.carrier?'niesie '+core.unit(b,p.carrier).name:p.delivered==='player'?t('secured'):t('stolen'));
    const side=p.delivered||core.unit(b,p.carrier)?.side;
    return `<span class="${side==='enemy'?'bt-warning':side==='player'?'bt-positive':''}">${api.icon(p.icon,14)} ${api.h(t('supplyAt',{name:tag(p),at}))}</span>`;
  }).join('')}</div>`;
}
function extra(ctx,c,actor){
  const {b}=ctx;
  const m=f.mission(b),land=f.terrain(b);
  const p=actor?f.carried(b,actor):b.parcels.find(x=>x.at===c);
  return [p?tag(p):'',land.vein.includes(c)?t('vein'):'',land.soft?.includes(c)?t('soft'):'',
    m.gates?.player===c?t('gateOur'):m.gates?.enemy===c?t('gateFoe'):''].filter(Boolean).join(' · ');
}
module.exports={previewGround,trackRows,traceLayer,badge,commands,summary,extra};
