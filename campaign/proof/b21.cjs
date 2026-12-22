'use strict';
const B=require('../core.cjs'),{pilot}=require('./b17.cjs');
function sample(){
 const s=pilot({mode:'mobile',stop:'meeting'});
 // Measurement fixture: the real lineup, with all four armor pieces worn.
 for(const u of B.living(s))u.equipment.durability=0;
 return s;
}
module.exports={sample};
