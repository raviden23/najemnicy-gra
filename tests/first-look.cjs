'use strict';
// A new player sees only the public game and the pointer, not the game state.
const fs=require('node:fs'),path=require('node:path'),readline=require('node:readline');
const {launch}=require('./rider.cjs');
const where=path.resolve(process.env.NJ_BLIND||'./sala');
const reply=s=>process.stdout.write(s+'\n');
async function run(){
 const q=await launch(where,{width:1280,height:720});let rl;
 const {p}=q;let n=0;
 try{
   const era=new Date('2026-12-15T12:00:00Z');
   await p.clock.install({time:era});
   await q.start({name:'Pod wspólną banderą',seed:246013,homeMode:'mobile',stewardship:true});
   await p.clock.pauseAt(new Date(era.getTime()+60000)); 
   await p.mouse.move(3,3);
   async function take(){
     for(let i=0;i<14 && await p.locator('[data-bt-side="enemy"]').count();i++)await p.clock.runFor(430);
     const ready=p.locator('[data-bt-side="player"],[data-cp-scene],#nj-dialog[open]');
     try{await ready.first().waitFor({state:'visible',timeout:15000});}catch{}
     await p.waitForTimeout(65);
     const filename=String(n++).padStart(3,'0')+'.png';
     await p.screenshot({path:path.join(where,filename)});
     reply(filename);
   }
   await take();
   rl=readline.createInterface({input:process.stdin,terminal:false,crlfDelay:Infinity});
   for await(const raw of rl){
     const action=raw.trim();
     if(!action)continue;
     if(action==='koniec')break;
     const [verb,a,b]=action.split(/\s+/),x=Number(a),y=Number(b);
     if(verb==='esc')await p.keyboard.press('Escape');
     else if(verb==='czas'&&Number.isInteger(x)&&x>=1&&x<=12)await p.clock.runFor(x*1000);
     else if(['klik','najedz','najedź','dół','góra'].includes(verb)&&Number.isInteger(x)&&Number.isInteger(y)&&x>=0&&x<1280&&y>=0&&y<720){
       if(verb==='klik')await p.mouse.click(x,y);
       else{await p.mouse.move(x,y);if(verb==='dół'||verb==='góra')await p.mouse.wheel(0,verb==='góra'?-240:240);else await p.clock.runFor(470);}

     }else if(verb!=='pokaz'){reply('klik X Y | najedz X Y | dół X Y | góra X Y | esc | czas N | pokaz | koniec');continue;}
     fs.appendFileSync(path.join(where,'ruchy.txt'),n+' '+action+'\n');
     await take();
   }
 }finally{rl?.close();await q.close();}
}
run().catch(e=>{console.error(e.message);process.exitCode=1;});

