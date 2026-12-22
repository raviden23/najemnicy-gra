'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),os=require('node:os'),path=require('node:path');
const {launch,cp}=require('./rider.cjs'),cli=require('../tools/cli.cjs'),B=require('../campaign/core.cjs');
const base=process.env.NJ_PROOF||fs.mkdtempSync(path.join(os.tmpdir(),'nj-oko-'));
const rows=[
 ['d3','first-recover',null,/paliwo 14 \(masz 10\)/],['trojka','second-ford','dobek',/Dobek w osadzie · Bystre oko/],
 ['dobek-w-polu','second-ford','dobek',/Dobek · Bystre oko/],['pelno','southern-ford','olin',/Olin w osadzie · Bystre oko/],
 ['wolny-z-opieka','southern-ford',null,null]
];
(async()=>{
 for(const [width,height] of [[1152,648],[1280,720]]){
  for(const [save,job,eye,expected] of rows) {
    const file=path.resolve(__dirname,'fixtures/oko/'+save+'.json');
    const text=fs.readFileSync(file,'utf8'),state=B.importSave(text),sight=B.preview(state,{type:'accept',offerId:job}).intelligence;
    const q=await launch(path.join(base,width+'-'+save),{width,height}),{p,c,click,shot}=q;
    const cl=cli.create({load:file});
    try{
      await q.load(file);
      if(!await q.exists(cp('select-offer',job))){await c('map');cl.step('map');}
      await c('select-offer',job);cl.step('select-offer '+job);
      assert.equal(!!await q.exists('[data-scout]'),!!eye);
      if(eye){
       assert.equal(sight.observer,eye);
       await click('[data-scout] summary');
       await p.locator('.cp-scout-map').scrollIntoViewIfNeeded();
       for(const u of sight.formation){
        assert((await p.locator('[data-scout]').innerText()).includes(u.at+' '+u.name));
        assert(cl.show().includes(u.at+' '+u.name));
       }
      }else if(expected)await p.locator('.cp-house-away').scrollIntoViewIfNeeded();
      if(expected){assert.match(await p.locator('body').innerText(),expected);assert.match(cl.show(),expected);}
      await shot('mapa');const after=(await q.save('po')).state;
      assert.deepEqual(after,state);
      assert.deepEqual(require('./version10.cjs').state10(after),JSON.parse(text).state);
      console.log(save,width,eye||'bez zwiadu',sight?.formation.length||0);
    }finally{await q.close();}
  }
 }
})().catch(e=>{console.error(e.message.slice(0,330),e.stack?.split('\n').slice(-2));process.exitCode=1;});
