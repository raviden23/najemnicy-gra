'use strict';
const assert=require('node:assert/strict');
const test=require('node:test');
const {metric,accepted,measure}=require('../tools/zgodnosc-fazy-przeprawy.cjs');

const names=['karta','najechanie','Tab'];
const row=(text,shown=true)=>({text,shown});
const zero={missing:0,extra:0,hidden:0};
test('Fazowy miernik liczy powtórzenia i nie myli ukrycia z brakiem',()=>{
  assert.deepEqual(metric([row('fakt'),row('fakt')],['fakt']),{...zero,extra:1});
  assert.deepEqual(metric([row('fakt',false)],['fakt']),{...zero,hidden:1});
  assert.deepEqual(metric([],['fakt']),{...zero,missing:1});
  assert.equal(accepted({all:Object.fromEntries(names.map(n=>[n,zero]))}),true);
});

test('Native G4: usunięcie ostrzeżenia lub przeniesienie do fazy karty obala bramkę',async()=>{
  const result=await measure([[0,'K1','K-T',5,'D4']]);
  assert(accepted(result),JSON.stringify(result.evidence));
  const card=result.evidence.find(x=>x.phase==='karta');
  const hover=result.evidence.find(x=>x.phase==='najechanie');
  const warning=hover.dom.find(x=>!card.dom.some(y=>y.text===x.text)&&x.text.includes('zagrożenia'));
  assert(warning,'Brak rzeczywistego ostrzeżenia do wykalibrowania.');
  const removed=hover.dom.filter(x=>x!==warning);
  const missing=metric(removed,hover.terminal);
  assert.deepEqual(missing,{...zero,missing:1});
  assert(!accepted({all:{...result.all,najechanie:missing}}));
  const premature=metric([...card.dom,warning],card.terminal);
  assert.deepEqual(premature,{...zero,extra:1});
  assert(!accepted({all:{...result.all,karta:premature,najechanie:missing}}));
  const hide=metric(hover.dom.map(x=>x===warning?{...x,shown:false}:x),hover.terminal);
  assert.deepEqual(hide,{...zero,hidden:1});
  assert(!accepted({all:{...result.all,najechanie:hide}}));
});
