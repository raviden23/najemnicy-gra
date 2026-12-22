'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const {createHash}=require('node:crypto');
const {execFileSync}=require('node:child_process');
const {join,resolve}=require('node:path');
const photo=require('./kadry-przeprawy.cjs');
const {loadG4,startFord}=require('./przeprawa-runtime.cjs');
const {createFord:create}=require('./przeprawa.cjs');

const root=resolve(__dirname,'..');
const config=require('./widocznosc-przeprawy.json');
const calibration=require('./widocznosc-ochrona.scenariusz.json');
const baselinePath=join(__dirname,'widocznosc-baza.json');
const html=join(root,'dist','Najemnicy-Pierwsza-przeprawa.html');
const outDir=join(root,'wyniki-kontroli','widocznosc');
const zoom=Object.fromEntries(Object.entries(config.elementy).map(([k,v])=>[k,v.selector]));
const collator=new Intl.Collator('pl');
const alphabet=(a,b)=>collator.compare(a,b)||(a<b?-1:Number(a>b));
const lower=s=>s.normalize('NFC').toLocaleLowerCase('pl-PL');
const norm=s=>String(s??'').normalize('NFC').replace(/\s+/gu,' ').trim();
const words=s=>lower(String(s)).match(/\p{L}+/gu)??[];
const numbers=s=>String(s).match(/\p{Nd}+/gu)??[];
const digest=x=>createHash('sha256').update(x).digest('hex');
const kindNames={dziala:'działa',reset:'wyzerowana',niska:'nie działa',zero:'od zera, bez udowodnionego resetu'};
const md=x=>norm(x).replaceAll('|','&#124;');
const coord={x:1,y:1};

const byFreq=xs=>xs.reduce((m,x)=>(m.set(x,(m.get(x)??0)+1),m),new Map());
function arrivals(previous,current){
  const available=byFreq(previous);
  return current.filter(w=>{
    const n=available.get(w)??0;
    if(n)available.set(w,n-1);
    return !n;
  });
}
function sortedUnique(xs){return [...new Set(xs)].sort(alphabet);}
function compareWords(base,now){
  const a=new Set(base),b=new Set(now);
  return {added:sortedUnique([...b].filter(x=>!a.has(x))),removed:sortedUnique([...a].filter(x=>!b.has(x)))};
}
function median(xs){
  assert(xs.length,'Brak stanów decyzji do mediany.');
  const y=[...xs].sort((a,b)=>a-b),i=Math.floor(y.length/2);
  return y.length%2?y[i]:(y[i-1]+y[i])/2;
}
const escaped=s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
function phrase(template,whole=false){
  const pattern=norm(template).split(/(\{[^{}]+\})/u)
    .map(x=>/^\{[^{}]+\}$/u.test(x)?'.+?':escaped(x)).join('');
  return new RegExp((whole?'^':'(?:^|\\s)')+pattern+(whole?'$':'(?=$|\\s)'),'u');
}
function attributions(records,text){
  // A weak template like "{a} z {b}" must not claim an arbitrary paragraph.
  // Accept complete sentences only, preferring the most specific source.
  const sentences=text.split(/(?<=[.!?])\s+/u);
  const pairs=sentences.slice(0,-1).map((x,i)=>x+' '+sentences[i+1]);
  const segments=[text,...sentences,...pairs].map(norm);
  const hits=new Map();
  for(const segment of segments){
    const fits=records.filter(r=>r.fixed>=2&&r.whole.test(segment)).sort((a,b)=>b.fixed-a.fixed);
    if(fits[0])hits.set(fits[0].origin,fits[0]);
  }
  return [...hits.values()];
}
function catalogue(load){
  const dictionaries={'battle/pl.json':load('../battle/pl.json'),'app/pl.json':load('../app/pl.json')};
  const all=[];
  for(const [key,locations] of Object.entries(config.klucze)){
    for(const {source:origin,scope} of locations){
      const location=origin.match(/(battle|app)\/pl\.json:(\d+)$/u)?.[1]+'/pl.json';
      const dictionary=scope?dictionaries[location]?.[scope]:dictionaries[location];
      const val=dictionary?.[key], qualified=scope?scope+'.'+key:key;
      if(typeof val==='string'&&norm(val))all.push({key,qualified,origin,template:val,re:phrase(val),whole:phrase(val,true),
        fixed:words(val.replace(/\{[^{}]+\}/gu,' ')).length});
    }
  }
  return all;
}
const texts=(items)=>items.filter(x=>x.full).map(x=>x.text);
function lineMatch(records,keys,strings,payload={}){
  return records.filter(r=>keys.includes(r.key)).find(r=>strings.some(t=>{
    if(r.key==='safetyOne'||r.key==='safety'){
      const expected=norm(r.template.replace(/\{(n|bonus)\}/gu,(_,k)=>String(payload[k])));
      return norm(t).includes(expected);
    }
    return r.re.test(norm(t));
  }))??null;
}

