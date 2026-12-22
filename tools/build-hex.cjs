'use strict';

const fs=require('node:fs'), path=require('node:path'),vm=require('node:vm');
const {source}=require('./build.cjs');
const scene=require('../app/hex-scene.cjs');
const {variantScenario}=require('../app/hex-variant-index.cjs');
const tableStyle=require('../app/hex-table-style.cjs');
const stylesheet=`
body{font:16px system-ui;background:#211e25;color:#fff4e6;margin:1rem}main{max-width:1170px;margin:auto;padding-bottom:2rem}h1,h2,p{margin:.45rem 0}h2{font-size:1.05rem}button{font:inherit;color:inherit;background:#364253;border:1px solid #b2aba5;border-radius:4px;padding:.35rem .5rem;margin:.15rem;cursor:pointer}button:focus-visible{outline:3px solid #ffe062}button[aria-pressed="true"]{background:#694520}.queue ol{display:flex;flex-wrap:wrap;gap:.35rem;padding:0;list-style:none;margin:.35rem 0}.queue li{padding:.2rem .45rem;border:1px solid #a5a0a0}.queue li[aria-current]{outline:2px solid #ffe062}.queue li.player{background:#21495a}.queue li.enemy{background:#63363b}.board-viewport{overflow:auto}.board{position:relative;margin:.55rem 0}.hex{position:absolute;box-sizing:border-box;width:92px;height:91px;text-align:center;font-size:11px;line-height:1.13;padding:18px 6px 8px;margin:0;display:flex;flex-direction:column;align-items:center;gap:2px;justify-content:center;clip-path:polygon(50% 0%,100% 25%,100% 75%,50% 100%,0% 75%,0% 25%);background:#35343d;border:0;color:inherit}.hex strong{font-size:13px}.hex.player{background:#21495a}.hex.enemy{background:#63363b}.hex.active{background:#315d45}.hex.reach{box-shadow:inset 0 0 0 4px #ffad52}.hex.route{background:#514b27;color:#fff2a0}button.hex{background:#45566c;color:#fff}button.hex.route{background:#776329}button.hex:focus-visible{background:#776329;outline:0}.coord{font-weight:700}.choices,.preview,.threats,.queue{padding:.35rem .55rem;border-bottom:1px solid #514956;margin:.35rem 0}.preview{border:1px solid #ae9562}.warning{color:#ffe08a;font-weight:700}`;
function build(output,pool='shared',{legacy=pool==='split',counterattack=false,moraleArchive=false,bridgeArchive=false,variant}={}){
 if(!['shared','split'].includes(pool))throw Error('Nieznana pula.');
 if(typeof legacy!=='boolean'||typeof counterattack!=='boolean'||pool==='split'&&!legacy||counterattack&&legacy)throw Error('Kontratak jest osobną alternatywą nowej bitwy ze wspólnymi PA.');
 if(typeof moraleArchive!=='boolean'||moraleArchive&&(pool!=='shared'||legacy||counterattack))throw Error('Archiwum Dwie chorągwie jest osobną wersją.');
 if(typeof bridgeArchive!=='boolean'||bridgeArchive&&(legacy||counterattack||moraleArchive||pool!=='shared'||variant))throw Error('Archiwum Kładka jest osobną wersją.');
 if(variant&&(legacy||counterattack||moraleArchive||!variantScenario(variant)))throw Error('Nieznany lub sprzeczny wariant magii.');
 const p=path.resolve(output);
 fs.mkdirSync(path.dirname(p),{recursive:true});
 const archivedName=pool==='split'?'Najemnicy-Osobne-PA.html':counterattack?'Najemnicy-Kontratak.html':moraleArchive?'Najemnicy-Dwie-Choragwie.html':bridgeArchive?'Najemnicy-Kladka.html':null;
 if(archivedName){
  // The historical standalones stay byte-for-byte, including their own runtimes.
  const archived=path.resolve(__dirname,'../wydanie/alternatywy',archivedName);
  if(p!==archived)fs.copyFileSync(archived,p);
  return p;
 }
 const current=variantScenario(variant)??(legacy?scene:require('../app/hex-scene-riders.cjs'));
 if(!current?.name)throw Error('Brakuje domyślnej sceny z magią.');
 const config=JSON.stringify({pool,legacy,counterattack,mockup:true,...(variant?{variant}:{})});
 const js=source('app/hex-screen.cjs')+'.boot('+config+');';
 new vm.Script(js);
 const title='Najemnicy · '+current.name;
 const csp="default-src 'none';script-src 'unsafe-inline';style-src 'unsafe-inline'";
 const html='<!doctype html><html lang="pl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="'+csp+'"><title>'+title+'</title><style>' +stylesheet+tableStyle+'</style></head><body><main id="gra"></main><script>'+js.replace(/<\/script/gi,'<\\/script')+'</script></body></html>\n';
 fs.writeFileSync(p,html);return p;
}
function buildRelease(dist){
 return [build(path.join(dist,'Najemnicy.html'),'shared'),
  build(path.join(dist,'alternatywy','Najemnicy-Kladka.html'),'shared',{bridgeArchive:true})];
}
// Development callers may still build individual variants explicitly via build(..., {variant}).
if(require.main===module)for(const file of buildRelease(path.resolve(__dirname,'../dist')))console.log(file);
module.exports={build,buildRelease};
