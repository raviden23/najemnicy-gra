'use strict';
const {create}=require('./przy-mnie.cjs');
const {timing,turnText,unitStatus}=require('./przy-mnie-kolejnosc.cjs');
function boot({seed=36}={}) {
 const root=document.getElementById('gra');
 const games={};let scenario='ogien',g=games[scenario]=create({seed,scenario}),selected='Lena';
 const add=(parent,tag,text='',cls='')=>{
  const e=document.createElement(tag);e.className=cls;e.textContent=text;parent.append(e);return e;
 };
 function render(){
  const m=g.fact(), legal=g.actions();
  root.replaceChildren();
  const scales=add(root,'nav');
  for(const [id,title] of [['ogien','Ogień na polu'],['dwa-przesmyki','Średnia bitwa'],['mala','Mała bitwa']]){
   const b=add(scales,'button',title);b.setAttribute('aria-pressed',String(id===scenario));
   b.onclick=()=>{if(id===scenario)return;scenario=id;g=games[id]??=create({seed,scenario:id});selected='Lena';render();};
  }
  add(root,'h1',m.name+' · runda '+m.round);
  add(root,'p','Wygra drużyna, która zostanie na polu. Wybierz najemnika, potem jeden rozkaz.');
  if(m.terrain)add(root,'p','Olej nie rani. Ogień rani obie strony przy zapłonie, wejściu, odepchnięciu i na koniec rundy. Ruch kończy się na płonącym polu.');
  const turn=turnText(m), activity=add(root,'section');
  activity.setAttribute('aria-label','Kolejność walki');
  add(activity,'p',timing);
  if(turn.before)add(activity,'p',turn.before);
  for(const line of turn.after)add(activity,'div',line);
  const board=add(root,'div','','board');
  board.style.gridTemplateColumns='repeat('+m.cells.filter(at=>at.endsWith('1')).length+',minmax(0,1fr))';
  for(const at of m.cells){
    const u=m.units.find(x=>x.hp&&x.at===at), box=add(board,'div',at,u?u.side:m.walls.includes(at)?'wall':'');
    const t=m.terrain?.find(x=>x.at===at);
    if(t){const fire=t.kind==='fire';box.style.borderColor=fire?'#ff8030':'#f4cf5b';add(box,'b',fire?'Ogień · podpalił(a) '+t.lighter+' · olej: '+t.actor:'Olej · rozlał(a) '+t.actor);}
    if(t?.exit)add(box,'small',t.exit);
    if(u){
      add(box,'b',u.id+' '+u.hp+' PŻ');
      const state=m.finish?unitStatus(u):'';
      if(state)add(box,'small',state);
    }
  }
  if(m.finish){
    add(root,'h2',m.finish==='win'?'Wygrana: wrogowie nie zostali na polu.':m.finish==='draw'?'Remis: nikt nie pozostał na polu.':'Przegrana: nikt z oddziału nie został na polu.');
    if(m.escaped)add(root,'p','Uciekł: '+m.escaped+'.');
    add(root,'p','Polegli: '+(m.units.filter(x=>x.side==='player'&&!x.hp).map(x=>x.id).join(', ')||'nikt')+'.');
    if(m.earlierLosses.length){
      add(root,'h3','Wcześniejsze straty');
      for(const line of m.earlierLosses)add(root,'p',line);
    }
  }else{
    const enemies=add(root,'details');enemies.open=true;add(enemies,'summary','Wrogowie i obecne zagrożenia');
    for(const u of m.units.filter(x=>x.hp&&x.side==='enemy')){
     const targets=m.threats.filter(x=>x.actor===u.id&&x.ready).map(x=>x.target),state=unitStatus(u);
     add(enemies,'div',u.id+' '+u.at+': '+u.weapon+' ('+u.range.join('–')+' pól)'+(u.skill?', '+u.skill:'')+
      (state?' · '+state:'')+(!u.ready?', już działał':targets.length?', może uderzyć w: '+targets.join(', '):', poza zasięgiem ciosu'));
    }
    const nav=add(root,'nav');
    if(!legal.some(c=>c.actor===selected))selected=legal[0]?.actor;
    for(const u of m.units.filter(x=>x.hp&&x.side==='player')){
     const state=unitStatus(u);
     const b=add(nav,'button',u.id+' · '+u.hp+' PŻ'+(u.ready?'':' · już działał')+(state?' · '+state:''));
     b.disabled=!u.ready;b.setAttribute('aria-pressed',String(u.id===selected));b.onclick=()=>{selected=u.id;render();};
    }
    const u=m.units.find(x=>x.id===selected);
    add(root,'p',u.id+' '+u.at+': '+u.weapon+' ('+u.range.join('–')+' pól)'+(u.skill?', '+u.skill:'')+'.');
    const orders=add(root,'section','','orders');
    legal.forEach(c=>{if(c.actor!==selected)return;const b=add(orders,'button',g.label(c));
      b.dataset.order=String(g.idFor(c));b.onclick=()=>{g.order(c);render();};});
  }
 }
 render();
}
module.exports={boot};