function browserText(selectors,scopeSelector='[data-solo-scene]'){
  const scope=document.querySelector(scopeSelector)??document.body;
  const ignored='script,style,noscript,title,desc,defs,template,[hidden]';
  const geom=new WeakMap(), roots=Object.fromEntries(Object.entries(selectors).map(([k,v])=>[k,[...scope.querySelectorAll(v)]]));
  const clean=s=>String(s).replace(/\s+/gu,' ').trim();
  function bounds(el){
    if(geom.has(el))return geom.get(el);
    if(!el||el.closest(ignored))return null;
    const css=getComputedStyle(el);
    if(css.display==='none'||Number(css.opacity)===0||
      ['hidden','collapse'].includes(css.visibility)||css.contentVisibility==='hidden'){
      geom.set(el,null);return null;
    }
    let b=el.parentElement?bounds(el.parentElement):{left:0,top:0,right:innerWidth,bottom:innerHeight};
    if(b&&!(el instanceof SVGElement)&&(css.overflowX!=='visible'||css.overflowY!=='visible')){
      const a=el.getBoundingClientRect(),x=css.overflowX!=='visible',y=css.overflowY!=='visible';
      b={left:x?Math.max(b.left,a.left+el.clientLeft):b.left,
        top:y?Math.max(b.top,a.top+el.clientTop):b.top,
        right:x?Math.min(b.right,a.left+el.clientLeft+el.clientWidth):b.right,
        bottom:y?Math.min(b.bottom,a.top+el.clientTop+el.clientHeight):b.bottom};
    }
    geom.set(el,b);return b;
  }
  function fits(rects,b){
    return rects.some(r=>r.width>0&&r.height>0)&&rects.every(r=>!r.width||!r.height||
      r.left>=b.left-.5&&r.top>=b.top-.5&&r.right<=b.right+.5&&r.bottom<=b.bottom+.5);
  }
  const nodeWalker=document.createTreeWalker(scope,NodeFilter.SHOW_TEXT), range=document.createRange(), items=[];
  const groups=new Map();
  while(nodeWalker.nextNode()){
    const n=nodeWalker.currentNode,el=n.parentElement,b=bounds(el),raw=n.nodeValue;
    if(!b||!raw.trim())continue;
    const scanned=[...raw.matchAll(/\p{L}+|\p{Nd}+/gu)];
    if(!scanned.length)continue;
    range.selectNodeContents(n);
    const all=Array.from(range.getClientRects());
    if(!all.length)continue;
    const full=fits(all,b);
    const found=full?scanned:scanned.filter(x=>{
      range.setStart(n,x.index);range.setEnd(n,x.index+x[0].length);
      return fits(Array.from(range.getClientRects()),b);
    });
    if(!found.length)continue;
    const values=found.map(x=>x[0]), text=full?clean(raw):values.join(' ');
    items.push({text,full,tokens:values});
    const prior=groups.get(el)??{text:[],full:true,node:el};
    prior.text.push(text);prior.full&&=full;groups.set(el,prior);
  }
  const textGroups=[...groups.values()].map(g=>{
    const el=g.node;
    return {text:g.text.join(' '),full:g.full,element:el.localName+(el.classList.length?'.'+el.classList[0]:'')};
  });
  const markers=Object.fromEntries(Object.entries(roots).map(([k,els])=>[k,els.map(e=>
    [...groups.values()].filter(g=>e.contains(g.node)&&g.full).map(g=>g.text.join(' ')).join(' ')).filter(Boolean)]));
  return {items,textGroups,markers};
}

