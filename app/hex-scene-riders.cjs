'use strict';
module.exports={
  "name": "Jeźdźcy skrzydeł",
  "width": 12,
  "height": 9,
  "formations": true,
  "morale": true,
  "magic": true,
  "magicCombo": "fracture",
  "obstacles": [
    "6,3",
    "5,4",
    "6,4",
    "5,5"
  ],
  "lowWalls": [
    "4,2",
    "4,6"
  ],
  "elevation": {
    "3,2": 1,
    "8,6": 1
  },
  "mages": {
    "Maja": {
      "manaMax": 5
    }
  },
  "equipment": {
    "Tola": {
      "shield": true
    },
    "Bram": {
      "shield": true
    }
  },
  "enemyGroups": [
    {
      "id": "skrzydlo",
      "name": "Jeźdźcy skrzydeł",
      "style": "riders",
      "members": [
        "Grzmot",
        "Wichura",
        "Pęd"
      ]
    },
    {
      "id": "srodek",
      "name": "Straż rodu",
      "style": "shield",
      "members": [
        "Bram",
        "Skra",
        "Jar",
        "Mgła"
      ]
    }
  ],
  "units": [
    [
      "Maja",
      "player",
      2,
      4,
      "dagger",
      20,
      1,
      100
    ],
    [
      "Miran",
      "player",
      2,
      2,
      "bow",
      20,
      2,
      31
    ],
    [
      "Iga",
      "player",
      2,
      6,
      "pike",
      24,
      4,
      38
    ],
    [
      "Tola",
      "player",
      3,
      4,
      "sword",
      27,
      6,
      26
    ],
    [
      "Olek",
      "player",
      3,
      3,
      "hammer",
      25,
      5,
      34
    ],
    [
      "Grzmot",
      "enemy",
      8,
      2,
      "pike",
      23,
      3,
      76
    ],
    [
      "Wichura",
      "enemy",
      9,
      2,
      "hook",
      22,
      3,
      73
    ],
    [
      "Pęd",
      "enemy",
      8,
      6,
      "sword",
      23,
      3,
      69
    ],
    [
      "Bram",
      "enemy",
      8,
      4,
      "sword",
      24,
      6,
      26
    ],
    [
      "Skra",
      "enemy",
      9,
      4,
      "pike",
      21,
      3,
      24
    ],
    [
      "Jar",
      "enemy",
      8,
      5,
      "dagger",
      20,
      3,
      26
    ],
    [
      "Mgła",
      "enemy",
      9,
      5,
      "bow",
      19,
      2,
      25
    ]
  ],
  "riderWing": {
    "gate": "4,2",
    "west": 4
  }
};
