'use strict';

const fs=require('node:fs');
const assert=require('node:assert/strict');
const {spawn,spawnSync}=require('node:child_process');
const {createHash}=require('node:crypto');
const {tmpdir}=require('node:os');
const {join,resolve,dirname}=require('node:path');
const {pathToFileURL}=require('node:url');
const {once}=require('node:events');

const sizes=[[1600,900],[1280,720],[1152,648]];
const sha=x=>createHash('sha256').update(x).digest('hex');
const defaultHTML=resolve(__dirname,'../dist/Najemnicy-Pierwsza-przeprawa.html');
const defaultDir=resolve(__dirname,'../wyniki-kontroli/kadry');
const currentScenario=join(__dirname,'kadry-przeprawy.scenariusz.json');
const playableScenario=join(__dirname,'kadry-przeprawy-g4d.scenariusz.json');
const selectors={
  scene:'[data-solo-scene]',
  board:'.bt-view[data-step]',
  hex:'[data-hex]',
  actor:'[data-pick]',
  event:'[data-g4-event]'
};
const candidates=()=>process.env.CHROMIUM?[process.env.CHROMIUM]:['google-chrome','chromium','chromium-browser'];
const delay=ms=>new Promise(ok=>setTimeout(ok,ms));

async function inChrome(filename, width, height, work) {
  const tmp=fs.mkdtempSync(join(tmpdir(),'najemnicy-kadry-'));
  try{
    const errors=[];
    for(const [i,binary] of candidates().entries()){
      let connected=false;
      try{
        return await session(binary,join(tmp,'profil-'+i),filename,width,height,async api=>{
          connected=true;
          return work(api);
        });
      }catch(e){
        if(connected)throw e;
        errors.push(binary+': '+e.message);
      }
    }
    throw Error('Brak działającego Chrome albo Chromium (CHROMIUM): '+errors.join('; '));
  }finally{fs.rmSync(tmp,{recursive:true,force:true});}
}

async function session(binary, profile, file, width, height, work) {
  const child=spawn(binary,['--headless','--no-sandbox','--no-zygote','--disable-dev-shm-usage','--disable-gpu',
    '--disable-background-networking','--no-first-run','--no-startup-window',
    '--force-color-profile=srgb','--run-all-compositor-stages-before-draw',
    '--disable-threaded-animation','--disable-threaded-scrolling',
    '--disable-partial-raster','--num-raster-threads=1','--disable-skia-runtime-opts',
    '--remote-debugging-pipe','--user-data-dir='+profile],{stdio:['ignore','ignore','pipe','pipe','pipe']});
  let serial=0,buf=Buffer.alloc(0),failure,errText='';
  const pending=new Map();
  function rejectAll(e){
    failure=e;
    for(const p of pending.values())p.reject(e);
    pending.clear();
  }
  child.stderr.on('data',x=>{errText=(errText+x).slice(-1800);});
  child.on('error',rejectAll);
  child.on('exit',(code,signal)=>rejectAll(Error('Chrome zamknął się ('+(code??signal)+'): '+errText)));
  child.stdio[3].on('error',rejectAll);
  child.stdio[4].on('error',rejectAll);
  child.stdio[4].on('data',data=>{
    buf=Buffer.concat([buf,data]);
    let end;
    while((end=buf.indexOf(0))>=0){
      const raw=buf.subarray(0,end);
      buf=buf.subarray(end+1);
      if(!raw.length)continue;
      const message=JSON.parse(raw.toString());
      const request=pending.get(message.id);
      if(request){
        pending.delete(message.id);
        if(message.error)request.reject(Error(message.error.message));
        else request.resolve(message.result);
      }
    }
  });
  function call(method,params={},id){
    return new Promise((ok,no)=>{
      if(failure){no(failure);return;}
      const n=++serial;
      const t=setTimeout(()=>{pending.delete(n);no(Error('Chrome: upłynął czas na '+method));},15000);
      pending.set(n,{resolve:x=>{clearTimeout(t);ok(x);},reject:e=>{clearTimeout(t);no(e);}});
      child.stdio[3].write(JSON.stringify({id:n,method,params,...(id?{sessionId:id}:{})})+'\0');
    });
  }
  try{
    const {targetId}=await call('Target.createTarget',{url:'about:blank'});
    const {sessionId}=await call('Target.attachToTarget',{targetId,flatten:true});
    const send=(method,params)=>call(method,params,sessionId);
    const evalOnPage=async (fn,values=[])=>{
      const expression='('+fn.toString()+')(...'+JSON.stringify(values)+')';
      const r=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});
      if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);
      return r.result.value;
    };
    await send('Page.enable');
    await send('Network.enable');
    await send('Network.setBlockedURLs',{urls:['http://*','https://*']});
    await send('Animation.enable');
    await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
    await send('Page.navigate',{url:pathToFileURL(file).href});
    let seen=false;
    for(let i=0;i<100;i++){
      try{seen=await evalOnPage(()=>document.readyState==='complete'&&!!document.querySelector('[data-solo-scene="title"]'));}
      catch(e){if(!/context|navigation/i.test(e.message))throw e;}
      if(seen)break;
      await delay(35);
    }
    assert(seen,'Brak ekranu startowego zbudowanego HTML.');
    await evalOnPage(async()=>{await document.fonts.ready;return true;});
    // Chromium must acknowledge real compositor-driven input. Use the
    // native game clock and sample strictly within its 390 ms enemy turns.
    await send('Page.bringToFront');
    const budget=delay;
    const input=async event=>{
      try{await send('Input.dispatchMouseEvent',event);}
      catch(error){throw Error(event.type+' ('+event.x+', '+event.y+'): '+error.message);}
    };
    const hover=({x,y})=>input({type:'mouseMoved',x,y});
    const click=async ({x,y})=>{
      await hover({x,y});
      await input({type:'mousePressed',x,y,button:'left',buttons:1,clickCount:1});
      await input({type:'mouseReleased',x,y,button:'left',buttons:0,clickCount:1});
    };
    const png=async ()=>Buffer.from((await send('Page.captureScreenshot',{format:'png',captureBeyondViewport:false,fromSurface:true})).data,'base64');
    return await work({eval:evalOnPage,budget,click,hover,png,send});
  }finally{
    const close=once(child,'close').catch(()=>{});
    if(child.exitCode===null)child.kill('SIGTERM');
    await Promise.race([close,delay(700)]);
  }
}

