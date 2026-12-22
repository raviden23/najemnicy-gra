'use strict';
// Integer-only 32-bit LCG; zero is a valid seed. Never advance on a preview.
function roll(seed) {return (Math.imul(seed>>>0,1664525) + 1013904223) >>> 0;}
function derive(seed,key){
  let x=(seed ^ 0x811c9dc5)>>>0;
  const s=String(key);
  for(let i=0;i<s.length;++i){x=Math.imul(x^s.charCodeAt(i),0x01000193)>>>0;}
  x^=x>>>16; x=Math.imul(x,0x7feb352d); x^=x>>>15; x=Math.imul(x,0x846ca68b);
  return (x ^ (x>>>16))>>>0;
}
function percent(seed){
  do { seed=roll(seed); } while(seed>=4294967200);
  return {seed, value:Math.floor(seed/42949672)};
}
const maxHp = stats => 10;
module.exports={roll,derive,percent,maxHp};
