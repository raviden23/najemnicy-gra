'use strict';
const maxCrush=2;
function describe({u,v,id,queue,alive,reach,blockedBy,prepTurns}) {
 if(id!=='bolt')return {};
 if(!v.armor)return {aftereffect:'Cel nie ma pancerza do naznaczenia',beneficiaries:[]};
 if(blockedBy)return {aftereffect:'Tarcza zatrzymuje pocisk na obecnym ustawieniu',beneficiaries:[]};
 const q=queue(), own=q.slice(1).map((x,i)=>[x,i+1]).filter(([x])=>x.id===u.id);
 const firstOwn=own.find(([,i])=>q.slice(1,i).some(x=>alive().find(v=>v.id===x.id)?.side!==u.side));
 if(!firstOwn)return {aftereffect:'Naznacza pancerz. Pierwsze pełne trafienie innego sojusznika może go skruszyć',beneficiaries:[]};
 const later=q.slice(firstOwn[1]+1), stop=later.findIndex(x=>x.id===v.id);
 const between=stop<0?later:later.slice(0,stop);
 const beneficiaries=[...new Set(between.map(x=>x.id))].filter(id=>id!==u.id&&alive(u.side).some(x=>x.id===id)&&reach(id).includes(v.at));
 return {aftereffect:'Naznacza pancerz do kolejki celu. Pierwsze pełne trafienie innego sojusznika kruszy do '+maxCrush+' pancerza, jeśli sojusznik nadal żyje, jest w zasięgu i zdąży przed kolejką celu',beneficiaries};
}
function onSpell({u,v,id,log}) {
 if(id!=='bolt')return false;
 if(v.armor>0){v.fracture={by:u.id};log('fractureMarked',{actor:u.id,target:v.id});}
 else log('fractureNoArmor',{actor:u.id,target:v.id});
 return true;
}
function onHit({u,v,outcome,reaction,log}){
 if(outcome!=='hit'||reaction||!v.fracture||v.fracture.by===u.id||u.side===v.side)return;
 const crushed=Math.min(maxCrush,v.armor), by=v.fracture.by;
 delete v.fracture;v.armor-=crushed;
 if(crushed)log('fractureUsed',{actor:u.id,target:v.id,by,armorLoss:crushed});
}
function onTurn({u,log}) {
 if(!u.fracture)return;
 delete u.fracture;log('fractureExpired',{actor:u.id});
}
function scoring({u,v,preview}) {
 if(!v.armor||!preview.beneficiaries.length)return 0;
 return 1+preview.beneficiaries.length+Math.min(maxCrush,v.armor);
}
function onRemove({u,reason,log}){
 if(!u.fracture)return;
 delete u.fracture;log('fractureExpired',{actor:u.id,reason});
}
function explain(e){
 if(e.type==='fractureMarked')return e.actor+' naznacza pancerz: '+e.target+'.';
 if(e.type==='fractureUsed')return e.actor+' wykorzystuje pęknięcie: '+e.target+' · pancerz −'+e.armorLoss+'.';
 if(e.type==='fractureNoArmor')return e.target+' nie ma już pancerza do naznaczenia.';
 if(e.type==='fractureExpired')return 'Pęknięcie wygasa: '+e.actor+'.';
 return null;
}
function attackPriority({u,v}){return Number(Boolean(v.armor&&v.fracture&&v.fracture.by!==u.id));}
module.exports={attackPriority,describe,onSpell,onHit,onTurn,onRemove,scoring,explain};