// Browser-side, read-only geometry. Node coordinates and text ranges are
// recomputed for each exact screenshot. Visible scrolling is an alternative
// to truncation, not itself a defect.
function clippedText() {
  const root=document.querySelector('[data-solo-scene="battle"]');
  if(!root)return [];
  const norm=s=>String(s).replace(/\s+/gu,' ').trim();
  const bad=new Map(),walk=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
  const ignored='script,style,title,desc,defs,[hidden]';
  function causes(el){
    const rows=[];
    for(let a=el;a&&root.contains(a);a=a.parentElement){
      const css=getComputedStyle(a);
      if(css.display==='none'||css.opacity==='0')return null;
      if(a===el&&['hidden','collapse'].includes(css.visibility))return null;
      if(a instanceof SVGElement)continue;
      if(css.overflowX==='visible'&&css.overflowY==='visible')continue;
      const horizontal=css.overflowX!=='visible', vertical=css.overflowY!=='visible';
      const px=x=>parseFloat(x)||0;
      const verticalBar=a.offsetWidth-a.clientWidth-px(css.borderLeftWidth)-px(css.borderRightWidth);
      const horizontalBar=a.offsetHeight-a.clientHeight-px(css.borderTopWidth)-px(css.borderBottomWidth);
      const scrollX=['scroll','auto'].includes(css.overflowX)&&horizontalBar>1;
      const scrollY=['scroll','auto'].includes(css.overflowY)&&verticalBar>1;
      if((horizontal&&!scrollX)||(vertical&&!scrollY)){
        const r=a.getBoundingClientRect();
        rows.push({a,x:horizontal&&!scrollX,y:vertical&&!scrollY,
          left:r.left+a.clientLeft,top:r.top+a.clientTop,
          right:r.left+a.clientLeft+a.clientWidth,bottom:r.top+a.clientTop+a.clientHeight});
      }
    }
    return rows;
  }
  function bounds(rect, clip){
    return (!clip.x||rect.right>clip.left+0.4&&rect.left<clip.right-0.4)&&
      (!clip.y||rect.bottom>clip.top+0.4&&rect.top<clip.bottom-0.4);
  }
  function beyond(rect, clip){
    return clip.x&&(rect.left<clip.left-1||rect.right>clip.right+1)||
      clip.y&&(rect.top<clip.top-1||rect.bottom>clip.bottom+1);
  }
  while(walk.nextNode()){
    const n=walk.currentNode, parent=n.parentElement, raw=n.textContent;
    if(!parent||!raw.trim()||parent.closest(ignored))continue;
    const clipping=causes(parent);
    if(!clipping?.length)continue;
    const range=document.createRange();
    range.selectNodeContents(n);
    const rects=[...range.getClientRects()].filter(r=>r.width>0&&r.height>0);
    if(!rects.length)continue;
    const offending=clipping.find(c=>rects.some(r=>beyond(r,c)));
    if(!offending||!rects.some(r=>r.bottom>0&&r.right>0&&r.top<innerHeight&&r.left<innerWidth&&clipping.every(c=>bounds(r,c))))continue;
    const element=parent.localName+(parent.classList.length?'.'+parent.classList[0]:'')+
      (parent.closest('[data-hex]')?' '+parent.closest('[data-hex]').getAttribute('data-hex'):'');
    const limiter=offending.a.localName+(offending.a.classList.length?'.'+offending.a.classList[0]:'');
    if(!bad.has(parent))bad.set(parent,{element,limiter,text:norm(raw).split(' ').slice(0,12).join(' ')});
  }
  return [...bad.values()];
}



