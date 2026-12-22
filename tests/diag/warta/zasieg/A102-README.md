A102: przenośna kontrola trzech rzeczywistych stanów. Do tests/diag/warta/zasieg dołącz nowe a102-kroki.json oraz pw.cjs jako a102-pw.cjs (nie trzeba zastępować skryptów A101). Podaj Chromium/Playwright jak do tests/rider.cjs. Z korzenia wypakowanych źródeł:

    EXPECT_FIXED=1 NJ_PROOF=/wlasne/pomiar node tests/diag/warta/zasieg/a102-pw.cjs dist/Najemnicy.html

Skrypt sam zagra trzy początki po publicznym imporcie. CASES=return ogranicza do przypadku poprawianego. Bez powtórki A100. Sprawdza mouse/focus, zrzuty, stałą geometrię, nieobcięty tekst, prawdziwy ruch przez Enter, akcje „Ratuj” i „Osłoń” w hit-teście, etykiety śladu oraz CLI. Nie podmienia AI ani nikomu nic nie nadaje.
