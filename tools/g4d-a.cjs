#!/usr/bin/env node
'use strict';
const readline=require('node:readline');
const {loadG4,startFord}=require('./przeprawa-runtime.cjs');
function session(load,seed=36){
  const A=load('../battle/core.cjs'),C=load('../battle/convoy.cjs'),H=load('../battle/busy-hands.cjs');
  let state=H.start(startFord(load,{seed,name:'Zajęte ręce'}).battle);
  const name=id=>A.unit(state,id)?.name??id;
  function choices(){return A.legal(state);}
  const safe=c=>c.type==='lead'?'prowadzi rodzinę '+c.group+' na '+c.to+' i kończy kolej bez osłony i bez ciosu':
    c.type==='coverAlly'?'osłania '+name(c.target)+' i kończy kolej; może przyjąć na siebie legalny cios':
    c.type==='guard'?'osłania siebie i kończy kolej':
    c.type==='attack'?'atakuje '+name(c.target):c.type==='rescue'?'ratuje '+name(c.target):
    c.type==='disengage'?'odchodzi na '+c.to+' i kończy kolej':
    c.type==='return'?'wraca na '+c.to:
    c.type==='move'?'idzie na '+c.to+' i zachowuje czynność':
    c.type==='pasteMove'?'idzie na '+c.to+' ze śladem i zachowuje czynność':c.type==='retreat'?'odwrót':c.type;
  function event(e){
    switch(e.type){
    case 'familyStep':case 'familyCross':return 'Rodzina '+e.no+' przeszła z '+e.from+' na '+e.to+(e.type==='familyCross'?' i dotarła na brzeg.':'.');
    case 'familyPrepare':return 'Rodzina '+e.no+' przygotowuje przejście przez nurt przy '+e.to+'.';
    case 'familyInterrupted':return 'Cios w '+name(e.actor)+' przerwał prowadzenie rodziny '+e.no+'.';
    case 'familyWait':return 'Rodzina '+e.no+' nadal stoi na '+e.at+'.';
    case 'attack':return name(e.actor)+' atakuje '+name(e.target)+': '+({full:'trafienie',graze:'muśnięcie',miss:'pudło'})[e.hit]+
      ', '+(e.effect?.hp??0)+' punktów życia, '+(e.effect?.armor??0)+' punktów pancerza'+(e.effect?.down?', upadek.':'.');
    case 'rescue':return name(e.actor)+' ratuje '+name(e.target)+'.';
    case 'move':case 'disengage':return name(e.actor)+' przechodzi na '+e.to+'.';
    case 'lead':return name(e.actor)+' prowadzi rodzinę '+e.group+' w stronę pola '+e.to+'.';
    case 'coverAlly':return name(e.actor)+' osłania '+name(e.target)+'.';
    case 'fordReserve':return name(e.actor)+' wchodzi na planszę przy '+e.to+'.';
    default:return '';
    }
  }
  function show(){
    const b=state;
    if(b.outcome){
      const r=A.result(b);
      return 'Koniec w rundzie '+r.rounds+'. Na brzeg dotarło '+r.progress.done+' z '+r.progress.total+' rodzin.\n'+
        r.units.map(u=>name(u.id)+': '+(u.dead?'nie przeżył':'przeżył, punkty życia: '+u.hp)+'.').join('\n');
    }
    const units=b.units.filter(u=>u.at);
    const groups=C.preview(b);
    const phase=b.active?' Pozostała czynność osoby '+name(b.active)+'.':'';
    return ['Zajęte ręce. Runda '+b.round+' z 8. Na brzegu '+b.progress.done+' z '+b.progress.total+' rodzin.'+phase,
      ...units.map(u=>u.at+' '+u.name+' ('+(u.side==='enemy'?'rabuś':'najemnik')+'): '+u.hp+' punktów życia, '+u.equipment.durability+
        ' pancerza'+(u.hp===0?', leży':u.ready?', gotowy':', zakończył kolej')+(u.guarding?', osłania się':'')+'.'),
      ...groups.map(g=>{const paths=g.choices.filter(c=>!c.reason||c.reason==='escort'||c.reason==='enemy');
        const guide=b.hands.guides.find(x=>x.no===g.no);
        return 'Rodzina '+g.no+' stoi na '+g.at+'. '+paths.map(x=>x.reason==='enemy'?'Przejście na '+x.at+' zagradza '+name(x.foe)+'.':
          !x.reason?'Krok na '+x.at+' jest możliwy.':'Może iść na '+x.at+' z przewodnikiem.').join(' ')+
          (guide?' '+name(guide.actor)+' prowadzi ją w stronę '+guide.to+'; krok możliwy na koniec rundy.':'');}),
      ...choices().map((c,i)=>(i+1)+'. '+(c.actor?name(c.actor)+' ':'')+safe(c)+
        (b.hands.guides.some(g=>g.actor===c.actor)?' (przerywa bieżące prowadzenie tej osoby)':''))
    ].join('\n');
  }
  function order(i){
    const c=choices()[i-1];if(!c)throw Error('Nie ma takiego numeru rozkazu.');
    const replies=[];
    function execute(cmd){
      const before=state;state=A.dispatch(state,cmd);
      // The battle log may trim to 128; retain the per-command suffix without
      // guessing ownership from the next rendered state.
      let cut=0,max=Math.min(before.feed.length,state.feed.length);
      for(let n=max;n>=0;n--)if(JSON.stringify(before.feed.slice(before.feed.length-n))===JSON.stringify(state.feed.slice(0,n))){cut=n;break;}
      replies.push(...state.feed.slice(cut).map(event).filter(Boolean));
    }
    execute(c);
    while(state.side==='enemy'&&!state.outcome)execute(A.choose(state));
    return replies.join('\n');
  }
  return {show,order,choices,get state(){return state;}};
}
function run(){
  const argv=process.argv.slice(2),i=argv.indexOf('--seed');
  if(argv.includes('--help')){console.log('node tools/g4d-a.cjs --seed 36 [--batch]');return;}
  const seed=i<0?36:Number(argv[i+1]),g=session(loadG4(),seed),batch=argv.includes('--batch');
  const rl=readline.createInterface({input:process.stdin,output:process.stdout,terminal:!batch&&process.stdout.isTTY});
  console.log('Wpisz numer rozkazu, „stan” albo „wyjdz”.');console.log(g.show());
  rl.on('line',raw=>{const x=raw.trim().toLowerCase();
    if(x==='wyjdz'||x==='exit'){rl.close();return;}
    if(x==='stan'||x===''){console.log(g.show());return;}
    try{const n=Number(x);if(!Number.isInteger(n))throw Error('Podaj numer rozkazu albo „stan”.');
      const messages=g.order(n);if(messages)console.log(messages);console.log(g.show());}
    catch(e){console.error(e.message||e);}
  });
}
if(require.main===module)run();
module.exports={session};