function publicFrame(){
  const b=document.querySelector('.bt-view[data-step]'),v=document.querySelector('.nj-view[data-solo-scene]');
  const phase=v?.dataset.soloScene??(document.querySelector('[data-solo-scene="title"]')?'title':'unknown');
  const chosen=document.querySelector('[data-pick][aria-pressed="true"] b');
  const target=document.querySelector('.bt-target-head b');
  return {phase,step:b?Number(b.dataset.step):null,round:b?Number(b.dataset.btRound):null,
    side:b?.dataset.btSide, selected:chosen?.textContent.trim()??null,
    target:target?.textContent.trim()??null, tip:document.querySelector('.bt-tip span')?.textContent.trim()??null,
    guard:[...document.querySelectorAll('[data-g4-guard-copy],[data-g4-guard-reply],.bt-g4-guard-scope')]
      .map(x=>x.innerText.trim()).join(' '),
    quiet:document.querySelector('[data-g4-quiet]')?.innerText.trim()??null,
    ending:document.querySelector('[data-g4-end-cause]')?.innerText.trim()??null,
    last:[...document.querySelectorAll('[data-g4-event]')].slice(0,10)
      .map(e=>({kind:e.dataset.g4Event,text:e.innerText.trim()})),
    failure:document.getElementById('nj-toast')?.hidden?null:document.getElementById('nj-toast')?.innerText.trim()??null,
    animating:document.getAnimations().some(a=>a.playState==='running'&&a.effect.getTiming().iterations!==Infinity)};
}

function publicPoint(wanted){
  const norm=s=>String(s??'').replace(/\s+/g,' ').trim();
  const all=Array.from(document.querySelectorAll(wanted.selector)).filter(el=>{
    if(el.disabled||el.getAttribute('aria-disabled')==='true'||!el.getClientRects().length)return false;
    if(wanted.hex&&el.getAttribute('data-hex')!==wanted.hex)return false;
    if(wanted.name){
      const name=norm(el.querySelector('.bt-name,b')?.textContent);
      if(name!==wanted.name)return false;
    }
    if(wanted.label){
      const labels=[el.innerText,el.getAttribute('aria-label'),el.getAttribute('title')].map(norm);
      if(!labels.some(s=>wanted.prefix?s.startsWith(wanted.label):s===wanted.label))return false;
    }
    return true;
  });
  if(all.length!==1)return {matches:all.length};
  const el=all[0],r=el.getBoundingClientRect();
  const points=[[.5,.5],[.52,.43],[.42,.45],[.56,.55]];
  for(const [a,b] of points){
    const x=r.left+a*r.width,y=r.top+b*r.height;
    if(x<1||x>=innerWidth-1||y<1||y>=innerHeight-1)continue;
    const hit=document.elementFromPoint(x,y);
    if(hit===el||el.contains(hit))return {x,y,matches:1};
  }
  return {matches:1,occluded:true};
}

async function point(api,wanted,context){
  const hit=await api.eval(publicPoint,[wanted]);
  if(!hit||hit.matches!==1||hit.occluded){
    throw Error(context+': brak jednoznacznego widocznego elementu '+[wanted.name,wanted.hex,wanted.label,wanted.selector].filter(Boolean).join(' · ')+(hit?.occluded?' (zasłonięty)':' ('+(hit?.matches??0)+')'));
  }
  return hit;
}

