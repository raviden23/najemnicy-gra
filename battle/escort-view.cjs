'use strict';
// A preview answers one question only: what step would the *current layout*
// permit if the selected person stood here? No roll, end of turn, or AI.
const convoy=require('./convoy.cjs');
function steps(b){
 if(!b.convoy)return [];
 return convoy.preview(b).map(f=>({id:f.no,from:f.at,to:f.choices.find(c=>!c.reason)?.at||null}));
}
function project(b,u,cmd,current){
 if(!cmd?.to||!b.convoy||cmd.actor!==u.id)return null;
 const temp={...b,units:b.units.map(p=>p===u||p.id===u.id?{...p,at:cmd.to}:p)};
 const next=steps(temp);
 const different=next.filter((s,i)=>s.to!==current[i]?.to);
 if(!different.length)return null;
 const group=new Map();
 for(const f of different){
   if(!group.has(f.to))group.set(f.to,[]);
   group.get(f.to).push(f.id);
 }
 const detail=[...group].map(([to,nos])=>nos.join(',')+' → '+(to||'stop')).join(' · ');
 const area=convoy.explain(temp);
 const opened=area[cmd.to]?.reachesBank&&convoy.explain(b)[cmd.to]?.cuts.length;
 return {next,different,area,opened,detail:'Po ruchu, przed reakcją: '+detail,key:cmd.to};
}
function art(plans,center){
 const edges=new Set(),out=[];
 for(const {from,to} of plans){
   if(!to||edges.has(from+'-'+to))continue;
   edges.add(from+'-'+to);
   const [x,y]=center(from),[ax,ay]=center(to);
   const deg=Math.atan2(ay-y,ax-x)*180/Math.PI;
   // Straddle the border only, not names, bars or other clickable areas.
   out.push('<path data-leg="'+from+'-'+to+'" transform="translate('+x+' '+y+') rotate('+deg+')" d="M30 -3h12v-5l14 8-14 8v-5H30Z"/>');
 }
 return out.join('');
}
function layer(b,families,reply,center){
 if(!reply?.base?.length)return '';
 const routes=new Map();
 for(const r of [...reply.cell.values(),...reply.traces.values()]){
   if(r?.route)routes.set(r.route.key,r.route);
 }
 const closed=new Set();
 for(const f of families.filter(f=>!f.choices.some(x=>!x.reason))){
   const loss=convoy.lastClosure(b,f.at);
   if(loss)closed.add(loss.at);
 }
 const lost=[...closed].map(at=>{
   const [x,y]=center(at);
   return '<path data-loss="'+at+'" transform="translate('+x+' '+y+')" d="M-7 -13l14 14m-14 0l14 -14"/>';
 }).join('');
 function ghost(r){
   let paths=art(r.next,center);
   for(const [at,hex] of Object.entries(r.area)){
     if(!hex.cuts.length||hex.cuts.some(c=>c.occupies)||hex.water)continue;
     const [x,y]=center(at);
     paths+='<path class="bt-route-cut" transform="translate('+x+' '+y+')" d="M-25 -14l9 9m-9 0l9 -9"/>';
   }
   if(r.opened){
     const [x,y]=center(r.key);
     paths+='<path data-opens="'+r.key+'" transform="translate('+x+' '+y+')" d="M-19 -8l6 6 12-14"/>';
   }
   return paths;
 }
 return '<g class="bt-lanes" aria-hidden="true"><g data-escort="now">'+art(reply.base,center)+lost+'</g>'+
   [...routes].map(([k,plans])=>'<g data-escort="'+k+'" visibility="hidden">'+ghost(plans)+'</g>').join('')+'</g>';
}
module.exports={steps,project,layer};
