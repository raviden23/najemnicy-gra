'use strict';
const d=require('./data/wards.json');
const own=(o,k)=>!!o&&Object.hasOwn(o,k);
const places=Object.keys(d.wards);
function initial(active=false){
 return {active,sites:Object.fromEntries(places.map(id=>[id,{used:0,right:null}])),pledge:null,operating:true};
}
function canWork(s){
 const x=s.h2.sites[s.home.place];
 return !s.h2.active||s.h2.operating&&(!x||x.right!==null||x.used<d.trial);
}
function used(s){
 const site=s.h2.sites[s.home.place];
 if(s.h2.active&&site&&!site.right)site.used++;
}
function viable(s,offerId){
 if(!s.h2.active)return [];
 return places.filter(p=>!s.h2.sites[p].right&&d.wards[p].includes(offerId));
}
function settlement(s,result){
 const p=s.h2.pledge;
 if(!p||p.offerId!==result.offerId)return null;
 s.h2.pledge=null;
 const given=viable(s,p.offerId).includes(p.place)&&result.outcome==='win'&&result.progress.done===result.progress.total&&
   result.loot.some(l=>l.itemId==='salvage'&&l.qty===d.iron);
 if(given)s.h2.sites[p.place].right=result.battleId;
 return {wardPledge:p.place,wardGiven:given};
}
function validate(s,int){
 const w=s.h2;
 if(typeof w?.active!=='boolean'||typeof w.operating!=='boolean'||!w.sites||
    Object.keys(w.sites).length!==places.length)return false;
 if(w.pledge!==null&&(!w.pledge||!viable(s,w.pledge.offerId).includes(w.pledge.place)||
    s.completed.some(e=>e.offerId===w.pledge.offerId)))return false;
 if(!w.active&&(w.pledge!==null||!w.operating))return false;
 for(const p of places){
   const v=w.sites[p];
   if(!v||!int(v.used,0,d.trial)||(!w.active&&(v.used||v.right!==null)))return false;
   if(v.right!==null&&v.right!=='paid'&&!s.completed.some(e=>e.battleId===v.right&&e.wardPledge===p&&e.wardGiven===true))return false;
 }
 for(const e of s.completed){
   if(e.wardPledge===undefined&&e.wardGiven===undefined)continue;
   if(!w.active||!own(d.wards,e.wardPledge)||!d.wards[e.wardPledge].includes(e.offerId)||typeof e.wardGiven!=='boolean')return false;
   if(e.wardGiven&&(w.sites[e.wardPledge].right!==e.battleId||e.outcome!=='win'||e.progress.done!==e.progress.total||
     !e.loot.some(l=>l.itemId==='salvage'&&l.qty===d.iron)))return false;
 }
 return true;
}
module.exports={initial,canWork,used,viable,settlement,validate,data:d};