async function actionPoint(api,selector,context){
  const wanted={selector},hit=await api.eval(publicPoint,[wanted]);
  if(hit?.matches===1&&hit.occluded){
    // Use normal layout scrolling only for a legal command in the scrollable panel.
    // The following native hit test is still required; never dispatch a synthetic click.
    await api.eval((sel)=>document.querySelector(sel)?.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'}),[selector]);
  }
  return point(api,wanted,context);
}

async function stable(api,at){
  const initial=await api.eval(publicFrame);
  let previous=null;
  for(let i=0;i<12;i++){
    await api.budget(16);
    const x=await api.eval(publicFrame);
    if(x.phase!==initial.phase||x.step!==initial.step)throw Error(at+': animacja zmieniła oczekiwany krok przed kadrem.');
    if(!x.animating&&JSON.stringify(x)===JSON.stringify(previous))return x;
    previous=x;
  }
  throw Error(at+': kadr nie przestał się zmieniać.');
}
async function nativeWait(api,step,phase){
  for(let i=0;i<120;i++){
    const now=await api.eval(publicFrame);
    if(now.phase===phase&&(phase==='report'||now.step===step))return now;
    if(now.step!==null&&now.step>step)throw Error('Krok '+step+': Chrome pokazał już krok '+now.step+'.');
    if(now.failure)throw Error('Krok '+step+': '+now.failure);
    await api.budget(10);
  }
  throw Error('Krok '+step+': gra nie pokazała oczekiwanej fazy '+phase+'.');
}
const label=(selector,label,prefix=false)=>({selector,label,prefix});
const hex=(at,name)=>({selector:selectors.hex,hex:at,name});

async function begin(api,scenario){
  await api.click(await point(api,label('[data-nj]',scenario.start),'Początek bitwy'));
  const ready=await nativeWait(api,0,'battle');
  if(ready.side!=='player'||ready.round!==1)throw Error('Nie jest to pierwsza tura gracza.');
}

async function perform(api, move, end) {
  const context='Krok '+move.step+' ('+move.comment+')', before=await api.eval(publicFrame);
  const happened=move.side==='enemy'&&(end?before.phase==='report':before.step===move.step);
  if(!happened&&(before.step!==move.step-1||before.side!==move.side||before.round!==move.round)){
    throw Error(context+': oczekiwano poprzedniego kroku '+(move.step-1)+', odczytano '+JSON.stringify({step:before.step,side:before.side,round:before.round}));
  }
  if(move.side==='player'){
    if(before.selected!==move.actor){
      await api.click(await point(api,{selector:selectors.actor,name:move.actor},context));
      const activated=await api.eval(publicFrame);
      assert.equal(activated.selected,move.actor,context+': portret nie wybiera najemnika.');
    }
    if(move.type==='move')await api.click(await point(api,hex(move.to),context));
    else if(move.type==='guard')await api.click(await point(api,label('[data-bt="guard"]','Osłoń się'),context));
    else if(move.type==='lead'){
      assert(Number.isInteger(move.group)&&/^[A-I][1-7]$/.test(move.to),context+': brak tożsamości rodziny i pola.');
      await api.click(await actionPoint(api,'[data-bt="lead"][data-group="'+move.group+'"][data-to="'+move.to+'"]',context));
    }else if(move.type==='rescue'){
      assert(/^[a-z-]+$/.test(move.targetId),context+': brak tożsamości ratowanego najemnika.');
      await api.click(await actionPoint(api,'[data-bt="rescue"][data-id="'+move.targetId+'"]',context));
    }else if(move.type==='attack'){
      await api.click(await point(api,hex(move.at,move.target),context));
      const picked=await api.eval(publicFrame);
      assert(picked.target?.includes(move.target),context+': nie otworzyła się karta celu.');
      await api.click(await point(api,label('[data-bt="attack"]','Atakuj',true),context));
    }else throw Error(context+': brak jawnego działania dla typu '+move.type+'.');
  }
  const next=happened?before:await nativeWait(api,move.step,end?'report':'battle');
  if(!end&&move.side==='enemy'&&['move','attack'].includes(move.type)){
    assert(next.last.some(e=>e.kind===move.type&&e.text.includes(move.actor)),
      context+': brak zdarzenia wykonania w rzeczywistym panelu.');
  }
  return next;
}

function readScenario({playable=false}={}) {
  const x=JSON.parse(fs.readFileSync(playable?playableScenario:currentScenario,'utf8'));
  assert.equal(x.seed,36);
  assert.deepEqual(x.scenarios.map(s=>s.outcome),['win','loss']);
  return x;
}

async function proveSight(file,width,height,mode,preserve,config,case0) {
  return inChrome(file,width,height,async api=>{
    const output=[];
    async function grab(name,description, detail=''){
      const tag=case0.id+'/'+name;
      if(!name.startsWith('najechanie-')&&name!=='karta-wroga')await api.hover({x:1,y:1});
      // Buttons in app/style.css transition color/background for 120 ms.
      if(name.startsWith('najechanie-')||name==='karta-wroga')await api.budget(180);
      const state=await stable(api,tag);
      let png=await api.png();
      if(name==='bez-wrogow'&&state.side==='player'){
        // In the quiet player turn the last collapse can still paint
        // its final animation after the view text has settled.
        let steady=false;
        for(let i=0;i<5;i++){
          await api.budget(24);
          const now=await api.eval(publicFrame);
          if(now.step!==state.step)throw Error(tag+': ekran zmienił krok podczas pomiaru.');
          const next=await api.png();
          if(next.equals(png)){steady=true;break;}
          png=next;
        }
        if(!steady)throw Error(tag+': piksele kadru nie zatrzymały się.');
      }
      const captured=await api.eval(publicFrame);
      if(captured.phase!==state.phase||captured.step!==state.step){
        throw Error(tag+': natywna tura zmieniła się przed zweryfikowaniem kadru.');
      }
      const clip=state.phase==='battle'?await api.eval(clippedText):[];
      output.push({name,width,height,description,detail,clip,hash:sha(png),...(preserve?{png}:{})});
    }
    if(mode==='pełny'&&case0.id==='przeprawa')await grab('start','Ekran startowy exact HTML, przed rozpoczęciem gry.');
    await begin(api,config);
    if(case0.id==='przeprawa'){
      await grab('plansza','Pierwsza publiczna tura gracza, bez najechania.');
      const specs=[['wrog',hex(config.hover.enemy.hex,config.hover.enemy.name)],
        ['najemnik',hex(config.hover.merc.hex,config.hover.merc.name)],
        ['rodzina',hex(config.hover.family.hex)],
        ['oslona',label('[data-bt="guard"]','Osłoń się')]];
      if(mode==='pełny')for(const [name,spec] of specs){
        await api.hover({x:1,y:1});
        const initial=await api.eval(publicFrame);
        await api.hover(await point(api,spec,'Najechanie '+name));
        const after=await stable(api,'Najechanie '+name);
        const text=name==='oslona'?after.guard:after.tip;
        await grab('najechanie-'+name,'Po najechaniu, bez wydania rozkazu.'+
          (initial.tip===after.tip&&name==='oslona'?' Objaśnienie osłony jest stale widoczne przy przycisku.':''),text??'');
      }
      const context='Karta wroga na początku';
      const foe=await point(api,specs[0][1],context);
      await api.click(foe);
      await api.hover(await point(api,specs[0][1],context));
      const card=await stable(api,context);
      if(!card.target?.includes(config.hover.enemy.name))throw Error(context+': karta nie wskazuje '+config.hover.enemy.name);
      await grab('karta-wroga','Karta wybranego przez gracza wroga i podpowiedź pola.',card.target+' · '+card.tip);
      if(mode!=='pełny')return output;
      const close=await point(api,{selector:'[data-bt="close"]'},'Powrót z karty wroga');
      await api.click(close);
      await api.hover({x:1,y:1});
    }
    for(const [i,move] of case0.actions.entries()){
      const last=i===case0.actions.length-1;
      const state=await perform(api,move,last);
      if(move.frame)await grab(move.frame,'Krok '+move.step+', R'+state.round+'. '+move.comment,
        move.frame==='bez-wrogow'?state.quiet??'':state.last.find(e=>e.kind===move.type&&e.text.includes(move.actor))?.text??'');
      if(last){
        assert.equal(state.ending,case0.ending,'Raport '+case0.id+': inny wynik niż natywny scenariusz.');
        await grab(case0.id==='porazka'?'koniec-porazka':'koniec','Rzeczywisty raport wybranej bitwy.',state.ending);
      }
    }
    return output;
  });
}

async function runFrames(file,keep, config=readScenario()) {
  const rows=[];
  rows.push(...await proveSight(file,...sizes[0],'pełny',keep,config,config.scenarios[0]));
  rows.push(...await proveSight(file,...sizes[0],'pełny',keep,config,config.scenarios[1]));
  for(const [width,height] of sizes.slice(1)){
    rows.push(...await proveSight(file,width,height,'plansza',keep,config,config.scenarios[0]));
  }
  return rows.map((r,i)=>({...r,filename:String(i+1).padStart(2,'0')+'-'+r.name+'-'+r.width+'x'+r.height+'.png'}));
}

function buildExact() {
  const root=resolve(__dirname,'..'), build=spawnSync(process.execPath,['warianty/g4/testy/uruchom.cjs','build'],{cwd:root,encoding:'utf8',timeout:30000});
  if(build.error)throw build.error;
  if(build.status!==0)throw Error('Nie udało się wykonać budowy G4: '+(build.stderr||build.stdout).trim());
  const digest=build.stdout.match(/sha256:\s*'([a-f0-9]{64})'/)?.[1];
  if(!digest||sha(fs.readFileSync(defaultHTML))!==digest)throw Error('HTML kadrów nie zgadza się z SHA-256 z budowy.');
  return digest;
}

function insensitiveName(text){
  return String(text??'').replace(/\|/g,'&#124;').replace(/\r?\n/g,' ');
}
function sheet(rows,digest) {
  const lines=['# Kadry zbudowanego G4','',
    'Ziarno 36, SHA-256 HTML: '+digest+'.',
    'Opis wymienia realny tekst gry, nie test rozpoznawania mowy ani OCR. Nie wymuszano nowych dymków w grze.','',
    '| Kadr | Moment | Widoczny tekst | SHA-256 PNG |','|---|---|---|---|'];
  for(const r of rows)lines.push('| '+[r.filename,r.description,r.detail||'–',r.hash].map(insensitiveName).join(' | ')+' |');
  const clipped=rows.flatMap(r=>r.clip.map(c=>({...c,frame:r.filename})));
  lines.push('','## Przycięcie widocznego tekstu','',
    '| Kadr | Element | Rodzic ograniczający obszar | Początek tekstu |','|---|---|---|---|');
  for(const c of clipped)lines.push('| '+[c.frame,c.element,c.limiter,c.text].map(insensitiveName).join(' | ')+' |');
  return lines.join('\n')+'\n';
}

async function main(){
  const digest=buildExact(), config=readScenario({playable:true});
  const first=await runFrames(defaultHTML,true,config), second=await runFrames(defaultHTML,!!process.env.KADRY_DIAG,config);
  assert.equal(sha(fs.readFileSync(defaultHTML)),digest,'HTML zmienił się podczas nawigacji.');
  const same=first.every((r,i)=>r.filename===second[i]?.filename&&r.hash===second[i]?.hash)&&first.length===second.length;
  console.log('KADRY: '+first.length+' kadrów, hashe dwóch przebiegów zgodne '+(same?'tak':'nie')+', SHA-256 HTML '+digest);
  if(!same){
    if(process.env.KADRY_DIAG){
      const diag=resolve(process.env.KADRY_DIAG);fs.mkdirSync(diag,{recursive:true});
      for(const [i,r] of first.entries())if(r.hash!==second[i]?.hash){
        fs.writeFileSync(join(diag,'1-'+r.filename),r.png);
        if(second[i]?.png)fs.writeFileSync(join(diag,'2-'+r.filename),second[i].png);
      }
    }
    throw Error('Niedeterministyczny zestaw PNG: '+first.filter((r,i)=>r.hash!==second[i]?.hash).map(r=>r.filename).join(', '));
  }
  const board=first.find(r=>r.name==='plansza'&&r.width===1600);
  const hovered=first.filter(r=>r.name.startsWith('najechanie-'));
  assert.equal(hovered.length,4,'Brakuje jednego z czterech kadrów najechania.');
  assert(hovered.every(r=>r.detail.trim()&&r.hash!==board.hash),'Najechanie bez tekstu lub nie zmienia obrazu.');
  fs.mkdirSync(defaultDir,{recursive:true});
  for(const r of first)fs.writeFileSync(join(defaultDir,r.filename),r.png);
  fs.writeFileSync(join(defaultDir,'SPIS.md'),sheet(first,digest));
  const tally=sizes.map(([w,h])=>w+'×'+h+' '+first.filter(r=>r.width===w&&r.height===h).reduce((n,r)=>n+r.clip.length,0));
  console.log('UCIĘTE: '+tally.join(', '));
}

if(require.main===module)main().catch(err=>{console.error('Błąd kadrów: '+err.message);process.exitCode=1;});
module.exports={inChrome,clippedText,readScenario,begin,runFrames,buildExact,sheet,publicFrame,point,stable,nativeWait,perform};
