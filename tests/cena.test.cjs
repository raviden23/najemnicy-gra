'use strict';
const test=require('node:test'),a=require('node:assert/strict');
const {check,cases,replay,historical}=require('./diag/cena-odwrotu.cjs');
test('Odwrót · bezpieczna próba na kopii, cel, sprzęt, pomoc i powalony',()=>{
 const rows=cases().map(s=>check(replay(s.save,s.orders)));
 a.deepEqual(rows.map(r=>r.q.payout),[0,7,14,12,0,0]);
 a.deepEqual(rows.map(r=>r.q.retained.length),[0,1,1,1,0,0]);
 a.deepEqual(rows.at(-1).left,['Miran']);
 a.equal(rows[4].q.relief,true);
 a.equal(rows[0].q.relief,false);
});
test('Odwrót · termin przybycia, realne potrącenia i żołd płatny z sakwy',()=>{
 for(const [delay,money,expected] of [[6,null,[13,0,17,0]],[7,null,[0,0,4,0]],[16,null,[0,0,4,6]],[16,0,[0,4,0,0]]]){
  const {q,before,lines}=historical(delay,money);
  a.deepEqual([q.punctual,q.debtPaid,q.cash,q.upkeep],expected);
  a.equal(q.finalGold,before.gold+q.cash-q.upkeep);
  a.equal(lines.join(' ').includes('w sakwie'),Boolean(q.upkeep||q.debtPaid));
  if(q.upkeep||q.debtPaid)a(lines.join(' ').includes(before.gold+' → '+q.finalGold));
 }
});
