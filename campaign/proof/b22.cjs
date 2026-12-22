'use strict';
const B=require('../core.cjs'),A=require('../../battle/core.cjs'),F=require('../../app/flow.cjs');
function sample(){
 let g=F.open(B.create({name:'Próba wsparcia',seed:521,homeMode:'fixed'}));
 function act(cmd){g=F.transition(g,cmd);while(g.battle?.side==='enemy')g=F.transition(g,A.choose(g.battle));}
 for(const cmd of require('./B19-owner-521-orders.json'))act(cmd);
 for(const cmd of [{type:'closeReport'},{type:'travel',to:'home'},{type:'tick',hours:6},{type:'swapHome',stay:'ira'},{type:'swapHome',stay:'miran'}])act(cmd);
 return g.campaign;
}
module.exports={sample};
