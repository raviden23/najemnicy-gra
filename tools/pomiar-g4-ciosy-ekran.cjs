'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const {spawn} = require('node:child_process');
const {tmpdir} = require('node:os');
const {join} = require('node:path');
const {pathToFileURL} = require('node:url');

// Local Chromium via inherited CDP pipes, like the parity tool. No ports,
// dependency downloads, mouse events or navigation outside the temp page.
async function chromium(executable, filename, profile) {
  const args=['--headless','--no-sandbox','--no-zygote','--disable-dev-shm-usage','--disable-gpu',
    '--disable-background-networking','--no-first-run','--no-startup-window',
    '--remote-debugging-pipe','--user-data-dir='+profile];
  const child=spawn(executable,args,{stdio:['ignore','ignore','pipe','pipe','pipe']});
  let incoming=Buffer.alloc(0), n=0, stderr='', error=null;
  const pending=new Map();
  function fail(e){
    error=e;
    for(const p of pending.values())p.reject(e);
    pending.clear();
  }
  child.on('error',fail);
  child.on('exit',(code,signal)=>fail(Error('Chromium zakończony '+(code??signal)+': '+stderr.slice(-600))));
  child.stderr.on('data',s=>{stderr=(stderr+s).slice(-2000);});
  child.stdio[3].on('error',fail);
  child.stdio[4].on('error',fail);
  child.stdio[4].on('data',chunk=>{
    incoming=Buffer.concat([incoming,chunk]);
    let i;
    while((i=incoming.indexOf(0))>=0){
      const raw=incoming.subarray(0,i);
      incoming=incoming.subarray(i+1);
      if(!raw.length)continue;
      const msg=JSON.parse(raw.toString()), p=pending.get(msg.id);
      if(!p)continue;
      pending.delete(msg.id);
      if(msg.error)p.reject(Error(msg.error.message));
      else p.resolve(msg.result);
    }
  });
  function send(method,params={},sessionId){
    return new Promise((resolve,reject)=>{
      if(error){reject(error);return;}
      const id=++n;
      const timeout=setTimeout(()=>{
        pending.delete(id);
        reject(Error('Brak odpowiedzi Chromium na '+method));
      },30000);
      pending.set(id,{
        resolve:x=>{clearTimeout(timeout);resolve(x);},
        reject:x=>{clearTimeout(timeout);reject(x);}
      });
      child.stdio[3].write(JSON.stringify({id,method,params,...(sessionId?{sessionId}:{})})+'\0');
    });
  }
  try{
    const {targetId}=await send('Target.createTarget',{url:'about:blank'});
    const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
    await send('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false},sessionId);
    await send('Page.navigate',{url:pathToFileURL(filename).href},sessionId);
    for(let i=0;i<300;i++){
      try{
        const r=await send('Runtime.evaluate',{
          expression:'({result:window.impactProofResult,error:window.impactProofError})',returnByValue:true
        },sessionId);
        const answer=r?.result?.value;
        if(answer?.error)throw Error(answer.error);
        if(answer?.result)return answer.result;
      }catch(e){if(i>3||!/context|navigat/i.test(e.message))throw e;}
      await new Promise(ok=>setTimeout(ok,100));
    }
    throw Error('Nie zapisano odczytu ciosów w Chromium.');
  }finally{
    if(child.exitCode===null)child.kill('SIGTERM');
    await Promise.race([new Promise(ok=>child.once('close',ok)),new Promise(ok=>setTimeout(ok,500))]);
  }
}

// Serialized into a real browser. A full semantic phrase must be on pixels
// in one rendered line/label. Title and aria alone are not on-screen text.
async function pageProbe(work, sensitivity) {
  const normalize=s=>String(s).normalize('NFC').replace(/\s+/gu,' ').trim();
  const selector='li,p,output,td,[role="status"],svg text,[data-g4-event="attack"]';
  const suppressed=new Set(['TITLE','SCRIPT','STYLE','DESC']);
  function shown(node){
    for(let e=node;e;e=e.parentElement){
      const css=getComputedStyle(e);
      if(e.hidden||css.display==='none'||css.opacity==='0'||css.contentVisibility==='hidden')return false;
    }
    const css=getComputedStyle(node);
    return !['hidden','collapse'].includes(css.visibility);
  }
  function fits(rect, element){
    if(rect.width<=0||rect.height<=0)return false;
    let x0=0,y0=0,x1=innerWidth,y1=innerHeight;
    for (let e=element.parentElement;e;e=e.parentElement){
      const css=getComputedStyle(e), r=e.getBoundingClientRect();
      if(/hidden|clip|scroll|auto/.test(css.overflowX)){
        x0=Math.max(x0,r.left+e.clientLeft);
        x1=Math.min(x1,r.left+e.clientLeft+e.clientWidth);
      }
      if(/hidden|clip|scroll|auto/.test(css.overflowY)){
        y0=Math.max(y0,r.top+e.clientTop);
        y1=Math.min(y1,r.top+e.clientTop+e.clientHeight);
      }
    }
    return rect.left>=x0-1&&rect.top>=y0-1&&rect.right<=x1+1&&rect.bottom<=y1+1;
  }
  function pixels(el){
    if(!shown(el))return '';
    const parts=[], walk=document.createTreeWalker(el,NodeFilter.SHOW_TEXT);
    while(walk.nextNode()){
      const n=walk.currentNode, parent=n.parentElement;
      if(!n.textContent.trim()||!parent||suppressed.has(parent.tagName.toUpperCase())||!shown(parent))continue;
      const range=document.createRange();
      range.selectNodeContents(n);
      const rects=[...range.getClientRects()];
      if(rects.length&&rects.every(r=>fits(r,parent)))parts.push(n.textContent);
    }
    return normalize(parts.join(' '));
  }
  function fitsEvent(el,text,e){
    if(e.down&&!text.includes(e.down))return false;
    const pinned=e.pinned&&el.matches('[data-g4-pinned]')&&el.getAttribute('data-g4-pinned')===e.actor;
    const freshMarker=e.fresh&&el.closest('[data-g4-enemy-hit]');
    return ((pinned||freshMarker||e.ending)&&text.includes(e.plain))||e.texts.some(phrase=>text.includes(phrase));
  }
  function witnesses(events){
    const matches=new Map();
    for(const el of document.querySelectorAll(selector)){
      const text=pixels(el);
      if(!text)continue;
      for(const e of events){
        if(fitsEvent(el,text,e)){
          if(!matches.has(e.key))matches.set(e.key, []);
          matches.get(e.key).push(el);
        }
      }
    }
    return matches;
  }
  const frames=[];
  let picked=null;
  for(const frame of work){
    window.impactProbe.load(frame.game);
    await document.fonts.ready;
    const matched=witnesses(frame.events);
    frames.push({key:frame.key,matches:[...matched.keys()]});
    if(sensitivity){
      const first=frame.events.find(e=>e.witness==='następna runda'&&matched.has(e.key))??
        frame.events.find(e=>matched.has(e.key));
      if(first&&(!picked||first.witness==='następna runda'&&picked.event.witness!=='następna runda')){
        picked={frame,event:first};
      }
    }
  }
  let control=null;
  if(picked){
    const {frame,event}=picked;
    window.impactProbe.load(frame.game);
    await document.fonts.ready;
    if(!witnesses([event]).has(event.key))throw Error('Odtworzenie świadka czułości nie pokazało ciosu.');
    // CSS tylko w tymczasowej kopii. Ukryj każdą rzeczywiście istniejącą
    // etykietę z pełnym brzmieniem tego samego ciosu, nie tekst raportu jako całość.
    const hidden=[...document.querySelectorAll(selector)].filter(el=>fitsEvent(el,normalize(el.textContent),event));
    const style=document.createElement('style');
    style.textContent='[data-zagrozenie-test-ukryj]{display:none!important}';
    document.head.append(style);
    for(const element of hidden)element.setAttribute('data-zagrozenie-test-ukryj','');
    control={key:event.key,witness:event.witness,before:1,after:Number(witnesses([event]).has(event.key))};
    style.remove();
    for(const element of hidden)element.removeAttribute('data-zagrozenie-test-ukryj');
  }
  return {frames,control};
}

async function onScreen(load, frames, sensitivity = true) {
  const temporary=fs.mkdtempSync(join(tmpdir(),'najemnicy-g4-ciosy-'));
  try {
    const filename=join(temporary,'pomiar.html');
    load('../tools/build-solo.cjs').build(filename);
    let html=fs.readFileSync(filename,'utf8');
    const splice=(from,to)=>{
      assert.equal(html.split(from).length,2,'Nie rozpoznano otoczki G4: '+from);
      html=html.replace(from,to);
    };
    // Stop the scheduled AI in a disposable copy and load exact replay
    // snapshots; the real layout, fonts and render function are untouched.
    splice('  function scheduleAI(){','  function scheduleAI(){ if(window.impactProbe)return;');
    splice('  title();\n}\nmodule.exports',String.raw`  title();
  window.impactProbe={load(snapshot){
    close();clearTimeout(aiTimer);clearTimeout(noticeTimer);notice.hidden=true;
    flow=snapshot;ui={};fast=false;gate=flow.battle?'battle':'report';render();
    if(!notice.hidden)throw Error(notice.textContent);
  }};
}
module.exports`);
    const script='('+pageProbe.toString()+')('+JSON.stringify(frames)+','+sensitivity+')'+
      '.then(out=>{window.impactProofResult=out;}).catch(e=>{window.impactProofError=e.stack;});';
    splice('</body>','<script>'+script.replace(/<\/script/gi,'<\\/script')+'</script></body>');
    fs.writeFileSync(filename,html);
    const candidates=process.env.CHROMIUM?[process.env.CHROMIUM]:['google-chrome','chromium','chromium-browser'];
    const errors=[];
    for(const [i, executable] of candidates.entries()){
      try{return await chromium(executable,filename,join(temporary,'profile-'+i));}
      catch(e){errors.push(executable+': '+e.message);}
    }
    throw Error('Potrzebny działający Chromium dla odczytu ciosów (CHROMIUM). '+errors.join('; '));
  }finally{fs.rmSync(temporary,{recursive:true,force:true});}
}

module.exports={onScreen};
