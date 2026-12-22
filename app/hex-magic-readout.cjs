'use strict';

const names={spark:'Iskra',bolt:'Skupiony pocisk',bridge:'Kładka'};
const spellName=(code,mode)=>mode==='embers'&&code==='bolt'?'Żar':names[code]??code;
const turns=n=>n===1?'1 własna kolejka':n+' własne kolejki';
const again=n=>n===1?'1 własną kolejkę':n+' własne kolejki';
function ownMagic(u){
 if(u?.side!=='player'||!u.magic)return [];
 const {mana,maxMana,cooldownLeft}=u.magic;
 return ['Mana: '+mana+'/'+maxMana+'.',cooldownLeft>0?'Czar wróci za '+again(cooldownLeft)+'.':'Odnowienie zakończone.'];
}
function preparationRange(p,{compact=false}={}){
 if(p.baseRange==null)return String(p.range);
 return compact?p.baseRange+' +'+(p.range-p.baseRange)+'↓':p.baseRange+'; '+p.range+' tylko w dół';
}
function preparingMagic(u,mode){
 const p=u?.magic?.preparing;
 if(!p)return '';
 const t=p.turnsRemaining;
 return 'Przygotowuje: '+spellName(p.spell,mode)+' · '+(t>0?turns(t):'gotowy do rozliczenia')+' · zasięg: '+preparationRange(p)+(p.waitingForOpponent?' · czeka na kolej przeciwnika':'')+'.';
}
function spellLines(p){
 const s=p?.spell;
 if(!s)return [];
 const lines=['Koszt many: '+s.manaCost+' · zasięg: '+s.range+' · odnowienie: '+turns(s.cooldownTurns)+'.'];
 if(s.preparationTurns>0)lines.push('Przygotowanie: '+turns(s.preparationTurns)+'. Pchnięcie lub przyciągnięcie, które zmieni pole maga, przerwie przygotowanie.');
 if(s.blockedBy)lines.push('Tarcza blokuje drogę pocisku'+(typeof s.blockedBy==='string'?': '+s.blockedBy:s.blockedBy.id?': '+s.blockedBy.id:'')+'.');
 const after=typeof s.aftereffect==='string'?s.aftereffect:s.aftereffect?.text;
 if(typeof after==='string'&&after.trim())lines.push('Po czarze: '+after.trim().replace(/[.]$/,'')+'.');
 if(s.beneficiaries?.length)lines.push((p.action?.spell==='bolt'&&typeof s.aftereffect==='string'&&s.aftereffect.startsWith('Naznacza pancerz')?'Przed kolejką celu mogą zdążyć: ':'Może wykorzystać: ')+s.beneficiaries.join(', ')+'.');
 return lines;
}
const magicJournal=(g,events,readEvent=(game,e)=>game.explain(e))=>events.filter(e=>['spellPrepare','spellCast','spellBlocked','spellInterrupted','fractureMarked','fractureUsed','fractureExpired','fractureNoArmor','embersMark','embersTriggered','comboDamage','bridgeOpen','bridgeCross','bridgeEnd'].includes(e.type)).map(e=>readEvent(g,e));
function groupIdentity(f,u){
 if(u?.side!=='enemy')return null;
 const i=(f.enemyGroups??[]).findIndex(group=>group.members.includes(u.id));
 if(i<0)return null;
 return {mark:'G'+(i+1),name:f.enemyGroups[i].name};
}
function magicFinishLine(f){
 const c=f?.finishCause;
 if(c?.kind==='retreat')return (c.side==='enemy'?'Wrogowie się załamali.':'Nasi się załamali.')+' Ostatnia osoba wycofała się żywa: '+c.actor+'.';
 if(c?.kind==='fall')return (c.side==='enemy'?'Ostatni wróg':'Ostatnia osoba z naszej strony')+' poległ'+(c.side==='enemy'?'':'a')+': '+c.actor+'.';
 return '';
}
function interruptionLine(d,u){
 if(!u?.magic?.preparing||!d?.effect||!['push','pull'].includes(d.action?.type))return '';
 if(d.effect.from!==d.effect.to)return 'Przerwie przygotowanie: '+u.id+' naprawdę zmieni pole.';
 if(d.effect.impact?.some(v=>v.id===u.id&&v.hpLoss>=u.hp))return 'Przygotowanie ustanie, jeśli '+u.id+' polegnie w zderzeniu. Pole się nie zmieni.';
 return 'Samo pchnięcie nie przerwie przygotowania: '+u.id+' nie zmieni pola.';
}
module.exports={interruptionLine,magicFinishLine,groupIdentity,magicJournal,ownMagic,preparingMagic,preparationRange,spellLines,spellName};
