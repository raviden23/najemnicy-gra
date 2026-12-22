'use strict';
const {createCombo,describeBridgeEvent}=require('./hex-combo-kladka.cjs');
const scenario={
  "name": "Kładka na rozpadlinie",
  "width": 10,
  "height": 7,
  "formations": true,
  "morale": true,
  "magic": true,
  "obstacles": [
    "4,1",
    "4,2",
    "4,3",
    "4,4",
    "4,5"
  ],
  "equipment": {
    "Lena": {
      "shield": true
    },
    "Wit": {
      "shield": true
    }
  },
  "skills": {
    "Nera": [
      "swap"
    ]
  },
  "mages": {
    "Ada": {
      "manaMax": 5
    },
    "Wrona": {
      "manaMax": 5
    }
  },
  "enemyGroups": [
    {
      "id": "grobla",
      "name": "Tarczownicy z Grobli",
      "style": "shield",
      "members": [
        "Wit",
        "Borys",
        "Grot"
      ]
    },
    {
      "id": "mur",
      "name": "Łucznicy spod Muru",
      "style": "bow",
      "members": [
        "Ruda",
        "Kuna",
        "Wrona"
      ]
    }
  ],
  "units": [
    [
      "Ada",
      "player",
      1,
      3,
      "dagger",
      11,
      3,
      12
    ],
    [
      "Lena",
      "player",
      2,
      3,
      "sword",
      13,
      7,
      10
    ],
    [
      "Miran",
      "player",
      1,
      2,
      "bow",
      10,
      1,
      13
    ],
    [
      "Nera",
      "player",
      1,
      4,
      "hook",
      14,
      6,
      10
    ],
    [
      "Ira",
      "player",
      2,
      5,
      "pike",
      12,
      3,
      12
    ],
    [
      "Wrona",
      "enemy",
      7,
      3,
      "dagger",
      11,
      3,
      12
    ],
    [
      "Wit",
      "enemy",
      6,
      3,
      "sword",
      12,
      5,
      10
    ],
    [
      "Ruda",
      "enemy",
      7,
      2,
      "bow",
      10,
      2,
      13
    ],
    [
      "Borys",
      "enemy",
      6,
      4,
      "hook",
      11,
      4,
      12
    ],
    [
      "Grot",
      "enemy",
      7,
      4,
      "hammer",
      12,
      5,
      10
    ],
    [
      "Kuna",
      "enemy",
      6,
      5,
      "pike",
      11,
      3,
      12
    ]
  ],
  "magicCombo": "bridge",
  "bridgeSites": [
    "4,3"
  ]
};
const description='Kładka na krótko otwiera pole, którego zwykle nie da się przekroczyć. Każda ze stron może z niego skorzystać w ramach zwykłego ruchu.';
module.exports={scenario,createCombo,describeBridgeEvent,description};
