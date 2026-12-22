'use strict';
// The purse feeds everyone BEFORE the still turns the last hour into food.
// Look only as far as the next meal, on a copy. A later batch cannot move to
// an earlier hour. No pickup, staffing change or purchase is assumed.
const B=require('../campaign/core.cjs'),p=require('./meal.json');
const tx=(key,o)=>p[key].replace(/\{(\w+)\}/g,(_,k)=>String(o[k]??''));
function forecast(c){
 if(!c.home.jobs||c.undertaking||c.travel||c.pending||c.report||c.home.travel||c.home.place!==c.place)return null;
 const due=B.preview(c,{type:'nextMeal'});
 const now=c.home.stock.food,short=due.rations-c.rations;
 if(short<=0)return null;
 const out={at:due.at,meal:due.rations,pay:due.gold,wallet:c.rations,
   stock:now,short,ready:now>=short?c.hour:null,when:null,missing:Math.max(0,short-now)};
 if(!out.missing)return out;
 let x=c;
 while(x.hour<due.at-1){
   if(x.paused)x=B.dispatch(x,{type:'pause',paused:false});
   const n=B.dispatch(x,{type:'tick',hours:1});
   if(n.hour<=x.hour||n.arrears>x.arrears)return null;
   x=n;
   if(x.home.stock.food>now&&!out.when)out.when=x.hour;
   out.missing=Math.max(0,short-x.home.stock.food);
   if(!out.missing){out.ready=x.hour;break;}
 }
 if(out.missing){
   const tap=B.preview(x,{type:'jobs'}).tasks.find(t=>t.id==='food');
   if(tap?.left===1)out.late=true;
 }
 return out;
}
function line(f){
 if(!f)return '';
 const what=f.ready!=null?(f.stock>=f.short?'take':'before'):f.late?'late':f.stock||f.when?'part':'empty';
 return tx('meal',f)+tx(what,f);
}
function diff(before,after){
 if(!before&&!after)return '';
 if(!after)return tx('paid',before);
 if(before&&before.meal===after.meal&&before.ready===after.ready&&before.missing===after.missing&&before.late===after.late)return '';
 return line(after);
}
module.exports={forecast,line,diff};
