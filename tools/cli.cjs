#!/usr/bin/env node
'use strict';
// Plain-text controls for the exact campaign, AI and combat shipped in this folder.
const fs=require('node:fs'),crypto=require('node:crypto'),readline=require('node:readline');
const {surface,interactiveSurface,event,media,text,one,safe,terrain,publicItems,describeNode}=require('./console-view.cjs');
const pl=require('../app/pl.json');
const usage=[
 'Najemnicy • Node.js 22+ • offline',
 'node tools/cli.cjs --seed 246013 --name "Srebrny Bród"',
 'node tools/cli.cjs --load "kampania.json"',
 'node tools/cli.cjs --przeprawa --seed 36 [--batch] [--oferta ID]   (G4: bez kampanii, domyślne ziarno 36)',
 'Opcje: --fixed (osada stała) · --free (bez ugód) · --batch (stdin, bez automatycznych opisów).',
 'stan | rozkazy | dymki | instrukcja '+Object.keys(pl.helpNav).join('|')+' | ksiega',
 'Wpisz numer z listy lub tekst przed „ : ”. D3 to kliknięcie (możliwy ruch). Podgląd bez ruchu: ?D3 lub opis D3.',
 'Czas płynie tylko na polecenie: tick 1 (gdy włączony), step (w pauzie), dojazd (do pierwszego postoju).',
 'zapisz nowy-plik.json (poza bitwą) | pomoc | wyjdz'
].join('\n');
const fordHelp=Object.freeze([
 'stan — pokaż bieżący ekran bitwy.',
 'rozkazy — pokaż pełną listę poleceń, w tym niedostępne z podaną przyczyną.',
 'dymki — pokaż etykiety, opisy i podpowiedzi z ekranu.',
 'opis D3 — wskaż pole bez ruchu i pokaż jego podpowiedź.',
 '?D3 — skrót polecenia opis D3.',
 'instrukcja battle — pokaż instrukcję walki.',
 'wybierz F3 albo wybierz Rudy — kliknij pole albo wskazaną postać bez wydawania rozkazu.',
 'wyjdz — zamknij tryb tekstowy.'
]);
function create({load,name='Srebrny Bród',seed=crypto.randomBytes(4).readUInt32LE(),fixed=false,free=false}={}){
 if(!load&&(!Number.isInteger(seed)||seed<0||seed>4294967295))throw Error('Ziarno: 0–4294967295.');
 const F=require('../app/flow.cjs'),B=require('../campaign/core.cjs');
 const init={name,seed,homeMode:fixed?'fixed':'mobile',stewardship:!free};
 init.settlement='crew';
 return createSession(load?F.recover(fs.readFileSync(load,'utf8')):F.open(B.create(init)));
}
function createSession(initial,load=require,solo=false){
 const F=load('../app/flow.cjs'),B=load('../campaign/core.cjs'),A=load('../battle/core.cjs');
 const cv=load('../campaign/view.cjs'),bv=load('../battle/view.cjs'),lane=load('../battle/escort-view.cjs');
 const {ledger}=load('../app/book.cjs'),{guide}=load('../app/help.cjs');
 const {jobsPanel,jobsAction}=load('../platform/jobs-panel.cjs');
 const {schedule}=load('../platform/schedule.cjs');
 const {renderDeck}=load('../platform/view.cjs'),pl=load('../app/pl.json');
 const briefing=load('../app/briefing.cjs'),quay=load('../campaign/quay.cjs');
 const bWords=solo?load('../battle/pl.json'):null;
 const fordSolo=solo?load('../app/solo.cjs'):null;
 const fordDecision=fordSolo?.fordDecision;
 const firstFordFacts=()=>g.battle?.offerId==='first-ford'?fordDecision:null;
 const battleMedia=solo?{...media,icon:()=>''}:media;
 let g=initial,ui={},confirm=null,notice='',choices=[],disabled=[],view,previewOnly=false,wouldOrder=false;
 function send(cmd){
   if(previewOnly){wouldOrder=true;return false;}
   let next=F.transition(g,cmd,true);
   while(next.battle?.side==='enemy')next=F.transition(next,A.choose(next.battle),true);
   if(!!g.battle!==!!next.battle)ui={};
   g=next;return true;
 }
 // Group the same one-hour clock commands; never resume through a decision or warning.
 function advanceUntil(){
   const c=g.campaign;
   if(c.paused||c.pending||c.report)return;
   const times=[c.travel,c.home?.travel].filter(Boolean).map(t=>t.duration-t.elapsed);
   const due=quay.dueHere(c);
   if(Number.isFinite(due))times.push(due);
   if(g.rallyUntil)times.push(g.rallyUntil-c.hour);
   if(times.length)return Math.min(...times);
 }
 function dojazd(){
   const duration=advanceUntil(),start=g.campaign.hour;
   if(!(duration>0))throw Error('Najpierw włącz czas w drodze lub wybierz godzinę zbiórki.');
   const old=g;
   try{
     for(let h=0;h<duration;h++){
       const before=g.campaign;
       send({type:'tick',hours:1});
       const c=g.campaign;
       if(c.paused||c.arrears!==before.arrears||c.hour!==before.hour+1||!advanceUntil())break;
     }
   }catch(err){g=old;throw err;}
   notice='Godz. '+start+' → '+g.campaign.hour+(g.campaign.paused?' • pauza':'');
 }
 function draw(){
   const b=g.battle,c=g.campaign;
   view=solo?interactiveSurface():surface();choices=[];disabled=[];
   const api={...battleMedia,renderDeck,schedule,jobsPanel,jobsAction,rallyUntil:g.rallyUntil,reportLine:r=>briefing.line(g,r),retreatLines:()=>F.retreatLines(g),ui,send,render(){},toast:s=>{notice=s;},confirm:(question,yes)=>{confirm={question,yes};}};
   if(confirm){
     add('tak',pl.confirm,()=>{const yes=confirm.yes;confirm=null;yes();});
     add('nie',pl.cancel,()=>{confirm=null;});return;
   }
   (b?bv:cv).render(view,b||c,api);
   firstFordFacts()?.stripForecast?.(view);
   if(solo&&!b){
     // The standalone HTML removes campaign navigation and the next contracts
     // from its report. Keep the same public report, without those controls.
     fordSolo.trimReport(view);
     return;
   }
   if(b){
     const click=e=>solo?e.dispatch('click',true):e.onclick(event(e));
     const available=solo&&b.side!=='player'?[]:A.legal(b);
     const due=actor=>load('../battle/busy-hands.cjs').leadTiming(b,A.unit(b,actor));
     for(const e of view.querySelectorAll('[data-pick]')){
       if((!solo||b.side==='player')&&A.actors(b).some(u=>u.id===e.dataset.pick)){
         add('pick '+e.dataset.pick,solo?(e.querySelector('b')?.textContent??e.textContent):e.textContent,()=>click(e));
       }
     }
     for(const e of view.querySelectorAll('[data-hex]')){
       if(e.attrs.role!=='button'||solo&&b.side!=='player')continue;
       const id=e.dataset.hex;
       const move=e.attrs.class.split(' ').includes('bt-open');
       const mode=move?(ui.btPaste?'Ruch z zaprawą (potwierdź)':'Ruch od razu'):b.units.some(u=>u.at===id&&u.hp>0&&u.side==='enemy')?'Wskaż wroga (nie atak)':'Wybór postaci';
       add(id,solo?e.dataset.hint:mode+' · '+e.dataset.hint,()=>click(e));
       choices[choices.length-1].mode=mode;
     }
     for(const e of view.querySelectorAll('[data-bt]')){
       const d=e.dataset;
       const id=[d.bt,d.id,d.parcel,d.trace,d.group,d.to].filter(Boolean).join(' ');
       if(e.disabled){
         if(solo)disabled.push([...new Set([one(e.textContent),...describeNode(e)])].filter(Boolean).join(' · '));
         continue;
       }
       let label=e.textContent||e.attrs['aria-label'];
       if(!solo&&d.response)label+=' · '+d.response;
       if(!solo&&d.trace&&d.bt==='return'){
         const cmd=available.find(x=>x.trace===d.trace&&x.type==='return'&&x.actor===(A.actors(b).find(u=>u.id===ui.btSelected)||A.actors(b)[0])?.id);
         const preview=cmd&&lane.project(b,A.unit(b,cmd.actor),cmd,lane.steps(b));
         label+=[e.attrs.title,preview?.detail].filter(Boolean).map(t=>' · '+t).join('');
       }
       add(id,label,()=>click(e));
     }
     const team=F.standDown(b);
     if(team.length&&!ui.btTarget&&!ui.btPaste&&!ui.btLog)add('guard-all',pl.standDown+' ('+team.length+') · '+pl.standHint+' '+team.map(u=>u.name).join(', '),()=>send({type:'guardRemaining',round:b.round,step:b.step}));
     choices.forEach(x=>{x.panel=true;});
     for(const cmd of available){
       const dest=cmd.target?A.unit(b,cmd.target)?.at:cmd.to;
       const id=[cmd.type,cmd.actor,dest,cmd.parcel,cmd.trace].filter(Boolean).join(' ');
       if(b.hands&&(cmd.type==='lead'||cmd.type==='coverAlly')){
         const label=cmd.type==='lead'?'Prowadź rodzinę '+cmd.group+' na '+cmd.to+' (runda '+due(cmd.actor)+')':'Osłoń: '+A.unit(b,cmd.target)?.name;
         add([cmd.type,cmd.actor,cmd.group,cmd.to,cmd.target].filter(Boolean).join(' '),label,()=>send(cmd));
         continue;
       }
       if(id==='retreat')continue; // existing button supplies confirmation and warnings
       if(cmd.type==='pasteMove'){
         const title=solo?(bWords.pasteToggle||view.querySelector('[data-bt="paste-toggle"]')?.textContent):'Zaprawa • '+dest;
         if(!title)continue;
         add(id,title,()=>{
           ui.btSelected=cmd.actor;ui.btPaste=true;ui.btLog=false;ui.btTarget=null;
           draw();const e=view.querySelectorAll('[data-hex]').find(n=>n.dataset.hex===dest);
           click(e);
         });
         continue;
       }
       const to=cmd.target?A.unit(b,cmd.target).name:dest;
       const sceneLabel=bWords?.[{guard:'guard',attack:'strike',move:'steps',disengage:'release',rescue:'rescue'}[cmd.type]];
       if(solo){
         const button=sceneLabel?null:view.querySelectorAll('[data-bt]').find(e=>{
           const d=e.dataset;
           return !e.disabled&&d.bt===cmd.type&&
             (!cmd.trace||d.trace===cmd.trace)&&(!cmd.parcel||d.parcel===cmd.parcel)&&
             (d.id===cmd.target||!d.id&&(!cmd.target||ui.btTarget===cmd.target));
         });
         const title=sceneLabel?sceneLabel.replace(/\{name\}/g,to??'').replace(/\{to\}/g,to??''):
           one(button?.textContent||button?.attrs['aria-label']||'');
         // Do not print an internal type as a label when the window supplies none.
         if(title)add(id,title,()=>send(cmd));
       }else add(id,[A.unit(b,cmd.actor)?.name,plForType(cmd.type),to].filter(Boolean).join(' · '),()=>send(cmd));
     }
   }else{
     for(const e of view.querySelectorAll('[data-cp-action]')){
       if(e.disabled)continue;
       const d=e.dataset;
       add([d.cpAction,d.cpId].filter(Boolean).join(' '),[e.textContent||e.attrs['aria-label'],d.cuShift].filter(Boolean).join(' · '),()=>e.onclick(event(e)));
     }
     const deck=view.deck;
     if(deck){
       for(const e of deck.parts){
         if(e.disabled)continue;
         const d=e.dataset;
         if(e.option){
           add('trip '+e.value,e.textContent,()=>{
             const sel=elementForTrip(e.value);
             deck.onchange(event(sel));
           });continue;
         }
         const key=d.cell?'cell '+d.cell:[d.deck,d.kind].filter(Boolean).join(' ');
         if(key)add(key,e.attrs['aria-label']||e.textContent,()=>deck.onclick(event(e)));
       }
     }
     if(c.paused&&!c.report&&(!c.undertaking||c.travel))add('step',pl.step,()=>send({type:'waitHour'}));
     if(!c.paused)add('tick 1',pl.step,()=>send({type:'tick',hours:1}));
     const until=advanceUntil();
     if(until>0)add('dojazd','Do pierwszego postoju lub ostrzeżenia · najwyżej '+until+' h',dojazd);
   }
 }
 function add(key,label,run){
   if(!choices.some(x=>x.key===key))choices.push({key,label:one(label||key),run});
 }
 function decisionLines(reference=''){
   const b=g.battle;
   if(!firstFordFacts()||!b||b.side!=='player'||confirm)return [];
   const actors=A.actors(b), actor=actors.find(u=>u.id===ui.btSelected)??actors[0];
   if(!actor)return [];
   const legal=A.legal(b), ref=one(reference).toLowerCase();
   const matching=legal.filter(c=>c.actor===actor.id);
   const y=matching.find(c=>c.to?.toLowerCase()===ref&&
     (ui.btPaste?c.type==='pasteMove':c.type!=='pasteMove'))??
     matching.find(c=>c.type==='guard'&&['guard','osłoń się','osłona'].includes(ref))??
     matching.find(c=>c.type==='rescue'&&[c.target,A.unit(b,c.target)?.name,A.unit(b,c.target)?.at]
       .some(v=>v&&v.toLowerCase()===ref))??
     (['attack','atak','atakuj'].includes(ref)&&ui.btTarget?matching.find(c=>c.type==='attack'&&c.target===ui.btTarget):null);
   const model=fordDecision.describe(b,legal,{actor:actor.id,command:y??null});
   if(!model)return [];
   const {availability,cost,risk}=fordDecision.lines(model,b);
   return [...new Set([availability,cost,risk].filter(Boolean))];
 }
 function show(){
   if(confirm){
     const question=confirm.question.split('\n').map(one).join('\n');
     return (solo?pl.confirm+'\n':'')+question+(solo?'\n'+pl.cancel:'')+'\n[tak / nie]';
   }
   const a=g.battle;
   const top=pl.game+' • '+g.campaign.name+(solo?'':' • '+pl.seed+': '+g.campaign.seed);
   if(!a){
     if(!solo)return top+'\n'+view.words+'\n['+(g.campaign.paused?'pauza':'czas: tick 1')+']';
     const report=g.campaign.completed.find(x=>x.battleId===g.campaign.report);
     const question=report?.offerId==='first-ford'?'Czy miałeś decyzję inną niż „atakuj najbliższego”?':'';
     return [top,view.words,question].filter(Boolean).join('\n');
   }
   return [top,terrain(view),view.words,...decisionLines()].join('\n');
 }
 function commands(full=true,{includeDecision=true}={}){
   const list=choices.map((x,i)=>String(i+1).padStart(2)+'. '+x.key+' : '+x.label);
   const unavailable=disabled.filter(Boolean).map(label=>'— [niedostępne] '+label);
   if(full||!g.battle||confirm)return [...list,...unavailable,...(includeDecision?decisionLines():[])].join('\n');
   const visible=choices.map((x,i)=>[x,i]).filter(([x])=>x.panel&&!/^[A-I][1-7]$/.test(x.key));
   const field=new Map();
   for(const x of choices.filter(o=>o.mode)){
     if(!field.has(x.mode))field.set(x.mode,[]);
     field.get(x.mode).push(x.key);
   }
   const groups=Array.from(field,([mode,ids])=>mode+': '+ids.join(' '));
   return [...visible.map(([,i])=>list[i]),...groups,...unavailable,...(includeDecision?decisionLines():[]),'?D4: tylko opis. D4: kliknięcie. Pełna lista: rozkazy'].join('\n');
 }
 function save(filename){
   if(solo)throw Error('Pierwsza przeprawa nie tworzy zapisu kampanii.');
   if(g.battle||confirm)throw Error(pl.battleSave);
   if(!filename||!filename.toLowerCase().endsWith('.json'))throw Error('Użyj: zapisz nowy-plik.json');
   const raw=B.exportSave(g.campaign);
   F.recover(raw);
   try{fs.writeFileSync(filename,raw,{flag:'wx',mode:0o600});}
   catch(err){throw Error(err.code==='EEXIST'?'Plik istnieje. Użyj nowej nazwy.':'Nie można zapisać pliku.');}
   return 'Zapisano: '+filename;
 }
 function hoverItems(node){
   view.startTrace();
   try{
     node.dispatch('pointerover',true);node.dispatch('pointerenter');
     node.dispatch('mouseover',true);node.dispatch('mouseenter');
     firstFordFacts()?.stripForecast?.(view);
     return view.drainTrace().filter(n=>!n.matches('.bt-grid')).flatMap(n=>publicItems(n,{visibleText:true}));
   }finally{
     node.dispatch('pointerout',true);node.dispatch('pointerleave');
     node.dispatch('mouseout',true);node.dispatch('mouseleave');
     firstFordFacts()?.stripForecast?.(view);
     view.drainTrace();
   }
 }
 function fordHints(actionPreviews=false){
   const b=g.battle, team=b?F.standDown(b):[];
   const shell=b?[pl.fast,pl.help,pl.close]:[];
   if(team.length&&!ui.btTarget&&!ui.btPaste&&!ui.btLog){
     shell.push(pl.standDown+' ('+team.length+')',pl.standHint+' '+team.map(u=>u.name).join(', '));
   }
   const menu=view.querySelectorAll('[data-bt]').filter(n=>!n.disabled).flatMap(n=>{
     const hints=hoverItems(n);
     if(actionPreviews&&(n.dataset.bt==='guard'||n.dataset.bt==='attack'&&ui.btTarget)){
       hints.push(...decisionLines(n.dataset.bt));
     }
     return hints;
   });
   return [...new Set([...publicItems(view,{visibleText:true}),...shell,...menu].map(one).filter(Boolean))];
 }
 function targets(reference){
   const target=one(reference).toLowerCase();
   if(!target)return [];
   const cells=view.querySelectorAll('[data-hex]');
   const coord=cells.find(n=>n.dataset.hex.toLowerCase()===target);
   if(coord)return [coord];
   const named=[...view.querySelectorAll('[data-pick],[data-unit]'),...cells];
   return named.filter(n=>[n.dataset.pick,n.dataset.unit,
     n.querySelector(n.hasAttribute('data-hex')?'.bt-name':'b')?.textContent,
     n.getAttribute('aria-label')?.split(' • ')[0]
   ].some(v=>v&&one(v).toLowerCase()===target));
 }
 function inspect(reference){
   let refs=targets(reference);
   const action=one(reference).toLowerCase();
   if(!refs.length&&firstFordFacts()){
     const type=['guard','osłoń się','osłona'].includes(action)?'guard':
       ['attack','atak','atakuj'].includes(action)&&ui.btTarget?'attack':null;
     const button=type?view.querySelector('[data-bt="'+type+'"]'):null;
     if(button&&!button.disabled)refs=[button];
   }
   if(!refs.length)throw Error('Nie ma tego pola.');
   const rows=[];
   for(const node of refs){
     rows.push(...describeNode(node),...hoverItems(node));
   }
   rows.push(...decisionLines(reference));
   const unique=[...new Set(rows)];
   return unique.filter(line=>line&&!unique.some(other=>other.length>line.length&&other.includes(line))).join('\n');
 }
 function selectTarget(reference){
   const node=targets(reference)[0];
   if(!node||node.disabled)throw Error('Niedostępny rozkaz. Wpisz: rozkazy');
   const initial=new Set(fordHints()),before=structuredClone(ui),modal=confirm;
   previewOnly=true;wouldOrder=false;notice='';
   try{node.dispatch('click',true);}finally{previewOnly=false;}
   if(wouldOrder){
     ui=before;confirm=modal;draw();
     throw Error('Niedostępny rozkaz. Wpisz: rozkazy');
   }
   draw();
   const changed=fordHints().filter(x=>!initial.has(x));
   return [show(),notice,...changed].filter(Boolean).join('\n');
 }
 function step(line){
   const raw=line.trim(),key=one(raw).toLowerCase();
   if(['stan','state','s'].includes(key))return show();
   if(['rozkazy','orders','legal','r'].includes(key))return commands();
   if(['pomoc','help','?'].includes(key))return solo?fordHelp.join('\n'):usage;
   if(solo&&['wyjdz','wyjdź','quit','exit'].includes(key))return null;
   if(solo&&key==='dymki'&&!confirm)return fordHints(true).join('\n');
   if(solo&&g.battle&&!confirm&&(key.startsWith('opis ')||/^\?\s*[a-i][1-7]$/.test(key)))return inspect(raw.replace(/^(?:opis\s+|\?\s*)/i,''));
   if(solo&&g.battle&&!confirm&&key.startsWith('wybierz '))return selectTarget(raw.slice(8));
   if(key==='dymki'&&!confirm)return [...new Set([view,...(view.deck?[view.deck]:[])].flatMap(v=>[...v.innerHTML.matchAll(/\stitle="([^"]+)"/g)].map(m=>one(text(m[1])))))].join('\n');
   if((key.startsWith('opis ')||/^\?\s*[a-i][1-7]$/.test(key))&&g.battle&&!confirm){
     const hex=key.replace(/^(?:opis |\?\s*)/,'');
     const e=view.querySelectorAll('[data-hex]').find(x=>x.dataset.hex.toLowerCase()===hex);
     if(!e)throw Error('Nie ma tego pola.');
     return one(e.attrs['aria-label']||e.dataset.hint);
   }
   if(solo&&!confirm&&g.battle&&key==='instrukcja battle'){
     return briefing.sections(g,true,F.retreatLines).map(([title,body])=>one(title)+'\n'+one(body)).join('\n\n');
   }
   if(!solo&&!confirm&&key.startsWith('instrukcja ')&&Object.hasOwn(pl.helpNav,key.slice(11))){
      return text(guide(key.slice(11),media,g.campaign.growth,!!g.campaign.home.jobs,g));
   }
   if(!solo&&(key==='ksiega'||key==='księga')&&!g.battle&&g.campaign.completed.length)return text(ledger(g.campaign,media));
   if(/^zapisz\s|^save\s/i.test(raw))return save(raw.replace(/^\S+\s+/,'').replace(/^"(.*)"$/,'$1'));
   const found=/^[0-9]+$/.test(key)?choices[Number(key)-1]:choices.find(o=>o.key.toLowerCase()===key);
   if(!found)throw Error('Niedostępny rozkaz. Wpisz: rozkazy');
   notice='';const old=structuredClone(ui);
   try{found.run();}catch(e){ui=old;draw();throw e;}
   draw();return notice||(confirm?show():null);
 }
 draw();return {show,commands,step,save};
}
function elementForTrip(value){return {value,matches:k=>k==='[data-deck-trip]'};}
function plForType(type){
 return {guard:'Osłona',attack:'Atak',move:'Ruch',disengage:'Odejście',return:'Powrót',rescue:'Ratunek',pickup:'Podniesienie',relay:'Wolna ręka',handoff:'Przekazanie',deliver:'Oddanie',relieve:'Zmiana warty'}[type]||type;
}
function options(args){
 const out={};
 for(let i=0;i<args.length;i++){
   const key=args[i].slice(2);
   if(['fixed','free','batch','help','przeprawa'].includes(key)&&args[i].startsWith('--'))out[key]=true;
   else if(['name','seed','load','oferta'].includes(key)&&args[i].startsWith('--')&&args[i+1]){
     if(key==='seed'&&!/^\d+$/.test(args[i+1]))throw Error('Nieprawidłowe ziarno.');
     out[key]=key==='seed'?Number(args[++i]):args[++i];
   }else throw Error('Nieznana lub niepełna opcja. Użyj --help.');
 }
 if(out.oferta&&!out.przeprawa)throw Error('--oferta wymaga --przeprawa.');
 if(out.przeprawa&&(out.load||out.fixed||out.free))throw Error('--przeprawa nie łączy się z --load, --fixed ani --free.');
 if(out.load&&Object.keys(out).some(k=>!['load','batch','help'].includes(k)))throw Error('Zapis zawiera własne ziarno i ustawienia.');
 return out;
}
async function main(){
 const flags=options(process.argv.slice(2)),write=x=>process.stdout.write(safe(x)+'\n');
 if(flags.help){write(usage);return;}
 const s=flags.przeprawa?require('./przeprawa.cjs').createFord(flags):create(flags);
 const rl=readline.createInterface({input:process.stdin,crlfDelay:Infinity,terminal:false});
 const screen=()=>{write(s.show());write(s.commands(false,{includeDecision:false}));write('stan • rozkazy • pomoc • wyjdz');};
 if(!flags.batch)screen();
 for await(const line of rl){
   const k=line.trim().toLowerCase();
   if(!k||k.startsWith('#'))continue;
   if(['wyjdz','wyjdź','quit','exit'].includes(k))break;
   try{
     const reply=s.step(line);
     if(reply!==null)write(reply);
     else if(!flags.batch)screen();
   }catch(e){
     write('Błąd: '+(e.code&&e.message!==e.code?e.message:e.code||e.message));
     if(flags.batch){process.exitCode=1;break;}
   }
 }
 rl.close();
}
module.exports={create,createSession,fordHelp};
if(require.main===module)main().catch(e=>{
 process.stderr.write('Błąd: '+safe(e.code==='ENOENT'?'Nie znaleziono pliku.':e.message)+'\n');process.exitCode=1;
});
