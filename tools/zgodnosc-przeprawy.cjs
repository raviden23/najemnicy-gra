'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const {spawn} = require('node:child_process');
const {tmpdir} = require('node:os');
const {dirname, join, resolve} = require('node:path');
const {pathToFileURL} = require('node:url');
const {loadG4, startFord} = require('./przeprawa-runtime.cjs');
const {run} = require('./pomiar-g4.cjs');
const {createSession,fordHelp} = require('./cli.cjs');
const terminalHelp = new Set(fordHelp);
const manifest = require('./pomiar-g4-ziarna.json');

const directory = resolve(__dirname, '../badania/czytelnosc/zgodnosc-tekstowa');
const normal = value => String(value ?? '').replace(/\s+/gu, ' ').trim();
const categories = ['tekst', 'SVG', 'title', 'aria-label', 'data-hint', 'hover', 'klik'];
const sample = [
  ['testowe', 0, 'K1', 'K-T'], ['holdout', 0, 'K1', 'K-T'],
  ['testowe', 1, 'K3', 'N-S'], ['holdout', 1, 'K3', 'P'],
  ['testowe', 2, 'K1', 'P'], ['holdout', 2, 'K3', 'N-S']
];
function cases(load) {
  const F = load('../app/flow.cjs'), answers = [];
  for (const [set, index, crew, plan] of sample) {
    const seed = manifest[set][index], members = manifest.sklady[crew];
    const trial = run(seed, members, plan);
    let game = startFord(load, {seed, name: 'Pierwsza przeprawa', recruit: members[2], hourly: true});
    const frame = new Map(), tag = [set, index + 1, seed, crew, plan].join('/');
    const remember = (kind, snapshot) => { if (!frame.has(kind)) frame.set(kind, snapshot); };
    remember('start', game);
    let player = 0;
    for (const command of trial.orders) {
      assert(game.battle, tag + ': rozkaz po bitwie');
      const ours = game.battle.side === 'player';
      game = F.transition(game, command, true);
      if (ours) player++;
      if (!game.battle) {
        const end = game.campaign.completed.at(-1);
        assert.equal(end.progress.done, trial.groups, tag);
        assert.equal(end.outcome, trial.end.outcome, tag);
        remember(trial.win ? 'raport-wygrana' : 'raport-przegrana', game);
        break;
      }
      if (ours && player >= 3) remember('po-rozkazach', game);
      if (!ours && command.type === 'move') remember('ruch-wroga', game);
      if (!ours && command.type === 'attack') remember('cios-wroga', game);
      if (game.battle.round === 4 && game.battle.feed.some(x => x.type === 'fordReserve')) remember('rezerwa-R4', game);
    }
    assert(!game.battle, tag + ': brak raportu');
    const distinct = new Set();
    for (const [kind, g] of frame) {
      const step = g.battle?.step ?? 'koniec';
      if (distinct.has(step)) continue;
      distinct.add(step);
      answers.push({id: tag + '/' + kind, kind, round: g.battle?.round ?? g.campaign.completed.at(-1).rounds, step, g});
    }
  }
  assert(answers.length >= 30, 'Za mało odrębnych stanów: ' + answers.length);
  for (const k of ['start','po-rozkazach','ruch-wroga','cios-wroga','rezerwa-R4','raport-wygrana','raport-przegrana']) {
    assert(answers.some(x => x.kind === k), 'Brak kategorii: ' + k);
  }
  return answers;
}

