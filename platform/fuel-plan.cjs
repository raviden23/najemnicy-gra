'use strict';
// Quote two existing, mutually different instructions; never place either order.
// One secures just enough fuel ahead of all other work. A standing high priority
// can still yield to other urgent tasks; it persists when the tank is sufficient.
const B=require('../campaign/core.cjs'),Home=require('../campaign/home.cjs'),W=require('../campaign/wards.cjs');
const p=require('./fuel-plan.json'),limit=48;
const fmt=(key,vars)=>p[key].replace(/\{(\w+)\}/g,(_,k)=>String(vars[k]));
function mode(c,to,rush){
 let n=c;
 const goal=c.home.work.reserveFuelTo;
 const remove=!!goal&&!rush;
 if(remove)n=B.dispatch(n,{type:'reserveFuel',to:null});
 if(rush&&goal!==to)n=B.dispatch(n,{type:'reserveFuel',to});
 if(!rush&&n.home.jobs.levels.fuel!==2)n=B.dispatch(n,{type:'priority',job:'fuel',level:2});
 const care=Object.fromEntries(c.home.crew.filter(id=>c.roster[id].injury||c.roster[id].hp<10).map(id=>[id,c.roster[id].hp]));
 const lesson=c.home.work.lesson?.id;
 const info=()=>({hour:n.hour,food:n.home.stock.food,fuel:n.home.fuel,gold:n.gold,rations:n.rations,
    ready:Object.keys(care).filter(id=>n.roster[id].hp===10&&!n.roster[id].injury).map(id=>n.roster[id].name),
    trained:lesson&&!n.home.work.lesson?c.roster[lesson].name:null});
 for(let i=0;i<=limit;i++){
   const q=B.preview(n,{type:'moveHome',to});
   // A bill and a batch can resolve at the same hour. Stop forecasting,
   // but don't hide a real right to depart at that very moment.
   if(n.arrears>c.arrears)return {...info(),alarm:n.arrears-c.arrears,...(q.canMove?{arrival:n.hour+q.hours}:{})};
   if(q.canMove)return {...info(),arrival:n.hour+q.hours};
   if(!W.canWork(n))return {...info(),reason:'dry'};
   if(n.hour>=1e9||i===limit)break;
   if(n.paused)n=B.dispatch(n,{type:'pause',paused:false});
   // Resume through local work stops for the comparison, not through debt.
   const next=B.dispatch(n,{type:'tick',hours:1});
   if(next.hour<=n.hour)break;
   n=next;
 }
 return {...info(),reason:'later'};
}
function plan(c,to){
 const h=c.home;
 if(!to||c.pending||c.report||h.mode!=='mobile'||!h.jobs||!Home.meet(c))return null;
 const q=B.preview(c,{type:'reserveFuel',to});
 if(!q||!q.missing||q.overCapacity||!Home.data.periods[h.place]||!W.canWork(c))return null;
 const rush=mode(c,to,true),regular=mode(c,to,false);
 const goal=h.work.reserveFuelTo,fast=h.jobs.levels.fuel===2;
 return {rush,regular,goal,fast,to};
}
function schedule(c,to,h,btn){
 const z=plan(c,to);if(!z)return '';
 const line=x=>{
   if(x.alarm)return fmt('alarm',{at:x.hour,n:x.alarm})+(x.arrival?fmt('also',{arrival:x.arrival}):p.notYet);
   if(x.reason)return p[x.reason];
   return fmt('time',{at:x.hour,arrival:x.arrival})+
      (x.ready.length?' · '+p.recovered+' '+x.ready.join(', '):'')+
      (x.trained?' · '+p.trained+' '+x.trained:'')+
      (x.food>c.home.stock.food?' · '+fmt('food',{n:x.food-c.home.stock.food}):'');
 };
 const card=(fast,o)=>{
   const chosen=fast?z.goal===to:!z.goal&&z.fast;
   const command=fast?'course:'+to:'level:fuel:2';
   const waiting=!fast&&z.goal;
   const cap=fast?p.first:p.next;
   const button=waiting?btn('drop-course',h(p.free),null,false,false,p.unset):
     btn('jobs',h((chosen?p.active:'')+cap),command,false,chosen,fast?p.fast:p.regular);
   return '<div data-fuel-mode="'+(fast?'rush':'regular')+'">'+button+
      '<span>'+h((waiting?(z.fast?p.after:p.then):'')+line(o))+'</span></div>';
 };
 const different=z.goal&&z.goal!==to;
 const warning=different?fmt('switch',{name:B.region.locations[z.goal].name})+' ':'';
 return '<div data-fuel-plan><div><b>'+h(p.title)+'</b><small>'+h(warning+p.limit)+'</small></div>'+
    card(true,z.rush)+card(false,z.regular)+'</div>';
}
module.exports={plan,schedule};
