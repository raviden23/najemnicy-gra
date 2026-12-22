'use strict';
const a=require('node:assert/strict'),test=require('node:test'),fs=require('node:fs'),path=require('node:path');
const B=require('../campaign/core.cjs'),J=require('../platform/jobs-panel.cjs');
const view=c=>J.jobsPanel(c,{h:String,icon:()=>'',portrait:()=>'',ui:{}});
function verify(c,meet){
 const save=B.exportSave(c),s=B.importSave(save);
 const html=view(s);a.match(html,/data-crew-home/);
 a.equal(html.includes('data-cp-id="stay:nera"'),meet&&s.home.crew.length<3);
 a.equal(html.includes('data-cp-id="level:food:2"'),true);
 a.equal(B.exportSave(s),B.exportSave(B.importSave(save)));
 if(!meet)a.throws(()=>B.dispatch(s,{type:'swapHome',stay:'nera'}),{code:'NOT_HERE'});
 a.equal(B.dispatch(s,{type:'priority',job:'food',level:2}).home.jobs.levels.food,2);
}
for(const mode of ['mobile','fixed'])test('Osada: wyjazd oddziału, przyjazd na umowę i pozostanie poza domem · '+mode,()=>{
 let c=B.create({seed:246013,name:'Wyjście',homeMode:mode,stewardship:true});
 c=B.dispatch(c,{type:'hire',id:'nera'});verify(c,true);
 c=B.dispatch(c,{type:'accept',offerId:'road-toll'});verify(c,false);
 while(c.travel)c=B.dispatch(c,{type:'tick',hours:1});
 verify(c,false);c=B.dispatch(c,{type:'leaveOffer'});verify(c,false);
 if(mode==='mobile'){ c=B.dispatch(c,{type:'moveHome',to:'north'});verify(c,false); }
});
test('Osada: wspólny postój przy podjętej Matrycy nie otwiera usług, fizyczny powrót po odłożeniu',()=>{
 const c=B.importSave(fs.readFileSync(path.join(__dirname,'fixtures','razem-na-umowie.json'),'utf8'));
 a.equal(c.home.place,c.place);a.equal(c.undertaking.offerId,'sealed-recovery');
 verify(c,true);a.match(view(c),/Zrezygnuj na miejscu/i);
 a.equal(B.canMuster(c),true);
 a.equal(B.preview(c,{type:'houseWork'}).meeting,false);
 a.throws(()=>B.dispatch(c,{type:'swapHome',stay:'nera'}),{code:'NEED_RECRUIT'});
 a.throws(()=>B.dispatch(c,{type:'trade',id:'nera',kind:'armor',gearId:'mail'}),{code:'NOT_HERE'});
 a.throws(()=>B.dispatch(c,{type:'repairSquad',cost:1}),{code:'NOT_HERE'});
 a.throws(()=>B.dispatch(c,{type:'swap',kind:'armor',id:'nera',other:'lena'}),{code:'NOT_HERE'});
 const direct=B.dispatch(c,{type:'fieldJoin',id:'lena'});
 a.deepEqual(direct.undertaking,c.undertaking);a.deepEqual(direct.h2.pledge,c.h2.pledge);
 a.deepEqual(B.importSave(B.exportSave(direct)),direct);
 a.deepEqual(B.dispatch(direct,{type:'swapHome',stay:'dobek'}).home.crew,['dobek']);
 const n=B.dispatch(c,{type:'leaveOffer'});verify(n,true);a.match(view(n),/join:lena/);
 const m=B.dispatch(B.dispatch(n,{type:'fieldJoin',id:'lena'}),{type:'accept',offerId:'sealed-recovery'});
 a.deepEqual(B.dispatch(direct,{type:'begin'}).pending,B.dispatch(m,{type:'begin'}).pending);
 a.deepEqual([m.hour,m.gold,m.rations,m.h2.pledge],[c.hour,c.gold,c.rations,c.h2.pledge]);
});