// Runs in Chromium. Read the actual DOM, rather than the terminal's parser.
// The game wrapper is only instrumented to load a replay snapshot, stop the
// clock and prevent an order being dispatched while classifying clicks.
function browserProbe(used) {
  const norm = s => String(s ?? '').replace(/\s+/gu, ' ').trim();
  const selector = el => {
    const hex = el.closest('[data-hex]')?.getAttribute('data-hex');
    const a = ['data-hex','data-pick','data-arrow','data-bt','data-nj'].find(x => el.hasAttribute(x));
    if (a) return '[' + a + '="' + el.getAttribute(a) + '"]';
    const c = [...el.classList][0];
    return (hex ? '[data-hex="' + hex + '"] ' : '') + el.localName + (c ? '.' + c : '');
  };
  function collect(only = null) {
    const rows = new Map(), lines = new Set(), outline = [], hiddenText = new Map();
    const roots = only ?? [...document.querySelectorAll('#nj-app,#nj-dialog[open],#nj-toast:not([hidden])')];
    const seen = new Map();
    function concealment(node) {
      if (!node) return null;
      if (seen.has(node)) return seen.get(node);
      const parent = concealment(node.parentElement), css = getComputedStyle(node);
      const mode = node.hasAttribute('hidden') ? 'atrybut hidden' : css.display === 'none' ? 'display:none' :
        ['hidden','collapse'].includes(css.visibility) ? 'visibility:' + css.visibility : null;
      // Unlike display:none, inherited visibility may be overridden by the child.
      const parentBlocks = parent && (!parent.mode.startsWith('visibility:') || parent.mode === mode);
      const reason = parentBlocks ? parent : mode ? {node, mode} : null;
      seen.set(node, reason);
      return reason;
    }
    const shown = node => !concealment(node);
    const add = (kind, s, el) => {
      const t = norm(s);
      if (t && !rows.has(kind + '\0' + t)) rows.set(kind + '\0' + t, {kind, text: t, source: selector(el)});
    };
    for (const root of roots) {
      // The dialog owns its toast. Never count the same node twice there.
      if (root.id === 'nj-toast' && root.closest('dialog')) continue;
      for (const el of [root, ...root.querySelectorAll('*')]) {
        const svg = el.namespaceURI.endsWith('/svg'), name = el.localName;
        if (['script','style','defs','desc'].includes(name) || el.closest('defs')) continue;
        if (name === 'title' && svg) {
          if (shown(el.parentElement)) add('title', el.textContent, el.parentElement);
          continue;
        }
        const own = Array.from(el.childNodes)
          .filter(x => x.nodeType === Node.TEXT_NODE).map(x => x.textContent).join(' ');
        const hidden = concealment(el);
        if (hidden) {
          const text = norm(own || (el===hidden.node ? el.textContent : ''));
          if (text) {
            const source = selector(el) + ' (' + hidden.mode + ' na ' + selector(hidden.node) + ')';
            hiddenText.set(source+'\0'+text,{kind:'ukryty-tekst-widoku',text,source});
          }
          continue;
        }
        for (const a of ['title','aria-label','data-hint']) add(a, el.getAttribute(a), el);
        if (!svg || name === 'text' || name === 'tspan') {
          add(svg ? 'SVG' : 'tekst', own, el);
          if (norm(own)) outline.push(norm(own));
        }
        // Presentation aliases for grouping actual text into terminal lines.
        if (!svg && el.matches('section,header,aside,article,p,button,li,h1,h2,h3,h4,div,nav')) {
          const text = el.innerText ?? '';
          for (const x of text.split('\n')) if (norm(x)) lines.add(norm(x));
          if (norm(text)) lines.add(norm(text));
        }
        // Semantic markers, not every decorative path, clip or background.
        const glyph = svg && (el.hasAttribute('data-symbol') || el.hasAttribute('data-arrow') ||
          el.matches('.bt-family-cut,.bt-family-step,.bt-family-mark,.bt-count-in-range,.bt-ford-risk'));
        const anchor = el.closest('[data-hex]');
        const enclosingLabel = anchor?.getAttribute('aria-label') ?? '';
        const inherited = el.matches('.bt-family-cut,.bt-family-step,.bt-family-mark') &&
          /Grupa |grup|odcina|zagradza/i.test(enclosingLabel);
        if (glyph && !inherited && !el.getAttribute('title') && !el.getAttribute('aria-label') &&
          !el.querySelector('title') && !norm(el.textContent)) {
          add('znak-bez-opisu', selector(el), el);
        }
      }
    }
    lines.add(outline.join(' '));
    return {rows, lines, hiddenText};
  }
  const targetSelectors = ['[data-hex]', '[data-pick]', '[data-arrow]', '[data-bt]', '[data-unit]', '[data-symbol]',
    '[data-nj="help"]', '[role="button"]'];
  const keys = el => {
    if (el.hasAttribute('data-hex')) {
      const at = el.getAttribute('data-hex'), name = el.querySelector('.bt-name')?.textContent?.trim();
      return {look: ['opis ' + at, ...(name ? ['opis ' + name] : [])],
        click: ['wybierz ' + at, ...(name ? ['wybierz ' + name] : []), at]};
    }
    if (el.hasAttribute('data-pick')) {
      const id = el.getAttribute('data-pick'), name = el.querySelector('b')?.textContent?.trim() || id;
      return {look: ['opis ' + name], click: ['wybierz ' + name, 'pick ' + id]};
    }
    if (el.getAttribute('data-nj') === 'help') return {look: [], click: ['instrukcja battle']};
    if (['log','close','retreat'].includes(el.getAttribute('data-bt'))) return {look: [], click: [el.getAttribute('data-bt')]};
    return {look: [], click: []};
  };
  return used.map(test => {
    const setup = () => window.auditSolo.load(test.g);
    setup();
    const baseline = collect();
    const results = new Map(baseline.rows);
    const lines = new Set(baseline.lines);
    const hiddenText = new Map(baseline.hiddenText);
    const queries = new Set(['stan','rozkazy','dymki','pomoc']);
    const lookKeys = new Set();
    const clickKeys = new Set();
    const targets = [...document.querySelectorAll(targetSelectors.join(','))].map(el => {
      // Order-independent DOM identity retained across fresh renders.
      let at = selector(el);
      const index = [...document.querySelectorAll(at)].indexOf(el);
      return {at, index, ...keys(el)};
    }).filter(x => x.index >= 0);
    const retain = (discovered, kind, target) => {
      for (const [id, v] of discovered.rows) {
        if (!baseline.rows.has(id)) {
          // Attribute labels stay in their own category even when a click
          // or hover reveals their node. The locator still records the event.
          const category = ['title','aria-label','data-hint','znak-bez-opisu'].includes(v.kind) ? v.kind : kind;
          const row = {...v, kind: category, source: target + ' → ' + v.source};
          const key = category + '\0' + v.text;
          if (!results.has(key)) results.set(key,row);
        }
      }
      for (const x of discovered.lines) lines.add(x);
      for (const [key, row] of discovered.hiddenText) hiddenText.set(key,row);
    };
    const target = x => document.querySelectorAll(x.at)[x.index];
    const count = {hover: 0, click: 0, orders: 0};
    for (const spec of targets) {
      const el = target(spec);
      if (!el || !el.getClientRects().length) continue;
      for (const q of spec.look) lookKeys.add(q);
      const observer = new MutationObserver(() => {});
      observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeOldValue:true});
      el.dispatchEvent(new PointerEvent('pointerover',{bubbles:true}));
      el.dispatchEvent(new PointerEvent('pointerenter'));
      el.dispatchEvent(new MouseEvent('mouseover',{bubbles:true}));
      el.dispatchEvent(new MouseEvent('mouseenter'));
      const changed = new Set();
      for (const r of observer.takeRecords()) {
        if (r.type==='attributes' && (r.oldValue===r.target.getAttribute(r.attributeName) ||
            !['hidden','visibility','aria-label','title','data-hint','class','style'].includes(r.attributeName) ||
            r.target.matches('.bt-grid')&&r.attributeName==='class')) continue;
        changed.add(r.target.nodeType===Node.ELEMENT_NODE ? r.target : r.target.parentElement);
      }
      if(changed.size)retain(collect([...changed].filter(Boolean)),'hover',spec.at);
      observer.disconnect();
      el.dispatchEvent(new PointerEvent('pointerout',{bubbles:true}));
      el.dispatchEvent(new PointerEvent('pointerleave'));
      el.dispatchEvent(new MouseEvent('mouseout',{bubbles:true}));
      el.dispatchEvent(new MouseEvent('mouseleave'));
      count.hover++;
    }
    for (const spec of targets) {
      const el = target(spec);
      if (!el || !el.getClientRects().length || el.disabled) continue;
      window.auditSolo.clearOrder();
      const observer = new MutationObserver(() => {});
      observer.observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true});
      el.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}));
      const issued = window.auditSolo.issued();
      const changed = observer.takeRecords().length > 0;
      observer.disconnect();
      if (issued) count.orders++;
      else {
        count.click++;
        if (changed) {
          for (const q of spec.click) clickKeys.add(q);
          retain(collect(),'klik',spec.at);
          // Terminal “dymki” also reads the attack description after pointing
          // at an enemy. Compare it to the equivalent second browser action,
          // not merely to the card opened by pointing.
          const strike = spec.at.startsWith('[data-hex=') && document.querySelector('button[data-bt="attack"]:not(:disabled)');
          if (strike && strike.getClientRects().length) {
            const before = window.auditSolo.snapshot();
            const card = collect();
            strike.dispatchEvent(new PointerEvent('pointerover',{bubbles:true}));
            strike.dispatchEvent(new PointerEvent('pointerenter'));
            strike.dispatchEvent(new MouseEvent('mouseover',{bubbles:true}));
            strike.dispatchEvent(new MouseEvent('mouseenter'));
            const hinted = collect();
            if (window.auditSolo.issued() || window.auditSolo.snapshot() !== before)
              throw Error('Podgląd ciosu zmienił stan gry: ' + spec.at);
            // Do not relabel the already visible card as hover content.
            for (const id of card.rows.keys()) hinted.rows.delete(id);
            for (const line of card.lines) hinted.lines.delete(line);
            retain(hinted,'hover',spec.at+' → [data-bt="attack"]');
            count.hover++;
          }
        }
      }
      if (changed) setup();
    }
    for (const q of lookKeys) queries.add(q);
    return {id:test.id, records:[...results.values()], lines:[...lines], hiddenText:[...hiddenText.values()],
      queries:[...queries], clicks:[...clickKeys], count};
  });
}

