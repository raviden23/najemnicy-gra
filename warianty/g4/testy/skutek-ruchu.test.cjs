'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const {A,F,source,start,person}=require('./przybory.cjs');
const {actionReason,moveExplanation}=source('view');
test('h: bez DOM: przy odejściu od sąsiedniego wroga atak jest niedostępny z podanego powodu',()=>{
  let b=start();
  person(b,'lena').at='B3';person(b,'ira').at='B2';
  person(b,'foe:0').at='A3';person(b,'foe:1').at='E3';
  const cmd=A.legal(b).find(c=>c.type==='move'&&c.actor==='lena'&&c.to==='C3');
  assert(cmd&&A.preview(b,cmd).breakAway);
  const protect={...b};
  Object.defineProperty(protect,'seed',{enumerable:true,get(){throw Error('Podpowiedź nie ma prawa odczytać ziarna.');}});
  assert.match(moveExplanation(protect,cmd),/od wroga stojącego obok.*nie może uderzyć.*może się osłonić/);
  b=A.dispatch(b,cmd);
  assert(F.reach(person(b,'lena'),'C3','E3'));
  assert.match(actionReason(b,'lena','attack','foe:1'),/od wroga stojącego obok.*nie może uderzyć/);
  assert.equal(actionReason(b,'lena','guard'),null);
});
