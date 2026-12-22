'use strict';
// Two departures, one clock. Forecasts are read-only replays of campaign commands.
// Do not simulate the result of a future battle, staff changes or the player's goals.
const B=require('../campaign/core.cjs'),D=require('./layout.cjs'),p=require('./schedule.json');
const {handoff,describe}=require('./handoff.cjs');
const roads=require('./crossroads.cjs');
const left=travel=>travel.duration-travel.elapsed;
const name=id=>B.region.locations[id]?.name;
function future(c,hours,to){
  let a=c,change=null;
  if(to)a=B.dispatch(a,{type:'moveHome',to,pause:true});
  const end=c.hour+hours;
  // A player may always let the clock run again after a bill or arrival.
  while(a.hour<end){
    if(a.paused)a=B.dispatch(a,{type:'pause',paused:false});
    const t=a.home.travel;
    const span=t&&a.home.jobs&&a.home.crew.length>=2?Math.max(1,left(t)-1):24;
    const n=B.dispatch(a,{type:'tick',hours:Math.min(24,span,end-a.hour)});
    if(t&&!n.home.travel)change=handoff(a,n);
    if(n.hour<=a.hour)throw Error('NO_CLOCK');
    a=n;
  }
  const q=a.home,lesson=c.home.work.lesson;
  return {
   change,health:Object.fromEntries(q.crew.map(id=>[id,a.roster[id].hp])),hour:a.hour,place:q.place,fuel:q.fuel,food:q.stock.food,compound:q.stock.compound,brine:q.stock.brine,
   cash:a.gold,rations:a.rations,arrears:a.arrears,lesson:lesson?{name:c.roster[lesson.id].name,elapsed:q.work.lesson?.elapsed??12}:null
  };
}
function compare(c,to,offer){
  if(c.pending||c.report)throw Error('PREVIEW_ONLY_ON_MAP');
  const h=c.home,t=h.travel;
  const target=t?.to??((h.mode==='mobile'&&to!==h.place&&name(to))?to:null);
  const cost=!t&&target?B.preview(c,{type:'moveHome',to:target}):null;
  const ride=t?left(t):cost?.hours;
  const goal=c.travel?.to||offer?.location||null;
  const party=c.travel?left(c.travel):(goal?B.preview(c,{type:'travel',to:goal}).hours:null);
  const hours=Math.max(12,ride??0);
  const base=future(c,hours),alt=cost?.canMove?future(c,hours,target):null;
  return {target,cost,ride:ride??null,hours,party,goal,base,alt,inTransit:!!t,
   room:D.evaluate(h.deck).active.includes('still'),
   late:target&&target===goal&&party!==null&&ride!=null?ride-party:null};
}
function schedule(c,{h,icon,ui},selected){
 const o=compare(c,ui.houseTarget,ui.place&&!c.undertaking&&!c.travel?{location:ui.place}:selected);
 const tx=(key,vars={})=>p[key].replace(/\{(\w+)\}/g,(_,k)=>String(vars[k]??''));
 const a=o.base,b=o.alt,m=c.home;
 const title=o.goal?tx(c.travel?'partyInTransit':'party',{hours:o.party,place:name(o.goal)}):null;
 const crossing=o.target&&!c.travel&&!ui.place&&o.goal!==o.target&&(!o.cost||o.cost.canMove)?roads.lines(roads.compare(c,selected,o.inTransit?null:o.target)):'';
 const head=crossing||(o.cost&&!o.cost.canMove?tx('short',{n:Math.max(0,o.cost.fuel-m.fuel)}):
   o.late===null?o.target?tx('other',{place:name(o.target)}):m.mode==='fixed'?p.fixed:p.choose:
   o.late===0?p.together:tx(o.late>0?'after':'before',{n:Math.abs(o.late)}));
 const time=(delay,css)=>'<i class="ps-point '+css+'" style="left:'+Math.max(0,Math.min(100,delay/Math.max(o.party,o.ride,1)*100))+'%"></i>';
 const timeline=o.late!==null?'<div class="ps-line" aria-hidden="true">'+time(o.ride,'ps-home')+time(o.party,'ps-party')+'</div>':'';
 const iconVal=(glyph,text)=>'<span>'+icon(glyph,14)+h(text)+'</span>';
 const injured=m.jobs?m.crew.filter(id=>c.roster[id].hp<10||c.roster[id].injury):[];
 const patient=injured.filter(id=>a.health[id]!==c.roster[id].hp||b&&b.health[id]!==c.roster[id].hp);
 const change=(o.inTransit?a:b)?.change;
 const personal=patient.length===1&&change;
 const labels=[...(m.mode==='fixed'&&m.jobs?[]:[p.fuel]),p.food,...(patient.length?[personal?c.roster[patient[0]].name+' · '+p.care:p.care]:[]),...((a.brine||b?.brine||m.stock.brine)?[p.brine]:[]),...((a.compound||b?.compound||m.stock.compound)?[p.paste]:[]),...(a.lesson?[a.lesson.name]:[])];
 const vals=d=>[...(m.mode==='fixed'&&m.jobs?[]:[d.fuel]),d.food,...(patient.length?[patient.map(id=>d.health[id]).join('/')]:[]),...((a.brine||b?.brine||m.stock.brine)?[d.brine]:[]),...((a.compound||b?.compound||m.stock.compound)?[d.compound]:[]),...(d.lesson?[d.lesson.elapsed===12?p.ready:d.lesson.elapsed+'/12 h']:[])];
 const debtA=a.arrears-c.arrears,debtB=b?.arrears-c.arrears;
 const cost=b&&debtA!==debtB?p.stay+': +'+debtA+' · '+p.depart+': +'+debtB+' długu':debtA>0?tx('bill',{amount:debtA}):'';
 const duty=m.jobs?B.preview(c,{type:'jobs'}).onRoad:null;
 const helpers=duty&&injured.length&&duty.known.map(id=>c.roster[id]).find(u=>u&&!u.dead&&!u.injury&&!m.crew.includes(u.id)&&B.living(c).some(f=>f.id===u.id));
 const care=duty?.lead?tx(!duty.enabled?'onBreak':o.ride!=null&&o.ride<duty.left?'onShortTrip':'onDuty',{when:o.inTransit?'W drodze':'Gdy ruszy dom',by:c.roster[duty.lead].name,who:c.roster[duty.target].name,n:duty.left,k:o.ride}):
  helpers&&!o.inTransit&&m.crew.length+Number(c.maryna==='joined')<3&&c.place===m.place&&!c.undertaking&&!c.travel?tx('missDuty',{by:helpers.name}):'';
 const rules=m.jobs?(duty?p.crew:''):o.room?p.production:m.work.lesson?p.lesson:p.start;
 const makeRow=(s,col,tags='td')=>'<tr><th scope="row">'+h(s)+'</th>'+col.map((x,i)=>'<'+tags+(tags==='th'?' scope="col"':b&&x!==vals(a)[i]?' class="ps-change"':'')+'>'+h(x)+'</'+tags+'>').join('')+'</tr>';
 const hand=change?'<small class="ps-explain ps-duty" data-ps-change>'+h('O '+change.at+': '+describe(change))+'</small>':'';
 const note=care?'<small class="ps-duty'+(change?'':' ps-explain')+'">'+h(care)+'</small>':'';
 const table='<table class="ps-grid"><thead>'+makeRow(tx('when',{hour:a.hour}),labels,'th')+'</thead><tbody>'+makeRow(o.inTransit?p.current:p.stay,vals(a))+(b?makeRow(p.depart,vals(b)):'')+'</tbody></table>';
 return '<section class="ps-view" data-nj-plan>'+
   (title?iconVal('Footprints',title):'')+
   '<strong class="'+(o.cost&&!o.cost.canMove?'ps-short':'')+'">'+icon('House',15)+h(head)+'</strong>'+timeline+
   hand+table+(patient.length&&!personal?'<small>'+h(p.hpOf+patient.map(id=>c.roster[id].name).join(' / '))+'</small>':'')+(cost?'<b class="ps-short">'+h(cost)+'</b>':'')+
   note+'<small>'+h(tx('limits',{n:o.hours}))+'</small>'+
   (care?'':'<small class="ps-explain">'+h(o.inTransit?p.road:rules)+'</small>')+'</section>';
}
module.exports={future,compare,schedule};
