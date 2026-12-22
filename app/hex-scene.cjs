'use strict';
module.exports={
 name:'Starcie na rozdrożu',width:8,height:6,
 units:[
  ['Lena','player',1,1,'sword',13,7,10],['Ira','player',1,2,'pike',12,3,12],
  ['Miran','player',0,3,'bow',10,1,13],['Nera','player',1,4,'hammer',14,6,10],
  ['Wit','enemy',5,1,'sword',12,5,12],['Ruda','enemy',5,2,'bow',10,2,12],
  ['Grot','enemy',6,1,'hammer',12,5,10],['Kuna','enemy',5,3,'pike',11,3,12],
  ['Sroka','enemy',6,3,'dagger',10,0,13],['Marek','enemy',5,4,'sword',11,3,12]
 ]
};

// Rozdroże (#85) remains the original export; #93 is opt-in to core rules
// and is selected as the default only by the public entry points.
module.exports.formationsScene={
 name:'Dwa przejścia pod urwiskiem',width:10,height:7,
 formations:true,obstacles:['4,5','6,1'],
 equipment:{Lena:{shield:true},Wit:{shield:true}},skills:{Nera:['swap']},
 units:[
  ['Miran','player',0,3,'bow',10,1,13],['Ira','player',2,3,'pike',12,3,12],
  ['Ada','player',3,3,'hook',11,3,12],['Lena','player',2,5,'sword',13,7,10],
  ['Nera','player',1,5,'sword',14,6,10],
  ['Wit','enemy',5,3,'sword',12,5,12],['Ruda','enemy',6,4,'bow',10,2,12],
  ['Grot','enemy',3,5,'hammer',12,5,10],['Kuna','enemy',7,3,'pike',11,3,12],
  ['Sroka','enemy',6,2,'dagger',10,0,13],['Marek','enemy',8,4,'sword',11,3,12],
  ['Borys','enemy',5,2,'hook',11,4,11]
 ]
};

// #102: separate opt-in, both old hexcrawl scenarios remain unchanged.
module.exports.moraleScene={
 name:'Dwie chorągwie',width:11,height:8,formations:true,morale:true,
 obstacles:['4,2','4,5','5,6'],
 equipment:{Lena:{shield:true},Wit:{shield:true},Bogdan:{shield:true}},
 skills:{Nera:['swap']},
 enemyGroups:[
  {id:'brod',name:'Tarczownicy z Brodu',style:'shield',members:['Wit','Bogdan','Borys','Grot']},
  {id:'skarpa',name:'Łucznicy ze Skarpy',style:'bow',members:['Ruda','Kalina','Marek','Sroka']}
 ],
 units:[
  ['Miran','player',1,3,'bow',10,1,13],['Lena','player',2,2,'sword',13,7,10],
  ['Ira','player',2,5,'pike',12,3,12],['Ada','player',2,4,'hook',11,3,12],
  ['Nera','player',1,4,'sword',14,6,10],['Dagna','player',1,2,'hammer',12,5,10],
  ['Wit','enemy',6,2,'sword',12,5,12],['Bogdan','enemy',6,4,'sword',12,5,12],
  ['Borys','enemy',6,3,'hook',11,4,11],['Grot','enemy',6,5,'hammer',12,5,10],
  ['Ruda','enemy',7,3,'bow',10,2,12],['Kalina','enemy',8,2,'bow',9,1,11],
  ['Marek','enemy',7,5,'sword',11,3,12],['Sroka','enemy',6,6,'dagger',10,0,13]
 ]
};

// #110: wspólny rdzeń, jeszcze bez wariantu kombinacji.
module.exports.magicScene={
 name:'Dwa brzegi rozpadliny',width:10,height:7,formations:true,morale:true,magic:true,
 obstacles:['4,2','4,4'],
 equipment:{Lena:{shield:true},Wit:{shield:true}},
 skills:{Nera:['swap']},
 mages:{Ada:{manaMax:5},Wrona:{manaMax:5}},
 enemyGroups:[
  {id:'grobla',name:'Tarczownicy z Grobli',style:'shield',members:['Wit','Borys','Grot']},
  {id:'mur',name:'Łucznicy spod Muru',style:'bow',members:['Ruda','Kuna','Wrona']}
 ],
 units:[
  ['Ada','player',1,3,'dagger',11,3,12],['Lena','player',2,3,'sword',13,7,10],
  ['Miran','player',1,2,'bow',10,1,13],['Nera','player',1,4,'sword',14,6,10],
  ['Ira','player',2,5,'pike',12,3,12],
  ['Wrona','enemy',7,3,'dagger',11,3,12],['Wit','enemy',6,3,'sword',12,5,10],
  ['Ruda','enemy',7,2,'bow',10,2,13],['Borys','enemy',6,4,'hook',11,4,12],
  ['Grot','enemy',7,4,'hammer',12,5,10],['Kuna','enemy',6,5,'pike',11,3,12]
 ]
};
