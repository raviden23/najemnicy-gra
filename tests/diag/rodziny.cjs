'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const src=path.resolve(process.argv[2]||'.'),B=require(src+'/campaign/core.cjs'),F=require(src+'/app/flow.cjs'),A=require(src+'/battle/core.cjs'),C=require(src+'/battle/convoy.cjs');
const {play}=require(src+'/tests/diag/wybor.cjs');
const filtered=b=>b.convoy.families.map(v=>[v.no,v.at,!!v.done]);

function act(g,...steps){
 const cmd=[];
 for(const item of steps){
   if(!g.battle)break;
   const [actor,to]=item.split(' '),pick=A.legal(g.battle).find(c=>c.type==='retreat'&&actor==='back'||c.actor===actor&&(c.to===to||c.type===to||to?.startsWith('@')&&c.type==='attack'&&c.target==='foe:'+to.slice(1)));
   if(!pick)throw Error('bad order '+item);
   cmd.push(pick);g=F.transition(g,pick);
   while(g.battle?.side==='enemy'){const r=A.choose(g.battle);cmd.push(r);g=F.transition(g,r);}
 }
 return {g,cmd};
}
function running(seed,policy){
 const order=play(seed,'first-ford',policy).orders.filter(o=>o.job==='first-ford'),events=[];
 let g=F.open(B.create({name:'Próba wsparcia',seed,homeMode:'mobile',stewardship:true}));
 const stages=[],issue=c=>{if(g.battle?.side==='enemy')assert.deepEqual(c,A.choose(g.battle));g=F.transition(g,c);events.push(c);};
 for(const c of [{type:'hire',id:'ira'},{type:'accept',offerId:'first-ford'},{type:'tick',hours:6},{type:'begin'}])issue(c);
 for(const o of order){
   const {job,round,aim,...cmd}=o;
   stages.push({g,b:g.battle,cmd,events:[...events]});issue(cmd);
   while(g.battle?.side==='enemy')issue(A.choose(g.battle));
 }
 return {g,stages,events};
}

const panel=[1,2,3,4,5,8,13,21,246013,501,502,521,530,580,600];
const order=['fight','escort'];
const can=x=>x?.choices.find(c=>!c.reason);
const progress=b=>C.preview(b).map(x=>[x.no,x.at,can(x)?.at||'–']);
const witness=(x)=>{
 const b=x.b,pre=C.preview(b),target=pre.find(c=>c.no===2);
 if(!target||can(target)||!pre.some(c=>c.no!==2&&(can(c)||c.at!==target.at)))return [];
 const moves=A.legal(b).filter(c=>c.type==='move'||c.type==='return').map(c=>[c,A.dispatch(b,c)]);
 return moves.filter(([c,possible])=>possible.round===b.round&&can(C.preview(possible).find(r=>r.no===2))).map(([c,possible])=>[c,progress(possible)]);
};

const exclusive=(x)=>{const q=progress(x.b);
 const v=q.find(c=>c[0]===2);
 if(!v||q.some(c=>c[0]!==2&&c[1]===v[1])||q.filter(c=>c[0]!==2&&c[2]!=='–').length===0)return [];
 return witness(x).filter(([c,p])=>p.some(t=>t[0]!==2&&t[2]!=='–'));};
const alternatives=[
['ira E4','ira attack','lena E3','lena attack','miran guard'],
['ira E4','ira guard','lena guard','miran guard'],

['miran E3','miran guard','ira guard','lena guard'],
['ira guard','lena guard','miran guard']];
const prefix=['ira D3','ira guard','lena C4','lena guard','miran C5','miran guard','miran D5','miran guard','lena @1','ira @1','miran E5','ira guard','lena @1','miran F5','lena D5','ira C3'];
const base=(seed,policy)=>running(seed,policy).stages[0];
function branch(parent,name,steps,expect){
 const r=act(parent.g,...steps);
 const b=r.g.battle;
 assert(b);assert.equal(b.side,'player');
 const orders=parent.events.concat(r.cmd);
 const crossed=filtered(b).filter(x=>x[2]).map(q=>q[0]);
 if(expect)assert.deepEqual(crossed,expect,name);
 const t=act(r.g,'back');orders.push(...t.cmd);const c=t.g.campaign,report=c.completed.at(-1);
 assert.equal(report.progress.done,crossed.length);
 assert.equal(report.outcome,'retreat');
 if(report.fordSummary?.groups)assert.deepEqual(report.fordSummary.groups,crossed);
 const restored=B.importSave(B.exportSave(c));
 const after=B.dispatch(restored,{type:'closeReport'}),startNext=B.dispatch(after,{type:'accept',offerId:'first-recover'});
 assert(startNext.travel||startNext.undertaking);
 return {name,crossed,positions:filtered(b),hour:c.hour,gold:c.gold,rations:c.rations,paid:report.payout,people:report.units.map(u=>[u.id,u.hp,u.armorLeft]),next:'first-recover',orders};
}
function survey(){
 const cases=[];
 for(const s of panel)for(const policy of order){
   const {stages}=running(s,policy);
   const first=stages.find(o=>exclusive(o).length);
   if(first)cases.push({seed:s,policy,step:first.b.step,round:first.b.round,progress:progress(first.b),example:exclusive(first)[0]});
 }
 return {panel,order,cases};
}
function compare(){
 const orig=base(246013,'fight');
 const s=running(530,'fight').stages.find(x=>x.b.round===5);
 assert.deepEqual(progress(s.b),[[1,'D4','E3'],[2,'E3','–'],[3,'D3','E3']]);
 return [
 branch(orig,'246013 • odwrót po pierwszej',prefix,[1]),
 branch(orig,'246013 • jeszcze jedna runda',prefix.concat(['miran guard','lena guard','ira C4','ira guard']),[1,2]),
 branch(s,'530 • nacisk',alternatives[0],[2]),
 branch(s,'530 • to samo E4, osłona',alternatives[1],[2]),
 branch(s,'530 • E3 zamiast E4',alternatives[2],[]),
 branch(s,'530 • nic nie zmieniam',alternatives[3],[])
 ];
}
if(require.main===module)console.log(JSON.stringify({survey:survey(),branches:compare()}));
module.exports={compare,survey};
