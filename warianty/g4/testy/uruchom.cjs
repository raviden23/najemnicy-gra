'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {spawnSync}=require('node:child_process');
const variant=path.resolve(__dirname,'..');
const repo=path.resolve(variant,'../..');
const mode=process.argv[2];
if(!['test','build'].includes(mode)||process.argv.length!==3){
  console.error('Użycie: node warianty/g4/testy/uruchom.cjs test|build.');
  process.exitCode=2;
} else {
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'najemnicy-g4-'));
  const assembled=path.join(temp,'zrodla');
  function run(exe,args,env) {
    const child=spawnSync(exe,args,{cwd:repo,stdio:'inherit',env});
    if(child.error)throw child.error;
    if(child.status!==0)throw new Error(exe+' zakończył pracę: '+(child.status??child.signal)+'.');
  }
  try {
    run(process.env.PYTHON||'python3',[path.join(variant,'zloz-zrodla.py'),'--out',assembled]);
    const html=mode==='build'?path.join(repo,'dist','Najemnicy-Pierwsza-przeprawa.html'):path.join(temp,'Najemnicy-Pierwsza-przeprawa.html');
    run(process.execPath,[path.join(assembled,'tools','build-solo.cjs'),html]);
    if(mode==='test'){
      const cases=fs.readdirSync(__dirname).filter(n=>n.endsWith('.test.cjs')).sort();
      if(!cases.length)throw new Error('Nie ma testów zasad G4.');
      run(process.execPath,['--test',...cases.map(n=>path.join(__dirname,n))],{
        ...process.env,G4_SOURCE:assembled
      });
    }
  } catch(e) {console.error(e.message);process.exitCode=1;}
  finally {fs.rmSync(temp,{force:true,recursive:true});}
}
