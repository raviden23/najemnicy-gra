'use strict';
const fs=require('node:fs'),path=require('node:path'),os=require('node:os'),a=require('node:assert/strict');

const {launch}=require('./rider.cjs'),plain={B:require('../campaign/core.cjs'),A:require('../battle/core.cjs'),F:require('../app/flow.cjs')},P={R:require('../battle/reply.cjs')};
const {create}=require('../tools/cli.cjs'),traces=require('./fixtures/reakcje-v04.json');
const output=process.env.NJ_PROOF||fs.mkdtempSync(path.join(os.tmpdir(),'nj-after-'));
function at(kind){
 const [tag,index]=({swing:['501',34],equal:['D3',1],mill:['A37',14]})[kind],h=traces.find(z=>z.name===tag);
 const prefix=[];let pre=null,g=plain.F.recover(JSON.stringify(h.save));
 for(const c of h.orders){
  if(g.battle?.side==='player'&&g.battle.step===index)return {g,prefix,pre};
  if(c.type==='begin')pre=plain.B.exportSave(g.campaign);
  if(g.battle?.side==='player')prefix.push({...c,round:g.battle.round,aim:c.target&&plain.A.unit(g.battle,c.target)?.at});
  g=plain.F.transition(g,c);
 }
 throw Error(tag);
}
async function inspect(width,height,kind){
 const f=at(kind),b=f.g.battle;

const actor=kind==='swing'?'miran':'lena',aim=kind==='mill'?'foe:0':kind==='equal'?'foe:1':'foe:0',hex=plain.A.unit(b,aim).at;
const dest=kind==='swing'?'F3':kind==='mill'?'B4':null;
const expected=P.R.attackLine(b,{type:'attack',actor,target:aim});
 const save=path.join(fs.mkdtempSync(path.join(os.tmpdir(),'nj-a40-save-')),'start.json');
 fs.writeFileSync(save,f.pre);
 const x=await launch(path.join(output,kind+'-'+width),{width,height}),cli=create({load:save});
 try{
  await x.load(save);await x.begin();
  cli.step(cli.commands().split('\n').find(l=>/Wejdź|Rozpocznij walkę/i.test(l)).match(/^\s*(\d+)/)[1]);
  const pick=async who=>{if(!await x.exists('[data-pick="'+who+'"][aria-pressed=true]'))await x.first('[data-pick="'+who+'"]').click();if(cli.commands().includes('. pick '+who+' :'))cli.step('pick '+who);};
  for(const c of f.prefix){
   await x.order(c);if(cli.commands().includes('. pick '+c.actor+' :'))cli.step('pick '+c.actor);
   if(c.type==='attack'){cli.step(c.aim);cli.step('attack');}
   else if(c.to)cli.step(c.type==='return'?'return '+c.trace:c.to);
   else if(c.type==='rescue')cli.step('rescue '+c.target);
   else if(c.type==='pickup')cli.step('pickup '+c.parcel);
   else cli.step(c.type);
  }
  await x.wait('[data-step="'+b.step+'"][data-bt-side=player]');await pick(actor);
  const target=x.first('[data-hex="'+hex+'"]');
  await target.hover();
  if(kind!=='mill')a.match(await x.first('[data-reply-body]').innerText(),new RegExp(kind==='swing'?'Pudło: Rudy':'Każdy wynik'));
  await x.first('.bt-head').hover();await target.focus();
  if(kind!=='mill')a.match(await x.first('[data-reply-body]').innerText(),new RegExp(kind==='swing'?'Pudło: Rudy':'Każdy wynik'));
  await x.p.keyboard.press('Enter');cli.step(hex);
  await x.wait('[data-bt="attack"]');await x.first('.bt-head').hover();
  const panel=x.first('.bt-attack-panel'),info=await panel.evaluate(e=>{
   const collect=(s)=>Array.from(e.querySelectorAll(s)).map(c=>{
    const pos=c.getBoundingClientRect(),r=document.createRange();r.selectNodeContents(c);
    const rects=Array.from(r.getClientRects()).map(a=>[a.left,a.top,a.right,a.bottom]);
    return {text:c.innerText,inside:rects.every(([l,t,r,b])=>l>=pos.left-1&&t>=pos.top-3&&r<=pos.right+1&&b<=pos.bottom+3&&b<=innerHeight+1),
     box:[pos.x,pos.y,pos.width,pos.height],shown:pos.bottom<=innerHeight&&pos.top>=0&&pos.right<=innerWidth};
   });
   const buttons=Array.from(e.querySelectorAll('[data-bt="attack"],[data-bt="guard"]')).map(c=>{
     const v=c.getBoundingClientRect();return c.contains(document.elementFromPoint(v.x+v.width/2,v.y+v.height/2));
   });
   return {threat:collect('[data-reply-body]'),behind:collect('.bt-chances strong,.bt-attack-effort,.bt-person h2'),buttons};
  });
  const control=cli.show();
  {
    a.equal(info.threat.length,1);a.equal(info.threat[0].text,expected.body);
    for(const text of expected.body.split('\n'))a(control.includes(text),text+' missing CLI '+control);
    a(info.threat[0].inside,JSON.stringify(info));
    a(info.behind.every(v=>v.inside&&v.shown),JSON.stringify(info));a(info.buttons.every(Boolean),JSON.stringify(info));
  }
  await x.shot('0-atak');
  if(dest){
   const el=x.first('[data-hex="'+dest+'"]');
   const board=await x.first('.bt-field').boundingBox();
   await el.hover();
   const note=await x.first('[data-reply-body]').innerText();
   a.match(note,new RegExp(kind==='swing'?'Rudy · osłona':plain.A.unit(b,'foe:2').name));
   a.deepEqual(await x.first('.bt-field').boundingBox(),board);
   a(JSON.stringify(cli.step('opis '+dest)).includes(kind==='swing'?'Rudy · osłona':plain.A.unit(b,'foe:2').name));
   await x.shot('1-ruch');
   await x.first('.bt-head').hover();
   await el.focus();
   a.equal(await x.first('[data-reply-body]').innerText(),note);
   await el.evaluate(n=>n.blur());
   a.equal(await x.first('[data-reply-body]').innerText(),expected.body);
  }

  a.deepEqual(x.errors,[]);console.log(kind,width,expected.body.replaceAll('\n',' / '));
 }finally{await x.close();}
}
(async()=>{
 for(const [w,h]of [[1152,648],[1280,720]])for(const kind of ['swing','equal','mill'])await inspect(w,h,kind);
 console.log(output);
})().catch(e=>{console.error(e);process.exitCode=1});