function forecastChoice(load,b,c,cleared){
  const A=load('../battle/core.cjs'), impact=load('../battle/impact.cjs'), u=A.unit(b,c.actor),v=A.unit(b,c.target);
  const {count,odds}=impact.forecast(u,v,b),p=A.preview(b,c);
  assert.equal(count,p.count);
  assert.deepEqual(odds,p.odds);
  const reason=u.misses?.count&&u.misses.target!==v.id?'zmiana celu':
    u.misses?.count&&u.misses.weapon!==u.equipment.weaponId?'zmiana broni':cleared.get(u.id);
  return {round:b.round,step:b.step,actor:u.name,actorId:u.id,target:v.name,at:v.at,count,
    eligible:odds.eligible,bonus:odds.bonus,base:odds.full+odds.graze-odds.bonus,
    kind:!odds.eligible?'niska':odds.bonus>0?'dziala':reason?'reset':'zero',
    resetReason:reason??null};
}
function lookup(A,b,row){
  return A.legal(b).find(c=>c.type===row.type&&A.unit(b,c.actor)?.name===row.actor&&
    (!row.to||row.to===c.to)&&(!row.target||(A.unit(b,c.target)?.name===row.target&&A.unit(b,c.target)?.at===row.at)));
}
function nativeTrace(load,scenario,{prefix=false}={}){
  const A=load('../battle/core.cjs'), cleared=new Map(), states=[],observed=new Set();
  let b=startFord(load,{seed:config.seed,name:photo.readScenario().title}).battle;
  const visit=()=>{
    const probes=(scenario.probes??[]).filter(r=>r.after===b.step);
    if(!probes.length)return [];
    assert.equal(b.side,'player','Próba osłony RNG nie przypada na stan gracza.');
    return probes.map(r=>{
      const cmd=lookup(A,b,{...r,type:'attack'});
      if(!cmd)throw Error(scenario.id+'/k'+b.step+': brak legalnego wyboru '+r.actor+' → '+r.target);
      observed.add(r);
      return forecastChoice(load,b,cmd,cleared);
    });
  };
  for(const row of scenario.actions){
    if(b.outcome)break;
    assert.equal(b.step+1,row.step);
    assert.equal(b.round,row.round);
    assert.equal(b.side,row.side);
    const cmd=lookup(A,b,row);
    assert(cmd,scenario.id+'/k'+b.step+': inny legalny rozkaz niż w scenariuszu.');
    if(b.side==='enemy')assert.deepEqual(A.choose(b),cmd,scenario.id+': inna decyzja AI.');
    const probes=visit();
    const attack=b.side==='player'&&cmd.type==='attack'?forecastChoice(load,b,cmd,cleared):null;
    const previous=A.unit(b,cmd.actor);
    const after=A.dispatch(b,cmd), current=A.unit(after,cmd.actor);
    if(current?.misses||cmd.type==='attack')cleared.delete(cmd.actor);
    else if(previous?.misses?.count&&cmd.type!=='attack'&&!current?.misses)cleared.set(cmd.actor,'po rozkazie '+cmd.type);
    states.push({row,cmd,b,after,probes,attack});
    b=after;
  }
  const finalProbes=b.outcome?[]:visit();
  if(prefix)assert.equal(observed.size,(scenario.probes??[]).length,scenario.id+': nie dotarliśmy do wszystkich prób ochrony.');
  if(scenario.outcome)assert.equal(b.outcome,scenario.outcome,scenario.id+': inny wynik scenariusza.');
  return {states,final:b,finalProbes};
}

