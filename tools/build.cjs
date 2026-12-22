'use strict';
// Self-contained build using only Node standard modules. Code, JSON, CSS and assets are embedded as-is.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),vm=require('node:vm');
const root=path.resolve(__dirname,'..'),extension=path.extname;
const read=file=>fs.readFileSync(path.join(root,file),'utf8').replace(/^\ufeff/,'');
const data=file=>JSON.parse(read(file));
const q=x=>JSON.stringify(x);
function graphic(group){
  if(typeof group!=='string') return Array.isArray(group)?group.map(graphic):Object.fromEntries(Object.entries(group).map(([k,v])=>[k,graphic(v)]));
  const file='art/'+group;
  if(extension(file)==='.json')return data(file);
  if(extension(file)==='.ttf' || file.includes('land/')){
    const type=extension(file)==='.ttf'?'font/ttf':'image/svg+xml';
    return 'data:'+type+';base64,'+fs.readFileSync(path.join(root,file)).toString('base64');
  }
  return read(file).trim();
}
function assets(){return graphic(data('art/manifest.json'));}
function source(main){
  const reg=new Map(),edges={};
  function embed(file){
    if(reg.has(file))return;
    if(file.startsWith('../')||path.isAbsolute(file))throw Error(file);
    const code=extension(file)==='.json' ? 'module.exports='+q(data(file))+';' : read(file);
    reg.set(file,code);
    const links={};
    for(const found of code.matchAll(/\brequire\(\s*['"]([^'"]+)['"]\s*\)/g)){
      const dep=found[1];
      if(!dep.startsWith('.')||!/[.](json|cjs)$/.test(dep))throw Error('Non-local import '+dep+' within '+file);
      const target=path.posix.normalize(path.posix.join(path.posix.dirname(file),dep));
      links[dep]=target;embed(target);
    }
    edges[file]=links;
  }
  embed(main);
  const registry=[...reg].map(([key,body])=>q(key)+':function(module,exports,require){\n'+body+'\n}').join(',\n');
  return '(()=>{const registry={'+registry+'},edges='+q(edges)+',cache=Object.create(null);'+
    'function get(id){if(cache[id])return cache[id].exports;const m=cache[id]={exports:{}};registry[id](m,m.exports,dep=>get(edges[id][dep]));return m.exports;}return get('+q(main)+');})()';
}
function build(target='dist/Najemnicy.html'){
  const pl=data('app/pl.json'),bundle=assets();
  const fonts=Object.entries(bundle.fonts).map(([key,uri])=>'@font-face{font-family:"'+(key.startsWith('serif')?'Druk':'Czytanie')+'";font-weight:'+key.slice(-3)+';font-style:normal;font-display:swap;src:url("'+uri+'") format("truetype")}').join('\n');
  delete bundle.fonts;
  const css=[fonts,...['app/style.css','campaign/view.css','platform/view.css','platform/jobs.css','battle/view.css'].map(read)].join('\n');
  const js="'use strict';\n"+source('app/main.cjs')+'.boot('+q(bundle)+');';
  new vm.Script(js);
  const str='<!doctype html>\n<html lang="pl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1">'+
   '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; object-src \'none\'; frame-src \'none\'; base-uri \'none\'; form-action \'none\'; img-src data: blob:; style-src \'unsafe-inline\'; font-src data:; script-src \'unsafe-inline\'; connect-src \'none\'">'+
   '<title>'+pl.series+' • '+pl.game+'</title><link rel="icon" href="'+bundle.art.mark+'"><style>'+css+'</style></head>'+
   '<body><main id="nj-app"><noscript>'+pl.initError+'</noscript></main><dialog id="nj-dialog" class="nj-dialog" aria-labelledby="nj-dialog-title"></dialog><div class="nj-toast" role="status" id="nj-toast" hidden></div><input id="nj-file" type="file" accept=".json,application/json" hidden>'+
   '<script>'+js.replace(/<\/script/gi,'<\\/script')+'</script></body></html>\n';
  const file=path.resolve(root,target);
  fs.mkdirSync(path.dirname(file),{recursive:true});
  fs.writeFileSync(file+'.new',str); fs.renameSync(file+'.new',file);
  return {file,bytes:Buffer.byteLength(str),sha256:crypto.createHash('sha256').update(str).digest('hex')};
}
if(require.main===module)console.log(build(process.argv[2]));
module.exports={build,assets,source};
