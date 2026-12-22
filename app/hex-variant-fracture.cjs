'use strict';

// Standalone variant data. No default CLI, screen or packer registration here.
const scenario={
  "name": "Kamienny dziedziniec",
  "width": 10,
  "height": 7,
  "formations": true,
  "morale": true,
  "magic": true,
  "magicCombo": "fracture",
  "obstacles": [
    "4,1",
    "6,4",
    "3,5"
  ],
  "equipment": {
    "Tola": {
      "shield": true
    },
    "Wit": {
      "shield": true
    }
  },
  "mages": {
    "Maja": {
      "manaMax": 5
    },
    "Wrona": {
      "manaMax": 5
    }
  },
  "enemyGroups": [
    {
      "id": "straż",
      "name": "Straż dziedzińca",
      "style": "shield",
      "members": [
        "Wit",
        "Pył"
      ]
    },
    {
      "id": "skarpa",
      "name": "Łucznicy z muru",
      "style": "bow",
      "members": [
        "Wrona",
        "Sroka"
      ]
    }
  ],
  "units": [
    [
      "Maja",
      "player",
      1,
      3,
      "dagger",
      20,
      1,
      100
    ],
    [
      "Olek",
      "player",
      5,
      2,
      "sword",
      22,
      3,
      60
    ],
    [
      "Tola",
      "player",
      2,
      4,
      "sword",
      23,
      6,
      12
    ],
    [
      "Iga",
      "player",
      2,
      2,
      "bow",
      18,
      1,
      15
    ],
    [
      "Wit",
      "enemy",
      5,
      3,
      "sword",
      27,
      8,
      20
    ],
    [
      "Pył",
      "enemy",
      4,
      2,
      "dagger",
      18,
      4,
      14
    ],
    [
      "Wrona", "enemy", 6, 3, "dagger", 20, 1, 55
    ],
    [
      "Sroka", "enemy", 6, 2, "bow", 18, 1, 35
    ]
  ]
};
const fracture=require('./hex-magic-fracture.cjs');

function createCombo(scenario){
 return scenario?.magicCombo==='fracture'?fracture:null;
}

// Only call with a currently legal, ordinary attack preview produced by the core.
// This is a conditional hint, not a hit forecast or an enemy intent readout.
function describeAttack(fact,preview){
 const a=preview?.action;
 if(!fact||!a||a.type!=='attack'||fact.active!==a.actor)return null;
 const u=fact.units.find(x=>x.id===a.actor),v=fact.units.find(x=>x.id===a.target);
 if(!u?.hp||u.retreated||u.escaped||!v?.hp||v.retreated||v.escaped||u.side===v.side||!v.armor||!v.fracture||v.fracture.by===u.id)return null;
 return {kind:'fracture',actor:a.actor,target:a.target,at:v.at,source:v.fracture.by,
  text:'Zwykłe pełne trafienie może wykorzystać widoczny znak przed kolejką celu.'};
}
module.exports={scenario,createCombo,describeAttack};
