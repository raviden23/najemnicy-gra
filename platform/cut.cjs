'use strict';
// A read-only plate over the real rota. No invented workers or fill animating
// towards a guessed end: a ledge advances on the same clock as the assignment.
const p=require('./jobs.json'),w=require('./cut.json'),trial=require('../campaign/wards.cjs').data.trial;
const reason=id=>id==='dry'?w.dry.replaceAll('{n}',trial):w[id]||p.reasons[id];

const person={
  tola:{look:{face:5,hair:2,skin:2,tint:1}},
  maryna:{look:{face:2,hair:5,skin:1,tint:4}}
};
function roomData(c,a){
 const {people,tasks}=a;
 const [care,teach,food,fuel]=['care','teach','food','fuel'].map(id=>tasks.find(t=>t.id===id));
 const site=id=>people.filter(o=>o.site===id);
 const who=id=>people.find(o=>o.id===id)?.name;
 const rest=site('rest'), moving=!!c.home.travel;
 const yard=c.home.deck.modules.length>1;
 const tap=!food.reason?food:!fuel.reason?fuel:[food,fuel].find(t=>!['off','fixed'].includes(t.reason))||food;
 const state=(label,people,note,time=null)=>{
  const main=time||people[0];
  return {label,people,note,active:!!main&&main.job!=='idle',left:main?.left||null,ratio:main?.total?main.elapsed/main.total:0};
 };
 const live=t=>t.workers.map(who).join(t.target?' → ':' + ');
 const stillLabel=!tap.reason?p.names[tap.id]:w.still;
 if(moving&&care.workers.length)return {
   clinic:state(w.clinic,site('clinic'),live(care)),
   wagon:state(w.wagon,site('wagon'),w.driver)
 };
 if(moving)return {wagon:state(w.wagon,people,w.carriage)};
 const shortage=care.workers.length?w.waitFor+' '+who(care.workers[0])+' '+w.treats:tap.workers.length?w.waitFor+' '+who(tap.workers[0])+' '+w.atTap:w.pupil;
 const teachReason=teach.reason==='short'&&teach.target?who(teach.target)+' '+shortage:teach.reason==='busy'&&care.target===teach.target?who(teach.target)+' · '+w.patient:
            teach.reason==='noYard'?w.building:reason(teach.reason);
 return {
  clinic:state(w.clinic,site('clinic'),care.reason?care.reason==='healthy'?w.emptyBed:reason(care.reason):live(care)),
  yard:state(yard?w.school:w.spare,site('yard'),teach.reason?teachReason:live(teach)),
  rest:state(w.rest,rest,rest.map(o=>o.name).join(', ')||w.noQueue),
  still:state(stillLabel,site('still'),tap.reason?reason(tap.reason):live(tap)),
 };
}
function picture(c,a,rooms,api){
 const {plate,portrait,h}=api;
 if(!plate)return '';
 const H=c.home, moving=!!H.travel;
 const emit=(u,x,y,w,left=false,tilt=0)=>{
  const src=c.roster[u.id]||person[u.id], model={...src,equipment:{armorId:src.equipment?.armorId}};
  return '<g data-scene-worker="'+h(u.id)+'" data-what="'+h(u.job)+'" data-duty="'+h(u.role)+'" transform="translate('+x+' '+y+') rotate('+tilt+') scale('+(left?-1:1)+' 1)"><g transform="translate('+(-w/2)+' '+(-w/2)+')">'+portrait(model,w)+'</g></g>';
 };
 const clinic=rooms.clinic?.people||[],yard=rooms.yard?.people||[],still=rooms.still?.people||[];
 const seats=(rooms.rest||rooms.wagon).people;
 const spacing=seats.length>=4?52:seats.length===3?66:88;
 const crew=seats.map((o,i)=>emit(o,598+(i-(seats.length-1)/2)*spacing,102,Math.min(73,spacing+7),i>=(seats.length+1)/2-.5)).join('');
 const bed=clinic.map(o=>o.role==='recipient'?emit(o,186,106,67,true,26):emit(o,112,99,82,false,7)).join('');
 const school=yard.map(o=>o.role==='recipient'?emit(o,398,103,70,true):emit(o,310,102,74)).join('');
 const water=still.map(o=>o.role==='help'?emit(o,883,100,73,true,-8):emit(o,805,100,78,false,7)).join('');
 const tint=site=>!rooms[site]?.people?.length?'<g class="cu-unlit">':'<g>';
 const dry=a.tasks.some(t=>t.reason==='dry'),task=still[0]?.job;
 const light=task?plate(task)+'<g class="cu-steam">'+plate('steam')+'</g>':dry?plate('closed'):'';
 const blank=H.deck.modules.length<2;
 return '<svg class="cu-scene" aria-hidden="true" viewBox="0 0 1000 184" preserveAspectRatio="xMidYMid meet">'+
  plate('sky')+plate(H.mode==='fixed'?'piers':'wheels')+tint('clinic')+plate('cabin')+bed+plate('bed')+'</g>'+
  tint('yard')+plate(blank?'unbuilt':'school')+school+(blank?'':plate('tutor'))+'</g>'+
  plate('cooks')+crew+plate('table')+
  tint('still')+plate('workshop')+water+plate('vats')+'</g>'+light+(moving?plate('shutters'):'')+plate('trim')+plate('marsh')+'</svg>';
}
function section(c,a,api){
 const {h}=api,rooms=roomData(c,a);
 const labels=Object.entries(rooms).map(([key,k])=>{
  const time=k.left?'<strong>'+h(k.left+' h')+'</strong>':'';
  const note=key==='wagon'?k.people.map(o=>o.name).join(', ')+' · '+k.note:k.note;
  return '<div class="cu-site'+(k.active?' cu-live':'')+'" data-site="'+key+'"><div><b>'+h(k.label)+'</b>'+time+'</div><span>'+h(note)+'</span>'+
   (k.active?'<i style="width:'+Math.round(k.ratio*100)+'%"></i>':'')+'</div>';
 }).join('');
 return '<section class="cu-frame'+(c.paused?' cu-paused':'')+(c.home.travel?' cu-ride':'')+(rooms.wagon&&rooms.clinic?' cu-on-duty':'')+'" aria-label="'+h(w.status)+'">'+picture(c,a,rooms,api)+'<div class="cu-pop" data-cu-notice role="status" hidden></div><div class="cu-caption">'+labels+'</div></section>';
}
module.exports={roomData,section,person,reason};

