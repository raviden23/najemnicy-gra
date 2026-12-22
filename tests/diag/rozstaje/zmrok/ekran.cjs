'use strict';
const fs=require('node:fs'),path=require('node:path'),a=require('node:assert/strict');
const root=path.resolve(process.argv[2]||'.'),F=require(root+'/app/flow.cjs'),A=require(root+'/battle/core.cjs'),B=require(root+'/campaign/core.cjs'),R=require(root+'/battle/reply.cjs');
process.argv[2]=root+'/dist/Najemnicy.html';
const {launch}=require(root+'/tests/rider.cjs'),{create}=require(root+'/tools/cli.cjs');
const out=path.resolve(process.argv[3]||'A89-wyniki');fs.mkdirSync(out,{recursive:true});
function witness(name,g,orders,k,expected,h,done){
 const tape=[],player=[];let point,last;
 function take(c){
  const b=g.battle;
  if(b){a(A.legal(b).some(x=>JSON.stringify(x)===JSON.stringify(c)));if(b.side==='enemy')a.deepEqual(A.choose(b),c);
   else{const aim=c.target&&A.unit(b,c.target)?.at;player.push({...c,aim,step:b.step});
    if(b.step===k){a.equal(c.type,'attack');point={aim,body:R.attackLine(b,c).body,odds:A.preview(b,c).odds};a.equal(point.body,expected);}
   }
  }
  g=F.transition(g,c);tape.push(c);
  if(b&&!g.battle)last=A.dispatch(b,c);
 }
 const pre=B.exportSave(g.campaign);const file=path.join(out,name+'-pre.json');fs.writeFileSync(file,pre);
 for(const c of orders){take(c);if(name==='521')while(g.battle?.side==='enemy')take(A.choose(g.battle));}
 const rec=g.campaign.completed.at(-1);a.equal(rec.hour,h);a.equal(rec.progress.done,done);a(point);a(last);
 return {name,file,player,point,k,rec,tape,save:JSON.parse(B.exportSave(g.campaign))};
}
const old=require('./521-archiwum.json').orders.map(x=>x.cmd),cut=old.findIndex(x=>x.type==='begin');
const g521=old.slice(0,cut).reduce((state,c)=>F.transition(state,c),F.open(B.create({name:'Kontrola A13',seed:521})));
const d=witness('D7',F.recover(fs.readFileSync(__dirname+'/D7-pre.json','utf8')),require('./D7-rozkazy.json'),21,'Pełne: koniec starcia · rodziny 3/3\nMuśnięcie + pudło: Mętna · atak → Lena',66,3);
const s=witness('521',g521,old.slice(cut),41,'Pełne + muśnięcie: koniec starcia · rodziny 2/3\nPudło: następna runda',9,2);
function metrics(){const el=document.querySelector('[data-reply-body]');const rng=document.createRange();rng.selectNodeContents(el);
 const leaves=[...rng.getClientRects()].filter(r=>r.width>0&&r.height>0);const rects=leaves.map(r=>[r.left,r.top,r.right,r.bottom]);
 const buttons=['attack','guard'].map(x=>{const b=document.querySelector('[data-bt='+x+']'),r=b.getBoundingClientRect();const t=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {hit:b.contains(t),r:[r.left,r.top,r.right,r.bottom],target:t?.outerHTML.slice(0,200),ancestors:[...function*(e){while(e){yield [e.className,e.scrollTop,e.scrollHeight,e.clientHeight,e.getBoundingClientRect().bottom];e=e.parentElement}}(b)].slice(0,7)};});
 function fit(r){for(let p=el;p&&p!==document.body;p=p.parentElement){const cs=getComputedStyle(p),z=p.getBoundingClientRect();
 if(/auto|scroll|hidden|clip/.test(cs.overflowY)&&(r.top<z.top-1||r.bottom>z.bottom+1))return false;
 if(/auto|scroll|hidden|clip/.test(cs.overflowX)&&(r.left<z.left-1||r.right>z.right+1))return false;
 }return r.top>=0&&r.bottom<=innerHeight+1&&r.left>=0&&r.right<=innerWidth+1;}
 return {text:el.innerText,rects,fit:leaves.length>0&&leaves.every(fit)&&el.scrollWidth<=el.clientWidth+1&&el.scrollHeight<=el.clientHeight+1,buttons,odds:[...document.querySelectorAll('.bt-chances strong')].map(e=>e.innerText)};
}
(async()=>{
 for(const [width,height] of [[1152,648],[1280,720]])for(const v of [d,s]){
 const keyboard=(width===1152)!==Boolean(process.env.NJ_SWAP);
 const x=await launch(path.join(out,width+'-'+v.name),{width,height}),cli=create({load:v.file,seed:0});let evidence;
 try{await x.load(v.file);await x.begin();cli.step(cli.commands().split('\n').find(l=>/Wejdź|Rozpocznij walkę/i.test(l)).match(/^\s*(\d+)/)[1]);
 for(const c of v.player){
  await x.wait('[data-step="'+c.step+'"][data-bt-side=player]');
  if(cli.commands().includes('. pick '+c.actor+' :'))cli.step('pick '+c.actor);
  if(c.step===v.k){
   a.equal(c.aim,v.point.aim);if(!await x.exists('[data-pick="'+c.actor+'"][aria-pressed=true]'))await x.click('[data-pick="'+c.actor+'"]');
   const target=x.first('[data-hex="'+c.aim+'"]');if(keyboard){await target.focus();await target.press('Enter');}else await target.click();
   cli.step(c.aim);
   const screen=cli.show(),m=await x.p.evaluate(metrics);
   a.equal(m.text,v.point.body);for(const l of m.text.split('\n'))a(screen.includes(l),screen);
   a.deepEqual(m.odds,['full','graze','miss'].map(k=>v.point.odds[k]+'%'));
   a(m.fit,JSON.stringify(m));
   await x.shot('zapowiedz');
   for(const button of m.buttons){
     const limits=button.ancestors.find(a=>String(a[0]).includes('bt-attack-panel'));
     a.ok(button.hit&&limits&&button.r[3]<=limits[4]+1,JSON.stringify(button));
   }
   await x.first('[data-bt=guard]').click({trial:true});await x.first('[data-bt=attack]').click({trial:true});
   await x.shot('po-hit-test');evidence={...m,cli:screen};
   if(keyboard)await x.first('[data-bt=attack]').press('Enter');else await x.click('[data-bt=attack]');cli.step('attack');
  }else{
   await x.order(c);
   if(c.type==='attack'){cli.step(c.aim);cli.step('attack');}else cli.step(c.to||c.type);
  }
 }
 await x.wait('.cp-result');const report=await x.first('.cp-result').innerText();await x.shot('rozliczenie');
 a.match(report,new RegExp(v.rec.progress.done+'\\s*/\\s*3'));a.match(cli.show(),new RegExp(v.rec.progress.done+'\\s*/\\s*3'));
 const actual=await x.save('po');a.deepEqual(actual.state,v.save.state);
 fs.writeFileSync(path.join(out,width+'-'+v.name+'.json'),JSON.stringify({input:keyboard?'klawiatura':'mysz',point:v.point,evidence,report,result:v.rec},null,2));
 }finally{await x.close();}
 }
})().catch(e=>{console.error(e);process.exitCode=1;});
