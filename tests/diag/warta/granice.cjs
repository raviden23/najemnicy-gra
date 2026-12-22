'use strict';
const fs=require('node:fs'),path=require('node:path'),a=require('assert/strict');
const root=path.resolve(process.argv[2]||'.'),out=path.resolve(process.argv[3]||'granice');
const F=require(root+'/app/flow.cjs'),A=require(root+'/battle/core.cjs'),B=require(root+'/campaign/core.cjs'),cv=require(root+'/campaign/view.cjs'),consoleView=require(root+'/tools/console-view.cjs');
const api={...consoleView.media,ui:{},renderDeck:require(root+'/platform/view.cjs').render,schedule:require(root+'/platform/schedule.cjs').render,jobsPanel:require(root+'/platform/jobs-panel.cjs').render,render(){},toast(){},send(){},confirm(){}};
const fixture=require('./tasmy/granice.json'),slices={};fs.mkdirSync(out,{recursive:true});
const run=(g,orders)=>{const rescues=[];for(const c of orders){const b=g.battle;if(b){a(A.legal(b).some(x=>JSON.stringify(x)===JSON.stringify(c)));if(b.side==='enemy')a.deepEqual(A.choose(b),c);if(c.type==='rescue')rescues.push([b.round,b.step,c]);}g=F.transition(g,c);}return {g,rescues};};
const view=(s,ui={})=>{const el=consoleView.surface();cv.render(el,s,{...api,ui});return {visible:el.words,tag:el.querySelectorAll('[data-road-care]').length};};
const job=g=>B.preview(g.campaign,{type:'jobs'});
function write(name,g){const file=path.join(out,name+'.json');fs.writeFileSync(file,B.exportSave(g.campaign));return file;}
for(const [n,t] of Object.entries(fixture)){
 const {g,rescues}=run(F.recover(JSON.stringify(t.pre)),t.orders.filter((c,i)=>c.type!=='closeReport'&&!t.orders.slice(0,i).some(k=>k.type==='closeReport')));
 let s=g.campaign;const row=s.completed.at(-1),v=view(s);
 const tag=[...v.visible.matchAll(/Ratunek · opieka w drodze/g)].length;
 if(n==='D5-07'){
   a(row.units.some(x=>x.id==='olin'&&x.injury&&x.marks.includes('rescued')&&!x.dead));a.equal(tag,1);
   write('ranny-raport',g);
   const cmds=[{type:'closeReport'},{type:'houseRefuel'},{type:'swapHome',stay:'ira'},{type:'swapHome',stay:'olin'},{type:'moveHome',to:'ford',pause:true}];
   const q=run(g,cmds).g,j=job(q);a.deepEqual(j.onRoad.known,['olin']);a.deepEqual(j.onRoad.available,[]);a.equal(j.onRoad.lead,null);
   write('ranny-kurs',q);slices[n]={rescues,units:row.units,tag,cmds,road:j.onRoad,care:j.tasks[0]};
 }else{
   a(row.units.some(x=>x.id==='runa'&&x.dead&&x.marks.includes('rescued')));a(s.completed.slice(0,-1).some(r=>r.units.some(u=>u.id==='runa'&&!u.dead&&u.marks.includes('rescued'))));a(!job(g).onRoad.available.includes('runa'));a.equal(tag,1);
   const one=structuredClone(g);for(const r of one.campaign.completed.slice(0,-1))for(const u of r.units.filter(x=>x.id==='runa'))u.marks=u.marks.filter(m=>m!=='rescued');
   a(!job(one).onRoad.known.includes('runa'));
   write('martwy-raport',g);slices[n]={rescues,units:row.units,tag,known:job(g).onRoad.known};
 }
}
const o={name:'Pod innym dachem',seed:36,homeMode:'fixed',stewardship:true,settlement:'crew'};
const tape=require('./tasmy/36-ira-first.json').filter(c=>c.type!=='moveHome').slice(0,-1);
const fx=run(F.open(B.create(o)),tape);a(fx.rescues.some(([, ,c])=>c.actor==='ira'));a.equal(job(fx.g).onRoad,null);a.equal(view(fx.g.campaign).tag,0);
write('stala-raport',fx.g);slices.fixed={o,tape,rescues:fx.rescues,home:fx.g.campaign.home.mode,road:job(fx.g).onRoad,tag:view(fx.g.campaign).tag};
const d=require(root+'/tests/disaster.cjs').disaster(true);const relief=F.recover(d.stages[2].save),rr=relief.campaign.completed.at(-1);
a.equal(rr.relief,true);a(rr.units.every(x=>x.loaned));a.equal(view(relief.campaign).tag,0);
// Separate synthetic contract test: put the marker on an existing loaned report row so filter is tested even when the real witness has no manual rescue.
const ghost=structuredClone(relief);
ghost.campaign.completed.at(-1).units[0].marks.push('rescued');a.equal(view(ghost.campaign).tag,0);
a(!job(ghost)?.onRoad?.known.includes(rr.units[0].id));
write('pomoc-raport',relief);slices.relief={proof:d.stages.map(x=>[x.label,x.hour,x.outcome]),row:rr,syntheticMarker:true,tag:view(ghost.campaign).tag};
fs.writeFileSync(path.join(out,'wyniki.json'),JSON.stringify(slices,null,2));
