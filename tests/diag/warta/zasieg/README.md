A101. Skopiuj cztery pliki: zasieg.cjs, porownaj.cjs, pw.cjs, tasmy.json do tests/diag/warta/zasieg. Z katalogu głównego gry:

    node tests/diag/warta/zasieg/porownaj.cjs .
    EXPECT_FIXED=1 node tests/diag/warta/zasieg/pw.cjs dist/Najemnicy.html

Skrypt Chromium zapisuje zrzuty i local pre do ./obrazy (uruchom z kopii źródeł lub przestaw NJ_PROOF). Można ustawić CASES=return,foeReturn. EXPECT_FIXED=1 wymaga braku przycięcia i pełnej listy po powrocie w CLI/aria, czyli powinien wskazać znane niedostatki 09d. Własny Chromium pod CHROMIUM, zależność Playwright jak dla tests/rider.cjs. D4 wymaga istniejącej fikstury tests/diag/ostatni-krok.cjs z gry. Potwierdzenie zgodności pojedynczych R.exposure, nie pełne przewidywanie odpowiedzi.
