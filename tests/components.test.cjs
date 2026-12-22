'use strict';
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {assets,source}=require('../tools/build.cjs');
const {createArt}=require('../app/art.cjs');
const {guide}=require('../app/help.cjs');
const rules=require('../shared/rules.cjs');
const skills=require('../shared/skills.json');
const gear=require('../battle/data/gear.json');
const company=require('../campaign/data/company.json');
const region=require('../campaign/data/region.json');
const market=require('../campaign/data/market.json');
const offers=require('../campaign/data/contracts.json');
const B=require('../campaign/core.cjs');
const F=require('../app/flow.cjs');
const media=assets(),paint=createArt(media);
const root=path.resolve(__dirname,'..');
test('manifest, layered portraits, icon references and readable guide',()=>{
 for(const key of ['map','home','field','title','mark'])assert.match(paint.art(key),/^data:image\/svg\+xml;base64,/);
 const images=Object.values(media.art).map(v=>Buffer.from(v.split(',')[1],'base64').toString());
 for(const svg of images){
   assert.match(svg,/^<svg\b/);
   assert.doesNotMatch(svg,/<script\b|href=["']https?:|\bonload=/i);
 }
 assert.equal(Object.keys(media.licenses).length,3);
 for(const v of Object.values(media.licenses))assert(v.length>500);
 for(const item of [...Object.values(gear.armors),...Object.values(gear.weapons),...Object.values(skills),...Object.values(region.locations),...Object.values(market.items||{})]){
    if(item.icon)assert(Object.hasOwn(media.icons,item.icon),item.icon);
 }
 for(const [id,item] of Object.entries(company.people)){
   const {face,hair,tint,skin}=item.look;
   assert(media.figures.detail[face]&&media.figures.hair[hair]&&media.figures.palette.tint[tint]&&media.figures.palette.skin[skin],id);
   assert(media.figures.weapon[item.equipment.weaponId]&&media.figures.armor[item.equipment.armorId],id);
   const pic=paint.portrait(item);
   assert.match(pic,/^<svg/);
   assert.doesNotMatch(pic,/undefined|\bNaN\b/);
   assert.notEqual(pic,paint.portrait({...item,injury:'wound'}));
 }
 for(const page of ['gear','world','team','battle']){
    const html=guide(page,paint);assert.doesNotMatch(html,/undefined|\bNaN\b|\{[a-zA-Z]+\}/);
 }
 for(const dir of ['app','battle','campaign']){
   const code=fs.readdirSync(path.join(root,dir)).filter(x=>x.endsWith('.cjs')).map(file=>fs.readFileSync(path.join(root,dir,file),'utf8')).join('\n');
   for(const match of code.matchAll(/\bicon\(\s*['"]([a-zA-Z0-9]+)['"]/g))assert(Object.hasOwn(media.icons,match[1]),match[1]);
 }
});
test('single build graph is reproducible and does not depend on developer tools',()=>{
 const js=source('app/main.cjs');
 assert.equal(js,source('app/main.cjs'));
 assert.doesNotMatch(js,/\.test\.cjs:|playwright|node:fs|node:path|node:vm|\bMath\.random\b/);
 assert.match(js,/battle\/core\.cjs/);assert.match(js,/campaign\/core\.cjs/);
});
test('new journey loaded during movement is paused and the source save remains unchanged',()=>{
 const state=B.create({name:'Zegar',seed:246013});
 const go=(s,...list)=>list.reduce(B.dispatch,s);
 const depart=go(state,{type:'hire',id:'ira'},{type:'accept',offerId:'first-ford'},{type:'tick',hours:2});
 const raw=B.exportSave(depart),loaded=F.recover(raw);
 assert.equal(loaded.campaign.paused,true);assert.equal(loaded.campaign.hour,2);
 assert.equal(depart.paused,false);assert.equal(B.exportSave(depart),raw);
 assert.deepEqual(F.transition(loaded,{type:'tick',hours:1}),loaded);
 const after=go(loaded.campaign,{type:'pause',paused:false},{type:'tick',hours:4});
 assert.equal(after.place,'ford');assert.equal(after.paused,true);
 const stop=go(state,{type:'pause',paused:false},{type:'tick',hours:2});
 assert.equal(stop.hour,2);assert.equal(F.recover(B.exportSave(stop)).campaign.paused,true);
});
test('identifiers and dependencies of the regional graph form a finite connected region',()=>{
 const jobs=new Map(offers.map(j=>[j.id,j]));assert.equal(jobs.size,offers.length);
 const known=new Set([region.home]);
 for(let i=0;i<region.roads.length;i++){
    for(const e of region.roads){
      assert(e.hours>0&&Number.isInteger(e.hours));
      if(known.has(e.from))known.add(e.to);if(known.has(e.to))known.add(e.from);
    }
 }
 assert.deepEqual(known,new Set(Object.keys(region.locations)));
 for(const offer of offers){
   assert(known.has(offer.location));
   const seen=new Set([offer.id]);
   let cursor=offer;
   while(cursor.after){
     assert(!seen.has(cursor.after));seen.add(cursor.after);cursor=jobs.get(cursor.after);
     assert(cursor);
   }
   assert.equal(typeof rules.derive(0,'offer:'+offer.id),'number');
 }
});

