'use strict';
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const {join}=require('node:path');
const test=require('node:test');
const cli=join(__dirname,'..','tools','cli.cjs');
const warning='Rudy może dojść i uderzyć Irę.';
const count=s=>s.split(/\r?\n/u).filter(line=>line===warning).length;
function invoke(input,batch=false){
  const child=spawnSync(process.execPath,[cli,'--przeprawa','--seed','36',...(batch?['--batch']:[])],{input,encoding:'utf8'});
  assert.equal(child.status,0,child.stderr);
  return child.stdout;
}
test('Automatyczny ekran przeprawy pokazuje zagrożenie raz, jawne odczyty nadal je zawierają',()=>{
  const text=invoke('wyjdz\n');
  assert.match(text,/Pierwsza przeprawa/u);
  assert.match(text,/stan • rozkazy • pomoc • wyjdz/u);
  assert.equal(count(text),1);
  assert.equal(count(invoke('stan\nwyjdz\n',true)),1);
  assert.equal(count(invoke('rozkazy\nwyjdz\n',true)),1);
  assert.match(invoke('opis D5\nwyjdz\n',true),/^D5\b/mu);
});