async function chrome(executable, args, file) {
  // CDP over two inherited pipes, no ports or npm browser client.
  const child=spawn(executable,args,{stdio:['ignore','ignore','pipe','pipe','pipe']});
  let id=0, pending=new Map(), incoming=Buffer.alloc(0), errors='';
  let closed=false;
  let failure=null;
  const finish=error=>{
    failure=error;
    for(const {fail} of pending.values())fail(error);
    pending.clear();
  };
  child.on('error',finish);
  child.on('exit',(code,signal)=>{
    closed=true;finish(Error('Chromium zakończył się przed wynikiem: '+(code??signal)+' '+errors.trim().slice(-850)));
  });
  child.stderr.setEncoding('utf8').on('data',s=>{errors=(errors+s).slice(-4500);});
  child.stdio[3].on('error',finish);
  child.stdio[4].on('error',finish);
  child.stdio[4].on('data',part=>{
    incoming=Buffer.concat([incoming,part]);
    let end;
    while((end=incoming.indexOf(0))>=0){
      const body=incoming.toString('utf8',0,end);
      incoming=incoming.subarray(end+1);
      if(!body)continue;
      const m=JSON.parse(body), handler=pending.get(m.id);
      if(!handler)continue;
      pending.delete(m.id);
      if(m.error)handler.fail(Error(m.error.message));
      else handler.ok(m.result);
    }
  });
  function send(method,params={},sessionId,timeout=180000){
    return new Promise((ok,fail)=>{
      if(failure){fail(failure);return;}
      const i=++id;
      const timer=setTimeout(()=>{
        pending.delete(i);fail(Error('Chromium: brak odpowiedzi na '+method+' '+errors.trim().slice(-850)));
      },timeout);
      pending.set(i,{ok:r=>{clearTimeout(timer);ok(r);},fail:e=>{clearTimeout(timer);fail(e);}});
      child.stdio[3].write(JSON.stringify({id:i,method,params,...(sessionId?{sessionId}:{})})+'\0');
    });
  }
  try{
    const {targetId}=await send('Target.createTarget',{url:'about:blank'},undefined,12000);
    const {sessionId}=await send('Target.attachToTarget',{targetId,flatten:true});
    await send('Emulation.setDeviceMetricsOverride',{width:1280,height:800,deviceScaleFactor:1,mobile:false},sessionId);
    await send('Page.navigate',{url:pathToFileURL(file).href},sessionId);
    const until=Date.now()+180000;
    for(let i=0;Date.now()<until;i++){
      let r;
      try{
        r=await send('Runtime.evaluate',{
          expression:"({json:document.querySelector('#wynik')?.textContent,err:document.querySelector('#blad')?.textContent})",
          returnByValue:true
        },sessionId);
      }catch(e){
        if(!/context|navigat/i.test(e.message)||i>3)throw e;
      }
      const v=r?.result?.value;
      if(v?.err)throw Error(v.err);
      if(v?.json)return JSON.parse(v.json);
      await new Promise(ok=>setTimeout(ok,50));
    }
    throw Error('Chromium nie oddał migawki G4.');
  }finally{
    if(!closed)child.kill('SIGTERM');
    await Promise.race([new Promise(ok=>child.once('close',ok)),new Promise(ok=>setTimeout(ok,800))]);
  }
}

