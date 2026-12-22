'use strict';
const pl=require('./pl.json');
const {createArt}=require('./art.cjs');
const {open,transition,standDown,retreatLines}=require('./flow.cjs');
const briefing=require('./briefing.cjs');
const fordDecision=require('./ford-decision.cjs');
const B=require('../campaign/core.cjs'),A=require('../battle/core.cjs');
const cv=require('../campaign/view.cjs'),bv=require('../battle/view.cjs');

const ford=require('../battle/ford-screen.cjs');
const hands=require('../battle/busy-hands.cjs');
const name=ford.say('title'),seed=36;
const setup=Object.freeze([{type:'hire',id:'ira'},{type:'accept',offerId:'first-ford'},{type:'tick',hours:6},{type:'begin'}]);
function firstBattle(){
  const initial=open(B.create({name,seed,homeMode:'mobile',stewardship:true,settlement:'crew'}));
  const pending=setup.reduce((f,cmd)=>transition(f,cmd),initial);
  if(!pending.battle||pending.battle.offerId!=='first-ford'||pending.battle.round!==1||pending.battle.step)throw Error('START_PRZEPRAWY');
  return {...pending,battle:hands.start(pending.battle)};
}
function trimReport(view){
  // Older non-G4 reports can still enter the same view API. Never leave
  // campaign navigation in the standalone page.
  view.querySelectorAll('[data-cp-action]').forEach(x=>x.remove());
  const actions=view.querySelector('.cp-report-actions');
  if(actions&&!actions.textContent.trim())actions.remove();
  for(let el=view.querySelector('.cp-decision-heading');el;){
    const next=el.nextElementSibling;el.remove();el=next;
  }
}
// Retain the native buttons and their original commands. Only their placement
// and public descriptions change in the standalone ford presentation.
function presentDecision(view,b,ui){
  fordDecision.stripForecast(view);
  const old=view.querySelector('[data-ford-threat].bt-reply');
  const panel=view.querySelector('.bt-panel');
  if(b.side!=='player'||!panel){old?.remove();return;}
  const legal=A.legal(b),actors=A.actors(b);
  const actor=b.active||(actors.some(u=>u.id===ui.btSelected)?ui.btSelected:actors[0]?.id);
  const own=legal.filter(c=>c.actor===actor);
  const explain=command=>fordDecision.lines(fordDecision.describe(b,legal,{actor,command}),b);
  const current=explain(null);
  const row=view.ownerDocument.createElement('div');
  row.setAttribute('data-g4-choice','');
  row.style.cssText='flex:none;padding:3px 8px;line-height:14px;font-size:12px';
  const viewport=view.ownerDocument.defaultView;
  const compactWindow=viewport?.matchMedia('(min-width:741px) and (max-height:680px)').matches;
  const rescueRoom=viewport?.matchMedia('(min-width:1000px)').matches &&
    legal.some(c=>c.type==='rescue');
  // Give the existing instructions room when a rescue is actually legal.
  // Choose the width before card selection; pointer/focus never change it.
  if(legal.some(c=>c.type==='rescue')){
    const board=view.querySelector('.bt-view.bt-g4');
    if(board){
      board.setAttribute('data-g4-rescue-room','');
      const gridStyle=view.ownerDocument.createElement('style');
      gridStyle.textContent='@media(min-width:1000px) and (max-height:760px){.bt-view.bt-g4[data-g4-rescue-room]{grid-template-columns:minmax(0,1fr) clamp(340px,33vw,390px)}}'+
        '@media(min-width:1400px) and (min-height:761px){.bt-view.bt-g4[data-g4-rescue-room]{grid-template-columns:minmax(0,1fr) min(33vw,480px)}}';
      view.append(gridStyle);
    }
  }
  const compact = !!panel.querySelector('[data-g4-enemy-card]') && (compactWindow||rescueRoom);
  if(compact){
    row.style.paddingBlock='0';
    const card=panel.querySelector('[data-g4-enemy-card]');
    card.style.paddingBlock='2px';
    for(const p of card.querySelectorAll('p'))p.style.marginBlock='0';
    const body=panel.querySelector('.bt-body'),loadout=panel.querySelector('.bt-loadout');
    if(body&&loadout){
      // Status belongs with the active person, before equipment detail.
      // Keep padding compact, not the content or available orders.
      body.style.cssText='padding-block:0;gap:0;line-height:1.05';
      panel.querySelector('.bt-person')?.after(body);
      loadout.style.cssText='padding-block:2px;row-gap:0';
    }
  }
  const actions=view.ownerDocument.createElement('div');
  actions.style.cssText='display:flex;flex-wrap:wrap;gap:4px;align-items:center';
  const rescues=[...panel.querySelectorAll('button[data-bt="rescue"]')];
  const compactRescue=rescueRoom&&rescues.length===1;
  if(compactRescue){
    actions.style.display='grid';
    actions.style.gridTemplateColumns='max-content minmax(0,1fr)';
  }
  const urgent=panel.querySelector('[data-bt-rescue-urgent]');
  if(urgent){
    urgent.style.cssText='margin:0;padding:0;line-height:14px;font-size:12px';
    row.append(urgent);
  }
  for(const [index,el] of rescues.entries()){
    const originalHint=el.nextElementSibling;
    const hintId='g4-choice-rescue-'+index;
    const first=originalHint?.localName==='p'?originalHint:null;
    el.setAttribute('title',current.availability);
    el.setAttribute('aria-describedby',first?hintId+' g4-choice-cost':'g4-choice-cost');
    const pair=view.ownerDocument.createElement('span');
    pair.style.cssText='display:inline-flex;flex-wrap:wrap;gap:4px;align-items:center';
    pair.append(el);
    if(compactRescue){
      pair.style.display='contents';
      el.style.gridArea='1 / 1';
    }
    if(first){
      first.id=hintId;
      first.style.cssText='margin:0;line-height:14px;font-size:12px';
      if(compactRescue)first.style.gridArea='2 / 1 / 3 / -1';
      pair.append(first);
    }
    actions.append(pair);
  }
  if(rescues.length){
    const cost=view.ownerDocument.createElement('span');
    cost.id='g4-choice-cost';
    cost.textContent='Ratunek kończy kolej tej osoby.';
    cost.setAttribute('data-g4-choice-availability','');
    if(compactRescue)cost.style.gridArea='1 / 2';
    actions.append(cost);row.append(actions);
  }
  const alert=view.ownerDocument.createElement('div');
  alert.setAttribute('data-g4-choice-risk','');
  alert.setAttribute('role','status');
  // Reserve the same three lines before and during hover, so a mouse
  // never moves the button it is about to activate.
  alert.style.cssText=compact?'min-height:39px;height:39px;line-height:13px':'min-height:42px;height:42px';
  const costText=view.ownerDocument.createElement('span');
  const riskText=view.ownerDocument.createElement('span');
  alert.append(costText,view.ownerDocument.createTextNode(' '),riskText);
  row.append(alert);
  // Replacing, rather than hiding, prevents the old captured DOM handlers
  // from restoring any forecast in the visible UI.
  old?.remove();
  panel.querySelector('[data-g4-guard-reply]')?.remove();
  panel.prepend(row);
  // Keep the original action buttons above card details when a target
  // is open, and beside a legal rescue when the card is closed.
  const primary=panel.querySelector('.bt-g4-card-actions')||(rescues.length?panel.querySelector('[data-g4-primary]'):null);
  if(primary)row.after(primary);
  const cache=new Map();
  let pointed=null,focused=null;
  function show(){
    const c=pointed||focused;
    if(c&&!cache.has(c))cache.set(c,explain(c));
    const desc=c?cache.get(c):current;
    costText.textContent=desc.cost||'';
    riskText.textContent=desc.risk||'';
  }
  function bind(node,cmd){
    if(!cmd)return;
    node.addEventListener('pointerenter',()=>{pointed=cmd;show();});
    node.addEventListener('pointerleave',()=>{if(pointed===cmd)pointed=null;show();});
    node.addEventListener('focus',()=>{focused=cmd;show();});
    node.addEventListener('blur',()=>{if(focused===cmd)focused=null;show();});
  }
  for(const node of view.querySelectorAll('[data-hex]')){
    const at=node.dataset.hex;
    bind(node,own.find(c=>c.to===at&&(ui.btPaste?c.type==='pasteMove':['move','disengage'].includes(c.type))));
  }
  for(const node of view.querySelectorAll('[data-arrow], [data-trace]')){
    const trace=node.dataset.arrow||node.dataset.trace;
    bind(node,own.find(c=>c.type==='return'&&c.trace===trace));
  }
  for(const node of panel.querySelectorAll('button[data-bt]')){
    const type=node.dataset.bt;
    const target=type==='attack'?ui.btTarget:node.dataset.id;
    bind(node,own.find(c=>c.type===type&&(!target||target===c.target)));
  }
  show();
}
function ownerQuestion(view){
  const report=view.querySelector('[data-g4-end-advice]');
  if(!report)return;
  const question=view.ownerDocument.createElement('p');
  question.setAttribute('data-g4-owner-question','');
  question.textContent='Czy miałeś decyzję inną niż „atakuj najbliższego”?';
  report.after(question);
}
function boot(assets){
  const media=createArt(assets),{h,art,icon}=media;
  const root=document.getElementById('nj-app');
  const dialog=document.getElementById('nj-dialog');
  const notice=document.getElementById('nj-toast');
  let gate='title',flow=null,ui={},view=null,fast=false,token=0,aiTimer,noticeTimer,lastHeader='';
  const btn=(action,label,glyph='',extra='',attrs='')=>'<button type="button" class="nj-btn '+extra+'" data-nj="'+action+'" '+attrs+'>'+(glyph?icon(glyph):'')+'<span>'+h(label)+'</span></button>';
  function toast(message){(dialog.open?dialog:document.body).appendChild(notice);notice.textContent=String(message);notice.hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>{notice.hidden=true;},4500);}
  function fail(err){if(!err?.code)console.error(err);toast(err?.code?err.message||pl.reject:pl.fault);}
  function close(){
    if(dialog.contains(notice))document.body.appendChild(notice);
    if(dialog.open)dialog.close();
    dialog.onclick=null;scheduleAI();
  }
  function popup(title,body,options={},callback){
    clearTimeout(aiTimer);++token;
    if(dialog.contains(notice))document.body.appendChild(notice);
    dialog.innerHTML='<header><h2 id="nj-dialog-title">'+h(title)+'</h2>'+btn('dismiss',pl.close,'X','nj-round')+'</header><div class="nj-inside">'+body+'</div>';
    dialog.scrollTop=0;dialog.onclick=e=>{
      const b=e.target.closest('button[data-nj]');
      if(b){const k=b.dataset.nj;if(k==='dismiss'||k==='cancel')close();else callback?.(k);}
      else if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();}
    };
    if(!dialog.open)dialog.showModal();
    dialog.querySelector('[data-nj="'+(options.focus||'dismiss')+'"]')?.focus({preventScroll:true});
  }
  function confirm(message,yes){
    popup(pl.confirm,'<p class="nj-message">'+message.split('\n').map(h).join('<br>')+'</p><div class="nj-modal-actions">'+btn('cancel',pl.cancel)+btn('confirm',pl.confirm,'Check','nj-primary')+'</div>',{focus:'cancel'},k=>{if(k==='confirm'){close();yes();}});
  }
  function help(){
    if(gate!=='battle')return;
    const rows=briefing.sections(flow,true,retreatLines);
    popup(pl.help,rows.map(([t,d])=>'<section><h3>'+h(t)+'</h3><p>'+h(d)+'</p></section>').join(''));
  }
  function title(){
    root.innerHTML='<div class="nj-cover" data-solo-scene="title" style="--nj-art:url('+art('title')+')"><section class="nj-opening"><div class="nj-eyebrow"><img alt="" src="'+art('mark')+'"><span>'+h(pl.series)+'</span><i></i></div><h1>'+h(name)+'</h1><div class="nj-ford-opening" data-g4-opening>'+[ford.opening()[0],'Przeprowadź rodziny na drugi brzeg. Prowadzenie przez nurt zajmuje całą czynność; ktoś inny może osłonić przewodnika.','Rabusie polują na przewodników. Liczy się czas do zmroku.'].map(text=>'<p>'+h(text)+'</p>').join('')+'</div>'+btn('solo-start',ford.say('start'),'Swords','nj-primary')+'</section></div>';
  }
  function scheduleAI(){
    clearTimeout(aiTimer);const stamp=++token;
    if(gate!=='battle'||flow.battle.side!=='enemy'||dialog.open||document.hidden)return;
    const state=flow.battle,step=state.step;
    aiTimer=setTimeout(()=>{
      if(stamp!==token||state!==flow?.battle||step!==state.step||dialog.open||document.hidden)return;
      try{send(A.choose(state),true);}catch(err){fail(err);}
    },fast?75:390);
  }
  function send(cmd,auto=false){
    if(gate!=='battle'||dialog.open||(!auto&&flow.battle?.side==='enemy'))return false;
    let next;
    try{next=transition(flow,cmd,true);}catch(err){fail(err);return false;}
    if(!next.battle){gate='report';ui={};}
    flow=next;render();return true;
  }
  function api(){
    const current=flow;
    return {...media,ui,send:c=>flow===current&&send(c),render:()=>{if(flow===current&&gate==='battle')render();},
      reportLine:r=>briefing.line(current,r),toast,confirm,retreatLines:()=>retreatLines(current)};
  }
  function bar(){
    const b=flow.battle;
    const team=b?standDown(b):[];
    const closeRound=team.length&&!ui.btTarget&&!ui.btPaste&&!ui.btLog?
      btn('all-guard',pl.standDown+' ('+team.length+')','','nj-batch',
        'title="'+h(pl.standHint+' '+team.map(u=>u.name).join(', '))+'" data-round="'+b.round+'" data-step="'+b.step+'"'):'';
    return '<header class="nj-bar"><img src="'+art('mark')+'" alt=""><strong>'+h(pl.game)+'</strong><span class="nj-sep"></span><span class="nj-title">'+h(name)+'</span><div class="nj-flex"></div>'+closeRound+
      (b?btn('speed',(fast?ford.say('speedRegular'):pl.fast),'FastForward',fast?'nj-quiet nj-is-fast':'nj-quiet')+btn('help',pl.help,'CircleHelp','nj-quiet'):'')+'</header>';
  }
  function render(){
    const top=bar();
    if(!view||!view.isConnected){
      root.innerHTML=top+'<section class="nj-view"></section>';view=root.querySelector('.nj-view');
    }else if(top!==lastHeader)root.querySelector('.nj-bar').outerHTML=top;
    lastHeader=top;
    view.dataset.soloScene=gate;
    try{
      if(gate==='battle'){bv.render(view,flow.battle,api());presentDecision(view,flow.battle,ui);}
      else if(gate==='report'&&flow.campaign.report){cv.render(view,flow.campaign,api());trimReport(view);ownerQuestion(view);}
    }catch(err){fail(err);return;}
    scheduleAI();
  }
  root.addEventListener('click',e=>{
    const button=e.target.closest('button[data-nj]');if(!button)return;
    const k=button.dataset.nj;
    if(k==='solo-start'&&gate==='title'){
      try{flow=firstBattle();gate='battle';render();}catch(err){fail(err);}
      return;
    }
    if(gate!=='battle')return;
    if(k==='speed'){fast=!fast;render();}
    if(k==='help')help();
    if(k==='all-guard'&&button.isConnected&&standDown(flow.battle).length){
      send({type:'guardRemaining',round:Number(button.dataset.round),step:Number(button.dataset.step)});
    }
  });
  document.addEventListener('visibilitychange',scheduleAI);
  document.addEventListener('keydown',e=>{
    if(gate!=='battle'||e.defaultPrevented||dialog.open)return;
    if(e.target.closest?.('input,textarea,select,[contenteditable]'))return;
    if(e.key==='?'){e.preventDefault();help();return;}
    bv.key?.(e,flow.battle,api());
  });
  dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
  title();
}
module.exports={boot,firstBattle,trimReport,fordDecision};

