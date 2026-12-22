'use strict';
// Reproducible orders. No RNG peeks, state injection or prewritten results.
// Optionally verify the archived, known build rather than the rolling sources.
// Do not execute any other HTML file, even if it has the same filename.
function archived(file){
  const raw=require('node:fs').readFileSync(file,'utf8');
  const expected='4480b663a73ec6ef3e216bdcddfb05a7629ede696ed2a17cd5d9d9c24c088984';
  if(require('node:crypto').createHash('sha256').update(raw).digest('hex')!==expected)throw Error('A2_BUILD');
  const registry=raw.split('<script>')[1].split('.boot(')[0].replace('return get("app/main.cjs")','return get');
  return require('node:vm').runInNewContext(registry);
}
const source=require.main===module&&process.argv[2]?archived(process.argv[2]):id=>require('../'+id);
const c=source('campaign/core.cjs'),a=source('battle/core.cjs'),f=source('battle/field.cjs');
const journey=(s,list)=>list.reduce((state,cmd)=>c.dispatch(state,cmd),s);
const ready=(seed=246013)=>{
  let s=c.create({name:'Próba A2',seed,settlement:'legacy'});
  s=journey(s,[{type:'hire',id:'ira'},{type:'hire',id:'olin'},{type:'accept',offerId:'first-ford'},{type:'tick',hours:6},{type:'begin'}]);
  let b=a.create(s.pending);
  while(!b.outcome){
    const acts=a.legal(b);
    const cmd=b.side==='enemy'?a.choose(b):acts.find(x=>x.actor==='ira'&&x.type==='move'&&x.to==='D3')||acts.find(x=>x.type==='guard');
    b=a.dispatch(b,cmd);
  }
  return c.dispatch(s,{type:'settle',result:a.result(b)});
};
const branch=(common,type,prep=[])=>{
  let s=c.importSave(c.exportSave(common));
  if(type==='rush')s=c.dispatch(s,{type:'closeReport'});
  else{
    s=journey(s,[{type:'travel',to:'home'},{type:'tick',hours:6}]);
    if(type==='heal')s=c.dispatch(s,{type:'sell',itemId:'buckle'});
    s=c.dispatch(s,{type,id:'ira'});
  }
  s=journey(s,prep);
  return journey(s,[{type:'accept',offerId:'first-recover'},{type:'tick',hours:10},{type:'begin'}]);
};
const swap=(id,other)=>({type:'swap',kind:'armor',id,other});
const variants={heavy:[swap('ira','lena')],middle:[swap('olin','miran')]};
function auto(b){
  while(!b.outcome&&b.side==='enemy')b=a.dispatch(b,a.choose(b));
  return b;
}
function play(b,cmds){
  for(const cmd of cmds)b=auto(a.dispatch(b,cmd));
  return b;
}
const press=(actor,target)=>({type:'attack',actor,target:'foe:'+target});
const guard=actor=>({type:'guard',actor});
const move=(actor,to)=>({type:'move',actor,to});
const enter=move('ira','C4'),pass={type:'relay',actor:'ira',target:'olin',parcel:'ledger'};
const carry={type:'return',actor:'olin',trace:'trace:1',to:'B3'},give={type:'deliver',actor:'olin'};
const retreat={type:'retreat'};
const rescue=[{type:'disengage',actor:'lena',to:'B4'},guard('miran'),{type:'rescue',actor:'lena',target:'ira'}];
const one=[enter,pass,carry,give,...rescue];
// Delay the opposing carrier by occupying the rival gate. The second bag
// physically reaches B3 while a raider remains on the field.
const second=[
  press('miran',0),move('olin','C1'),press('olin',0),
  {type:'disengage',actor:'lena',to:'C3'},guard('olin'),press('miran',0),
  press('lena',1),move('miran','A4'),guard('miran'),guard('olin'),
  move('miran','B2'),press('miran',1),press('lena',2),press('olin',3),
  press('miran',2),press('lena',2),move('olin','C2'),{type:'pickup',actor:'olin',parcel:'seal'},
  move('miran','B4'),press('miran',3),move('olin','B3'),give
];
const matched=[{type:'disengage',actor:'olin',to:'C4'},guard('ira'),guard('lena'),press('miran',0),move('ira','C3'),guard('ira'),{type:'pickup',actor:'olin',parcel:'ledger'},guard('lena'),guard('miran')];
const steal=[guard('ira'),{type:'disengage',actor:'olin',to:'C4'},{type:'disengage',actor:'miran',to:'A6'},press('lena',0),{type:'disengage',actor:'olin',to:'D4'}];
const settled=(s,b)=>c.dispatch(s,{type:'settle',result:a.result(b)});
module.exports={ready,branch,auto,play,variants,enter,pass,carry,give,retreat,rescue,one,second,settled,matched,steal};
if(require.main===module){
  const common=ready();
  for(const mode of ['rush','heal','train']){
    const s=branch(common,mode),b=play(a.create(s.pending),[enter]);
    console.log(mode,{hour:s.hour,gold:s.gold,rations:s.rations,hp:s.roster.ira.hp,seed:b.seed,orders:a.legal(b).map(c=>c.type)});
    if(mode==='train'){
      const full=process.argv[2]?second:[...second.slice(0,-4),{type:'handoff',actor:'olin',target:'miran'},move('miran','B3'),{type:'deliver',actor:'miran'}];
      for(const commands of [[retreat],full]){
        const end=play(a.create(s.pending),[...one,...commands]);
        const report=settled(s,end).completed.at(-1);
        console.log(report.progress,'R'+end.round,'+'+report.payout,report.units.map(u=>u.id+':'+u.hp+'/'+u.armorLeft));
      }
    }
  }
  const assert=require('node:assert/strict');
  for(const mode of ['heavy','middle']){
    const s=branch(common,'train',variants[mode]);
    const b=play(a.create(s.pending),matched);
    const track=f.readyPaths(b,a.unit(b,'olin')).find(t=>t.start==='B3');
    assert.equal(track.reason,mode==='heavy'?null:'heavy');
    const ret=a.legal(b).find(cmd=>cmd.type==='return'&&cmd.actor==='olin'&&cmd.to==='B3');
    if(mode==='heavy')assert.equal(play(b,[ret,give]).progress.done,1);
    else assert.equal(ret,undefined);
    console.log(mode,a.unit(b,'olin').hp,track.weight,track.capacity,track.reason);
  }
  const s=branch(common,'train'),grab=play(a.create(s.pending),steal);
  assert(grab.feed.some(e=>e.type==='return'&&e.owner==='olin'&&e.actor==='foe:2'));
  assert.equal(grab.parcels[0].carrier,'foe:2');
  const behind=branch(common,'train',[{type:'place',id:'miran',slot:4}]);
  const block=play(a.create(behind.pending),[enter,pass,move('miran','B3'),guard('miran')]);
  assert.equal(f.readyPaths(block,a.unit(block,'olin'))[0].reason,'blocked');
  console.log('Kradzież i zablokowanie początku: potwierdzone.');
}
