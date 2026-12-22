'use strict';
// Historical oracles use v10 bytes. Remove only additive changes; every
// historical amount, order, injury, hour, and even field order stays exact.
const assert=require('node:assert/strict');
function state10(state) {
 const s=structuredClone(state);
 assert.equal(s.format,11);assert.equal(s.quay.boat,null);
 s.format=10;delete s.quay;
 for(const r of s.completed)delete r.manifest;
 return s;
}
function save10(text) {
 const envelope=JSON.parse(text);
 assert.equal(envelope.data,11);assert.equal(envelope.version,11);
 envelope.data=envelope.version=10;envelope.state=state10(envelope.state);
 return JSON.stringify(envelope);
}
module.exports={state10,save10};