async function browser(load, testCases, options = {}) {
  const build = load('../tools/build.cjs');
  let source = build.source('app/solo.cjs');
  const splice = (from,to) => {
    assert.equal(source.split(from).length, 2, 'Nie rozpoznano otoczki przeglądarkowej G4: ' + from);
    source = source.replace(from,to);
  };
  splice('  function scheduleAI(){','  function scheduleAI(){ if(window.auditSolo)return;');
  splice('  function send(cmd,auto=false){','  function send(cmd,auto=false){ if(window.auditSolo){window.auditSolo.order=cmd;return false;}');
  splice('  title();\n}\nmodule.exports',String.raw`  title();
  window.auditSolo={
    load(snapshot){
      close(); clearTimeout(aiTimer); clearTimeout(noticeTimer); notice.hidden=true;
      flow=snapshot; ui={}; fast=false; gate=flow.battle?'battle':'report'; render();
      if(notice.hidden===false)throw Error(notice.textContent);
    },
    clearOrder(){delete this.order;}, issued(){return !!this.order;}, snapshot(){return JSON.stringify(flow);}
  };
}
module.exports`);
  const css = ['app/style.css','campaign/view.css','platform/view.css','platform/jobs.css','battle/view.css']
    .map(f => fs.readFileSync(load.resolve('../' + f),'utf8')).join('\n');
  const assets = build.assets();
  delete assets.fonts;
  const probe=options.perElement?elementProbe:browserProbe;
  const frames=options.perElement?{frames:testCases,omitClick:options.omitClick,only:options.only}:testCases;
  const bootstrap = source + '.boot(' + JSON.stringify(assets) + ');\n' +
    'try{const results=(' + probe.toString() + ')(' + JSON.stringify(frames) + ');' +
    "document.querySelector('#wynik').textContent=JSON.stringify(results).replace(/</g, '\\\\u003c');}" +
    "catch(error){document.querySelector('#blad').textContent=error.stack;}";
  const dir = fs.mkdtempSync(join(tmpdir(),'zgodnosc-g4-'));
  try {
    const file = join(dir,'kontrola.html');
    fs.writeFileSync(file,'<!doctype html><html lang="pl"><head><meta charset="UTF-8">' +
      '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data: blob:; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; connect-src \'none\'">' +
      '<style>'+css+'</style></head><body><main id="nj-app"></main><dialog id="nj-dialog"></dialog>' +
      '<div class="nj-toast" role="status" id="nj-toast" hidden></div><pre id="blad" hidden></pre>' +
      '<script type="application/json" id="wynik"></script><script>'+bootstrap.replace(/<\/script/gi,'<\\/script')+'</script></body></html>');
    const commands = process.env.CHROMIUM ? [process.env.CHROMIUM] : ['google-chrome','chromium','chromium-browser'];
    const args = ['--headless','--no-sandbox','--no-zygote','--disable-dev-shm-usage',
      '--disable-background-networking','--disable-gpu','--no-first-run','--no-startup-window',
      '--remote-debugging-pipe','--user-data-dir=' + join(dir,'profile')];
    const problems=[];
    for (const executable of commands) {
      try{return await chrome(executable,args,file);}
      catch(error){problems.push(executable+': '+error.message);}
    }
    throw Error('Potrzebny działający Chrome lub Chromium (można ustawić CHROMIUM). '+problems.join('; '));
  } finally {
    fs.rmSync(dir,{recursive:true,force:true});
  }
}

