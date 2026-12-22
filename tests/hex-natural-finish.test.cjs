'use strict';

const {test}=require('node:test');
const assert=require('node:assert/strict');
const {play}=require('../badania/etap-85/pomiar.cjs');

for(const pool of ['shared','split'])for(const policy of ['odruch','pas']) {
  test(`Starcie na rozdrożu kończy się naturalnie: ${pool}, ${policy}`,()=>{
    const {last,game,actions,count,enemyAttacks}=play({pool,seed:36,policy});
    assert.equal(last.name,'Starcie na rozdrożu');
    assert.equal(last.ap.mode,pool);
    assert.ok(['win','loss'].includes(last.finish));
    const alive=side=>last.units.filter(u=>u.side===side&&u.hp>0&&!u.escaped);
    const defeated=last.finish==='win'?'enemy':'player';
    assert.equal(alive(defeated).length,0,'przegrana strona naprawdę opuściła planszę');
    assert.ok(alive(defeated==='player'?'enemy':'player').length>0,'wygrana strona nadal jest na planszy');
    assert.equal(last.active,null);
    assert.deepEqual(last.queue,[]);
    assert.deepEqual(game.actions(),[]);
    assert.equal(game.commands(true),'');
    assert.match(game.show(),last.finish==='win'?/^Wygrana\./m:/^Przegrana\./m);
    assert.ok(enemyAttacks>0,'wróg naprawdę wykonuje ciosy');
    if(policy==='pas'){
      assert.equal(actions.end,count);
      assert.equal(last.finish,'loss');
    } else {
      assert.ok(actions.move>0&&actions.attack>0,'polityka wykonała podejście i atak');
    }
  });
}
