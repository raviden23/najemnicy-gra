'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const path=require('node:path');
const load=p=>require(path.resolve(process.env.G4_SOURCE,p));
const A=load('battle/core.cjs'),S=load('battle/ford-screen.cjs'),V=load('battle/view.cjs');
const flow=load('app/flow.cjs'),B=load('app/briefing.cjs'),solo=load('app/solo.cjs');
const {interactiveSurface,media}=require('../../../tools/console-view.cjs');
const {createSession}=require('../../../tools/cli.cjs');
const own=b=>b.units.filter(x=>x.side==='player'),foes=b=>b.units.filter(x=>x.side==='enemy');
function fixture({round=4,terminal=false,hp=10,armor=0,seed=0}={}){
 const g=solo.firstBattle(),b=g.battle, [u,ally,third]=own(b),[v,other]=foes(b);
 Object.assign(b,{round,side:'enemy',seed});
 b.convoy.reserveUnit=null;
 for(const x of b.units)x.ready=false;
 Object.assign(u,{at:'D4',hp,ready:!terminal,guarding:false,injury:null});
 u.equipment.durability=armor;
 Object.assign(v,{at:'E4',ready:true});
 Object.assign(ally,{at:'B3',ready:!terminal,hp:terminal?0:10});
 Object.assign(third,{at:'A1',ready:!terminal,hp:terminal?0:10});
 other.at='I1';
 const c=A.legal(b).find(c=>c.type==='attack'&&c.actor===v.id&&c.target===u.id);
 assert(c,'Ustawiony cios musi być legalny');
 return {g,b,u,v,ally,c};
}
function view(b){
 const el=interactiveSurface();
 V.render(el,b,{...media,ui:{},send(){},render(){},retreatLines(){return [];}});
 return el;
}
function strike(f){
 const b=A.dispatch(f.b,f.c), e=b.feed.find(x=>x.type==='attack');
 assert(e);return {b,e};
}
test('29/p: gra pokazuje aktora, cel i skutek rzeczywistego ciosu; nie usuwa znaku po samym ruchu, usuwa po osłonie',()=>{
 const f=fixture({armor:2});const {b,e}=strike(f);
 assert.notEqual(e.hit,'miss');
 assert(e.effect.armor+e.effect.hp>0);
 const d=S.hitDetails(b,e),el=view(b);
 const marker=el.querySelector('[data-g4-enemy-hit="'+f.u.id+'"]');
 assert(marker);
 assert.equal(marker.getAttribute('aria-label'),d.line);
 assert.equal(marker.querySelectorAll('text')[0].textContent,d.heading);
 assert.equal(marker.querySelectorAll('text')[1].textContent,d.effect);
 assert.ok(el.words.includes(d.line),'Ten sam opis trafia do trybu tekstowego.');
 assert(d.heading.includes(f.v.name)&&d.heading.includes(f.u.name));
 assert.match(d.effect,/pancerza|życia/);
 const cmd=A.legal(b).find(c=>c.type==='move'&&c.actor===f.ally.id);
 assert(cmd);
 const afterMove=A.dispatch(b,cmd);
 assert.equal(afterMove.active,f.ally.id);
 assert(view(afterMove).querySelector('[data-g4-enemy-hit="'+f.u.id+'"]'));
 const guard=A.legal(afterMove).find(c=>c.type==='guard'&&c.actor===f.ally.id);
 assert(guard);const after=A.dispatch(afterMove,guard);
 assert.equal(S.visibleHits(after).length,0);
 assert.equal(view(after).querySelector('[data-g4-enemy-hit="'+f.u.id+'"]'),null);
});
test('29/p: pudło i pancerz mają różne znaczenie, bez wymyślonych ran i bez znaku po odwrocie',()=>{
 let actual=null;
 const seeds=[0,0x57f30298,0xba8a0471,0x751ff1aa,0x2199cb38,0xc0ad09d2,0xee613ebb];
 for(const seed of seeds){
   const f=fixture({armor:8,seed}), x=strike(f);
   if(x.e.hit==='miss'){actual={...x,f};break;}
 }
 assert(actual,'Zamknięty zestaw ziaren powinien zawierać realne pudło.');
 const {b,e,f}=actual,d=S.hitDetails(b,e);
 assert.equal(e.effect.armor,0);assert.equal(e.effect.hp,0);
 assert.equal(d.effect,'pudło');assert.match(d.line,/pudłuje/);
 assert(view(b).querySelector('[data-g4-enemy-hit="'+f.u.id+'"]'));
 const retreat=A.legal(b).find(c=>c.type==='retreat');
 assert(retreat);assert.deepEqual(S.visibleHits(A.dispatch(b,retreat)),[]);
});
test('29/p: faktyczny kończący cios dochodzi do tego samego ekranu wyniku i odczytu tekstowego bez trwałego zapisu',()=>{
 const f=fixture({round:8,terminal:true,hp:1}), hit=A.dispatch(f.b,f.c);
 const {e}=strike(f);
 assert(e.effect.down&&hit.outcome);
 const natural=flow.transition(f.g,f.c,true),headless=flow.transition(f.g,f.c);
 assert(!natural.battle&&!headless.battle);
 assert.deepEqual(natural.campaign,headless.campaign);
 assert.equal(headless.receipt,undefined);
 const d=S.hitDetails(hit,e);
 assert.equal(natural.receipt.text,d.line);
 const cli=createSession(natural,p=>load(p.replace(/^\.\.\//,'')),true).show();
 assert(cli.includes(d.line),'Rzeczywisty CLI wyniku pokazuje cios.');
 assert.match(cli,/Przegrałeś, bo żaden najemnik/);
 const entry=natural.campaign.completed.find(x=>x.battleId===natural.campaign.report);
 assert(entry);
 assert.equal(B.line(natural,entry),d.line);
 assert.equal(B.line(headless,entry),'','Wznowione rozliczenie nie może przypisać ciosu bez przejściowego dowodu.');
});
test('29/q: przez właściwą granicę pełnego trafienia; brak zasięgu lub gotowości nie wystarcza',()=>{
 const f=fixture({hp:10}),p=A.preview(f.b,f.c);
 assert(p.odds.full>0&&p.effects.full.hp>=2);
 const n=p.effects.full.hp;
 for(const [hp,expected] of [[n-1,true],[n,true],[n+1,false]]){
   const x=fixture({hp});
   const reference=A.preview(x.b,x.c);
   assert.equal(reference.effects.full.down,expected);
   Object.defineProperty(x.b,'seed',{enumerable:true,get(){throw Error('Nie wolno czytać RNG');}});
   assert.equal(S.knockdownThreats(x.b).has(x.u.id),expected,'PŻ '+hp);
   assert.equal(Boolean(view(x.b).querySelector('[data-g4-down-risk="'+x.u.id+'"]')),expected,'Znak PŻ '+hp);
 }
 const spent=fixture({hp:1});spent.v.ready=false;
 assert.equal(S.knockdownThreats(spent.b).size,0);
 const far=fixture({hp:1});far.v.at='I7';
 assert.equal(S.knockdownThreats(far.b).size,0);
});

