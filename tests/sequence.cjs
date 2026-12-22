'use strict';
// Próbki gry, nie wyboru najlepszego ziarna. Polecenie: node tests/sequence.cjs [katalog-gry] [liczba w paśmie]
// Używa niezmienionych rozkazów pozycje.cjs. Nie podmienia funkcji, stanu gry ani losu.
const assert=require('node:assert/strict'),path=require('node:path');
const dir=path.resolve(process.argv[2]||path.join(__dirname,'..'));
const A=require(dir+'/battle/core.cjs'),B=require(dir+'/campaign/core.cjs'),F=require(dir+'/app/flow.cjs');
const play=require('./pozycje.cjs')(dir),calibration=246013;
const reps=Number(process.argv[3]||100);
const plans=['oslona','wsparcie_stoj','wsparcie_ruch','wszyscy_stoj','wszyscy_ruch','pierwszy_stoj','pierwszy_ruch'];
const four=['wsparcie_stoj','wsparcie_ruch','pierwszy_stoj','pierwszy_ruch'];
const mobile=['wszyscy_ruch','wsparcie_ruch','pierwszy_ruch'];
const labels=['first-ford','southern-ford'];
// Identyczna sekwencja = identyczna runda, aktor, rozkaz, cel i heks. Wczesny koniec
// nie oznacza automatycznie porażki misji. Kliknięcie w miejsce, na którym nie stoi
// już oczekiwany cel, przerywa odtworzenie, zamiast przestawić cel na nowego wroga.
function encode(orders) {
 return JSON.stringify(orders.filter(o=>o.round).map(({round,cmd,targetHex})=>[round,cmd.actor,cmd.type,cmd.to,cmd.target,targetHex]));
}
function replay(seed,orders) {
 let g=F.open(B.create({name:'Próba wsparcia',seed}));
 function step(cmd) {
  g=F.transition(g,cmd);
  let n=0;while(g.battle?.side==='enemy'){assert(++n<=32);g=F.transition(g,A.choose(g.battle));}
 }
 let stepCount=0;
 for(const {cmd,round,targetHex} of orders) {
  const b=g.battle;
  if(round){
   const stopped=why=>({why,stepCount});
   if(!b)return stopped(g.campaign.completed.at(-1).progress.done===3?'earlyWin':'earlyStop');
   if(b.round!==round)return stopped('otherRound');
   if(targetHex&&A.unit(b,cmd.target)?.at!==targetHex)return stopped('targetMoved');
   if(!A.legal(b).some(x=>Object.keys(cmd).every(k=>x[k]===cmd[k])))return stopped('unavailable');
   stepCount++;
  }
  step(cmd);
 }
 return {why:g.battle?'longer':g.campaign.completed.at(-1).progress.done===3?'win':'partialOrLoss',stepCount};
}
// Podobne aktywacje: kolejne wejścia tej samej osoby bez ruchu, ta sama ostatnia czynność.
// Oddzielnie liczymy ten sam cel i pole lub ponowną osłonę.
function count(orders) {
 const prev=new Map(),moving=new Set();
 const stats={actions:0,afterFirst:0,repeated:0,sameFoe:0};
 for(const {round,cmd,targetHex} of orders){
  if(!round)continue;
  if(cmd.type==='move'){moving.add(cmd.actor);continue;}
  const id=cmd.actor,pr=prev.get(id);
  stats.actions++; if(pr)stats.afterFirst++;
  if(pr&&!moving.has(id)&&pr.type===cmd.type){
   stats.repeated++;if(pr.target===cmd.target&&pr.targetHex===targetHex)stats.sameFoe++;
  }
  prev.set(id,{...cmd,targetHex});moving.delete(id);
 }
 return stats;
}
function table(job,start){
 const total={},records=Array.from({length:reps},()=>({}));
 for(const plan of plans){
  const sequences=new Map(),sum={};
  for(let i=0;i<reps;i++){
   const result=play(i+start,job,plan),{row,orders}=result,ok=row.pelny;
   records[i][plan]=ok;
   for(const [k,v]of Object.entries({...row,...count(orders)}))if(k!=='ziarno'&&Number.isFinite(v))sum[k]=(sum[k]||0)+v;
   if(!ok&&!row.bez_zgonu)sum.failedAndLostSomeone=(sum.failedAndLostSomeone||0)+1;
   const code=encode(orders);if(ok)sequences.set(code,(sequences.get(code)||0)+1);
  }
  total[plan]={...sum,differentWinningStrings:sequences.size,maxObservedFrequency:Math.max(0,...sequences.values())};
  if(mobile.includes(plan)){
   const opening=play(calibration,job,plan);
   assert.equal(opening.row.pelny,1,'Referencyjny przebieg nie był 3/3. Bez podmiany ziarna.');
   assert.equal(replay(calibration,opening.orders).why,'win');
   const ref={calibration,orders:opening.orders.length-4};
   for(let i=0;i<reps;i++){
    const {why}=replay(i+start,opening.orders);ref[why]=(ref[why]||0)+1;
   }
   total[plan].template=ref;
  }
 }
 const alignment=(keys)=>records.reduce((a,r)=>{a[keys.every(k=>r[k])?'wins':keys.some(k=>r[k])?'depends':'noFull']++;return a;},{wins:0,noFull:0,depends:0});
 return {job,start,end:start+reps-1,four:alignment(four),seven:alignment(plans),total};
}
if(require.main===module)for(const job of labels)for(const start of [1,501])console.log(JSON.stringify(table(job,start)));
module.exports={encode,replay,count,table};

