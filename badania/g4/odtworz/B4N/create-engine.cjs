const f=require('node:fs'),crypto=require('node:crypto'),assert=require('node:assert/strict');
const h=b=>crypto.createHash('sha256').update(b).digest('hex');
let a=f.readFileSync('B4-adapter-original.cjs','utf8');
assert.equal(h(a),'72077f50e0577e9e124783bb237cb0d383323ff38ef5ee627768d3c0d5f30144');
assert.equal(h(f.readFileSync('policy.cjs')),'a81953d3a16ff44264456c9adfd2b178e44e982c73592e2ab1820b5ae6f5e978');
function swap(x,y){assert(a.includes(x),x);a=a.replace(x,y);}
swap("const {assign,decide,focus,d,possibilities}=require('./policy.cjs');","const {focus,d,possibilities}=require('./policy.cjs');\nconst {assign,decide}=require('./naive.cjs');");
swap('54a0562a3547d4d7ef9bb58da09d40dbace149ebf691ce5d03f2913604012f64','5403012984eecb825f41a10edadfc6f112bc0c149d6d438f62345a8467ab449d');
swap("const config=['adapter.cjs','policy.cjs','settings.md','protocol.md'];","const config=['engine-n.cjs','B4-adapter-original.cjs','policy.cjs','naive.cjs','protocol.md','measure.cjs','selection.py'];");
swap("const {g,clicks,order,startHash,rng,rng0}=start(seed,recruit);","const {g,clicks,order,startHash,rng,rng0}=start(seed,recruit);");
swap('assert.deepEqual(seeds,[1930174656,3085202694,2433035293,2075733936,105240941,3762560887,2125832101,2085723320]);',
"assert.deepEqual(seeds,[1930174656,3085202694,2433035293,2075733936,105240941,3762560887,2125832101,2085723320]);\n"+
"const fresh=Array.from({length:6},(_,j)=>parseInt(sha('NJ09-B4N-H/'+(j+1)).slice(0,8),16));\n"+
"assert.deepEqual(fresh,[2704305628,3175483143,2769646919,2053419339,2139873346,3852116362]);assert.equal(new Set([...seeds,...fresh]).size,14);seeds.push(...fresh);");
swap('start:b.step+1,...pick,otherPositionAttack:alternativeAttack,escort:assigned,view:v,',
'start:b.step+1,...pick,otherPositionAttack:alternativeAttack,escort:assigned,view:v,\n'+
'  noAttackAnyPosition:!allOptions.some(x=>x.action?.type==="attack"), noGuardAnyPosition:!allOptions.some(x=>x.action?.type==="guard"),');
a=a.slice(0,a.indexOf('function execute(folder)'))+"module.exports={start,publicView,adapter,html,canon,sha,run,seeds};\n";
f.writeFileSync('engine-n.cjs',a);
