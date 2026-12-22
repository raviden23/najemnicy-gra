'use strict';
const assert=require('node:assert/strict');
const {test}=require('node:test');
const {createSession}=require('../tools/cli.cjs');
const {loadG4,startFord}=require('../tools/przeprawa-runtime.cjs');
const {compareRows,mechanicalManifest}=require('../tools/porownaj-g4-ui.cjs');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),crypto=require('node:crypto');
const keys=s=>s.split('\n').filter(x=>/^\s*\d+\..* : /.test(x)).map(x=>x.split(' : ')[0]);
test('CLI consumes shared public facts without modifying numbered commands or performing an order',()=>{
  const l=loadG4(), {transition}=l('../app/flow.cjs'),real=l('../app/solo.cjs'), A=l('../battle/core.cjs');
  let g=real.firstBattle();
  for(const [type,actor,at] of [['move','lena','D5'],['attack','lena','F5'],['move','miran','C4'],['attack','miran','D4'],['move','ira','C3'],['guard','ira']]){
    const cmd=A.legal(g.battle).find(x=>x.type===type&&x.actor===actor&&(!at||x.to===at||x.target&&A.unit(g.battle,x.target).at===at));
    assert(cmd);g=transition(g,cmd,true);while(g.battle.side==='enemy')g=transition(g,A.choose(g.battle),true);
  }
  assert.deepEqual([g.battle.round,g.battle.step],[2,10]); const before=structuredClone(g);
  const used=[];let stripped=0;
  const facts={
    describe(b,legal,{actor,command}){assert.deepEqual(legal,A.legal(b));if(command)assert(legal.includes(command));used.push({actor,command});return {actor,command};},
    lines(m){return {availability:'Dostępny legalny rozkaz: '+m.actor,cost:m.command?'Koszt: '+m.command.type+' '+m.command.to:'',risk:'Cios możliwy, nie zapowiedziany.'};},
    stripForecast(){stripped++;}
  };
  const load=p=>p==='../app/solo.cjs'?{...real,fordDecision:facts}:p==='../app/flow.cjs'?{...l(p),transition(){throw Error('Opis wykonał rozkaz');}}:l(p);
  const c=createSession(g,load,true), old=createSession(g,l,true);
  c.step('pick ira');old.step('pick ira');
  assert.deepEqual(keys(c.commands()),keys(old.commands()));
  assert.match(c.show(),/Dostępny legalny rozkaz: ira/);
  assert.match(c.step('opis C2'),/Koszt: disengage C2/);
  assert.match(c.step('opis B2'),/Koszt: move B2/);
  assert.deepEqual(keys(c.commands()),keys(old.commands()));assert.deepEqual(g,before);
  assert(used.some(x=>x.command?.to==='C2'));assert(stripped>2);
});
test('UI-only rejects one changed legal order even if totals are unchanged',()=>{
  const names=['K-T','P4','N-S','P','REAKCJA','W','R+'];
  const a={set:'testowe',plans:names.map(name=>({name})),pairs:[],
    rows:Array.from({length:64},(_,i)=>({id:String(i),initialDiceSeed:i,plans:Object.fromEntries(names.map(n=>[n,{win:true,commands:['move B2']}]))}))};
  const b=structuredClone(a);compareRows(a,b);b.rows[15].plans.W.commands.length=0;
  assert.throws(()=>compareRows(a,b),/15\/W/);
});
test('UI-only allows a pinned copy leaf but rejects drift of engine inputs',()=>{
  const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'ui49-test-'));
  const write=(r,f,v)=>{const p=path.join(tmp,r,f);fs.mkdirSync(path.dirname(p),{recursive:true});fs.writeFileSync(p,v);};
  const h=v=>crypto.createHash('sha256').update(v).digest('hex');
  function make(r,c,text){
    write(r,'battle/core.cjs',c);write(r,'app/pl.json',JSON.stringify({newHint:text,untouched:1}));
    write(r,'warianty/g4/ZRODLA.json',JSON.stringify({files:[{file:'battle/core.cjs',from:'base',sha256:h(c)},{file:'app/pl.json',from:'base',sha256:h(JSON.stringify({newHint:text,untouched:1}))}]}));
  }
  try{make('a','rules','one');make('b','rules','two');
    assert.throws(()=>mechanicalManifest(path.join(tmp,'a'),path.join(tmp,'b')),/pozwolonym copy/);
    assert(mechanicalManifest(path.join(tmp,'a'),path.join(tmp,'b'),['newHint']));
    make('b','changed rules','two');assert.throws(()=>mechanicalManifest(path.join(tmp,'a'),path.join(tmp,'b'),['newHint']),/manifest mechaniki/);
  }finally{fs.rmSync(tmp,{recursive:true,force:true});}
});
test('Pytanie 3 występuje tylko raz w zakończeniu tekstowej Pierwszej przeprawy',()=>{
  const l=loadG4(),A=l('../battle/core.cjs'),F=l('../app/flow.cjs');
  let g=l('../app/solo.cjs').firstBattle();
  const question='Czy miałeś decyzję inną niż „atakuj najbliższego”?';
  assert(!createSession(g,l,true).show().includes(question));
  const tape=require('../tools/kadry-przeprawy.scenariusz.json').scenarios.find(s=>s.id==='przeprawa').actions;
  for(const r of tape){
    const b=g.battle;
    const c=A.legal(b).find(x=>x.type===r.type&&A.unit(b,x.actor)?.name===r.actor&&
      (!r.to||x.to===r.to)&&(!r.target||A.unit(b,x.target)?.name===r.target));
    assert(c,'Brak legalnego polecenia '+r.step);g=F.transition(g,c,true);
  }
  assert(!g.battle);
  const text=createSession(g,l,true).show();
  assert.equal(text.split(question).length,2);
  assert(text.trimEnd().endsWith(question));
  assert(!createSession(g,l,false).show().includes(question));
  const other={...g,campaign:{...g.campaign,completed:g.campaign.completed.map(r=>({...r,offerId:'southern-ford'}))}};
  assert(!createSession(other,l,true).show().includes(question));
});

