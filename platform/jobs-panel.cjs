'use strict';
const Watch=require('./watch.cjs');
const Meal=require('./meal.cjs');
const Cut=require('./cut.cjs'),words=require('./cut.json');
const Rally=require('./rally.cjs');
const B=require('../campaign/core.cjs'),p=require('./jobs.json');
const loc=id=>B.region.locations[id].name;
const symbols={food:'Wheat',fuel:'Flame',care:'HeartPulse',teach:'GraduationCap'};
const width=n=>Math.round(Math.max(0,Math.min(1,n))*100);
const {tola,maryna:marynaLook}=Cut.person;
function newcomer(c){
 const q=B.preview(c,{type:'maryna'}),here=c.maryna==='joined';
 const free=3-c.home.crew.length-Number(here);
 let first=null;
 if(q.canJoin){
   const next=B.dispatch(c,{type:'joinMaryna'});
   first=B.preview(next,{type:'jobs'}).people.find(p=>p.id==='maryna');
 }
 return {...q,free,first,here};
}
const {describe}=require('./handoff.cjs');
const {projection,conflict}=require('./forecast.cjs');
function jobsPanel(c,api){
 const {h,icon,portrait,ui}=api,H=c.home;
 const plan=Rally.plan(c);
 const state=B.preview(c,{type:'jobs'}),m=B.preview(c,{type:'houseWork'}),meet=m.meeting,muster=B.canMuster(c),transfer=meet||muster;
 const q=state.reserve,sw=H.work.lesson,field=B.living(c),fixed=H.mode==='fixed';
 const tab=ui.jobsTab||'stores',mobile=!!H.travel,site=c.h2.sites[H.place];
 const today=H.jobs.log.map(e=>entry(e)).reverse();
 function entry(e){
  const title=p.day+' '+e.hour,actor=c.roster[e.id]?.name;
  let stamp=e.code==='priority'?p.names[e.id]+': '+p.levels[e.amount]:
   [actor,p.event[e.code],e.amount?(e.code==='heal'||e.code==='food'||e.code==='fuel'?'+':'')+e.amount+(e.code==='leave'?' h':''):null].filter(Boolean).join(' ');
  if(e.code==='arrive'||e.code==='dry')stamp+=' · '+loc(e.place);
  return '<li><time>'+h(title)+'</time><span>'+h(stamp)+'</span></li>';
 }
 const switches=[],food=Meal.forecast(c);
 const nowCare=state.tasks.find(t=>t.id==='care'&&t.workers.length)?.target;
 const tag=(cmd,text,disabled=false,title='',kind='',name='jobs')=>{
    const change=cmd&&!disabled&&name==='jobs'?Watch.describe(c,state,cmd,food):null;
    const check=change?.text;
    if(change&&cmd.startsWith('stay:')&&nowCare){
      const next=change.after.tasks.find(t=>t.id==='care'&&t.workers.length)?.target;
      if(next===cmd.slice(5)&&next!==nowCare)switches.push(c.roster[next].name);
    }
   const desc=check?' data-cu-shift="'+h(check)+'" aria-description="'+h([title,check].filter(Boolean).join(' · '))+'"':'';
   return '<button type="button" class="jo-btn '+kind+'" data-cp-action="'+name+'"'+(cmd?' data-cp-id="'+h(cmd)+'"':'')+(disabled?' disabled':'')+desc+(title?' title="'+h(title)+'"':'')+'>'+h(text)+'</button>';
 };
 const normal=(act,text,disabled=false,title='',kind='')=>tag('',text,disabled,title,kind,act);
 const title=(text,extra='')=>'<header class="jo-title"><h3>'+h(text)+'</h3>'+extra+'</header>';
 const line=(s,style='')=>'<p class="jo-help '+style+'">'+h(s)+'</p>';
 const duty=state.onRoad;
 const trained=id=>!!duty?.known.includes(id);
 const names=Object.fromEntries(state.people.map(o=>[o.id,o.name]));
 const guest=newcomer(c);
 const unitLine=(u)=>{
   const r=c.roster[u.id],job=u.job,recipient=u.role==='recipient';
   const left=plan?.byPerson[u.id]?(recipient&&u.job==='care'?p.restDo:words.beforeCare)+': '+plan.byPerson[u.id]:u.left!==null?u.left+' h':'';
   const work=[p.sites[u.site],recipient?(job==='care'?p.patient:p.pupil):
      u.role==='help'?p.support+' · '+p.names[job].toLowerCase():p.summary[job],!recipient&&u.target?names[u.target]:null].filter(Boolean).join(' · ');
   const artisan=u.id==='maryna';
   const vital=artisan?p.mWork:r?r.hp+'/10 '+p.health+(trained(u.id)?' · '+p.dutyShort:''):p.tola;
   const label='<div class="jo-person-base"><div><b>'+h(u.name)+'</b> <small class="'+(r?.injury?'jo-alert':'')+'">'+h(vital)+'</small></div><p>'+h(work)+'</p></div>';
   const bar=u.total?'<div class="jo-bar" aria-label="'+h(u.elapsed+' / '+u.total)+'"><i style="width:'+width(u.elapsed/u.total)+'%"></i></div>':'';
   const stop=sw?.id===u.id||field.length>=8;
   return '<article data-worker="'+h(u.id)+'" class="jo-person">'+portrait(artisan?marynaLook:r||tola,50)+label+
    '<div class="jo-right"><strong>'+h(left)+'</strong>'+(artisan&&guest.canRelease?tag('dismiss',p.mRelease,false,p.mExtra):r&&transfer?tag('join:'+u.id,p.join,stop,stop?(sw?.id===u.id?p.lessonBusy:p.fullField):H.jobs.care[u.id]?p.careTip:''):'')+'</div>'+bar+'</article>';
 };
 // Local transfers are impossible from afar; never dispatch them during preview.
 const minimum=muster&&field.length<=B.company.minimumSquad;
 const leaving=!transfer?'':field.map(u=>
    tag('stay:'+u.id,u.name+' '+u.hp+' '+p.health+(trained(u.id)?' · '+p.dutyShort:''),guest.free<=0||minimum,
     minimum?p.musterLimit:u.injury?p.patientRule:trained(u.id)?p.dutyHint:p.crewTip,u.injury?'jo-wound':'')).join('');
 const onRoute=duty?.lead?(duty.enabled?p.duty+': '+names[duty.lead]+' → '+names[duty.target]+'. ':p.pausedDuty+' '):'';
 const oldHours=H.jobs.care[nowCare]||0;
 const saved=H.crew.filter(id=>id!==nowCare&&H.jobs.care[id]).map(id=>names[id]+' czeka ('+H.jobs.care[id]+'/8).').join(' ');
 const queue=switches.length?'<p data-care-switch class="jo-help jo-alert">'+h('Najpierw najmniej PŻ, remis alfabetycznie. '+switches.join(' / ')+' → łóżko. '+c.roster[nowCare].name+': przerwa'+(oldHours?', zostaje '+oldHours+'/8 h':'')+'.')+'</p>':
   nowCare&&state.people.some(u=>u.id!==nowCare&&c.roster[u.id]?.hp<10)?line('Najpierw najmniej PŻ, przy remisie alfabetycznie. '+(saved||'Postęp czeka w osadzie.')):''; 
 const list=state.people.map(unitLine).join('');
 const next=projection(c,state,api.rallyUntil),will=next&&next.people[0];
 const done=code=>next?.log.find(e=>e.code===code&&e.hour===next.hour),ends=done('heal'),taught=done('trained');
 const outcome=taught?words.whenTeacher+' '+names[taught.id]:ends?p.recovered+' · '+names[ends.id]:next&&next.food>H.stock.food?p.end+' '+next.food+' · '+p.names.food.toLowerCase():next&&next.fuel>H.fuel?p.fuelReady+' '+next.fuel:'';
 const alert=[next?.arrival?words.rideArrives:'',next?.debt?words.moreDebt+' +'+next.debt+'.':''].filter(Boolean).join(' ');
 const future=will?line(p.when+' '+next.hour+': '+(alert?alert+' ':'')+(outcome?outcome+'. ':'')+(next.change?describe(next.change):next.summary)+(next.stopped?' · '+words.autoStop:''),'jo-next'):'';
 const now=plan?'<div class="jo-now"><span title="'+h(p.restMin)+'">'+h(p.restCount+': '+plan.onDuty+' '+p.fieldOnly+' + '+(plan.count-plan.onDuty)+' '+p.houseOnly)+'</span>'+
   (plan.idle.length?tag('gather',p.restIdle+' ('+plan.idle.length+')',false,p.restIdleHint+' '+plan.idle.map(id=>names[id]).join(', '),'jo-em'):'')+'</div>':'';
 const afterWait=t=>t.afterCare&&names[t.patient]?
   p.restThen+names[t.patient]+' → '+(t.afterCare==='idle'?p.restIdleAfter:p.names[t.afterCare].toLowerCase()):
   p.restWith+': '+t.available.length+' · '+p.restFree+': '+t.free.length;
 const waits=api.rallyUntil?line(p.restActive+' '+api.rallyUntil,'jo-next'):plan?.targets.length&&c.paused?
    '<div class="jo-watch">'+plan.targets.map(t=>'<button type="button" class="jo-btn jo-watch-item" data-cp-action="jobs" data-cp-id="wait:'+t.at+'" title="'+h(p.restHint+' '+p.restDoInfo)+'">'+
    '<b>'+h(p.restReady+' '+t.at)+'</b><span>'+h(afterWait(t))+'</span>'+
    (t.stop?.kind==='boat'?'<small>'+h(p.restBerth+c.roster[t.stop.id].name+
      (t.stop.healed.length?' · '+p.restTola+t.stop.healed.map(id=>c.roster[id].name).join(', '):''))+'</small>':'')+
    '<small>'+h(p.restMoney+': '+t.gold+' · '+p.restRations+': '+t.rations)+'</small></button>').join('')+'</div>':
    plan?.cut&&c.paused?line(p.restCut+' · '+p.restTime+' '+plan.cut):'';
 const invitation=()=>{
   if(guest.status!=='available'||!meet)return '';
   const j=guest.first;
   if(!guest.canJoin)return '<p class="jo-help jo-room" data-maryna="full">'+h(p.mOffer+' '+p.mNoRoom)+'</p>';
   const job=!j||j.job==='idle'?p.mIdle:[j.role==='help'?p.support+' · '+p.names[j.job].toLowerCase():p.summary[j.job],j.target?names[j.target]:null,j.left?j.left+' h':''].filter(Boolean).join(' · ');
   return '<div class="jo-invitation" data-maryna="available"><b>'+h(p.mOffer)+'</b>'+
     line(p.mPay)+(c.h2.active&&site&&!site.right&&!mobile?line(p.mTap.replace('{n}',B.wards.trial-site.used).replace('{all}',B.wards.trial)):'')+line(p.mStart+': '+job+'.','jo-next')+
     '<div class="jo-controls">'+tag('invite',p.mJoin,false,'','jo-em')+'<span class="jo-help">'+h(p.mOfferLater)+'</span></div></div>';
 };
 const staff='<section class="jo-card">'+title(p.crew,'<span>'+h(p.mPlaces)+' '+(3-guest.free)+'/3</span>')+list+now+(waits||future)+(guest.here?line(p.mExtra):'')+
   (transfer?'<div class="jo-pool"><b>'+h(p.slot)+' · '+h(p.group)+' '+field.length+'</b>'+queue+'<div class="jo-controls">'+leaving+'</div>'+line(muster?(minimum?p.musterLimit:p.muster):field.length<B.company.minimumSquad?(onRoute?onRoute+p.smallParty:p.noParty):onRoute||p.crewTip)+'</div>':line(c.undertaking&&!mobile&&!c.travel&&c.place===H.place?p.atContract:p.remote))+invitation()+'</section>';
 const fork=conflict(c,state);
 const at=x=>x.bill?'najpierw dług o godz. '+x.bill:'godz. '+x.at+' · '+x.hp+'/10 PŻ';
 const forkText=fork?'<div class="jo-fork" data-jo-choice><strong>'+h(fork.name+' · koniec lekcji')+'</strong>'+
   '<p>'+h('Teraz: '+at(fork.first))+'</p><p>'+h('Opieka „'+p.levels[fork.level]+'”: '+at(fork.second))+'</p>'+
   '<small>Przy postoju i wznowieniu po pauzach.</small></div>':'';
 const byTasks=state.tasks.map(t=>{
   const rush=t.id==='fuel'&&state.rush;
   const line1='<div class="jo-task-title">'+icon(symbols[t.id],17)+'<b>'+h(p.names[t.id])+'</b><span>'+h(p.yield[t.id])+'</span>'+
    (rush?'<em>'+h(p.saving)+'</em>':'')+'</div>';
   const blocked=t.reason==='busy'&&state.people.find(o=>o.role==='recipient'&&(t.target?o.id===t.target:o.job==='teach'));
   const sole=t.id==='teach'&&t.reason==='short'&&state.people.find(o=>o.role==='lead'&&o.job==='care');
   const why=blocked?blocked.name+(blocked.job==='care'?' jest pod opieką':' jest na lekcji')+' · '+blocked.left+' h':
     sole?'Brak nauczyciela. Opieka: '+sole.name+' → '+names[sole.target]+'.':p.reasons[t.reason];
   const tap=t.id==='food'||t.id==='fuel';
   const issue=({dry:words.ward,off:words.off,otherTap:words.oneTap,healthy:words.noPatient,noYard:words.noYard,noLesson:words.noLesson,cut:words.cut,road:words.road})[t.reason];
   const saved=tap&&t.elapsed&&['otherTap','off'].includes(t.reason)?' · '+p.storedBatch.replace('{n}',t.elapsed+'/'+t.total):'';
   const line2=t.reason?(issue||why)+saved:tap?words.batchRate+' '+t.rate+' · '+words.remain+' '+t.left+' h':words.progress+' '+t.elapsed+'/'+t.total+' h';
   const options='<div class="jo-level" role="group" aria-label="'+h(p.names[t.id])+'">'+p.levels.map((msg,i)=>
      tag('level:'+t.id+':'+i,msg,i===t.level||fixed&&t.id==='fuel',p.names[t.id]+' · '+msg,
       t.level===i?'jo-active':'')).join('')+'</div>';
   return '<article class="jo-task" data-job="'+t.id+'" title="'+h(p.jobInfo[t.id]+(why?' '+why:''))+'">'+line1+options+'<p class="'+(!t.reason?'jo-next':'')+'">'+h(line2)+'</p></article>';
 }).join('');
 const priorities='<section class="jo-card cu-priority" aria-label="'+h(p.tasks)+'"><div class="cu-orders">'+byTasks+'</div>'+forkText+'</section>';
 const lessonBtn=(id,skill)=>{
   const a=B.preview(c,{type:'yardTrain',skill,id});
   return tag('lesson:'+id+':'+skill,p[skill],!!a.reason,a.reason?p.insufficient:p.lessons);
 };
 function school(){
  const exists=H.deck.modules.length>1;
  const op=exists?'remove':'build',plan=B.preview(c,{type:'deck',kind:'yard',op});
  const bill=(exists?p.removeBuilding:p.costBuilding)+' · '+(exists?'1 h':'8 / 2 h');
  const actions=tag(op,bill,!!plan.reason,p.slow,'jo-em');
  const sample=H.place==='ford'?'mill':'ford';
  const other=B.preview(c,{type:'moveHome',to:sample});
  const previewCost=meet&&!plan.reason&&!fixed?B.preview(B.dispatch(c,{type:'deck',op,kind:'yard'}),{type:'moveHome',to:sample}):null;
  const impact=previewCost?line(loc(sample)+': '+other.hours+' → '+previewCost.hours+' h · '+p.names.fuel+' '+other.fuel+' → '+previewCost.fuel,'jo-next'):'';
  const lesson=sw?'<p>'+h(p.lessonBusy+' · '+names[sw.id]+' · '+p[sw.skill]+' '+sw.elapsed+'/12 h')+'</p>'+
    tag('cancelLesson',p.loseLesson,!meet):exists&&H.crew.length?
    H.crew.map(id=>'<article class="jo-lesson"><b>'+h(names[id])+'</b><div class="jo-controls">'+lessonBtn(id,'relay')+lessonBtn(id,'relieve')+'</div></article>').join(''):line(p.startLesson);
  return '<div class="jo-detail cu-school"><div><div class="cu-build">'+actions+'</div>'+impact+line(p.slow)+'</div>'+
     '<div><b>'+h(p.teach)+'</b>'+lesson+'</div><div>'+line(p.lessons)+line(p.insufficient)+'</div></div>';
 }
 const mark=H.travel?loc(H.travel.to):loc(H.place);
 const homeTitle=(fixed?p.fixed:mobile?p.mobile:p.docked)+' · '+mark;
 const stock=H.stock.food;
 const ledger='<ol class="jo-log">'+today.slice(0,tab==='log'?12:2).join('')+'</ol>';
 function stores(){
   const cupboard='<div class="jo-stocks"><div>'+icon('Wheat',19)+'<b>'+stock+'/12</b> '+h(p.names.food)+'</div>'+
    (fixed?'':'<div>'+icon('Flame',19)+'<b>'+H.fuel+'/24</b> '+h(p.names.fuel)+'</div>')+'</div>'+
    '<div class="jo-controls">'+normal('house-collect',p.take,!meet||!stock,p.atDistance,'jo-em')+
     (fixed?'':normal('house-refuel',p.buy,!meet||H.fuel>=24||c.gold<5,p.atDistance))+'</div>';
   const legal=c.h2.active&&site&&!site.right;
   const stateMsg=!m.period?p.reasons.noWater:!c.h2.active?p.wardZero:legal?
       p.wardLeft+': '+(B.wards.trial-site.used)+' / '+B.wards.trial:p.fullWard;
   const water=mobile?line(words.onRoad):'<div class="jo-water"><b>'+h(stateMsg)+'</b>'+
    (legal?line(meet?words.wardTerms:words.wardGroup):'')+'<div class="jo-controls">'+
    (legal?normal('ward-pay',p.wardBuy,!meet||c.gold<B.wards.price,p.wardRemote):'')+
    (c.h2.active&&meet&&m.period&&(!legal||site.used<B.wards.trial)?normal('ward-run',c.h2.operating?p.turnOff:p.turnOn):'')+'</div></div>';
   const routes=fixed||mobile?'':Object.entries(B.region.locations).filter(([id])=>id!==H.place).map(([id,d])=>{
    const a=B.preview(c,{type:'reserveFuel',to:id});
    return tag('course:'+id,d.name+' · '+a.fuel,!meet||a.overCapacity||id===q?.to,p.courseIntro,id===q?.to?'jo-active':'');
   }).join('');
   const goal=q?'<b class="jo-course">'+h(loc(q.to)+' · '+(q.missing?p.missing+' '+q.missing:p.readyCourse))+'</b> '+tag('cancelCourse',p.cancel,!meet):'';
   return '<div class="jo-detail cu-stores"><div class="cu-base">'+line(words.stockLabel,'cu-empty')+cupboard+'</div>'+water+(routes?'<div class="cu-routes">'+
      (q?'<div class="cu-dest-goal">'+goal+'</div>':line(words.lane,'cu-empty'))+'<div class="jo-controls jo-dests">'+routes+'</div></div>':'')+'</div>';
 }
 const controls=['stores','yard','log'].map(key=>tag('tab:'+key,key==='yard'?p.station:p[key],key===tab,'',key===tab?'jo-active':'')).join('');
 const note=food&&tab==='stores'?'<p class="jo-help cu-food-bill" data-meal>'+h(Meal.line(food))+'</p>':today.length&&tab!=='log'&&!state.rush?'<ol class="jo-log cu-last">'+today[0]+'</ol>':line(tab==='log'?'':state.rush?words.course:words.ties);
 const detail='<section class="jo-card cu-info"><div class="cu-nav"><nav class="jo-tabs">'+controls+'</nav>'+note+'</div>'+
   (tab==='stores'?stores():tab==='yard'?school():today.length?ledger:line(p.empty))+'</section>';
 const header='<header class="jo-top"><div><div class="cp-eyebrow">'+h(p.house+' · '+p.load+' '+H.mass)+'</div><h2>'+h(homeTitle)+'</h2></div>'+
   '<div class="jo-controls">'+(meet?normal('prepare',p.armor)+normal('services',p.services)+normal('hire-scene',p.hire):'')+
   normal('pause',c.paused?p.timeStart:p.stop,!!c.undertaking&&!c.travel,p.waitNotice)+
   (!fixed?tag('route',p.route,false,'','jo-em'):'')+normal('map',p.map,false,'','jo-go')+'</div></header>';
 const view=Cut.section(c,state,api);
 return '<section class="jo-body cu-home" data-crew-home>'+header+'<div class="jo-columns cu-cols">'+staff+
   '<div class="cu-main">'+view+priorities+detail+'</div></div></section>';
}
function jobsAction(c,api,id){
 const [action,key,arg]=id.split(':');
 const send=api.send,ui=api.ui;
 switch(action){
  case 'tab':ui.jobsTab=key;api.render();return;
  case 'route':ui.mapPane='house';ui.scene='map';ui.houseTarget=c.home.work.reserveFuelTo||ui.houseTarget;api.render();return;
  case 'build':case 'remove':return send({type:'deck',kind:'yard',op:action});
  case 'wait':return send({type:'rallyWait',from:c.hour,at:Number(key)});
  case 'gather':return send({type:'rallyJoin',from:c.hour,ids:Rally.idle(c)});
  case 'stay':return send(Watch.order(id));
  case 'join':{
    const accept=()=>send(Watch.order(id));
    if(c.home.jobs.care[key])return api.confirm(p.careConfirm,accept);return accept();
  }
  case 'invite':return send(Watch.order(id));
  case 'dismiss':return api.confirm(p.mWarn,()=>send(Watch.order(id)));
  case 'level':return send(Watch.order(id));
  case 'course':ui.houseTarget=key;return send(Watch.order(id));
  case 'cancelCourse':ui.houseTarget=null;return send(Watch.order(id));
  case 'lesson':return send({type:'yardTrain',id:key,skill:arg});
  case 'cancelLesson':return api.confirm(p.cancelLesson,()=>send({type:'yardCancel'}));
 }
}
module.exports={jobsPanel,jobsAction,projection};
