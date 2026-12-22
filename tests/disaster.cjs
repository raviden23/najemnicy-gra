'use strict';
const root=require('node:path').resolve(process.env.NJ_ROOT||require('node:path').resolve(__dirname,'..'));
const A=require(root+'/battle/core.cjs'),B=require(root+'/campaign/core.cjs'),F=require(root+'/app/flow.cjs');
const assert=require('node:assert/strict');
// Authentic historical route: pre-convoy rules are still reachable by importing older saves.
 const start={settlement:'legacy',name:'Po nas prom',seed:246013};
function support(gamestate,send){
 const field=require(root+'/battle/field.cjs');
 const A=require(root+'/battle/core.cjs'); let attempts=0;
 while(gamestate()){
    const a=gamestate(),u=A.actors(a)[0];
    const actions=A.legal(a).filter(o=>o.actor===u.id);
    const value=cmd=>{const unit=A.unit(a,cmd.target);return unit.hp+unit.equipment.durability;};
    const strikes=actions.filter(o=>o.type==='attack').sort((x,y)=>value(x)-value(y));
    const enemy=field.opposed(a,u),score=c=>field.dist(c.to,'D3');
    const moves=actions.filter(o=>o.type==='move'&&enemy.some(v=>field.reach(u,o.to,v.at))).sort((x,y)=>score(x)-score(y));
    const first=actions.find(o=>o.type==='move'&&o.to===({0:'D3',1:'C4',2:'C5'})[u.startSlot]);
    const pick=a.round===1&&first?first:strikes[0]||moves[0]||actions.find(x=>x.type==='guard');
    assert(++attempts<180);send(pick);
 }
}
function disaster(crew=false){
 const options=crew?{...start,settlement:'crew'}:start;
 let g=F.open(B.create(options));
 const stages=[], log=[];
 function go(cmd){
    const prev=g.battle;
    const mark={...cmd};
    if(prev){
      mark.from=prev.units.find(x=>x.id===cmd?.actor)?.at;
      mark.aim=prev.units.find(x=>x.id===cmd?.target)?.at;
      mark.round=prev.round;
    }
    log.push(mark);
    try{g=F.transition(g,cmd);}
    catch(e){console.error({mark,cmd,prior:log.at(-2)});throw e;}
    let i=0;
    while(g.battle&&g.battle.side==='enemy'){
      assert(i++<100);g=F.transition(g,A.choose(g.battle));
    }
 }
 const c=()=>g.campaign;
 const h=id=>go({type:'hire',id});
 const accept=offerId=>{
   go({type:'accept',offerId});
   if(c().travel)go({type:'tick',hours:c().travel.duration});
   go({type:'begin'});
 };
 function snapshot(label){
   const raw=B.exportSave(c());
   const next=F.recover(raw);
   assert.deepEqual(g,next);
   const last=c().completed.at(-1);
   stages.push({label,gold:c().gold,hour:c().hour,rations:c().rations,
    outcome:last.outcome,progress:{...last.progress},people:B.preview(c()).people.map(x=>x.id),orders:log.splice(0),save:raw});
   g=next;
 }
 const pick=(type,actor,to,target)=>{
   const order=A.legal(g.battle).find(a=>a.type===type&&(!actor||actor===a.actor)&&(!to||to===a.to)&&(!target||target===a.target));
   assert(order,[type,actor,to,target].join(' '));go(order);
 };
 function finish(){let n=0;while(g.battle){assert(n++<60);pick('guard');}}
 h('ira');
 for(let id of ['ira','miran','lena'])go({type:'trade',id,kind:'armor',gearId:'coat'});
 accept('southern-ford');
 for(const [cmd,u,to] of [
   ['move','ira','E3'],['attack','ira',0],['move','lena','D5'],['attack','lena',1],['move','miran','C4'],['guard','miran'],
   ['move','lena','D4'],['attack','lena',0],['move','miran','E3'],['attack','miran',0],
   ['disengage','miran','F3'],['disengage','lena','E3'],['disengage','lena','D4'],['disengage','miran','E3'],['disengage','miran','F3']]){
    if(cmd==='attack')pick(cmd,u,null,'foe:'+to);else pick(cmd,u,to);
 }
 snapshot('rozbicie');assert.equal(stages.at(-1).people.length,0);
 go({type:'closeReport'});accept('relief-1');finish();
 snapshot('porazka-pomocy');assert.equal(stages.at(-1).outcome,'loss');
 go({type:'closeReport'});accept('relief-2');pick('move',null,'C4');finish();
 snapshot('ratunek');assert.equal(stages.at(-1).outcome,'win');
 go({type:'closeReport'});for(let i=0;i<3;i++)h(B.preview(c()).recruits[0].id);
 accept('first-ford');if(crew)support(()=>g.battle,go);else { let n=0;
 while(g.battle&&g.battle.round===1){
   assert(n++<30);
   if(!g.battle.step)pick('move',null,'D3');
   else pick('guard');
 }
 pick('retreat');}snapshot('na-swoim');
 const end=stages.at(-1);
 if(!crew)assert.equal(end.progress.done,1);assert.equal(end.people.length,3);
 assert(end.people.every(id=>!['ira','lena','miran'].includes(id)&&!id.startsWith('loan-')));
 return {start:options,stages};
}
module.exports={start,disaster,support};
if(require.main===module){
 const {stages}=disaster();
 for(const {save,orders,...s} of stages)console.log(s,orders.map(c=>[c.type,c.actor,c.aim||c.to||c.id||c.offerId].join(':')).join(' '));
}