test('Inna bitwa standalone nie wywołuje helpera przeprawy na ekranie ani hover',()=>{
  const l=loadG4(),solo=l('../app/solo.cjs'),g=solo.firstBattle();
  const other={...g,battle:{...g.battle,offerId:'southern-ford'}};
  const call=()=>{throw Error('Helper przeprawy użyty poza first-ford');};
  const load=p=>p==='../app/solo.cjs'?{...solo,fordDecision:{describe:call,lines:call,stripForecast:call}}:l(p);
  const c=createSession(other,load,true);
  assert(c.show());assert(c.commands());assert(c.step('opis C4'));
});

test('Podgląd osłony i ciosu pokazuje koszt; wskazanie celu nadal pokazuje bieżący stan',()=>{
  const l=loadG4(),S=l('../app/solo.cjs'),F=l('../app/flow.cjs'),A=l('../battle/core.cjs');
  let g=S.firstBattle();
  for(const [type,actor,at] of [['move','lena','D5'],['attack','lena','F5'],['move','miran','C4'],['attack','miran','D4'],['move','ira','C3'],['guard','ira']]){
    const cmd=A.legal(g.battle).find(x=>x.type===type&&x.actor===actor&&(!at||x.to===at||x.target&&A.unit(g.battle,x.target).at===at));
    assert(cmd);g=F.transition(g,cmd,true);while(g.battle.side==='enemy')g=F.transition(g,A.choose(g.battle),true);
  }
  assert.deepEqual([g.battle.round,g.battle.step],[2,10]);
  assert(A.legal(g.battle).some(c=>c.type==='guard'&&c.actor==='ira'));
  assert(A.legal(g.battle).some(c=>c.type==='attack'&&c.actor==='ira'&&A.unit(g.battle,c.target).name==='Płotka'));
  const before=structuredClone(g);
  const load=p=>p==='../app/flow.cjs'?{...F,transition(){throw Error('Podgląd wysłał rozkaz');}}:l(p);
  const ui=createSession(g,load,true);
  ui.step('pick ira');
  const screen=ui.show(), menu=keys(ui.commands());
  const cost=/^Ta czynność kończy kolej tej osoby\.$/m;
  const current=/^Płotka może z tego miejsca uderzyć Irę\.$/m;
  assert.match(screen,current);
  assert.doesNotMatch(screen,cost);
  assert.throws(()=>ui.step('opis atak'),/Nie ma tego pola/);
  assert.match(ui.step('opis guard'),cost);
  assert.match(ui.step('dymki'),cost);
  assert.equal(ui.show(),screen);assert.deepEqual(keys(ui.commands()),menu);
  const card=ui.step('wybierz Płotka');
  assert.match(card,current);assert.doesNotMatch(card,cost);
  const selected=ui.show(), selectedMenu=keys(ui.commands());
  assert.match(selected,current);assert.doesNotMatch(selected,cost);
  assert.match(ui.step('opis atak'),cost);
  assert.match(ui.step('dymki'),cost);
  assert.equal(ui.show(),selected);assert.deepEqual(keys(ui.commands()),selectedMenu);
  assert.deepEqual(g,before);
});


