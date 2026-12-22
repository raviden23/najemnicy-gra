'use strict';

// Podłoże makiety jest danymi prezentacji. Nie trafia do create, fact ani do kosztu kroku.
const decorations={
 'Jeźdźcy skrzydeł':{'1,5':'puddle','2,5':'puddle','3,5':'gravel','8,3':'gravel'},
 'Kamienny dziedziniec':{'2,3':'puddle','3,3':'puddle','7,2':'gravel','8,4':'gravel'},
 'Kładka na rozpadlinie':{'2,2':'puddle','2,4':'gravel','7,5':'gravel','8,5':'puddle'},
 'Dwie chorągwie':{'2,3':'puddle','3,4':'gravel','7,4':'puddle','8,3':'gravel'},
 'Dwa przejścia pod urwiskiem':{'3,2':'puddle','4,2':'gravel','2,4':'puddle','7,4':'gravel'},
 'Starcie na rozdrożu':{'2,2':'puddle','3,2':'gravel','3,3':'puddle','4,3':'gravel'}
};
const decorationNames={puddle:'Płytka kałuża',gravel:'Żwir'};
const distance=(a,b)=>Math.max(Math.abs(a.q-b.q),Math.abs(a.r-b.r),Math.abs(a.q+a.r-b.q-b.r));
function paintTerrain(fact){
 const layout=Object.hasOwn(decorations,fact.name)?decorations[fact.name]:null;
 const marks=new Map();
 if(!layout)return marks;
 const functional=fact.cells.filter(c=>c.obstacle||c.lowWall||c.elevation);
 for(const c of fact.cells){
  if(c.moveCost===1&&Object.hasOwn(layout,c.id)&&functional.every(feature=>distance(c,feature)>=2))marks.set(c.id,layout[c.id]);
 }
 return marks;
}
module.exports={paintTerrain,decorationNames};
