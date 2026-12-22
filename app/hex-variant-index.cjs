'use strict';
const fracture=require('./hex-variant-fracture.cjs');
const bridge=require('./hex-variant-bridge.cjs');
const embers=require('./hex-scene-embers.cjs');
const {createEmbersPlugin}=require('./hex-magic-embers.cjs');
const byMode=Object.freeze({fracture:fracture.scenario,embers,bridge:bridge.scenario});
const variantScenario=mode=>Object.hasOwn(byMode,mode)?byMode[mode]:null;
const comboFactory=scenario=>scenario?.magicCombo==='fracture'?fracture.createCombo(scenario):scenario?.magicCombo==='bridge'?bridge.createCombo(scenario):scenario?.magicCombo==='embers'?createEmbersPlugin():null;
const coord=at=>{const [q,r]=String(at).split(',').map(Number);return Number.isFinite(q)&&Number.isFinite(r)?String.fromCharCode(65+q)+(r+1):String(at);};
function cellMarker(c,tick){
 if(c?.bridge?.expiresAt>tick)return {mark:'K',label:'Kładka',text:'Kładka do czasu '+c.bridge.expiresAt};
 if(c?.embers)return {mark:'Ż',label:'Żar',text:'Żar'};
 return null;
}
const unitMarker=u=>u?.fracture?{mark:'P',label:'Pęknięcie pancerza',text:'Pęknięcie pancerza'}:null;
function comboReadout(f,d){
 const out=[],p=d?.effect?.combo;
 if(p?.type==='embersTriggered')out.push('Po rzeczywistym lądowaniu na '+coord(p.at)+' uruchomi Żar.');
 const hit=fracture.describeAttack(f,d);
 if(hit)out.push(hit.text);
 return out;
}
function comboEvent(g,e){
 const text=bridge.describeBridgeEvent(e,coord);
 if(text)return text;
 if(e.type==='embersMark')return e.actor+' zostawia Żar na '+coord(e.at)+'.';
 if(e.type==='embersTriggered')return e.actor+' uruchamia Żar na '+coord(e.at)+'.';
 return g.explain(e);
}
module.exports={variantScenario,comboFactory,cellMarker,unitMarker,comboReadout,comboEvent};
