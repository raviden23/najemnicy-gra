'use strict';
// Node terminal: translate the game's own labels and bound UI callbacks.
// The input is trusted markup emitted by the game; never pass arbitrary HTML here.
const {h}=require('../app/art.cjs');
const icons={Heart:'PŻ',Shield:'Ochr.'};
const media={h,art:()=>'',portrait:()=>'',icon:k=>icons[k]?'<span data-console-icon> '+icons[k]+' </span>':''};
const unescape=s=>s.replace(/&(amp|lt|gt|quot|#39|nbsp);/g,(_,k)=>({amp:'&',lt:'<',gt:'>',quot:'"','#39':"'",nbsp:' '})[k]);
const safe=s=>String(s).replace(/[\x00-\x09\x0b-\x1f\x7f-\x9f\u202a-\u202e\u2066-\u2069]/g,' ');
const one=s=>safe(s).replace(/\s+/g,' ').trim();
const text=s=>safe(unescape(s
 .replace(/<svg\b[^>]*>[\s\S]*?<\/svg>/g,'')
 .replace(/<option\b([^>]+)>[\s\S]*?<\/option>/g,x=>x.includes(' selected')?x:'')
 .replace(/<button\b(?=[^>]*\bjo-active\b)[^>]*\sdisabled\b[^>]*>/g,' [wybrano] ')
 .replace(/<button\b([^>]*\sdisabled\b[^>]*)>/g,' [niedostępne] ')
 .replace(/<(br|\/(?:li|p|article|h[1-6]|header|aside|section|summary|td|tr|footer|dl|ol|nav))\b[^>]*>/g,'\n')
 .replace(/<[^>]*>/g,' '))).split('\n').map(one).filter(Boolean).join('\n');
const withoutConsoleIcons=s=>s.replace(/<span data-console-icon>[^<]*<\/span>/g,'');
const attrName=s=>s.replace(/-([a-z])/g,(_,x)=>x.toUpperCase());
function attrs(source){
 const o=Object.create(null);
 for(const m of source.matchAll(/([\w:-]+)(?:="([^"]*)")?/g))o[m[1]]=unescape(m[2]||'');
 return o;
}
function element(a,body=''){
 const dataset=Object.create(null);
 for(const k of Object.keys(a))if(k.startsWith('data-'))dataset[attrName(k.slice(5))]=a[k];
 return {dataset,attrs:a,disabled:'disabled' in a,textContent:one(text(body)),
  matches(sel){return sel[0]==='['&&Object.hasOwn(a,sel.slice(1,-1));},
  closest(){return this;},addEventListener(type,f){this['on'+type]=f;},focus(){}};
}
function event(node){return {target:node,stopPropagation(){},preventDefault(){}};}
function surface(){
 let source='',parts=[],deck;
 return {
  ownerDocument:{activeElement:null},contains:()=>true,focus(){},
  get innerHTML(){return source;},get deck(){return deck;},get parts(){return parts;},
  get words(){
   // The G4 renderer exposes icons visually, not as extra textual labels.
   const rendered=source.includes('data-ford-intents')?withoutConsoleIcons(source):source;
   return text(rendered.replace(/<div class="cp-deck-board"><\/div>/,()=>deck?.innerHTML||''));
  },
  set innerHTML(s){
    source=s;parts=[];deck=source.includes('class="cp-deck-board"')?surface():null;
    for(const m of s.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>|<g\b([^>]*)>|<option\b([^>]*)>([\s\S]*?)<\/option>/g)){
      const o=element(attrs(m[1]??m[3]??m[4]),m[2]??m[5]);
      if(m[4]!==undefined){o.value=o.attrs.value;o.option=true;}
      parts.push(o);
    }
  },
  querySelectorAll(sel){return parts.filter(x=>x.matches(sel));},
  querySelector(sel){if(sel==='.cp-deck-board')return deck;if(sel==='.bt-tip span')return {textContent:''};return parts.find(x=>x.matches(sel));}
 };
}
function terrain(view){
 const cells=view.querySelectorAll('[data-hex]'),rows=new Map(),legend=[];
 const letter=u=>u.attrs.class.split(' ').filter(k=>k.startsWith('bt-')).map(k=>k.substring(3));
 const titles=[...view.innerHTML.matchAll(/<g\b[^>]*\bdata-hex="(\w+)"[^>]*>([\s\S]*?)(?=<g\b[^>]*\bdata-hex=|<\/svg>)/g)];
 for(const [i,n] of cells.entries()){
  const cell=n.dataset.hex, styles=letter(n), is=k=>styles.includes(k);
  const token=titles[i]?.[2]||'',own=token.includes('bt-ally'),other=token.includes('bt-foe');
  const num=cell.slice(1),marks=rows.get(num)||[];
  const family=token.includes('bt-family-mark'),follow=token.includes('bt-family-step'),cut=token.includes('bt-family-cut');
  const top=own?'N':other?'W':family?'R':token.includes('data-load=')?'$':is('water')?'#':is('mud')?'~':'.';
  const low=family&&(own||other)?'R':follow?'>':cut?'*':is('goal')?'!':is('current')?'@':is('danger')?'x':is('open')?'+':' ';
  const short=one(unescape(token.match(/<text class="bt-name"[^>]*>([^<]*)<\/text>/)?.[1]||'')).slice(0,4);
  const down=token.includes('bt-down');
  const glyph=short?top+(down?'†':':')+short.padEnd(4)+low:('  '+top+low+'   ');
  marks.push([cell[0],glyph]);
  rows.set(num,marks);
  if(own||other){
   // Status from the same tooltips already visible on the board. Never ask the engine for hidden stats.
   const state=one(n.attrs['aria-label']||'').split(' · ').slice(1).find(p=>p.includes(' • '));
   if(state)legend.push(cell+' '+state);
  }
  if(family||follow||cut){
   const parts=one(n.attrs['aria-label']||'').split(' · ').filter(t=>/^(Grupa |Następny krok grupy |Wrogowie kierują się tu: )/.test(t));
   if(parts.length)legend.push(cell+' '+parts.join(' · '));
  }
  if(token.includes('data-load=')||(is('goal')&&!is('bank'))||token.includes('bt-base '))legend.push(one(cell+' '+n.dataset.hint));
 }
 if(!rows.size)return '';
 const line=[...rows.values()][0];
 return ['     '+line.map(([k])=>'  '+k+'     ').join('').trimEnd(),
  ...[...rows].sort(([a],[b])=>Number(a)-Number(b)).map(([num,row])=>num.padStart(2)+'   '+((Number(num)%2)?'':'    ')+row.sort(([a],[b])=>a.localeCompare(b)).map(x=>x[1]).join(' ').trimEnd()),
  'N najemnik • W wróg • † powalony • $ ładunek • # woda • ~ błoto • ! cel • @ wybrany • + ruch • x zasięg',
  ...(view.innerHTML.includes('bt-family-mark')?['R rodzina • > zapowiadany krok • * zamiar odcięcia • ! brzeg']:[]),
  ...legend].join('\n');
}

/*
 * DOM subset for the trusted HTML/SVG emitted by the game. The v0.9
 * campaign still uses surface(); the standalone battle needs actual trees
 * and listener ordering for hover/selection, without a browser dependency.
 */
const selectorCache=new Map();
function interactiveSurface(){
 const doc={activeElement:null},voidTags=new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));
 const escape=s=>String(s).replace(/[&<>"']/g,x=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[x]));
 const parseAttrs=s=>{
  const result=Object.create(null);
  for(const m of s.matchAll(/([\w:.-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g)){
   result[m[1]]=unescape(m[2]??m[3]??m[4]??'');
  }
  return result;
 };
 const changes=new Set();
 const cssData=key=>'data-'+String(key).replace(/[A-Z]/g,x=>'-'+x.toLowerCase());
 const serialize=node=>typeof node==='string'?escape(node):node.outerHTML;
 const list=(node,test,out=[])=>{
  for(const n of node.children){if(test(n))out.push(n);list(n,test,out);}
  return out;
 };
 const selectParts=sel=>sel.trim().match(/(?:\[[^\]]*\]|[^\s>\[])+|>/g)||[];
 function compile(sel){
  if(selectorCache.has(sel))return selectorCache.get(sel);
  const chosen=sel.split(',').map(s=>selectParts(s).map(part=>{
   if(part==='>')return part;
   const name=part.match(/^(?:[a-z][\w-]*|\*)/i)?.[0]?.toLowerCase();
   const classes=part.replace(/\[[^\]]*\]/g,'');
   const modifiers=[...classes.matchAll(/([.#])([\w-]+)/g)].map(([,kind,key])=>[kind,key]);
   const attrs=[...part.matchAll(/\[([\w:.-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\]]*)))?\]/g)]
     .map(([,key,double,single,bare])=>[key,double??single??bare]);
   return node=>(!name||name==='*'||node.localName===name)&&
     modifiers.every(([kind,key])=>kind==='.'?node.classList.contains(key):node.getAttribute('id')===key)&&
     attrs.every(([key,value])=>Object.hasOwn(node.attrs,key)&&(value===undefined||node.attrs[key]===value));
  }));
  selectorCache.set(sel,chosen);
  return chosen;
 }
 function selected(node,parts,i=parts.length-1){
  if(i<0)return true;
  if(!node||!parts[i](node))return false;
  if(i===0)return true;
  if(parts[i-1]==='>')return selected(node.parentElement,parts,i-2);
  for(let p=node.parentElement;p;p=p.parentElement){
   if(selected(p,parts,i-1))return true;
  }
  return false;
 }
 function populate(root,html){
  root.nodes=[];const stack=[root];
  const tokens=/<(?:!--[\s\S]*?--|\/[a-z][\w:-]*\s*|[a-z][\w:-]*(?=\s|\/?>)(?:[^>"']|"[^"]*"|'[^']*')*)>|[^<]+|</gi;
  for(const m of html.matchAll(tokens)){
   const s=m[0],parent=stack.at(-1);
   if(s.startsWith('<!--'))continue;
   if(s.startsWith('</')){
    const name=s.slice(2,-1).trim().toLowerCase();
    const ix=stack.findLastIndex(n=>n.localName===name);
    if(ix>0)stack.length=ix;
    continue;
   }
   const open=s.match(/^<([a-z][\w:-]*)/i);
   if(!open){parent.nodes.push(unescape(s));continue;}
   const name=open[1].toLowerCase(),single=/\/>$/.test(s)||voidTags.has(name);
   const node=createNode(name,parseAttrs(s.slice(open[0].length,s.length-(s.endsWith('/>')?2:1))),parent,s.endsWith('/>'));
   parent.nodes.push(node);
   if(!single)stack.push(node);
  }
 }
 function createNode(localName,attrs,parentElement=null,selfClosed=false){
  const handlers=new Map();
  const svg=localName==='svg'||!!parentElement?.svg;
  const node={
   localName,attrs,parentElement,ownerDocument:doc,nodes:[],svg,
   get children(){return this.nodes.filter(x=>typeof x!=='string');},
   get nextElementSibling(){const siblings=this.parentElement?.children??[];return siblings[siblings.indexOf(this)+1]??null;},
   get firstElementChild(){return this.children[0]??null;},
   get isConnected(){return this===root||!!this.parentElement?.isConnected;},
   get hidden(){return Object.hasOwn(attrs,'hidden');},set hidden(on){this.toggleAttribute('hidden',on);},
   get disabled(){return Object.hasOwn(attrs,'disabled')||attrs['aria-disabled']==='true';},
   get value(){return attrs.value??'';},set value(s){this.setAttribute('value',s);},
   get dataset(){return data;},
   get textContent(){return this.nodes.map(n=>typeof n==='string'?n:n.textContent).join('');},
   set textContent(s){if(this.textContent!==String(s))changes.add(this);this.nodes=[String(s)];},
   get innerHTML(){return this.nodes.map(serialize).join('');},
   set innerHTML(html){changes.add(this);populate(this,String(html));},
   get outerHTML(){
    const a=Object.entries(attrs).map(([k,v])=>' '+k+'="'+escape(v)+'"').join('');
    return '<'+localName+a+(selfClosed?'/': '')+'>'+
      (selfClosed||voidTags.has(localName)?'':this.innerHTML+'</'+localName+'>');
   },
   get words(){return text(this.innerHTML);},
   getAttribute(k){return Object.hasOwn(attrs,k)?attrs[k]:null;},
   setAttribute(k,v){if(attrs[k]!==String(v))changes.add(this);attrs[k]=String(v);},
   removeAttribute(k){if(Object.hasOwn(attrs,k))changes.add(this);delete attrs[k];},
   hasAttribute(k){return Object.hasOwn(attrs,k);},
   toggleAttribute(k,on=!Object.hasOwn(attrs,k)){if(on)this.setAttribute(k,'');else this.removeAttribute(k);return !!on;},
   matches(sel){return compile(sel).some(parts=>selected(this,parts));},
   closest(sel){for(let x=this;x;x=x.parentElement)if(x.matches(sel))return x;return null;},
   querySelectorAll(sel){return list(this,n=>n.matches(sel));},
   querySelector(sel){return this.querySelectorAll(sel)[0]??null;},
   contains(child){for(let x=child;x;x=x.parentElement)if(x===this)return true;return false;},
   remove(){if(this.parentElement){const p=this.parentElement;p.nodes=p.nodes.filter(n=>n!==this);this.parentElement=null;}},
   focus(){doc.activeElement=this;},
   addEventListener(type,fn){if(!handlers.has(type))handlers.set(type,[]);handlers.get(type).push(fn);},
   dispatch(type,bubbles=false){
    let stopped=false;
    const e={target:this,currentTarget:this,stopPropagation(){stopped=true;},preventDefault(){}};
    for(let n=this;n;n=bubbles&&!stopped?n.parentElement:null){
     e.currentTarget=n;
     n['on'+type]?.(e);
     for(const fn of n.listeners(type))fn(e);
    }
   },
   listeners(type){return handlers.get(type)??[];}
  };
  const data=new Proxy(Object.create(null),{
   get:(_,key)=>attrs[cssData(key)],
   set:(_,key,val)=>{node.setAttribute(cssData(key),val);return true;}
  });
  const names=()=>String(attrs.class??'').split(/\s+/).filter(Boolean);
  node.classList={
   contains:k=>names().includes(k),
   toggle(k,on=!names().includes(k)){
    const ss=new Set(names());if(on)ss.add(k);else ss.delete(k);attrs.class=[...ss].join(' ');return !!on;
   }
  };
  node.classList.add=(...keys)=>keys.forEach(k=>node.classList.toggle(k,true));
  node.classList.remove=(...keys)=>keys.forEach(k=>node.classList.toggle(k,false));
  return node;
 }
 const root=createNode('section',Object.create(null));
 root.startTrace=()=>changes.clear();
 root.drainTrace=()=>{const answer=[...changes];changes.clear();return answer;};
 doc.querySelector=sel=>root.querySelector(sel);
 doc.querySelectorAll=sel=>root.querySelectorAll(sel);
 doc.getElementById=id=>root.querySelector('[id="'+id+'"]');
 return root;
}

const exposedTraits=['title','aria-label','data-hint'];
function shown(node){
 if(!node)return true;
 if(node.hidden||['none'].includes(node.attrs.display)||['hidden','collapse'].includes(node.attrs.visibility)||
    /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*(?:hidden|collapse))\b/i.test(node.attrs.style??''))return false;
 if(node.localName==='details'&&!node.hasAttribute('open')){
  // An ancestor details can hide its content, but not the summary.
  return shown(node.parentElement);
 }
 if(node.parentElement?.localName==='details'&&!node.parentElement.hasAttribute('open')&&node.localName!=='summary')return false;
 return shown(node.parentElement);
}
function visibleLabel(node){return node.nodes.map(x=>typeof x==='string'?x:shown(x)&&!x.svg?visibleLabel(x):'').join(' ');}
function publicItems(root,{visibleText=false,full=false}={}){
 const values=[];
 for(const n of [root,...root.querySelectorAll('*')]){
  if(n.closest('defs,script,style,desc')||!shown(n))continue;
  for(const attr of exposedTraits)values.push(n.getAttribute(attr));
  if(n.svg&&(n.localName==='title'||n.localName==='text'||n.localName==='tspan'))values.push(n.textContent);
  if((visibleText||full)&&!n.svg){
   values.push(n.nodes.filter(x=>typeof x==='string').join(' '));
   if(n.matches('span,small,b,em,p,button,legend,summary,h1,h2,h3')){
    values.push(visibleLabel(n));
   }
  }
 }
 return [...new Set(values.filter(Boolean).map(one).filter(Boolean))];
}
function describeNode(node){
 const extra=publicItems(node);
 const desc=node.getAttribute('aria-describedby')?.split(/\s+/).map(id=>node.ownerDocument.getElementById(id));
 if(desc)for(const el of desc.filter(Boolean))extra.push(one(el.textContent));
 return [...new Set(extra)].filter(Boolean);
}

module.exports={surface,interactiveSurface,media,text,event,one,safe,terrain,publicItems,describeNode};
