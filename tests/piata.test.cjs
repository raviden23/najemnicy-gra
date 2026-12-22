'use strict';
const test=require('node:test'),a=require('node:assert/strict');
test('Z Młyna: dwie chwile odejścia, dwa pierwszeństwa w izbie i wcześniejsza wyprawa z rannym',()=>{
 const out=require('./diag/izba.cjs');
 a.deepEqual(out.early.field.map(x=>x[1]).sort((a,b)=>a-b),[4,5,10]);
 a.deepEqual(out.before.field.map(x=>x[1]).sort((a,b)=>a-b),[1,4,5]);
});
test('Rozstrzyganie remisów w izbie według identyfikatorów odpowiada kolejności imion',()=>{
 const people=Object.entries(require('../campaign/data/company.json').people);
 a.deepEqual(people.slice().sort(([a],[b])=>a.localeCompare(b,'en')),
             people.slice().sort(([,a],[,b])=>a.name.localeCompare(b.name,'pl')));
});