const targets=(at,name)=>({selector:'[data-hex]',hex:at,name});
const actor=name=>({selector:'[data-pick]',name});
function wordsAt(snapshot){return snapshot.items.flatMap(x=>x.tokens.filter(y=>/^\p{L}+$/u.test(y)).map(lower));}
function hitCounts(xs){
  const roots=[...new Set(config.zakazane.map(x=>x.rdzen))], counts=Object.fromEntries(roots.map(k=>[k,0]));
  const examples={};
  for(const t of xs)for(const w of words(t)){
    const from=roots.find(k=>w.startsWith(k));
    if(from){
      counts[from]++;
      const seen=examples[from]??[];
      if(seen.length<5&&!seen.includes(w)){seen.push(w);examples[from]=seen;}
    }
  }
  return {total:Object.values(counts).reduce((a,b)=>a+b,0),counts,examples};
}
function screenState(records,snapshot,kind,id,previous){
  const tokens=wordsAt(snapshot);
  const n=snapshot.items.flatMap(x=>x.tokens.filter(y=>/^\p{Nd}+$/u.test(y))).length;
  const marker=snapshot.markers;
  return {id,kind,tokens,words:tokens.length,numbers:n,new:arrivals(previous,tokens).length,
    goal:Boolean(marker.cel?.length&&marker.licznik?.some(x=>numbers(x).length>=2)),
    turn:Boolean(marker.teraz?.length&&marker.nastepnie?.length),ending:marker.koniec?.join(' ')??'',
    longest:snapshot.textGroups.map(x=>{
      const sources=x.full?attributions(records,x.text):[];
      return {element:x.element,text:x.text,words:words(x.text).length,keys:sources.map(s=>({key:s.qualified,source:s.origin}))};
    })};
}
function proof(records,w,snapshot,hovered,cli){
  const key=config.rozpoznanie[w.kind]??[];
  const payload={n:w.count,bonus:w.bonus};
  const screenText=snap=>[...new Set([...(snap.markers.ochrona??[]),...texts(snap.textGroups).filter(t=>lineMatch(records,key,[t],payload))])];
  const before=screenText(snapshot),after=screenText(hovered),lines=cli.flatMap(s=>String(s).split('\n'));
  return {...w,before,after,cli:lines.filter(t=>lineMatch(records,[...key,...config.rozpoznanie.regula], [t],payload)),
    visible:!!lineMatch(records,key,before,payload),visibleHover:!!lineMatch(records,key,after,payload),
    visibleCLI:!!lineMatch(records,key,lines,payload),keys:key,hasText:key.some(k=>records.some(r=>r.key===k))};
}
async function selectActor(api,name,at){
  const b=await api.eval(photo.publicFrame);
  if(b.selected!==name){
    await api.click(await photo.point(api,actor(name),at));
    assert.equal((await api.eval(photo.publicFrame)).selected,name,at+': nie można wskazać właściwego aktora.');
  }
}
async function hoverEnemy(api,to,at){
  const p=await photo.point(api,targets(to.at,to.target),at);
  await api.hover(p);
  await photo.stable(api,at);
}
async function cleanPointer(api,tag){
  await api.hover(coord);
  await photo.stable(api,tag);
}
function order(A,b,c){
  return [c.type,c.actor,c.target?A.unit(b,c.target).at:c.to,c.parcel,c.trace].filter(Boolean).join(' ');
}
async function readBattle(api,load,cliCreate,scenario,config0,options={}){
  const A=load('../battle/core.cjs'),records=catalogue(load);
  const trace=nativeTrace(load,scenario,{prefix:scenario.id==='ochrona'});
  const cli=cliCreate({seed:config.seed,name:config0.title});
  const frames=[], choices=[],hover=[],cliTexts=[];
  const snap=()=>api.eval(browserText,[zoom]);
  let previous=[];
  const capture=(snapshot,kind,id)=>{
    const row=screenState(records,snapshot,kind,scenario.id+'/'+id,previous);
    previous=row.tokens;frames.push(row);return row;
  };
  const identify=async(w,kind)=>{
    const tag=scenario.id+'/R'+w.round+'/k'+w.step+'/'+w.actor+'→'+w.target;
    await selectActor(api,w.actor,tag);
    await api.click(await photo.point(api,targets(w.at,w.target),tag+': karta'));
    const opened=await api.eval(photo.publicFrame);
    assert.equal(opened.step,w.step,tag+': wybór zatwierdził rozkaz.');
    assert(opened.target?.includes(w.target),tag+': inna karta celu.');
    await cleanPointer(api,tag);
    const base=await snap();
    capture(base,'plansza','k'+w.step+'/'+kind+'/'+w.target);
    await hoverEnemy(api,w,tag);
    const over=await snap();
    const hoverAdded=arrivals(wordsAt(base),wordsAt(over));
    hover.push({id:tag,tokens:hoverAdded});
    cli.step('wybierz '+w.actor);
    const cliOutput=[...new Set([cli.step('wybierz '+w.at),cli.step('opis '+w.at)].filter(Boolean)
      .flatMap(s=>s.split('\n')).map(norm).filter(Boolean))];
    cliTexts.push(...cliOutput);
    const shown=proof(records,w,base,over,cliOutput);
    choices.push({...shown,scenario:scenario.id,probe:kind==='próba'});
  };
  const reset=async()=>{
    await api.click(await photo.point(api,{selector:'[data-bt="close"]'},'Zamknij podgląd bez rozkazu'));
    await cleanPointer(api,'Zamknięcie karty');
  };
  const readProbes=async(probes)=>{
    for(const p of probes){
      await identify(p,'próba');
      await reset();
      cli.step('close');
    }
  };
  await cleanPointer(api,'Ekran tytułowy');
  const title=await snap();
  if(options.title)capture(title,'start','start');
  else previous=wordsAt(title);
  await api.click(await photo.point(api,{selector:'[data-nj="solo-start"]'},'Początek pomiaru'));
  const first=await photo.nativeWait(api,0,'battle');
  assert(first.side==='player'&&first.round===1,'Pomiar nie zaczął się na pierwszej planszy gracza.');
  if(options.title){
    await cleanPointer(api,'Plansza startowa');
    const base=await snap(),target=config0.hover.enemy;
    await hoverEnemy(api,{at:target.hex,target:target.name},'Pierwsze najechanie');
    hover.push({id:'przeprawa/pierwsze-najechanie',initial:true,tokens:arrivals(wordsAt(base),wordsAt(await snap()))});
    await cleanPointer(api,'Zdejmij najechanie');
  }
  for(const {row,b,cmd,attack,after,probes} of trace.states){
    await readProbes(probes);
    if(row.side==='player'){
      // Capture the untouched board before any selection or pointing for this order.
      await cleanPointer(api,scenario.id+'/k'+b.step);
      capture(await snap(),'plansza','k'+b.step+'/'+row.type);
      cliTexts.push(cli.show());
      if(attack){
        await identify(attack,'atak');
        cli.step(order(A,b,cmd));
        await api.click(await photo.point(api,{selector:'[data-bt="attack"]'},'Zatwierdź zapisany atak'));
        await photo.nativeWait(api,row.step,after.outcome?'report':'battle');
      }else{
        cli.step(order(A,b,cmd));
        await selectActor(api,row.actor,scenario.id+'/k'+b.step);
        const button=row.type==='move'?{selector:'[data-hex]',hex:row.to}:row.type==='guard'?{selector:'[data-bt="guard"]'}:null;
        if(!button)throw Error('Scenariusz używa działania, którego nie odtwarza pomiar: '+row.type);
        await api.click(await photo.point(api,button,scenario.id+'/k'+b.step+': '+row.type));
        await photo.nativeWait(api,row.step,after.outcome?'report':'battle');
      }
    }else await photo.perform(api,row,Boolean(after.outcome));
    if(options.limit!==undefined&&after.step>=options.limit)return {frames,choices,hover,cliTexts};
  }
  await readProbes(trace.finalProbes);
  if(trace.final.outcome){
    await cleanPointer(api,scenario.id+'/koniec');
    capture(await snap(),trace.final.outcome,trace.final.outcome);
    cliTexts.push(cli.show());
  }
  return {frames,choices,hover,cliTexts};
}
async function measure({filename=html,load=loadG4(),cliCreate=create,scenarios,limit}={}){
  const reference=photo.readScenario();
  assert.equal(reference.seed,config.seed);
  const actual=scenarios??[...reference.scenarios,calibration];
  const out={frames:[],choices:[],hover:[],cliTexts:[]};
  for(const scenario of actual){
    const x=await photo.inChrome(filename,config.width,config.height,api=>readBattle(api,load,cliCreate,scenario,reference,
      {title:scenario.id==='przeprawa',limit}));
    for(const k of Object.keys(x))out[k].push(...x[k]);
  }
  return out;
}
const count=(xs,p)=>xs.filter(p).length;
function compute(raw,base){
  const {frames,hover,choices}=raw;
  const board=frames.filter(x=>x.kind==='plansza'),max=[...board].sort((a,b)=>b.words-a.words)[0];
  const first=frames.find(x=>x.kind==='start'), win=frames.find(x=>x.kind==='win'),loss=frames.find(x=>x.kind==='loss');
  const end=[win,loss];
  const S={A:count(choices,x=>x.kind==='dziala'),B:count(choices,x=>x.kind==='reset'),
    C:count(choices,x=>x.kind==='niska'),fresh:count(choices,x=>x.kind==='zero'),
    X:count(choices,x=>x.visible),Y:count(choices,x=>x.visibleHover),Z:count(choices,x=>x.visibleCLI),N:choices.length};
  const wordsSeen=sortedUnique(frames.flatMap(x=>x.tokens).concat(hover.flatMap(x=>x.tokens)));
  const B=base?compareWords(base.words,wordsSeen):null;
  const bad={screen:hitCounts(frames.flatMap(x=>x.tokens)),hover:hitCounts(hover.flatMap(x=>x.tokens)),cli:hitCounts(raw.cliTexts)};
  const O={A:count(board,x=>x.goal),B:count(board,x=>x.turn),N:board.length,C:count(end,x=>x?.ending)};
  return {S,wordsSeen,delta:B,bad,O,first,win,loss,max,H:hover.find(x=>x.initial)?.tokens.length??0,
    median:median(board.map(x=>x.words)),newMedian:median(board.map(x=>x.new))};
}
function lines(stats,base){
  const {S,O,bad,delta:B}=stats;
  const badRoots=Object.keys(bad.screen.counts).map(k=>k+': '+['screen','hover','cli']
    .map(channel=>bad[channel].counts[k]).join('/')).join(', ');
  return [
    'OCHRONA WIDOCZNA: wyborów ataku '+S.N+' (działa '+S.A+', wyzerowana '+S.B+', nie działa '+S.C+
      '); stan widać przed rozkazem: ekran bez najechania '+S.X+'/'+S.N+', ekran po najechaniu '+S.Y+'/'+S.N+
      ', tryb tekstowy '+S.Z+'/'+S.N+'.',
    'SŁOWA: start '+stats.first.words+', plansza mediana '+stats.median+' i najwięcej '+stats.max.words+' ('+stats.max.id+
      '), nowych na decyzję mediana '+stats.newMedian+', koniec '+stats.win.words+' (wygrana) i '+stats.loss.words+
      ' (porażka), po najechaniu na wroga '+stats.H+'.',
    'NOWE SŁOWA wobec bazy '+base.commit.slice(0,8)+': doszło '+B.added.length+' ('+
      (B.added.slice(0,20).join(', ')||'–')+'), zniknęło '+B.removed.length+'.',
    'ZAKAZANE: ekran bez najechania '+bad.screen.total+', po najechaniu '+bad.hover.total+', tryb tekstowy '+bad.cli.total+
      ' ('+badRoots+').',
    'NA WIERZCHU: cel z licznikiem '+O.A+'/'+O.N+', kolejka '+O.B+'/'+O.N+' (stany decyzji), przyczyna końca '+O.C+'/2.'
  ];
}
function reports(raw,stats,summary){
  const mdRow=row=>'| '+row.map(md).join(' | ')+' |';
  const fmt=(yes,x)=>x.length?(yes?'widać: ':'nie komunikuje stanu: ')+x.join(' • '):'–';
  const safety=['# Ochrona przed rozkazem','',
    'Licznik forecast z battle/impact.cjs, nie z tekstu. '+stats.S.fresh+' kwalifikujących się wyborów ma count=0 bez wykazanego resetu; wchodzą do N, nie do B.','',
    '| Scenariusz, runda, krok | Kto | Cel | Stan | count | eligible | bonus | Przed najechaniem | Po najechaniu | Tryb tekstowy |',
    '|---|---|---|---|---:|---|---:|---|---|---|',
    ...raw.choices.map(r=>mdRow([r.scenario+' R'+r.round+'/k'+r.step+(r.probe?' (próba)':''),r.actor,r.target+' '+r.at,
      kindNames[r.kind]+(r.resetReason?' ('+r.resetReason+')':'')+(r.hasText?'':' · brak tekstu w grze'),
      r.count,r.eligible,r.bonus,fmt(r.visible,r.before),fmt(r.visibleHover,r.after),fmt(r.visibleCLI,r.cli)]))];
  const longest=raw.frames.flatMap(f=>f.longest.map(x=>({...x,id:f.id}))).sort((a,b)=>b.words-a.words);
  const top=[...new Map(longest.map((x,i)=>[x.text,{i,x}]).reverse()).values()].sort((a,b)=>a.i-b.i).slice(0,10).map(x=>x.x);
  const wordReport=['# Słowa i liczby','',...summary,'',
    '| Stan | Słowa | Liczby | Nowe słowa | Cel i licznik | Teraz i potem | Przyczyna końca |','|---|---:|---:|---:|---|---|---|',
    ...raw.frames.map(r=>mdRow([r.id,r.words,r.numbers,r.new,r.goal?'tak':'–',r.turn?'tak':'–',r.ending||'–'])),'',
    '| Stan | Element | Klucz i źródło | Słowa | Tekst |','|---|---|---|---:|---|',
    ...top.map(x=>mdRow([x.id,x.element,x.keys.map(k=>k.key+' ('+k.source+')').join('; ')||'–',x.words,x.text])),'',
    'Trafienia według rdzenia (kanały: ekran / tylko dodane po najechaniu / CLI):',
    ...Object.entries(stats.bad).map(([k,x])=>'- '+k+': '+Object.entries(x.examples).map(([r,vals])=>r+' → '+vals.join(', ')).join('; '))];
  return {'ochrona.md':safety.join('\n')+'\n','slowa.md':wordReport.join('\n')+'\n'};
}
async function main(argv){
  assert(argv.length===0||argv[0]==='--baza'&&argv.length<=2,'Użycie: npm run widocznosc:przeprawa albo npm run widocznosc:baza -- [pełny SHA bazy]');
  const time=performance.now(), hash=photo.buildExact(),raw=await measure();
  assert.equal(digest(fs.readFileSync(html)),hash,'HTML zmienił się w trakcie pomiaru.');
  if(argv[0]==='--baza'){
    const commit=argv[1]??execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim();
    assert(/^[a-f0-9]{40}$/.test(commit),'Baza wymaga pełnego SHA commitu.');
    fs.writeFileSync(baselinePath,JSON.stringify({schema:1,commit,seed:config.seed,words:compute(raw,null).wordsSeen},null,2)+'\n');
    return;
  }
  const base=JSON.parse(fs.readFileSync(baselinePath,'utf8'));
  assert(base.schema===1&&base.seed===config.seed&&/^[a-f0-9]{40}$/.test(base.commit)&&
    JSON.stringify(base.words)===JSON.stringify(sortedUnique(base.words)),'Niezgodna baza słownika.');
  const stats=compute(raw,base),summary=lines(stats,base);
  fs.mkdirSync(outDir,{recursive:true});
  for(const [file,body] of Object.entries(reports(raw,stats,summary)))fs.writeFileSync(join(outDir,file),body);
  fs.writeFileSync(join(outDir,'wynik.json'),JSON.stringify({schema:1,hash,summary,raw},null,2)+'\n');
  summary.forEach(x=>console.log(x));
  console.log('Czas widoczności: '+((performance.now()-time)/1e3).toFixed(2)+' s.');
}
if(require.main===module)main(process.argv.slice(2)).catch(e=>{console.error('Błąd widoczności: '+e.stack);process.exitCode=1;});
module.exports={words,numbers,arrivals,compareWords,median,phrase,catalogue,browserText,forecastChoice,
  nativeTrace,hitCounts,screenState,proof,readBattle,measure,compute,lines,reports,config,calibration};
