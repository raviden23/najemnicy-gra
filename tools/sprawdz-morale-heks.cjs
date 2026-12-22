'use strict';
const A=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawn}=require('node:child_process'),{pathToFileURL}=require('node:url');
const delay=ms=>new Promise(r=>setTimeout(r,ms));
async function verify(){
 const url=pathToFileURL(path.resolve(process.argv[2]??'dist/Najemnicy.html')).href;
 const profile=fs.mkdtempSync(path.join(os.tmpdir(),'nj-morale-'));
 const browser=spawn(process.env.CHROME??'chromium',['--headless','--no-sandbox','--disable-background-networking','--remote-debugging-port=0','--user-data-dir='+profile,'about:blank'],{stdio:'ignore'});
 let w;
 try{
  const portFile=path.join(profile,'DevToolsActivePort');
  for(let j=0;j<100&&!fs.existsSync(portFile);j++)await delay(50);
  const port=fs.readFileSync(portFile,'utf8').split('\n')[0];
  const [p]=await (await fetch('http://localhost:'+port+'/json')).json();
  w=new WebSocket(p.webSocketDebuggerUrl);await new Promise((r,j)=>{w.onopen=r;w.onerror=j});
  let i=0;
  const c=(method,params={})=>new Promise((res,rej)=>{let id=++i;const h=e=>{let m=JSON.parse(e.data);if(m.id!==id)return;w.removeEventListener('message',h);m.error?rej(m.error):res(m.result)};w.addEventListener('message',h);w.send(JSON.stringify({id,method,params}))});
  const e=async expression=>{const a=await c('Runtime.evaluate',{expression,returnByValue:true});if(a.exceptionDetails)throw Error(a.exceptionDetails.exception.description);return a.result.value};
  const snap=async name=>{if(process.env.KADRY)fs.writeFileSync(path.join(process.env.KADRY,name+'.png'),Buffer.from((await c('Page.captureScreenshot',{format:'png'})).data,'base64'))};
  const click=label=>e('(()=>{const b=[...document.querySelectorAll("button")].find(x=>x.innerText.startsWith('+JSON.stringify(label)+'));if(!b)throw Error('+JSON.stringify(label)+');b.click()})()');
  await c('Runtime.enable');await c('Network.enable');await c('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:0,uploadThroughput:0});
  for(const [width,height] of [[1280,850],[390,693]]){
   await c('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
   await c('Page.navigate',{url});await delay(280);
   A.equal(await e("document.querySelector('h1').innerText"),'Dwie chorągwie');
   A.equal(await e('navigator.onLine'),false);
   const inspect=async low=>{
    const r=await e(`(()=>{const root=document.documentElement;const found=[...document.querySelectorAll('[data-hex] span')].filter(l=>l.textContent.startsWith('Morale: ')&&(!${low}||Number(l.textContent.match(/Morale: (\\d+)/)?.[1])<100));
     const bad=[];for(const l of found){l.scrollIntoView({block:'center',inline:'center'});
      const t=document.createRange();t.selectNodeContents(l);const b=t.getBoundingClientRect();
      const hit=(x,y)=>{const el=document.elementFromPoint(x,y);return el?.closest('[data-hex]')===l.parentElement};
      const errors=[b.height>16||b.width<=0,...[b.left+2,b.right-2].flatMap(x=>[b.top+2,b.bottom-2].map(y=>!hit(x,y)))];
      if(errors.some(Boolean))bad.push([l.textContent,l.parentElement?.dataset.hex,b.toJSON(),errors]);}
     return {count:found.length,bad,overflow:root.scrollWidth>root.clientWidth};
    })()`);
    A.ok(r.count);A.deepEqual(r.bad,[]);A.equal(r.overflow,false);return r.count;
   };
   const start=await inspect(false);A.equal(start,14);
   await e("document.querySelector('[data-hex=\"1,3\"]').scrollIntoView({block:'center',inline:'center'})");await snap(width+'-start');
   let j=0;
   while(j++<25&&!await e("[...document.querySelectorAll('[data-morale-label]')].some(l=>Number(l.textContent.split(' ')[1])<100)")){
    await click('Podgląd: Zakończ kolej');await click('Zatwierdź: Zakończ kolej');
   }
   const low=await inspect(true);await snap(width+'-niskie-morale');console.log(JSON.stringify({width,height,initialLabels:start,lowLabels:low}));
  }
 }finally{w?.close();browser.kill();browser.once('close',()=>fs.rmSync(profile,{recursive:true,force:true}));}
}
verify().catch(e=>{console.error(e);process.exitCode=1;});
