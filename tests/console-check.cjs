'use strict';
// Explicit file roundtrip test, run separately if the test directory is read-only.
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),assert=require('node:assert/strict');
const {create}=require('../tools/cli.cjs'),F=require('../app/flow.cjs'),B=require('../campaign/core.cjs'),A=require('../battle/core.cjs');
const out=fs.mkdtempSync(path.join(os.tmpdir(),'najemnicy-tekst-'));
const file=x=>path.join(out,x+'.json');
const init={name:'Próba wody',seed:246013,homeMode:'mobile',stewardship:true,settlement:'crew'};
let g=F.open(B.create(init)),s=create(init);
function run(...orders){
 for(const [key,cmd] of orders){
   s.step(key);
   if(cmd)g=F.transition(g,cmd);
   while(g.battle?.side==='enemy')g=F.transition(g,A.choose(g.battle));
 }
}
function verify(tag){
 const dest=file(tag);s.step('zapisz '+dest);
 const raw=fs.readFileSync(dest,'utf8');assert.equal(raw,B.exportSave(g.campaign));
 assert.deepEqual(F.recover(raw).campaign,B.importSave(raw));
 assert.throws(()=>s.step('zapisz '+dest));assert.equal(fs.readFileSync(dest,'utf8'),raw);
 s=create({load:dest});assert(s.show().includes(init.name));
}
run(['hire ira',{type:'hire',id:'ira'}],['hire olin',{type:'hire',id:'olin'}],['map'],['deck'],['jobs stay:olin',{type:'swapHome',stay:'olin',join:null}],['jobs level:fuel:2',{type:'priority',job:'fuel',level:2}],['jobs join:olin',{type:'fieldJoin',id:'olin'}],['map']);
verify('dom');
run(['accept first-ford',{type:'accept',offerId:'first-ford'}],...Array(6).fill(['tick 1',{type:'tick',hours:1}]));
verify('pod-brodem');
run(['begin',{type:'begin'}],['D3',{type:'move',actor:'ira',to:'D3'}],['guard',{type:'guard',actor:'ira'}]);
assert.throws(()=>s.save(file('niedozwolony')));assert(!fs.existsSync(file('niedozwolony')));
while(g.battle?.round===1){
 const u=A.actors(g.battle)[0];run(['guard '+u.id,{type:'guard',actor:u.id}]);
}
run(['retreat'],['nie'],['retreat'],['tak',{type:'retreat'}]);
verify('raport');
assert(s.step('ksiega').includes('Rodziny przy brodzie'));
run(['close-report',{type:'closeReport'}]);verify('dalej');
console.log('Cztery zgodne zapisy i wznowienia po oddelegowaniu, zmianie priorytetu, marszu i walce:',out);

