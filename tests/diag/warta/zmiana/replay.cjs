'use strict';
const path=require('node:path'),fs=require('node:fs'),a=require('node:assert/strict'),d=__dirname,root=path.resolve(process.argv[2]),old=process.argv.includes('--08');
const B=require(root+'/campaign/core.cjs'),F=require(root+'/app/flow.cjs'),A=require(root+'/battle/core.cjs'),R=require(root+'/platform/rally.cjs'),S=require(root+'/platform/schedule.cjs');
const read=n=>fs.readFileSync(path.join(d,n+'.json'),'utf8');
function tape(src) {let g=F.recover(read(src));return {go(o){if(g.battle?.side==='enemy')a.deepEqual(o,A.choose(g.battle));g=F.transition(g,o);},get s(){return g.campaign},get g(){return g}}}
const go=(t,type,opts)=>t.go({type,...opts});
function until(t,h){while(t.s.hour<h)go(t,t.s.paused?'waitHour':'tick',t.s.paused?{}:{hours:1});}
function mark(t,key){
 const s=t.s,j=B.preview(s,{type:'jobs'}),v={key,h:s.hour,m:s.gold,r:s.rations,fuel:s.home.fuel,site:s.place,house:s.home.travel?.to??s.home.place,ride:s.home.travel?.elapsed,bench:s.home.crew,field:B.living(s).map(x=>[x.id,x.hp]),duty:j.onRoad??null,people:j.people.map(x=>[x.id,x.job,x.target,x.elapsed,x.left]),care:s.home.jobs.care,watch:R.plan(s)?.byPerson,look:(!s.pending&&!s.report)?S.compare(s,'south',{}):null,contract:s.undertaking?.offerId,battle:t.g.battle?.round};
 console.log(JSON.stringify(v));
 if(process.env.WRITE&&!s.pending) fs.writeFileSync(path.join(d,key+'.json'),B.exportSave(s)+'\n');return v;
}
if(process.argv.includes('--history')){
 const t=tape('start');
 JSON.parse(read('do-h43')).forEach((o,i)=>{try{t.go(o);}catch(e){throw new Error('rozkaz '+(i+1),{cause:e});}});
 a.deepEqual(JSON.parse(B.exportSave(t.s)),JSON.parse(read('h43')));mark(t,'wczesna-historia');
} else if(process.argv.includes('--control')){
 const t=tape('h14');go(t,'houseRefuel');for(const stay of ['lena','ira'])go(t,'swapHome',{stay});go(t,'moveHome',{to:'mill',pause:true});go(t,'travel',{to:'mill'});until(t,21);mark(t,'brak-zmiany-h21');until(t,22);a.equal(t.s.roster.lena.hp,10);mark(t,'brak-zmiany-h22');
} else {
 for(const mode of old?['AA-08']:['default','hour','take','accept','begin']){
  const t=tape('h43');mark(t,mode+'-43');if(mode==='hour'){until(t,44);mark(t,'partia-44');}
  go(t,'houseCollect');go(t,'moveHome',{to:'south',pause:true});go(t,'travel',{to:'south'});
  until(t,mode==='hour'?55:54);mark(t,mode+'-przed-przyjazdem');
  until(t,mode==='hour'?56:55);const on=mark(t,mode+'-spotkanie');
  if(old){a.equal(t.s.roster.miran.hp,1);a.equal(t.s.roster.lena.hp,8);continue;}
  if(mode!=='hour'){a.equal(on.care.lena,6);a.equal(on.watch.olin,63);a.equal(on.watch.lena,65);}
  if(mode==='take'){go(t,'fieldJoin',{id:'olin'});mark(t,'take-Olin');until(t,57);a.equal(t.s.roster.lena.hp,10);mark(t,'take-Lena');}
  if(mode==='accept'||mode==='begin'){
   go(t,'accept',{offerId:'southern-ford'});mark(t,mode+'-umowa');
   if(mode==='begin'){go(t,'begin');a.equal(t.g.battle.round,1);mark(t,'begin-R1');}
  }
  if(mode==='default'){go(t,'rallyWait',{from:55,at:65});until(t,65);a.equal(t.s.roster.lena.hp,10);a.equal(t.s.roster.olin.hp,10);mark(t,'default-zakonczone');}
 }
}
