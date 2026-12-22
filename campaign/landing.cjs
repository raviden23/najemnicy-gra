'use strict';
// The berth is a destination, not a second inventory. Its clock and costs come
// from the campaign quote. Showing it neither commits a job nor changes time.
const pl=require('./quay.json');
const text=(k,args={})=>pl[k].replace(/\{(\w+)\}/g,(_,m)=>args[m]);
function build({state:s,api,h,icon,btn,dock:q,board,company,region}){
 const none={action:'',card:'',acts:{},path:'',active:false};
 if(!q)return none;
 const p=q.patient,riding=!!s.travel?.ferry,fare=q.route,free=!q.kind;
 if(!free&&!p&&!riding)return none;
 const openOnLoad=p&&q.here&&!s.undertaking&&!api.ui.scene&&!api.ui.mapPane&&q.depart<company.minimumSquad;
 const active=(openOnLoad||api.ui.mapPane==='quay'&&(q.here||p)||riding)&&api.ui.mapPane!=='house';
 const start=region.locations[fare.from],end=region.locations[fare.to],f=riding?s.travel.elapsed/s.travel.duration:0;
 const at=(a,b,c)=>(1-f)*(1-f)*a+2*f*(1-f)*b+f*f*c;
 const position={x:at(start.x,63,end.x),y:at(start.y,5,end.y)};
 const path=riding||active&&q.ferry&&free&&q.here?'<path class="cp-boat-path" d="M'+start.x+','+start.y+' Q63,5 '+end.x+','+end.y+'"/>':'';
 const link=p?p.left?text('waiting',{name:p.name,hour:p.ready}):text(q.here?'joinNotice':'away',p):text(board.report?'choose':'dock');
 const action=riding||(!q.here&&!p)?'':active&&!board.report?'':btn('dock',icon('Waves',16)+h(link),null,Boolean(!p&&free||p&&!p.left&&q.here));
 const title=(iconId,k)=>'<h4>'+icon(iconId,16)+h(text(k))+'</h4>';
 const hint=(v,cls='')=>'<p class="'+cls+'">'+h(v)+'</p>';
 const bill=b=>text('terms',{gold:b.gold,food:b.rations});
 const route=text('route',{ride:fare.hours,road:q.road});
 const orders=btn('contracts-tab',h(text('keep')));
 
 const short=q.depart-1<company.minimumSquad;
 const caveat=q.early!==null&&q.bonus?hint(q.arrival>q.early?text('late',q):text('price',q),q.arrival>q.early?'cp-dim':'cp-gain'):'';
 let body='';
 if(riding){
   body=hint(text('riding',{left:s.travel.duration-s.travel.elapsed}))+hint(text('eta',{arrival:q.at+s.travel.duration}),'cp-gain');
 }else if(p){
   const rescue=s.undertaking&&board.offers.some(o=>o.id===s.undertaking.offerId&&o.rescue);
   const full=q.depart>=8;
   body=hint(p.left?text('treating',p):text('ready',p),'cp-gain')+
    hint(p.left?text(q.depart<company.minimumSquad?'healFew':'healAt',{hour:p.ready}):text('return'))+
    (!p.left&&q.here?btn('boat-join',icon('UsersRound',15)+h(text('arrived',p)),p.id,true,full||rescue)+
      (full||rescue?hint(text(full?'full':'needs'),'cp-consequence'):''):'')+
    hint(text('pay'))+hint(text('already'))+orders;
 }else{
   const due=q.route.rations>s.rations;
   const people=q.candidates.map(u=>btn('boat-care',h(text('patient',u)),u.id,false,q.depart<2||!q.usable)).join('');
   body=hint(text(q.bed&&q.ferry?'story':q.bed?'storyBed':'storyRide'))+
    (!q.usable?hint(text(s.undertaking?'locked':'cannot'),'cp-consequence'):'')+
    (q.bed?'<div>'+title('HeartPulse','bedTitle')+hint(text('bed',{hour:q.ready,time:q.bedHours}))+
      '<section>'+people+'</section>'+(!people?hint(text('none')):q.depart<2?hint(text('min'),'cp-consequence'):short?hint(text('low'),'cp-consequence'):'')+'</div>':hint(text('noBed')))+
    (q.ferry?'<div>'+title('Route','ferryTitle')+hint(route+' '+bill(fare))+caveat+
      btn('boat-trip',h(text('sail',q)),null,false,!q.usable||q.depart===0||due)+
      (!q.depart||due?hint(text(due?'poor':'empty'),'cp-consequence'):'')+'</div>':hint(text('noRide')))+
    btn('contracts-tab',h(text('keep')));
 }
 const card='<section data-cp-dock class="cp-landing"><header>'+(api.plate?.('lastBoat')||'')+'<b>'+h(text(riding?'ship':p?'taken':'title'))+'</b></header>'+body+'</section>';
 function send(cmd,pane){
   api.ui.scene='map';api.ui.place=null;api.ui.mapPane=pane;
   if(cmd.type==='boatTrip')api.ui.contract='late-toll';
   api.send(cmd);
 }
 const acts={
  dock:()=>{api.ui.scene='map';api.ui.mapPane='quay';api.ui.place=null;
    if(board.report)api.send({type:'closeReport'});else api.render();},
  'boat-join':id=>send({type:'boatJoin',id},'contracts'),
  'boat-care':id=>api.confirm(text('confirmBed',{name:s.roster[id].name,hour:q.ready,team:q.depart-1,
    gap:short?text('warn'):'',cost:bill(q.careBill)}),()=>send({type:'boatCare',id},'quay')),
  'boat-trip':()=>api.confirm(text('confirmRide',{route,eta:text('eta',q),cost:bill(fare),gap:q.depart<company.minimumSquad?text('warn'):''}),()=>send({type:'boatTrip'},'contracts'))
 };
 return {position,path,active,action,card,acts,openOnLoad,solo:active&&free};
}
function note(s,e){
 const b=s.quay?.boat;if(!b||b.source!==e.battleId)return null;
 const detail=b.kind==='bed'?text('logCare',{name:s.roster[b.id].name,at:b.at})+(b.returned==null?'':text('logHome',{hour:b.returned})):text('logFerry',b);
 return [text('log'),detail];
}
module.exports={build,note};