// Explicit, fixed terminal-only representation. No content or figures from
// a particular seed/actor are exempt.
const terminalChrome = [
  /^\s+A\s+B\s+C\s+D\s+E\s+F\s+G\s+H\s+I\s*$/,
  /^\s*[1-7]\s{3,}(?:[.#~$RF@*!+x> ]|[NW][:†][\p{L}.'’-]{1,4})+$/u, // ASCII board row
  /^N najemnik • W wróg • † powalony • \$ ładunek • # woda • ~ błoto • ! cel • @ wybrany • \+ ruch • x zasięg$/,
  /^R rodzina • > zapowiadany krok • \* zamiar odcięcia • ! brzeg$/,
  /^(Rozkazy|Podpowiedzi|Opisy pól|Opisy planszy|Polecenia|Skróty|Widok|Kliknięcie|Podgląd|Bieżący ekran)$/,
  /^stan • rozkazy • pomoc • wyjdz$/,
  /^\[tak \/ nie\]$/,
  /^\?D4: tylko opis\. D4: kliknięcie\. Pełna lista: rozkazy$/,
  /^(Ruch z zaprawą \(potwierdź\)|Ruch od razu|Wskaż wroga \(nie atak\)|Wybór postaci): [A-I1-7 ]+$/
];
const shellHint = /^(?:Wskaż wroga \(nie atak\)|Wybór postaci|Ruch od razu|Ruch z zaprawą \(potwierdź\)) · /;
function compare(frame, ref, load) {
  const seen = new Map(), spoken = new Set(), utterances = [];
  const remember = (call,k) => {
    if (typeof call!=='string'||!call) return;
    utterances.push(normal(call));
    for(const line of call.split('\n')){
      if (!normal(line))continue;
      const wording = normal(line).replace(/^(?:\d+\.\s+|—\s+)?[^:]+? : /,'').replace(shellHint,'')
        .replace(/^(?:— )?\[niedostępne\] /,'');
      spoken.add(wording);
      if(terminalHelp.has(line)||terminalChrome.some(p=>p.test(line)))continue;
      if(!seen.has(wording))seen.set(wording,{query:k,shortcut:/^\s*\d+\..+ : /.test(line)});
    }
  };
  const read = (ui,k,click=false) => {
    try {
      const out = k==='stan'?ui.show():k==='rozkazy'?ui.commands():ui.step(k);
      remember(out,k);
      if (click && out==null) {
        // A command returning null leaves the updated screen to the normal
        // terminal loop. Query the same uncommitted view without another order.
        remember(ui.show(),k+' → stan');
        remember(ui.step('dymki'),k+' → dymki');
      }
    } catch (e) {
      if (!/Niedostępny rozkaz|Nie ma tego pola/.test(e.message)) throw e;
    }
  };
  const ui = createSession(frame.g,load,true);
  for (const q of ref.queries) read(ui,q);
  for (const q of ref.clicks) read(createSession(frame.g,load,true),q,true);
  const screenText = [...new Set([...ref.lines,...ref.records.map(r=>r.text)])];
  const exact = new Set(screenText), keyboard = load('../battle/pl.json');
  const actionNames = new Set(['guard','strike','steps','return','pasteToggle'].map(k=>keyboard[k]).filter(Boolean));
  const contains = (tokens,value) => tokens.some(x => {
    if (x===value) return true;
    if (value.length<4) return x.split(/\s*[·•]\s*/u).includes(value);
    return x.includes(value);
  });
  const present = (line,meta) => {
    if(exact.has(line)||contains(screenText,line)||meta.shortcut&&actionNames.has(line))return true;
    const joined=line.replace(/ ?\[niedostępne\] ?/g,' ').trim();
    if(joined!==line&&contains(screenText,joined))return true;
    if(/ [·•] /u.test(joined)&&joined.split(/ [·•] /u).every(x=>exact.has(x)))return true;
    const hex=joined.match(/^([A-I][1-7]) (.+)$/);
    // Board legend may show selected phrases of a field's name, with the
    // coordinate in its own column. Every phrase still needs a DOM witness.
    if(hex){
      const records=ref.records.filter(x=>x.source.includes('[data-hex="'+hex[1]+'"]'));
      if(hex[2].split(' · ').every(piece=>records.some(x=>x.text.includes(piece))))return true;
    }
    return false;
  };
  const allCli=[...spoken], multi=[...new Set(utterances)];
  const missing=ref.records.filter(r=>r.kind!=='znak-bez-opisu'&&
    !contains(allCli,r.text)&&!(r.text.length>3&&contains(multi,r.text)));
  // Keep text the terminal exposes from nodes hidden by the window separate
  // from terminal-only surplus. A hidden paragraph remains recorded even
  // when its individual sentences appear on visible nodes elsewhere.
  const hiddenMatches=new Map();
  for (const row of (ref.hiddenText??[])) {
    if(seen.has(row.text)&&!exact.has(row.text)){
      const sources=hiddenMatches.get(row.text)??new Set();
      sources.add(row.source);
      hiddenMatches.set(row.text,sources);
    }
  }
  const extra=[...seen].filter(([line,meta])=>!hiddenMatches.has(line)&&!present(line,meta)).map(([text,meta])=>({
    kind:'nadmiar',text,source:'polecenie: '+meta.query
  }));
  const view=ref.records.filter(x=>x.kind==='znak-bez-opisu');
  for(const [text,sources] of hiddenMatches){
    view.push({kind:'ukryte-stylem',text,source:[...sources].join(' · ')});
  }
  return {id:frame.id,kind:frame.kind,round:frame.round,step:frame.step,count:ref.count,missing,extra,view};
}

function report(rows, label) {
  const totals = {states:rows.length,missing:0,extra:0,view:0,hiddenView:0,by:Object.fromEntries(categories.map(c=>[c,0]))};
  const esc = s => String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/\|/g,'&#124;').replace(/\n/g,' ');
  const text = ['# Zgodność ekranu i trybu tekstowego G4 ('+label+')','',
    '| Stan | Runda/krok | Najechania | Kliknięcia bez rozkazu | Z rozkazem (pominięte) | Luki | Nadmiar | Brak etykiety w widoku | Ukryte stylem |',
    '|---|---:|---:|---:|---:|---:|---:|---:|---:|'];
  for(const r of rows){
    totals.missing+=r.missing.length;totals.extra+=r.extra.length;
    const hidden=r.view.filter(x=>x.kind==='ukryte-stylem').length, unlabeled=r.view.length-hidden;
    totals.view+=unlabeled;totals.hiddenView+=hidden;
    for(const m of r.missing) totals.by[m.kind]++;
    text.push('| '+esc(r.id)+' | '+r.round+'/'+r.step+' | '+r.count.hover+' | '+r.count.click+' | '+r.count.orders+
      ' | '+r.missing.length+' | '+r.extra.length+' | '+unlabeled+' | '+hidden+' |');
  }
  const summary='ZGODNOŚĆ: stany '+totals.states+', luki '+totals.missing+', nadmiar '+totals.extra+
    ' (luki według kategorii: '+categories.map(k=>k+' '+totals.by[k]).join(', ')+
    '; luki po stronie widoku: '+totals.view+'), ukryte stylem: '+totals.hiddenView;
  text.push('',summary,'','| Stan | Kategoria | Tekst | Źródło na ekranie lub w terminalu |','|---|---|---|---|');
  for(const r of rows)for(const x of [...r.missing,...r.extra,...r.view]){
    text.push('| '+[r.id,x.kind,x.text,x.source].map(esc).join(' | ')+' |');
  }
  return {text:text.join('\n')+'\n',summary,totals};
}

// Separate audit: the old aggregate intentionally searches every terminal
// answer together. This audit compares one native element with one answer.
function elementCases(load, config=require('./kadry-przeprawy.cjs').readScenario()) {
  assert.equal(config.seed,36);
  const A=load('../battle/core.cjs'),F=load('../app/flow.cjs'), field=load('../battle/field.cjs');
  let g=startFord(load,{seed:36,name:config.title});
  const result=[], prefix=[];
  const keep=id=>result.push({id,g,step:g.battle.step,round:g.battle.round,cli:[...prefix]});
  keep('start');
  const scenario=config.scenarios[0];
  assert.equal(scenario.id,'przeprawa');
  assert.equal(scenario.outcome,'win');
  let sawEnemyMove=false, afterMove=false;
  for(const [index,action] of scenario.actions.entries()){
    const b=g.battle;
    assert(b,'Scenariusz elementów zawiera działanie po wyniku.');
    assert.equal(b.round,action.round);
    assert.equal(b.side,action.side);
    const cmd=A.legal(b).find(c=>c.type===action.type&&A.unit(b,c.actor)?.name===action.actor&&
      (c.target?A.unit(b,c.target).name===action.target&&A.unit(b,c.target).at===action.at:c.to===action.to));
    assert(cmd,'Krok '+action.step+': nie ma jawnego odpowiednika CLI: '+action.comment);
    if(action.side==='player'){
      prefix.push([cmd.type,cmd.actor,cmd.target?A.unit(b,cmd.target).at:cmd.to].filter(Boolean).join(' '));
    }
    g=F.transition(g,cmd,true);
    if(index===scenario.actions.length-1){
      assert.equal(cmd.type,'attack','Scenariusz kończy ostatni legalny cios.');
      assert.deepEqual(field.standing(b,'enemy').map(u=>u.id),[cmd.target]);
      assert(!g.battle||g.battle.outcome,'Po ostatnim ciosie marsz ma od razu otworzyć wynik, bez czynności na pustej planszy.');
      assert.equal(g.battle?.outcome??g.campaign.completed.at(-1)?.outcome,scenario.outcome);
      break;
    }
    assert(g.battle,'Wynik pojawił się przed ostatnim ciosem scenariusza.');
    assert.equal(g.battle.step,action.step);
    if(action.side==='enemy'&&action.type==='move')sawEnemyMove=true;
    // The real CLI runs the whole enemy chain before allowing the next
    // public query. Never compare an intermediate enemy-only frame with it.
    if(g.battle.side==='player'){
      if(sawEnemyMove&&!afterMove){keep('po-ruchu-wroga');afterMove=true;}
    }
  }
  assert.deepEqual(result.map(x=>x.id),['start','po-ruchu-wroga']);
  return result;
}

// Executed only in the temporary parity browser, never in the built HTML
// used for screenshots. The pre-existing audit hook catches actual orders.
function elementProbe(input) {
  const {frames,omitClick,only}=input;
  const normalize=x=>String(x??'').normalize('NFC').replace(/\s+/gu,' ').trim();
  const uniq=xs=>[...new Set(xs.map(normalize).filter(Boolean))];
  const root=()=>document.querySelector('[data-solo-scene="battle"]');
  function isShown(el){
    if(!el?.getClientRects().length)return false;
    const state=getComputedStyle(el);
    if(state.visibility==='hidden'||state.visibility==='collapse')return false;
    for(let n=el;n;n=n.parentElement){
      const css=getComputedStyle(n);
      if(n.hidden||css.display==='none'||Number(css.opacity)===0||css.contentVisibility==='hidden')return false;
    }
    return true;
  }
  function identity(el){
    const attrs=['data-hex','data-pick','data-arrow','data-bt','data-nj','data-unit','data-symbol'];
    const attr=attrs.find(k=>el.hasAttribute(k)),val=attr?el.getAttribute(attr):null;
    const sel=attr?'['+attr+'="'+CSS.escape(val)+'"]':el.localName+'[role="button"]';
    const index=[...root().querySelectorAll(sel)].indexOf(el);
    const name=el.querySelector('.bt-name,b')?.textContent, aria=el.getAttribute('aria-label');
    const ref=attr==='data-hex'||attr==='data-pick'||attr==='data-unit'?val:normalize(aria??el.textContent)||null;
    return {sel,index,ref,name:normalize(name??val??aria),id:sel+'#'+(index+1)};
  }
  function state(){
    const info=document.querySelector('.bt-view[data-step]');
    const title=document.querySelector('.bt-target-head b');
    const chosen=document.querySelector('[data-pick][aria-pressed="true"] b');
    const dialog=document.querySelector('#nj-dialog[open]');
    const hints=[...document.querySelectorAll('.bt-tip span,.bt-target,.bt-target-head,.bt-g4-guard-scope,[data-g4-guard-copy],[data-g4-guard-reply],#nj-dialog[open],#nj-toast:not([hidden])')];
    const view=[...root().querySelectorAll('p,li,output,h2,h3,button,[role="status"]')].filter(isShown);
    return {
      step:Number(info?.dataset.step), side:info?.dataset.btSide, round:Number(info?.dataset.btRound),
      selected:normalize(chosen?.textContent), target:normalize(title?.textContent),
      dialog:normalize(dialog?.innerText), visible:uniq(view.flatMap(x=>(x.innerText??'').split('\n'))),
      hints:uniq(hints.filter(isShown).flatMap(x=>(x.innerText??'').split('\n')))
    };
  }
  function enter(el){
    for(const name of ['pointerover','pointerenter','mouseover','mouseenter']){
      const Type=name.startsWith('pointer')?PointerEvent:MouseEvent;
      el.dispatchEvent(new Type(name,{bubbles:name.endsWith('over'),cancelable:true}));
    }
  }
  function added(first,second){
    return second.filter(x=>!first.includes(x));
  }
  return frames.map(frame=>{
    const setup=()=>window.auditSolo.load(frame.g);
    setup();
    const now=state();
    if(now.step!==frame.step||now.round!==frame.round||now.side!=='player')throw Error('Stan audytu nie odpowiada jawnemu prefiksowi: '+frame.id);
    const specs=[...root().querySelectorAll('[data-hex],[data-pick],[data-arrow],[data-bt],[data-nj],[data-unit],[data-symbol],[role="button"]')]
      .filter(isShown).map(identity).filter(x=>x.index>=0&&(!only||only.includes(x.sel)));
    const rows=[];
    for(const spec of specs){
      setup();
      let el=root().querySelectorAll(spec.sel)[spec.index];
      if(!el||!isShown(el))throw Error('Zmienił się element '+frame.id+'/'+spec.id);
      const before=state();
      const titles=uniq([el.getAttribute('title'),el.getAttribute('data-hint'),...Array.from(el.querySelectorAll('title')).map(t=>t.textContent)]);
      const aria=el.getAttribute('aria-label');
      enter(el);
      const hovered=state();
      const hover=uniq([...titles,...added(before.hints,hovered.hints),...added(before.visible,hovered.visible)]);
      setup();
      el=root().querySelectorAll(spec.sel)[spec.index];
      window.auditSolo.clearOrder();
      const disabled=el.disabled||el.getAttribute('aria-disabled')==='true';
      if(!disabled&&spec.sel!==omitClick)el.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true}));
      const after=state(),issued=window.auditSolo.issued();
      const changes=uniq([...added(before.visible,after.visible),...added(before.hints,after.hints),
        ...['selected','target','dialog'].filter(k=>before[k]!==after[k]).map(k=>after[k])]);
      const changed=changes.length>0||before.visible.length!==after.visible.length||
        ['selected','target','dialog'].some(k=>before[k]!==after[k]);
      if(!hover.length&&!changed&&!issued&&spec.sel!==omitClick)continue;
      rows.push({...spec,labels:uniq([aria]),hover,click:{issued,changed,changes,disabled}});
    }
    return {id:frame.id,states:now,rows};
  });
}

