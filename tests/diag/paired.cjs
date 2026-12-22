'use strict';
// The only counterfactual is in an expendable copy, never the unpacked game.
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),{spawnSync}=require('node:child_process');
const source=path.resolve(process.argv[2]||'.'),start=Number(process.argv[3]||1),count=Number(process.argv[4]||100);
if(!Number.isInteger(start)||start<0||start>4294967295||!Number.isInteger(count)||count<1||count>1000||start+count-1>4294967295)throw Error('Usage: node paired.cjs SOURCE [FIRST_SEED] [COUNT 1..1000]');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'najemnicy-4e-POMIAR-TYLKO-'));
try {
 for(const part of ['battle','campaign','shared','app','platform']){
  const dir=path.join(source,part),st=fs.statSync(dir,{throwIfNoEntry:false});
  if(!st||!st.isDirectory())throw Error('Brak katalogu źródłowego: '+part);
  fs.cpSync(dir,path.join(tmp,part),{recursive:true,dereference:true,errorOnExist:true,force:false});
 }
 const core=path.join(tmp,'battle','core.cjs'),text=fs.readFileSync(core,'utf8');
 const old='const hit=outcome(odds,roll.value),effect=effects[hit];';
 if(text.split(old).length!==2||text.includes('NJ_A13_FORCE_EFFECT'))throw Error('Oczekiwano dokładnie jednego punktu rozstrzygnięcia standardowych źródeł v0.3.');
 const replaced="const hit=(process.env.NJ_A13_FORCE_EFFECT||outcome(odds,roll.value)),effect=effects[hit];";
 fs.unlinkSync(core);fs.writeFileSync(core,'// WYŁĄCZNIE KOPIA POMIAROWA §4e. NIE BUDOWAĆ WYDANIA.\n'+text.replace(old,replaced));
 const env={...process.env};delete env.NJ_A13_FORCE_EFFECT;
 console.error('§4e: jawna, tymczasowa kopia silnika. Oryginalne źródła niezmienione.');
 const r=spawnSync(process.execPath,[path.join(__dirname,'los.cjs'),tmp,'marchPlan',String(start),String(count)],{stdio:'inherit',env});
 if(r.error)throw r.error;
 if(r.signal)throw Error('Przerwano pomiar: '+r.signal);
 process.exitCode=r.status??1;
} finally{
 fs.rmSync(tmp,{recursive:true,force:true});
}
