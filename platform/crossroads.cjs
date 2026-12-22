'use strict';
// A stop is never implicit in a road through a village. Compare existing
// commands on a copy. The only command issued by the map is the first leg,
// or the existing explicit collection when the company is really home.
const B=require('../campaign/core.cjs'), p=require('./crossroads.json');
const name=id=>B.region.locations[id].name;
const fmt=(key,vars={})=>p[key].replace(/\{(\w+)\}/g,(_,id)=>String(vars[id]??''));
function leg(c,to){
 const way=B.preview(c,{type:'travel',to});
 return {to,...way,at:c.hour+way.hours,food:c.rations-way.rations,debt:Math.max(0,way.gold-c.gold)};
}
function well(s,id){
 const h=s.h2,v=h.sites[id];
 if(!require('../campaign/data/home.json').periods[id])return p.throughNoWater;
 if(!h.active)return p.throughWater;
 if(!h.operating)return p.throughDry;
 if(!v||v.right!==null)return p.throughWater;
 return v.used>=B.wards.trial?p.throughDry:fmt('throughTrial',{n:B.wards.trial-v.used});
}
function compare(c,offer,sendTo=null){
 if(c.pending||c.report||c.undertaking||c.travel||!offer||offer.rescue||offer.location===c.place)return null;
 let s=c;
 if(sendTo){
   const q=B.preview(c,{type:'moveHome',to:sendTo});
   if(!q?.canMove)return null;
   s=B.dispatch(c,{type:'moveHome',to:sendTo,pause:true});
 }
 const direct=leg(c,offer.location),t=s.home.travel,via=t?.to??s.home.place;
 const first=leg(s,via),houseAt=t?s.hour+t.duration-t.elapsed:s.hour;
 const meetAt=Math.max(first.at,houseAt);
 const target=via===offer.location,here=s.place===via;
 const onward=B.route(via,offer.location).hours;
 const out={direct,via,first,houseAt,meetAt,here,target,water:well(s,via),viaDirect:direct.path.includes(via),onward,
  wait:meetAt-first.at,deadline:offer.earlyUntil,bonus:offer.earlyBonus,
  extra:first.hours+onward-direct.hours,reason:null};
 // We can quote an interrupted start but cannot invent a purchase on the road.
 if(first.food<0)return {...out,reason:'short',missing:-first.food};
 if(!here)s=B.dispatch(s,{type:'travel',to:via});
 while(s.hour<meetAt){
   if(s.paused)s=B.dispatch(s,{type:'pause',paused:false});
   const n=B.dispatch(s,{type:'tick',hours:1});
   if(n.hour<=s.hour)throw Error('NO_CLOCK');
   if(n.arrears>s.arrears)return {...out,reason:'bill',alarm:n.hour,debt:n.arrears-s.arrears};
   s=n;
 }
 if(s.travel||s.home.travel||s.place!==via||s.home.place!==via)throw Error('NOT_DOCKED');
 const next=leg(s,offer.location),stock=s.home.stock.food;
 const collected=stock?leg(B.dispatch(s,{type:'houseCollect'}),offer.location):next;
 return {...out,onHand:s.rations,stock,next,collected,
   earned:collected.food>=0&&offer.earlyUntil!=null&&next.at<=offer.earlyUntil?offer.earlyBonus:0};
}
// If the house is still at one end of the route, let the player inspect
// an intermediate stop. This neither pays for nor launches a house trip.
function encounter(c,offer){
 const o=compare(c,offer);
 if(!o||!o.target&&!(o.here&&!o.stock&&!o.wait)||c.home.travel||c.home.mode!=='mobile')return o;
 const via=o.direct.path.slice(1,-1).find(id=>id!==c.home.place);
 if(!via)return o;
 const cost=B.preview(c,{type:'moveHome',to:via});
 if(cost?.canMove)return {...compare(c,offer,via),proposed:true};
 if(!cost||cost.fuel>require('../campaign/data/home.json').fuelCap)return o;
 return {proposed:true,direct:o.direct,via,first:leg(c,via),reason:'fuel',missing:cost.fuel-c.home.fuel};
}
function row(quote,h,icon,btn){
 const o=quote;
 if(!o||o.target||(o.here&&!o.wait&&!o.stock))return '';
 const d=o.direct,at=o.next?.at;
 const text=(k,v)=>h(fmt(k,v));
 const food=leg=>leg.food<0?fmt('missing',{n:-leg.food}):fmt('remaining',{n:leg.food})+(leg.debt?fmt('debt',{n:leg.debt}):'');
 const direct=fmt('through',{at:d.at});
 let title=fmt(o.here?'local':o.extra?'detour':'stop',{place:name(o.via),at:o.meetAt,extra:o.extra});
 let detail='';
 if(o.reason==='fuel'){
   title=fmt('pass',{place:name(o.via),at:o.first.at});
   detail=fmt('fuel',{n:o.missing});
 }else if(o.reason==='short'){detail=fmt('short',{n:o.missing});title=fmt('noTravel',{place:name(o.via)});}
 else if(o.reason==='bill'){detail=fmt('alarm',{n:o.debt,at:o.alarm});title=fmt('noTravel',{place:name(o.via)});}
 else{
   if(o.here&&o.wait)title=fmt('later',{place:name(o.via),at:o.meetAt});
   if(!o.here||o.wait)title+=fmt('eta',{at});
   if(o.proposed)title=fmt('plan',{title});
   detail=o.wait?fmt(o.here?'now':'wait',{hours:o.wait,at:o.first.at}):fmt('road',{hours:o.onward});
   detail+=o.stock?fmt(o.here&&!o.wait?'pickupNow':'pickup',{n:o.stock}):p.empty;
   detail+=o.collected.food<0?fmt('missing',{n:-o.collected.food}):fmt('food',{n:o.collected.food})+(o.collected.debt?fmt('debt',{n:o.collected.debt}):'');
   if(o.bonus&&o.deadline>=d.at&&o.collected.food>=0&&!o.collected.debt)detail+=fmt(o.earned?'onTime':'expired',{n:o.bonus});
 }
 const action=o.proposed?btn('plan-home',icon('Route',15)+text('planAction'),o.via,false,false,p.planHint):o.here?(o.wait?'<b>'+text('waiting',{n:o.wait})+'</b>':
   btn('house-collect',icon('Package',15)+text('take',{n:o.stock}))):
   btn('travel',icon('House',15)+h(p.goNames[o.via]||p.go),o.via,false,o.first.food<0,fmt('goHint',{place:name(o.via)}));
 return '<div class="cp-crossroads" data-cp-stop="'+h(o.via)+'">'+
   '<div><strong>'+h(direct)+'</strong><span>'+h(food(d))+'</span></div>'+
   '<div><strong>'+h(title)+'</strong><span>'+h(detail)+'</span></div>'+action+'</div>';
}
function lines(o){
 if(!o||o.target||o.here)return '';
 const prefix=fmt(o.viaDirect?'onRoute':'away',{place:name(o.via),at:o.first.at,hours:o.extra});
 if(o.reason)return prefix+' '+(o.reason==='bill'?fmt('alarm',{n:o.debt,at:o.alarm}):fmt('short',{n:o.missing}));
 const back=o.extra?fmt('round',{n:o.extra}):p.notLonger;
 return prefix+' '+fmt(o.next.at===o.direct.at?'same':'together',{at:o.meetAt,to:o.next.at,normal:o.direct.at,food:o.stock})+(o.collected.food<0?' '+fmt('missing',{n:-o.collected.food}):'')+' '+o.water+' · '+back+'.';
}
module.exports={compare,encounter,row,lines};
