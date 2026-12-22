'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {isDeepStrictEqual}=require('node:util');
const K=require('./kadry-przeprawy.cjs');
const {loadG4,startFord}=require('./przeprawa-runtime.cjs');
const {createSession}=require('./cli.cjs');
const {run}=require('./pomiar-g4.cjs');
const seeds=require('./pomiar-g4-ziarna.json');

// Exactly the seven reported phases from published B4N UI scenarios.
// 'holdout' below is the archived B4N JSON key, never the G4-R holdout.
const cases=Object.freeze([
  [0,'K1','K-T',5,'D4'],[1,'K3','N-S',20,'D3'],[2,'K1','P',5,'D4'],
  [0,'K1','K-T',5,'D4','holdout'],[1,'K3','P',5,'D4','holdout'],
  [1,'K3','P',20,'D4','holdout'],[2,'K3','N-S',20,'D3','holdout']
]);
const phases=['karta','najechanie','Tab'];
const norm=s=>s.trim().replace(/\s+/gu,' ').normalize('NFC');
const zero=()=>({missing:0,extra:0,hidden:0});
function metric(dom,cli){
  const tally=values=>values.reduce((m,s)=>m.set(norm(s),(m.get(norm(s))??0)+1),new Map());
  const counts=tally(dom.map(x=>x.text)), want=tally(cli), out=zero();
  for(const [s,n] of want)out.missing+=Math.max(n-(counts.get(s)??0),0);
  for(const [s,n] of counts)out.extra+=Math.max(n-(want.get(s)??0),0);
  out.hidden=dom.filter(x=>!x.shown).length;
  return out;
}
const add=(a,b)=>{for(const k of Object.keys(a))a[k]+=b[k];};
const worst=(a,b)=>Object.fromEntries(Object.keys(a).map(k=>[k,Math.max(a[k],b[k])]));
const facts=s=>s.split('\n').map(norm).filter(x=>/^(?:Ta czynność kończy kolej tej osoby\.|Po tym ruchu ta osoba nie może już uderzyć w tej kolejce\.|Nie można jeszcze ocenić zagrożenia po tej czynności\.|\p{Lu}[\p{L} '-]* może (?:dojść i uderzyć|z tego miejsca uderzyć) )/u.test(x));
function observed(){
  const root=document.querySelector('[data-g4-choice-risk]');
  if(!root)throw Error('Brak obszaru warunkowego komunikatu.');
  const clip=(element,r)=>{
    if(r.left<0||r.top<0||r.right>innerWidth||r.bottom>innerHeight)return false;
    for(let n=element;n;n=n.parentElement){
      const style=getComputedStyle(n),p=n.getBoundingClientRect();
      if(n.hidden||style.display==='none'||style.visibility!=='visible'||Number(style.opacity)===0)return false;
      const clips=v=>/^(?:hidden|clip|auto|scroll|overlay)$/.test(v);
      if(clips(style.overflowX)&&(r.left<p.left||r.right>p.right))return false;
      if(clips(style.overflowY)&&(r.top<p.top||r.bottom>p.bottom))return false;
    }
    return true;
  };
  return [...root.childNodes].flatMap(n=>{
    const text=n.textContent.trim().replace(/\s+/gu,' ');
    if(!text)return [];
    const el=n.nodeType===Node.ELEMENT_NODE?n:root, range=document.createRange();
    range.selectNodeContents(n);
    const boxes=[...range.getClientRects()].filter(r=>r.width&&r.height);
    return [{text,shown:boxes.length>0&&boxes.every(r=>clip(el,r))}];
  });
}
function buildHarness(load,dir){
  const p=path.join(dir,'fazy.html');
  load('../tools/build-solo.cjs').build(p);
  const html=fs.readFileSync(p,'utf8'), marker='  title();\n}\nmodule.exports';
  assert.equal(html.split(marker).length,2,'Nie rozpoznano wejścia samodzielnego G4.');
  fs.writeFileSync(p,html.replace(marker,"  title();\n  window.testFazy=s=>{flow=s;ui={};fast=false;gate='battle';render();};\n  window.testFazyState=()=>JSON.stringify(flow);\n}\nmodule.exports"));
  return p;
}
function makeCase(load,[index,crew,plan,step,at,collection='testowe']){
  assert(['testowe','holdout'].includes(collection),'Tylko opublikowany zbiór B4N.');
  const seed=seeds[collection][index], members=seeds.sklady[crew];
  const F=load('../app/flow.cjs');
  let g=startFord(load,{seed,name:'Pierwsza przeprawa',recruit:members[2],hourly:true});
  for(const cmd of run(seed,members,plan).orders){
    if(g.battle?.step===step)break;
    g=F.transition(g,cmd,true);
  }
  assert.equal(g.battle?.step,step);
  assert.equal(g.battle.side,'player');
  return {id:[seed,crew,plan,'R'+g.battle.round,'k'+step,at].join('/'),g,at};
}
const tab=async a=>{
  for(const type of ['keyDown','keyUp'])await a.send('Input.dispatchKeyEvent',{type,key:'Tab',code:'Tab',windowsVirtualKeyCode:9});
};
async function measure(startCases=cases){
  const load=loadG4(), A=load('../battle/core.cjs'), D=load('../app/solo.cjs').fordDecision;
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'zgodnosc-fazy-'));
  const all=Object.fromEntries(phases.map(n=>[n,zero()])), evidence=[];
  try{
    const html=buildHarness(load,dir);
    for(const input of startCases){
      const {id,g,at}=makeCase(load,input), b=g.battle, target=b.units.find(u=>u.at===at&&u.side==='enemy'&&u.hp>0);
      assert(target,id+': brak legalnego celu na wskazanym polu');
      const available=A.legal(b), active=b.active??A.actors(b)[0]?.id;
      const attack=available.find(x=>x.type==='attack'&&x.actor===active&&x.target===target.id);
      assert(attack,id+': karta nie zawiera legalnego ciosu tej osoby');
      const guardLoad=p=>p==='../app/flow.cjs'?{...load(p),transition(){throw Error('Podgląd wydał rozkaz.');}}:load(p);
      const before=JSON.stringify(g), cli=createSession(g,guardLoad,true);
      cli.step(at);
      const current=facts(cli.show()), action=facts(cli.step('opis atak')), dymki=facts(cli.step('dymki'));
      const wanted=c=>{
        const {cost,risk}=D.lines(D.describe(b,available,{actor:active,command:c}),b);
        return [cost,risk].filter(Boolean).map(norm);
      };
      const wantCurrent=wanted(null),wantAction=wanted(attack);
      assert(wantCurrent.length>0&&wantAction.length===2,id+': brak świadka dwóch odrębnych faz');
      assert(!isDeepStrictEqual(wantCurrent,wantAction),id+': nierozróżnialna kontrola faz');
      assert.equal(JSON.stringify(g),before,id+': CLI zmienił stan');
      const cliSide=(lines,expected)=>metric(lines.map(text=>({text,shown:true})),expected);
      const dymkiMissing=action.filter(line=>!dymki.includes(line)).length;
      await K.inChrome(html,1280,800,async a=>{
        const snapshot=async()=>a.eval(()=>window.testFazyState());
        const reOpen=async()=>{
          await a.eval(state=>{window.testFazy(state);return true;},[g]);
          assert.equal(await snapshot(),before,id+': inny stan początkowy');
          await a.click(await K.point(a,{selector:'[data-hex="'+at+'"]'},id));
          await a.hover({x:1,y:1});
          assert.equal(await snapshot(),before,id+': klik w kartę zmienił stan');
        };
        const strike={selector:'button[data-bt="attack"]:not(:disabled)'};
        const focusSelector='button[data-bt="attack"]:not(:disabled)';
        await reOpen();
        const click=await a.eval(observed);
        await a.hover(await K.point(a,strike,id+' hover Atakuj'));
        const hover=await a.eval(observed);
        assert.equal(await snapshot(),before,id+': hover zmienił stan');
        await reOpen();
        let focused=false;
        for(let i=0;i<120&&!focused;i++){await tab(a);focused=await a.eval(s=>document.activeElement?.matches(s),[focusSelector]);}
        assert(focused,id+': Tab nie doszedł do legalnego Atakuj');
        const keyboard=await a.eval(observed);
        assert.equal(await snapshot(),before,id+': Tab zmienił stan');
        for(const [phase,dom,terminal,expect] of [['karta',click,current,wantCurrent],['najechanie',hover,action,wantAction],['Tab',keyboard,action,wantAction]]){
          const counts=worst(metric(dom,terminal),cliSide(terminal,expect));
          if(phase!=='karta')counts.missing=Math.max(counts.missing,dymkiMissing);
          add(all[phase],counts);
          evidence.push({id,phase,counts,dom,terminal,expected:expect});
        }
      });
    }
  }finally{fs.rmSync(dir,{recursive:true,force:true});}
  return {all,evidence};
}
function lines(result){
  return phases.map(name=>{const r=result.all[name];return 'ZGODNOŚĆ FAZ '+name+': '+[r.missing,r.extra,r.hidden].join('/')+' (luki/nadmiar/ukryte; '+result.evidence.filter(x=>x.phase===name).length+' stanów)';});
}
function accepted(result){
  return phases.every(n=>Object.values(result.all[n]).every(x=>x===0));
}
if(require.main===module){
  measure().then(result=>{
    for(const line of lines(result))console.log(line);
    if(!accepted(result)){console.error(JSON.stringify(result.evidence.filter(x=>Object.values(x.counts).some(Boolean)),null,2));process.exitCode=1;}
  }).catch(e=>{console.error(e.stack);process.exitCode=1;});
}
module.exports={metric,accepted,measure,lines};
