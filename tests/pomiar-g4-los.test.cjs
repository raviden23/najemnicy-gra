'use strict';

const assert=require('node:assert/strict');
const fs=require('node:fs');
const {spawnSync}=require('node:child_process');
const {createRequire}=require('node:module');
const {tmpdir}=require('node:os');
const {join,resolve}=require('node:path');
const test=require('node:test');
const {loadG4}=require('../tools/przeprawa-runtime.cjs');
const {measure,lines,series,chartFor}=require('../tools/pomiar-g4-los.cjs');

const starts=[{seed:3085202694,crew:'K1',order:['lena','miran','ira']}];

test('seria trzech rozdzielonych pudłami innych osób nie kończy się przez zmianę celu i odróżnia bonus 0 od braku ochrony',()=>{
  const attack=(actor,hit,eligible,bonus=0,target='foe:0')=>({side:'player',actor,hit,eligible,bonus,target});
  const xs=[attack('lena','miss',true),attack('ira','miss',false),attack('lena','miss',true,10,'foe:1'),
    attack('lena','miss',false,0,'foe:1'),attack('lena','graze',true,15),attack('ira','miss',true),attack('ira','full',true)];
  const s=series(xs);
  assert.deepEqual(s.result.player,{attacks:7,full:1,graze:1,miss:5,withBonus:2,series:1,unprotected:1,longest:3});
  assert.equal(s.excursions[0].key,'player/lena');
});

test('natychmiastowy cios z dziennika liczy się również, jeśli nie pochodzi bezpośrednio z rozkazu ataku',()=>{
  const before={feed:[],units:[{id:'foe:0',side:'enemy'}]};
  const hit={type:'attack',actor:'foe:0',target:'lena',hit:'miss',odds:{eligible:false,bonus:0},round:2};
  const after={...before,feed:[hit]};
  const A={unit:(state,id)=>state.units.find(u=>u.id===id)};
  assert.deepEqual(chartFor(before,after,{type:'move',actor:'lena',to:'D5'},A),
    [{side:'enemy',actor:'foe:0',hit:'miss',bonus:0,eligible:false,target:'lena',round:2}]);
});

test('e: silnik wymuszający same pudła zmienia klasyfikację LOS i tworzy natywne serie',t=>{
  const base=measure(loadG4(),{starts,players:['P4']});
  const dir=fs.mkdtempSync(join(tmpdir(),'najemnicy-test-los-'));
  try{
    const root=resolve(__dirname,'..'), out=join(dir,'zrodla');
    const args=[join(root,'warianty/g4/zloz-zrodla.py'),'--out',out],opts={cwd:root,encoding:'utf8',timeout:45000};
    let result=spawnSync('python3',args,opts);
    if(result.error?.code==='ENOENT'&&process.platform==='win32')result=spawnSync('py',['-3',...args],opts);
    assert.equal(result.status,0,result.stderr||String(result.error));
    const impact=join(out,'battle','impact.cjs'), before=fs.readFileSync(impact,'utf8');
    const needle="return roll<full?'full':roll<full+graze?'graze':'miss';";
    assert.equal(before.split(needle).length,2);
    fs.writeFileSync(impact,before.replace(needle,"return 'miss';"));
    const bad=measure(createRequire(join(out,'tools','not-used.cjs')),{starts,players:['P4']});
    assert(bad.rows.some((x,i)=>x.kind!==base.rows[i].kind),'Wymuszony wynik ma zmienić klasę przynajmniej jednego startu.');
    let qualified=0;
    for(const row of bad.rows)for(const game of row.played){
      const attackers=new Map();
      for(const event of game.attacks){
        assert.equal(event.hit,'miss');
        const key=event.side+'/'+event.actor;
        attackers.set(key,(attackers.get(key)??0)+1);
      }
      for(const [actor,n] of attackers)if(n>=3){
        assert(game.series.some(x=>x.key===actor&&x.length===n),'Brak serii '+actor);
        qualified++;
      }
    }
    assert(qualified>0,'Próba musi zawierać atakujących co najmniej trzy razy.');
    assert.deepEqual(bad.seriesTotals.player.full,0);
    assert.deepEqual(bad.seriesTotals.enemy.full,0);
    t.diagnostic('Próba P4: '+base.rows[0].kind+' → '+bad.rows[0].kind+'; postaci z co najmniej trzema atakami: '+qualified);
  }finally{
    fs.rmSync(dir,{recursive:true,force:true});
  }
});

test('f: ten sam start i cztery rozegrania dają identyczne LOS i SERIE w dwóch pomiarach',()=>{
  const first=measure(loadG4(),{starts});
  const second=measure(loadG4(),{starts});
  assert.deepEqual(lines(first),lines(second));
  assert.deepEqual(first.rows,second.rows);
});