test('Pasek celu nazywa trzy rodziny z jednego pola i podaje tylko jeden rozkaz osłony',()=>{
  const l=loadG4(), A=l('../battle/core.cjs'), F=l('../app/flow.cjs'), convoy=l('../battle/convoy.cjs');
  const scenario=require('../tools/kadry-przeprawy.scenariusz.json').scenarios.find(s=>s.id==='przeprawa');
  let g=startFord(l,{seed:36,name:'Pierwsza przeprawa'});
  for(const r of scenario.actions.filter(r=>r.step<=20)){
    const b=g.battle,c=A.legal(b).find(x=>x.type===r.type&&A.unit(b,x.actor)?.name===r.actor&&
      (!r.to||x.to===r.to)&&(!r.target||A.unit(b,x.target)?.name===r.target));
    assert(c,'Brak legalnego polecenia '+r.step);g=F.transition(g,c,true);
  }
  assert.deepEqual([g.battle.round,g.battle.step],[4,20]);
  // Use the ordinary archived replay as a split control. Stack it only in the
  // second, deliberately constructed presentation fixture.
  function goal(state){
    const V=l('../battle/view.cjs'), M=require('../tools/console-view.cjs');
    const el=M.interactiveSurface();
    V.render(el,state.battle,{...M.media,icon:()=>'',ui:{},render(){},send(){assert.fail('Odczyt wykonał rozkaz');}});
    const paragraphs=el.querySelectorAll('[data-ford-progress]');
    assert.equal(paragraphs.length,1);
    const line=M.one(paragraphs[0].textContent);
    assert.equal((line.match(/\bOsłoń pole\b/g)||[]).length,1,line);
    assert.equal((line.match(/\./g)||[]).length,1,line);
    assert.equal(createSession(state,l,true).show().split(line).length,2,line);
    return line;
  }
  const stack=structuredClone(g);
  stack.battle.convoy.families.forEach(f=>{f.at='D3';});
  assert.deepEqual(convoy.preview(stack.battle).map(f=>[f.no,f.at,f.choices.find(c=>c.reason==='escort')?.at]),
    [[1,'D3','E3'],[2,'D3','E3'],[3,'D3','E3']]);
  assert.equal(goal(stack),'Osłoń pole E3 rozkazem „Osłoń się”, aby rodziny 1, 2 i 3 mogły ruszyć z pola D3.');
  assert.equal(new Set(convoy.preview(g.battle).map(f=>f.at)).size,2);
  assert.match(goal(g),/aby rodzina 1/);
});

test('Pasek celu na legalnej taśmie wskazuje możliwą osłonę i nie przerzuca celu bez powodu',()=>{
  const l=loadG4(), A=l('../battle/core.cjs'), F=l('../app/flow.cjs');
  const C=l('../battle/convoy.cjs'), field=l('../battle/field.cjs');
  // Historyczna reguła G4-R na publicznym seed 36, bez zmiany położenia rodzin,
  // gotowości ani kości. Rozkazy wrogów pozostają ich natywnymi decyzjami.
  const tape=[["guard","lena",null],["move","foe:0","C3"],["attack","foe:0","ira"],["attack","ira","foe:0"],["move","foe:1","D5"],["guard","foe:1",null],["guard","miran",null],["attack","ira","foe:0"],["attack","foe:0","ira"],["attack","lena","foe:0"],["guard","foe:1",null],["guard","miran",null],["attack","ira","foe:0"],["attack","foe:0","ira"],["attack","lena","foe:0"],["guard","foe:1",null],["guard","miran",null],["attack","lena","foe:1"],["move","foe:2","G3"],["guard","foe:2",null],["move","ira","C4"],["attack","ira","foe:1"],["attack","foe:1","ira"],["move","miran","C5"],["attack","miran","foe:1"]];
  const line=(g,s)=>{
    const part=createSession(g,l,true).show().split('\n').filter(x=>x.startsWith(s));
    assert.equal(part.length,1);
    return part[0];
  };
  let g=startFord(l,{seed:36,name:'Pierwsza przeprawa'}), blocked;
  for(const [type,actor,at] of tape){
    const b=g.battle, c=A.legal(b).find(o=>o.type===type&&o.actor===actor&&(o.to??o.target??null)===at);
    assert(c,[b.step,type,actor,at].join(' '));
    if(b.side==='enemy')assert.deepEqual(A.choose(b),c);
    g=F.transition(g,c,true);
    const now=g.battle;
    if(now.step===7){
      const guards=A.legal(now).filter(o=>o.type==='guard').map(o=>A.unit(now,o.actor));
      const f=C.preview(now).find(x=>x.no===2);
      assert.deepEqual(f.choices.filter(x=>x.reason==='escort').map(x=>[x.at,guards.some(u=>field.dist(u.at,x.at)<=1)]),[['C4',false],['C5',true]]);
      assert.match(line(g,'Osłoń pole C5'),/rodzina 2/);
    }
    if(now.step>=17&&now.step<25){
      const message=line(g,'Rabuś na polu D5');
      blocked??=message;
      assert.equal(message,blocked);
    }
  }
  assert.deepEqual(C.preview(g.battle).map(x=>[x.no,x.at,x.choices.find(c=>c.reason==='escort')?.at]),[[1,'C5','D5'],[2,'C5','D5'],[3,'C5','D5']]);
  assert.match(line(g,'Osłoń pole D5'),/rodziny 1, 2 i 3/);
});
