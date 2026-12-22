'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {spawnSync}=require('node:child_process');
const path=require('node:path');
const {create}=require('../app/przy-mnie.cjs');
const fixtures=[
  {
    "seed": 36,
    "finish": "win",
    "ids": [
      6,
      15,
      24,
      44,
      39,
      44,
      23,
      54,
      51,
      44,
      23,
      60,
      65,
      60,
      69,
      21,
      75,
      69,
      75,
      69,
      75,
      77
    ],
    "draws": 33,
    "expected": [
      [
        2,
        "Ruda",
        "Lena",
        "Łuk"
      ],
      [
        3,
        "Kuna",
        "Nera",
        "Włócznia"
      ],
      [
        4,
        "Ruda",
        "Ira",
        "Łuk"
      ],
      [
        6,
        "Sroka",
        "Ada",
        "Laska"
      ]
    ],
    "tail": []
  },
  {
    "seed": 36,
    "finish": "loss",
    "ids": [
      6,
      15,
      24,
      44,
      39,
      44,
      23,
      54,
      51,
      60,
      64,
      23,
      60,
      64,
      23,
      66,
      66
    ],
    "draws": 30,
    "expected": [
      [
        2,
        "Ruda",
        "Lena",
        "Łuk"
      ],
      [
        3,
        "Kuna",
        "Nera",
        "Włócznia"
      ],
      [
        4,
        "Ruda",
        "Ira",
        "Łuk"
      ],
      [
        4,
        "Borys",
        "Ada",
        "Miecz"
      ]
    ],
    "tail": [
      "Miran"
    ]
  },
  {
    "seed": 4,
    "finish": "win",
    "ids": [
      6,
      15,
      24,
      44,
      39,
      44,
      23,
      53,
      54,
      55,
      57,
      48,
      61,
      21,
      28,
      68,
      70,
      74,
      57,
      77,
      77,
      80,
      71,
      65,
      85,
      46,
      95,
      27,
      88,
      98,
      105
    ],
    "draws": 28,
    "expected": [[6,"Kuna","Ada","Włócznia"]],
    "tail": []
  }
];
const line=([round,actor,target,weapon])=>'Runda '+round+': '+target+' · śmiertelny cios: '+actor+' · broń: '+weapon+'.';
for(const f of fixtures)test(f.finish+' seed '+f.seed+': wcześniejsze straty nie dublują końcowych wiadomości',()=>{
 const g=create({seed:f.seed});
 for(const id of f.ids){
  assert.deepEqual(g.fact().earlierLosses,[]);
  assert(!g.show().includes('Wcześniejsze straty'));
  g.step(id);
 }
 const view=g.fact();
 assert.equal(view.finish,f.finish);
 assert.equal(g.audit().draws.length,f.draws);
 assert.equal(g.audit().tape.length,f.ids.length);
 assert.deepEqual(view.earlierLosses,f.expected.map(line));
 assert.equal(new Set(view.earlierLosses).size,view.earlierLosses.length);
 for(const id of f.tail)assert([view.lastResolution.own,...view.lastResolution.replies].some(x=>x.endsWith('Poległ(a): '+id+'.')));
 assert(!f.tail.some(id=>view.earlierLosses.some(row=>row.startsWith(row.split(': ')[0]+': '+id+' ·'))));
 const cli=spawnSync(process.execPath,[path.resolve(__dirname,'../tools/przeprawa.cjs'),'--mala','--seed',String(f.seed)],{input:f.ids.join('\n')+'\n',encoding:'utf8'});
 assert.equal(cli.status,0,cli.stderr);
 const heading=cli.stdout.split('\n').filter(x=>x==='Wcześniejsze straty:');
 assert.equal(heading.length,f.expected.length?1:0);
 for(const row of f.expected.map(line))assert.equal(cli.stdout.split('\n').filter(x=>x===row).length,1);
});

test('średnia bitwa: śmierć widoczna w dawnym oknie siedmiu, ale poza bieżącym rozstrzygnięciem',()=>{
 const g=create({scenario:'dwa-przesmyki',seed:109});
 for (const id of [14,17,7,46,37,48,26,14,7,48,37,45,59,72,71,37,48,49,77,72,48,71,69,86,71,72,4,85,65,72,82,100,41,64,82,112,106,105,113,115,116,100,117,115,116])g.step(id);
 const v=g.fact(), visible=[v.lastResolution.own,...v.lastResolution.replies];
 assert.equal(v.finish,'win');
 assert(v.last.some(e=>e.target==='Miran'&&e.text.endsWith('Poległ(a): Miran.')));
 assert(!visible.some(x=>x.endsWith('Poległ(a): Miran.')));
 const msg=line([9,'Marek','Miran','Miecz']);
 assert.equal(g.show().split('\n').filter(x=>x===msg).length,1);
});