function publicCLI(prefix) {
  const {createFord:create}=require('./przeprawa.cjs'), terminal=create({seed:36});
  for(const command of prefix){
    assert(terminal.commands().split('\n').some(line=>normal(line).replace(/^\d+\. /,'').startsWith(command+' : ')),
      'Ziarno 36: CLI nie proponuje tego samego jawnego rozkazu '+command);
    terminal.step(command);
  }
  return terminal;
}

function readElementCLI(prefix, ref, click) {
  if(!ref)return {available:false,text:'',changed:false,error:'Brak odniesienia w CLI'};
  const terminal=publicCLI(prefix), pre=click?terminal.show():null;
  const cmd=(click?'wybierz ':'opis ')+ref;
  try{
    const text=terminal.step(cmd)??'';
    return {cmd,available:true,text,changed:click&&terminal.show()!==pre};
  }catch(error){
    if(!/Niedostępny rozkaz|Nie ma tego pola/.test(error.message))throw error;
    return {cmd,available:false,text:'',changed:false,error:error.message};
  }
}

function elementCompare(cases, probes, options={}) {
  assert.deepEqual(cases.map(x=>x.id),probes.map(x=>x.id));
  const norm=x=>normal(x).normalize('NFC');
  const covers=(text,t)=>{
    const got=norm(text), ask=norm(t);
    return ask.length>3?got.includes(ask):String(text).split(/[\n·•]/u).some(s=>norm(s)===ask);
  };
  const rows=[];
  for(const [i,frame] of cases.entries()){
    const cache=new Map();
    const answered=(r,click)=>{
      const key=(click?'klik/':'opis/')+r.ref;
      if(!cache.has(key))cache.set(key,readElementCLI(frame.cli,r.ref,click));
      const answer=cache.get(key);
      return !click&&options.replaceDescription&&answer.available?
        {...answer,text:options.replaceDescription(r,answer.text,frame,cache)}:answer;
    };
    assert(probes[i].rows.length>0,'Brak publicznych elementów w '+frame.id);
    for(const r of probes[i].rows){
      const look=answered(r,false), click=answered(r,true);
      // Geometry or tooltip prose only from this element. Where hover has no
      // additional text, still require its public label rather than crediting
      // an empty output for any unrelated command.
      const expected=r.hover.length?r.hover:r.labels;
      const descOk=look.available&&expected.length>0&&expected.every(t=>covers(look.text,t));
      // An issued command is not preview selection. No event is not
      // equivalent to a CLI click which opens a card.
      const clickOk=!r.click.issued&&look.available&&
        (r.click.changed?click.available&&click.changed&&r.click.changes.every(t=>covers(click.text,t)):
          !click.changed);
      rows.push({id:frame.id+' R'+frame.round+'/k'+frame.step,element:r.id,ref:r.ref,expected,descOk,
        clickOk,screen:r.click,look,click});
    }
  }
  return rows;
}

