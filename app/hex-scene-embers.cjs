'use strict';

// Optional scenario. The shared default and the previously released battles do not select it.
module.exports = {
  "name": "Warty pod kamiennym przepustem",
  "width": 9,
  "height": 8,
  "formations": true,
  "magic": true,
  "morale": true,
  "magicCombo": "embers",
  "obstacles": [
    "4,3",
    "4,4",
    "2,6"
  ],
  "equipment": {
    "Sawa": {
      "shield": true
    },
    "Chmura": {
      "shield": true
    }
  },
  "mages": {
    "Maja": {
      "manaMax": 5
    },
    "Nawa": {
      "manaMax": 5
    }
  },
  "enemyGroups": [
    {
      "id": "sluz",
      "name": "Straż śluzy",
      "style": "shield",
      "members": [
        "Brzeg",
        "Chmura"
      ]
    },
    {
      "id": "mok",
      "name": "Hakowi z mokradeł",
      "style": "bow",
      "members": [
        "Nawa",
        "Smug"
      ]
    }
  ],
  "units": [
    [
      "Maja",
      "player",
      5,
      2,
      "dagger",
      20,
      0,
      16
    ],
    [
      "Kora",
      "player",
      4,
      2,
      "hammer",
      23,
      3,
      12
    ],
    [
      "Olek",
      "player",
      5,
      5,
      "pike",
      22,
      3,
      15
    ],
    [
      "Sawa",
      "player",
      6,
      5,
      "sword",
      23,
      5,
      11
    ],
    [
      "Nawa",
      "enemy",
      2,
      5,
      "dagger",
      20,
      0,
      16
    ],
    [
      "Smug",
      "enemy",
      3,
      5,
      "hook",
      23,
      3,
      12
    ],
    [
      "Brzeg",
      "enemy",
      3,
      2,
      "sword",
      22,
      2,
      14
    ],
    [
      "Chmura",
      "enemy",
      2,
      4,
      "sword",
      23,
      5,
      11
    ]
  ]
};
