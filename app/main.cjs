'use strict';
const pl=require('./pl.json');
const {createArt}=require('./art.cjs');
const {guide}=require('./help.cjs');
const Watch=require('../platform/watch.cjs');
const {jobsPanel,jobsAction}=require('../platform/jobs-panel.cjs');
const {schedule}=require('../platform/schedule.cjs');
const {renderDeck}=require('../platform/view.cjs');
const {ledger}=require('./book.cjs');
const {open,transition,recover,standDown,homeStop,retreatLines}=require('./flow.cjs');
const B=require('../campaign/core.cjs'),A=require('../battle/core.cjs');
const cv=require('../campaign/view.cjs'),bv=require('../battle/view.cjs');

function boot(assets){
  const media=createArt(assets),{h,art,icon}=media;
  const root=document.getElementById('nj-app');
  const dialog=document.getElementById('nj-dialog');
  const notice=document.getElementById('nj-toast');
  const picker=document.getElementById('nj-file');
  const storeKey='najemnicy.drugie-przejscie.v0.6';
  let flow=null,saved=null,storageOK=true,corrupt=false,conflict=false,fast=false,token=0,aiTimer,noticeTimer;
  let stopMessage='',uiA={},uiB={},view=null,clockAt=0,lastText=null,lastHeader=null;
  const seed=()=>crypto.getRandomValues(new Uint32Array(1))[0];
  const meta=c=>pl.day+' '+(1+Math.floor(c.hour/24))+' · '+pl.done+': '+c.completed.length+(c.home?.mode?' · '+pl.homeMode[c.home.mode]:'')+(c.h2?' · '+(c.h2.active?pl.right.yes:pl.right.no):'')+(c.growth?' · '+pl.growth.names[c.growth]:'');
  const btn=(action,label,glyph='',extra='',attrs='')=>'<button type="button" class="nj-btn '+extra+'" data-nj="'+action+'" '+attrs+'>'+(glyph?icon(glyph):'')+'<span>'+h(label)+'</span></button>';
  function toast(message){(dialog.open?dialog:document.body).appendChild(notice);notice.classList.toggle('cu-load',message===pl.goodFile&&!dialog.open);notice.textContent=String(message);notice.hidden=false;clearTimeout(noticeTimer);noticeTimer=setTimeout(()=>{notice.hidden=true;},4500);}
  function readSave(){
    try{lastText=localStorage.getItem(storeKey);}
    catch{storageOK=false;}
    if(lastText)try{saved=recover(lastText);}
    catch{corrupt=true;storageOK=false;}
  }
  function warning(){return conflict?pl.changed:corrupt?pl.corrupt:storageOK?'':pl.unavailable;}
  function persist(){
    if(!flow||flow.battle)return;
    const raw=B.exportSave(flow.campaign);
    saved=flow;
    if(storageOK)try{
      if(localStorage.getItem(storeKey)!==lastText){conflict=true;storageOK=false;toast(warning());return;}
      localStorage.setItem(storeKey,raw);lastText=raw;
    } catch{storageOK=false;toast(pl.unavailable);}
  }
  function fail(err){
    if(!err?.code)console.error(err);
    toast(err?.code?err.message||pl.reject:pl.fault);
  }
  function close(){if(dialog.contains(notice))document.body.appendChild(notice);if(dialog.open)dialog.close();dialog.onclick=null;clockAt=performance.now();scheduleAI();}
  function popup(title,body,options={},callback){
    clearTimeout(aiTimer);++token;
    if(dialog.contains(notice))document.body.appendChild(notice);
    dialog.innerHTML='<header><h2 id="nj-dialog-title">'+h(title)+'</h2>'+btn('dismiss',pl.close,'X','nj-round')+'</header><div class="nj-inside">'+body+'</div>';
    dialog.scrollTop=0;
    dialog.onclick=e=>{
      const b=e.target.closest('button[data-nj]');
      if(b){const k=b.dataset.nj;if(k==='dismiss'||k==='cancel')close();else callback?.(k);}
      else if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close();}
    };
    if(!dialog.open)dialog.showModal();
    const focus=dialog.querySelector('[data-nj="'+(options.focus||'dismiss')+'"]');
    focus?.focus({preventScroll:true});
  }
  function confirm(message,yes){
    popup(pl.confirm,'<p class="nj-message">'+message.split('\n').map(h).join('<br>')+'</p><div class="nj-modal-actions">'+btn('cancel',pl.cancel)+btn('confirm',pl.confirm,'Check','nj-primary')+'</div>',{focus:'cancel'},k=>{if(k==='confirm'){close();yes();}});
  }
  function credits(){
    const licenses=Object.entries(assets.licenses).map(([k,v])=>'<details><summary>'+h(k)+'</summary><pre>'+h(v)+'</pre></details>').join('');
    popup(pl.credits,'<p>'+h(pl.creditsInfo)+'</p>'+licenses);
  }
  function help(index=flow?.battle?'battle':'world'){
    popup(pl.help,guide(index,media,flow?.campaign.growth||'history',!flow||!!flow.campaign.home.jobs,flow),{focus:'guide-'+index},action=>{
      const next=action.slice(6);
      if(action.startsWith('guide-')&&Object.hasOwn(pl.helpNav,next))help(next);
    });
  }
  function title(){
    clearTimeout(aiTimer);++token;flow=null;uiA={};uiB={};view=null;
    const resume=saved?'<section class="nj-resume"><div><b>'+h(saved.campaign.name)+'</b><span>'+h(meta(saved.campaign))+'</span></div>'+btn('resume',pl.resume,'Play','nj-primary')+'</section>':'';
    const modes='<fieldset class="nj-homes" title="'+h(pl.homeMode.info)+'"><legend>'+h(pl.homeMode.legend)+'</legend>'+
      ['mobile','fixed'].map(mode=>'<label><input type="radio" name="homeMode" value="'+mode+'" '+(mode==='mobile'?'checked':'')+'>'+h(pl.homeMode[mode])+'</label>').join('')+'</fieldset>';
    const rights='<label class="nj-right"><input id="nj-rights" type="checkbox" name="stewardship" checked><span>'+h(pl.right.title)+'</span></label><small class="nj-right-details">'+h(pl.right.details)+'</small>';
    const form='<form id="nj-create"><label for="nj-name">'+h(pl.name)+'</label><div class="nj-name">'+icon('Flag',20)+'<input id="nj-name" name="name" maxlength="48" autocomplete="off" required value="'+h(pl.defaultName)+'"></div>'+modes+'<details class="nj-seed"><summary>'+h(pl.seedFold)+'</summary><p>'+h(pl.chooseSeed)+'</p><div class="nj-name"><input id="nj-seed" name="seed" aria-label="'+h(pl.seed)+'" type="number" min="0" max="4294967295" step="1" required value="'+seed()+'">'+btn('roll',pl.random,'Dices','nj-round')+'</div>' +rights+'</details><button data-nj="start" type="submit" class="nj-btn nj-primary">'+icon('FlagTriangleRight',19)+'<span>'+h(pl.start)+'</span>'+icon('ArrowRight',20)+'</button></form>';
    root.innerHTML='<div class="nj-cover" style="--nj-art:url('+art('title')+')"><section class="nj-opening"><div class="nj-eyebrow"><img alt="" src="'+art('mark')+'"><span>'+h(pl.series)+'</span><i></i></div><h1>'+h(pl.game)+'</h1><p class="nj-hook">'+h(pl.welcome)+'</p>'+resume+(saved?'<details class="nj-new"><summary>'+h(pl.new)+'</summary>'+form+'</details>':form)+(warning()?'<p class="nj-warning">'+h(warning())+'</p>':'')+'<div class="nj-access">'+btn('load',pl.import,'FolderOpen','nj-quiet')+btn('help',pl.help,'CircleHelp','nj-quiet')+'</div></section><footer class="nj-credits"><span>'+h(pl.version)+' &nbsp;·&nbsp; '+h(pl.offline)+'</span>'+btn('credits',pl.credits,'BookOpen','nj-quiet')+'</footer></div>';
    root.querySelector('#nj-create').onsubmit=e=>{
      e.preventDefault();
      const f=new FormData(e.target),name=String(f.get('name')||'').trim(),world=Number(f.get('seed'));
      if(!Number.isInteger(world)||world<0||world>4294967295){toast(pl.badSeed);return;}
      let init;
      try{init=open(B.create({name,seed:world,homeMode:String(f.get('homeMode')),stewardship:f.has('stewardship'),settlement:'crew'}));}catch(err){fail(err);return;}
      const adopt=()=>launch(init,true);
      if(saved)confirm(pl.replace,adopt);else adopt();
    };
  }
  function launch(init,write){
    stopMessage='';flow=init;uiA={};uiB={};view=null;clockAt=performance.now();
    if(write)try{persist();}catch(err){fail(err);}
    render();
  }
  function menu(){
    if(!flow)return;
    const isBattle=!!flow.battle,c=flow.campaign;
    popup(isBattle?pl.menu:pl.manage,'<div class="nj-meta"><b>'+h(c.name)+'</b><span>'+h(meta(c))+' · '+h(pl.seed)+': '+c.seed+'</span></div><p>'+h(isBattle?pl.battleSave:pl.manageInfo)+'</p>'+(warning()?'<p class="nj-warning">'+h(warning())+'</p>':'')+'<div class="nj-options">'+
      (isBattle?btn('speed',fast?pl.regular:pl.fast,'FastForward'):btn('save',pl.export,'Download','nj-primary')+btn('load',pl.import,'FolderOpen'))+
      btn('help',pl.help,'CircleHelp')+btn('credits',pl.credits,'BookOpen')+btn('exit',pl.exit,'House')+'</div>',{},k=>{
        if(k==='credits')credits();
        if(k==='help')help();
        if(k==='save')exportFile();
        if(k==='load'){picker.value='';picker.click();}
        if(k==='speed'){fast=!fast;close();render();}
        if(k==='exit'){if(isBattle)confirm(pl.leaveBattle,()=>{title();});else{close();title();}}
      });
  }
  function exportFile(){
    if(flow?.battle){toast(pl.battleSave);return;}
    if(!flow)return;
    try{
      const data=B.exportSave(flow.campaign), link=document.createElement('a');
      link.href=URL.createObjectURL(new Blob([data],{type:'application/json'}));
      link.download='Najemnicy-'+flow.campaign.name.replace(/[^\p{L}\p{N}-]+/gu,'-')+'-'+flow.campaign.completed.length+'.json';
      document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    }catch(err){fail(err);}
  }
  async function importFile(){
    const file=picker.files?.[0]; if(!file||flow?.battle)return;
    try{
      if(file.size>4000000)throw Error('LIMIT');
      const loaded=recover(await file.text());
      if(flow?.battle)return;
      const adopt=()=>{launch(loaded,true);toast(pl.goodFile);};
      if(flow||saved)confirm(pl.checkImport+' '+loaded.campaign.name+' · '+meta(loaded.campaign),adopt);
      else adopt();
    }catch(e){toast(e?.code==='SAVE_VERSION'?pl.oldFile:pl.badFile);}
    finally{picker.value='';}
  }
  function send(cmd,auto=false){
    if(!flow||dialog.open)return false;
    if(flow.battle?.side==='enemy'&&!auto)return false;
    let next;
    try{next=transition(flow,cmd,true);}catch(err){fail(err);return false;}
    if(!!next.battle!==!!flow.battle){uiA={};uiB={};}
    flow=next;
    const stop=cmd.type==='tick'&&next.campaign.paused&&homeStop(next.campaign);
    stopMessage=stop?[pl.stopClock,pl.stopAtHome[stop.code],next.campaign.roster[stop.id]?.name].filter(Boolean).join(' · '):'';
    if(!flow.battle)try{persist();}catch(err){fail(err);}
    if(cmd.type!=='tick')clockAt=performance.now();
    render();return true;
  }
  function api(){
    const current=flow;
    return {...media,renderDeck,schedule,jobsPanel,jobsAction,rallyUntil:flow.rallyUntil,reportLine:r=>require('./briefing.cjs').line(current,r),ui:flow.battle?uiA:uiB,send:c=>flow===current&&send(c),render:()=>{if(flow===current)render();},toast,confirm,retreatLines:()=>retreatLines(current)};
  }
  function scheduleAI(){
    clearTimeout(aiTimer);const stamp=++token;
    if(!flow?.battle||flow.battle.side!=='enemy'||dialog.open||document.hidden)return;
    const state=flow.battle,step=state.step;
    aiTimer=setTimeout(()=>{
      if(stamp!==token||state!==flow?.battle||step!==state.step||dialog.open||document.hidden)return;
      try{send(A.choose(state),true);}catch(err){fail(err);}
    },fast?75:390);
  }
  function bar(){
    const c=flow.campaign,b=flow.battle;
    const team=standDown(b);
    const closeRound=team.length&&!uiA.btTarget&&!uiA.btPaste&&!uiA.btLog?
      btn('all-guard',pl.standDown+' ('+team.length+')','','nj-batch',
        'title="'+h(pl.standHint+' '+team.map(u=>u.name).join(', '))+'" data-round="'+b.round+'" data-step="'+b.step+'"'):'';
    return '<header class="nj-bar"><img src="'+art('mark')+'" alt=""><strong>'+h(pl.game)+'</strong>'+(b?'<span class="nj-sep"></span><span class="nj-title">'+h(c.name)+'</span>':'')+'<div class="nj-flex"><span class="nj-clock-stop" role="status" title="'+h(stopMessage)+'">'+h(stopMessage)+'</span></div>'+closeRound+
     (b?btn('speed',fast?pl.regular:pl.fast,'FastForward',fast?'nj-quiet nj-is-fast':'nj-quiet'):warning()?'<span class="nj-save-warning" title="'+h(warning())+'">'+icon('AlertTriangle')+'</span>':'<span class="nj-saved">'+icon('Check',14)+h(pl.saved)+'</span>')+
      (!b&&c.paused&&!c.report&&(!c.undertaking||c.travel)?btn('step',pl.step,'Clock3','nj-quiet','title="'+h(pl.stepHint)+'"'):'')+
      btn('help',pl.help,'CircleHelp','nj-quiet')+(!b&&c.completed.length?btn('ledger',pl.book.title,'BookMarked','nj-quiet','aria-label="'+h(pl.book.title)+'"'):'')+
      btn('manage',b?pl.menu:pl.manage,b?'Menu':'Save','nj-menu')+'</header>';
  }
  function render(){
    if(!flow)return;
    const top=bar();
    if(!view||!view.isConnected){
      root.innerHTML=top+'<section class="nj-view"></section>';view=root.querySelector('.nj-view');
    }else if(top!==lastHeader)root.querySelector('.nj-bar').outerHTML=top;
    lastHeader=top;
    const module=flow.battle?bv:cv;
    try{module.render(view,flow.battle||flow.campaign,api());if(!flow.battle&&flow.campaign.home?.jobs)Watch.attach(view);}
    catch(err){fail(err);return;}
    scheduleAI();
  }
  root.addEventListener('click',e=>{
    const button=e.target.closest('button[data-nj]');if(!button)return;
    switch(button.dataset.nj){
      case 'resume':
        if(saved)try{launch(recover(B.exportSave(saved.campaign)),false);}catch{toast(pl.badFile);}
        break;
      case 'roll':root.querySelector('#nj-seed').value=seed();break;
      case 'load':picker.click();break;
      case 'credits':credits();break;
      case 'help':help();break;
      case 'manage':menu();break;
      case 'ledger':if(flow&&!flow.battle)popup(pl.book.title,ledger(flow.campaign,media));break;
      case 'all-guard':if(flow?.battle&&button.isConnected&&standDown(flow.battle).length)send({type:'guardRemaining',round:Number(button.dataset.round),step:Number(button.dataset.step)});break;
      case 'step':if(flow&&!flow.battle)send({type:'waitHour'});break;
      case 'speed':fast=!fast;render();break;
    }
  });
  picker.addEventListener('change',importFile);
  dialog.addEventListener('cancel',e=>{e.preventDefault();close();});
  document.addEventListener('visibilitychange',()=>{clockAt=performance.now();scheduleAI();});
  window.addEventListener('storage',e=>{
    if((e.key===storeKey||e.key===null)&&e.newValue!==lastText){storageOK=false;conflict=true;toast(pl.changed);if(flow){lastHeader=null;render();}}
  });
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented)return;
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='s'&&flow){e.preventDefault();exportFile();return;}
    if(dialog.open)return;
    if(e.target.closest?.('input,textarea,select,[contenteditable]'))return;
    if(e.key==='?'){e.preventDefault();help();return;}
    if(flow)(flow.battle?bv:cv).key?.(e,flow.battle||flow.campaign,api());
  });
  setInterval(()=>{
    if(!flow||flow.battle||flow.campaign.paused||dialog.open||document.hidden)return;
    const t=performance.now();if(t-clockAt<440)return;
    clockAt=t;send({type:'tick',hours:1});
  },60);
  readSave();title();
}
module.exports={boot};