function elementSummary(rows){
  const opis=rows.filter(x=>x.descOk).length, klik=rows.filter(x=>x.clickOk).length, n=rows.length;
  return 'ZGODNOŚĆ PO ELEMENCIE (ziarno 36): elementów '+n+', opis zgodny '+opis+'/'+n+', kliknięcie zgodne '+klik+'/'+n;
}
function elementReport(rows){
  const escape=x=>normal(x).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/\|/g,'&#124;');
  const lines=['# Zgodność po elemencie','',elementSummary(rows),'',
    'Kadry i zgodność: ziarno 36 (to samo co gra w przeglądarce); tester na ślepo gra domyślnie na 246013.',
    'Po ruchu wroga porównujemy pierwszy wspólny stan po oddaniu sterowania. Próby kliku zaczynają od tego samego stanu; natywny rozkaz nie jest podglądem wybierz. Liczymy także nazwane elementy z najechaniem, których klik nic nie robi, jeśli ich odpowiednik w CLI też pozostaje w tym samym stanie.',
    '', '| Stan | Element | Próba | Ekran | Tryb tekstowy |','|---|---|---|---|---|'];
  for(const r of rows){
    if(!r.descOk)lines.push('| '+[r.id,r.element,'opis',r.expected.join(' / ')||'brak osobnej treści',
      (r.look.cmd??'bez polecenia')+': '+(r.look.error??r.look.text)].map(escape).join(' | ')+' |');
    if(!r.clickOk)lines.push('| '+[r.id,r.element,'kliknięcie',
      r.screen.issued?'wydaje rozkaz':r.screen.changed?r.screen.changes.join(' / '):'bez zmiany',
      (r.click.cmd??'bez polecenia')+': '+(r.click.error??(r.click.changed?r.click.text:'bez zmiany'))].map(escape).join(' | ')+' |');
  }
  return lines.join('\n')+'\n';
}
async function elementMain(use){
  const load=loadG4(), testCases=elementCases(load), refs=await browser(load,testCases,{perElement:true});
  const rows=elementCompare(testCases,refs);
  const flag=use.indexOf('--out'), target=resolve(flag>=0?use[flag+1]:'wyniki-kontroli/zgodnosc-po-elemencie.md');
  fs.mkdirSync(dirname(target),{recursive:true});
  fs.writeFileSync(target,elementReport(rows));
  console.log(elementSummary(rows));
}

async function main() {
  const use = process.argv.slice(2);
  if(use.includes('--po-elemencie'))return elementMain(use);
  const select = (flag, fallback) => use.includes(flag)?use[use.indexOf(flag)+1]:fallback;
  const label = select('--label','po'), target = resolve(select('--out',join(directory,'raport.md')));
  const proof = select('--json',null), browserFile=select('--browser-json',null);
  const load = loadG4(), testCases = cases(load), ref = await browser(load,testCases);
  if(browserFile)fs.writeFileSync(browserFile,JSON.stringify(ref));
  assert.deepEqual(ref.map(r=>r.id),testCases.map(t=>t.id));
  const rows = testCases.map((t,i)=>compare(t,ref[i],load));
  const out = report(rows,label);
  fs.mkdirSync(dirname(target),{recursive:true});
  fs.writeFileSync(target,out.text);
  if(proof) fs.writeFileSync(proof,JSON.stringify({rows,totals:out.totals},null,2)+'\n');
  console.log(out.summary);
}
if(require.main===module) {
  main().catch(err=>{console.error(err.stack);process.exitCode=1;});
}
module.exports={cases,browser,compare,report,elementCases,elementCompare,elementSummary};
