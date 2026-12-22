'use strict';
const test=require('node:test'),a=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const B=require('../core.cjs'),{sample}=require('../proof/b22.cjs');
test('immediate CLI lesson receipt includes charged pay, meals and two actual patients without changing save format',()=>{
 const s=sample();s.arrears=3;const dir=fs.mkdtempSync(path.join(os.tmpdir(),'nj-b22-')),save=path.join(dir,'start.json');
 const cli=require('../../tools/cli.cjs').create;
 try{
  fs.writeFileSync(save,B.exportSave(s));const c=cli({load:save});
  const click=label=>{const row=c.commands().split('\n').find(l=>label.test(l));a.ok(row,c.commands());c.step(row.trim().split('.')[0]);};
  click(/\. map\b/);click(/\. services\b/);click(/\. train lena\b/);
  const end=B.dispatch(s,{type:'train',id:'lena'}),note=c.show();
  a.match(note,/Lena · Wolna ręka — podnieś i podaj · 12 h/);
  a.ok(note.includes('Monety: '+s.gold+' → '+end.gold));
  a.ok(note.includes('Racje: '+s.rations+' → '+end.rations));
  a.match(note,/Opieka zakończona: Ira.*Nadal pod opieką: Miran · 4 h/);
  a.equal(end.arrears,3);a(end.gold<s.gold-8);a(end.rations<s.rations);
  const updated=path.join(dir,'updated.json');c.save(updated);
  a.deepEqual(B.importSave(fs.readFileSync(updated,'utf8')),end);
  a.doesNotMatch(cli({load:updated}).show(),/Opieka zakończona/);
  for(const name of ['B11-archived-v6.json','B17-archived-v7.json'])
   a.doesNotMatch(cli({load:path.join(__dirname,'../proof',name)}).show(),/Opieka zakończona/);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
