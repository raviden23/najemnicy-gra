'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {resolve}=require('node:path');
const {createHash}=require('node:crypto');
const {isDeepStrictEqual:eq}=require('node:util');
const names=['K-T','P4','N-S','P','REAKCJA','W','R+'];
const cosmetic=new Set(['app/solo.cjs','app/style.css','app/pl.json','app/ford-decision.cjs']);
const hash=x=>createHash('sha256').update(x).digest('hex');
const file=(root,p)=>fs.readFileSync(resolve(root,p));
function manifest(root){return JSON.parse(file(root,'warianty/g4/ZRODLA.json')).files;}
function mechanicalManifest(left,right,copyKeys=[]){
  const normalize=root=>manifest(root).filter(r=>!cosmetic.has(r.file)).sort((a,b)=>a.file.localeCompare(b.file));
  const l=normalize(left), r=normalize(right);
  assert.deepEqual(l,r,'Zmienił się przypięty manifest mechaniki');
  function path(root,row){return row.from==='variant'?'warianty/g4/nadpisania/'+row.file:row.file;}
  for(const row of l)for(const root of [left,right])
    assert.equal(hash(file(root,path(root,row))),row.sha256,'Błędne źródło '+row.file);
  const copy=root=>{
    const row=manifest(root).find(r=>r.file==='app/pl.json'), out=JSON.parse(file(root,path(root,row)));
    for(const key of copyKeys){
      const names=key.split('.'), end=names.pop();
      let obj=out;for(const k of names){if(!obj||!Object.hasOwn(obj,k)){obj=null;break;}obj=obj[k];}
      if(obj&&Object.hasOwn(obj,end)){
        assert.equal(typeof obj[end],'string','Copy wyjątek musi wskazać pojedynczy tekst: '+key);
        delete obj[end];
      }
    }
    return out;
  };
  assert.deepEqual(copy(left),copy(right),'Zmiana istniejących danych poza pozwolonym copy.');
  return hash(JSON.stringify(l));
}
function compareRows(a,b){
  for(const q of [a,b]){
    assert.equal(q.set,'testowe');
    assert.deepEqual(q.plans.map(p=>p.name),names);
    assert.equal(q.rows.length,64);
    assert.equal(new Set(q.rows.map(x=>x.id)).size,64);
    assert.equal(new Set(q.rows.map(x=>x.initialDiceSeed)).size,64);
  }
  for(const [i,r] of a.rows.entries()){
    const s=b.rows[i];assert.equal(r.id,s.id);
    assert.equal(r.initialDiceSeed,s.initialDiceSeed);
    for(const n of names)assert.deepEqual(r.plans[n],s.plans[n],r.id+'/'+n);
  }
  assert.deepEqual(a.plans,b.plans);assert.deepEqual(a.pairs,b.pairs);
}
function target(root){
  const tool=p=>require(resolve(root,'tools',p+'.cjs'));
  const l=tool('przeprawa-runtime').loadG4(),a=tool('pomiar-g4-pary-adapter');
  return {l,a,e:a.engine(l),p:tool('pomiar-g4-pary'),fork:tool('gracz-szukajacy').forkBattle};
}
function replay(a,b,data){
  assert.deepEqual(a.l('../app/solo.cjs').firstBattle(),b.l('../app/solo.cjs').firstBattle(),'Zmiana właściwego wejścia gry');
  const starts=a.p.inputs('testowe');assert.deepEqual(starts,b.p.inputs('testowe'));
  const expected=[];
  const {draws}=require('./pomiar-g4-los.cjs');
  for(const s of starts)for(const [i,seed]of draws(a.e,s.seed,s.crew,4).entries())
    expected.push({id:s.seed+'/'+s.crew+'/'+(i+1),s,seed});
  assert.equal(data.rows.length,expected.length);
  const digest=createHash('sha256');let commands=0;
  for(const [i,row]of data.rows.entries()){
    const {id,s,seed}=expected[i];assert.equal(row.id,id);assert.equal(row.initialDiceSeed,seed);
    const ga=a.a.setup(a.l,a.e,s.seed,s.order),gb=b.a.setup(b.l,b.e,s.seed,s.order);
    assert.deepEqual(ga.battle,gb.battle,id);
    for(const n of names){
      let p=a.fork(ga.battle,seed),q=b.fork(gb.battle,seed);
      digest.update(JSON.stringify([id,n]));
      for(const [step,cmd] of row.plans[n].commands.entries()){
        const label=[id,n,step].join('/');
        const legalA=a.e.A.legal(p),legalB=b.e.A.legal(q);
        assert.deepEqual(legalA,legalB,'Legalność '+label);
        assert(legalA.some(x=>eq(x,cmd)),'Nielegalny zapis '+label);
        if(p.side==='enemy'){
          assert.deepEqual(cmd,a.e.A.choose(p),'Zapis AI '+label);
          assert.deepEqual(cmd,b.e.A.choose(q),'Kandydat AI '+label);
        }
        const pa=a.e.A.dispatch(p,cmd),qa=b.e.A.dispatch(q,cmd);
        assert.deepEqual(pa,qa,'Stan/zdarzenia '+label);
        // Hash each step rather than trusting the final bounded feed.
        digest.update(JSON.stringify([cmd,pa.history.length,pa.feed,pa.progress,pa.units,pa.outcome]));
        p=pa;q=qa;commands++;
      }
      assert(p.outcome,'Taśma bez rozliczenia '+id+'/'+n);
      assert.deepEqual(a.e.A.result(p),b.e.A.result(q),'Rozliczenie '+id+'/'+n);
    }
  }
  return {taśmy:448,commands,sha:digest.digest('hex')};
}
function main(argv){
  assert(argv.length===5,'Użycie: node tools/porownaj-g4-ui.cjs BASE CAND BASE.json CAND.json allowed-copy-keys.json');
  const [lp,rp,lf,rf,kf]=argv, x=resolve(lp),y=resolve(rp);
  assert.notEqual(x,y,'Potrzebne dwie odrębne kopie.');
  const read=f=>JSON.parse(fs.readFileSync(f,'utf8'));
  const keys=read(kf);assert(Array.isArray(keys)&&keys.every(k=>typeof k==='string'&&/^[a-zA-Z][a-zA-Z0-9_.]*$/.test(k)));
  const mechanics=mechanicalManifest(x,y,keys);
  const l=read(lf),r=read(rf);compareRows(l,r);
  const logs=replay(target(x),target(y),l);
  console.log('UI-ONLY: '+JSON.stringify({mechanics,...logs}));
}
if(require.main===module){try{main(process.argv.slice(2));}catch(e){console.error(e.message);process.exitCode=1;}}
module.exports={compareRows,mechanicalManifest,replay};
