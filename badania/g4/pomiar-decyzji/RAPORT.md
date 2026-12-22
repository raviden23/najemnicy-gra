# #17: wybór i marsz rodzin w „Pierwszej przeprawie”

## Wynik

Plan 4 bez marszu: **13/16** testowe, **7/12** holdout; prosty atak P z marszem: **13/16** i **8/12**. To odpowiednio 0 i −1 wobec progu zapisanego przed pomiarem (nie dalej niż jedna wygrana w każdym zbiorze), ale sam prosty P dostał z marszem +3 i +2 wygrane. To rozróżnia „gracz grający do celu umie odzyskać prawie to samo” od „marsz nie daje żadnych dodatkowych wygranych”; decyzja należy do CEO.

Plan 4 gra regułą P, dopóki na planszy stoi choć jeden przeciwnik, również gdy trzeba do niego podejść przed ciosem. Na pustej planszy wybiera najbliższą widoczną rodzinę z dostępnym albo czekającym na osłonę krokiem, podchodzi do tego kroku jednym legalnym ruchem (lub zostaje w zasięgu) i osłania; gdy nie może go objąć, podchodzi ściśle bliżej albo osłania się na miejscu. Remisy: numer grupy, koszt ruchu, brak ruchu lub zwykły ruch przed śladem, potem heks. Nie korzysta z ukrytej rezerwy ani z przyszłych losowań.

## Pary: te same ziarna i składy

W komórkach **rodziny / wygrana**, bez marszu → z marszem. Wygrana: wszystkie 3 rodziny i nikt nie poległ, dokładnie jak w B4N. K1: Lena, Miran, Ira; K3: Lena, Miran, Nera. 28 zgodnych startów na każdy plan (16 testowych i 12 holdout), 112 pełnych par między wariantami, bez odrzucania wyników. Na bieżącym wariancie 84/84 pełne listy rozkazów i rozliczenia starych planów są identyczne z niezmienionym adapterem. Plan 4 wydał ruch do rodziny i osłonę na pustej planszy 33 razy bez marszu oraz 8 razy z marszem; nie każda taka osłona z osobna zmieniła realny krok.

| Zbiór | Ziarno | Skład | K-T | N-S | P | Plan 4 |
|---|---:|---|---|---|---|---|
| testowe | 1930174656 | K1 | 3 / ✓ → 3 / ✓ | 0 / – → 3 / ✓ | 0 / – → 0 / – | 0 / – → 0 / – |
| testowe | 1930174656 | K3 | 3 / ✓ → 3 / ✓ | 0 / – → 0 / – | 0 / – → 0 / – | 0 / – → 0 / – |
| testowe | 3085202694 | K1 | 3 / ✓ → 3 / ✓ | 0 / – → 0 / – | 3 / ✓ → 3 / ✓ | 3 / ✓ → 3 / ✓ |
| testowe | 3085202694 | K3 | 3 / ✓ → 3 / ✓ | 0 / – → 0 / – | 0 / – → 3 / ✓ | 3 / ✓ → 3 / ✓ |
| testowe | 2433035293 | K1 | 3 / ✓ → 3 / ✓ | 3 / ✓ → 3 / ✓ | 3 / ✓ → 3 / ✓ | 3 / ✓ → 3 / ✓ |
| testowe | 2433035293 | K3 | 3 / ✓ → 3 / ✓ | 3 / ✓ → 3 / ✓ | 3 / ✓ → 3 / ✓ | 3 / ✓ → 3 / ✓ |
| testowe | 2075733936 | K1 | 3 / ✓ → 3 / ✓ | 0 / – → 0 / – | 3 / ✓ → 3 / ✓ | 3 / ✓ → 3 / ✓ |
| testowe | 2075733936 | K3 | 3 / ✓ → 3 / ✓ | 0 / – → 3 / ✓ | 0 / – → 3 / ✓ | 3 / ✓ → 3 / ✓ |
| testowe | 105240941 | K1 | 3 / ✓ → 3 / ✓ | 0 / – → 0 / – | 3 / ✓ → 3 / ✓ | 3 / ✓ → 3 / ✓ |
| testowe | 105240941 | K3 | 3 / ✓ → 3 / ✓ | 0 / – → 0 / – | 3 / ✓ → 3 / ✓ | 3 / ✓ → 3 / ✓ |
| testowe | 3762560887 | K1 | 3 / ✓ → 3 / ✓ | 3 / ✓ → 3 / ✓ | 3 / ✓ → 3 / ✓ | 3 / ✓ → 3 / ✓ |
| testowe | 3762560887 | K3 | 3 / ✓ → 3 / ✓ | 0 / – → 0 / – | 3 / ✓ → 3 / ✓ | 3 / ✓ → 3 / ✓ |
| testowe | 2125832101 | K1 | 3 / ✓ → 3 / ✓ | 3 / ✓ → 3 / ✓ | 3 / ✓ → 3 / ✓ | 3 / ✓ → 3 / ✓ |
| testowe | 2125832101 | K3 | 3 / ✓ → 3 / ✓ | 0 / – → 0 / – | 3 / ✓ → 3 / ✓ | 3 / ✓ → 3 / ✓ |
| testowe | 2085723320 | K1 | 3 / ✓ → 3 / ✓ | 3 / ✓ → 3 / ✓ | 0 / – → 0 / – | 0 / – → 0 / – |
| testowe | 2085723320 | K3 | 3 / ✓ → 3 / ✓ | 3 / ✓ → 3 / ✓ | 0 / – → 3 / ✓ | 3 / ✓ → 3 / ✓ |
| holdout | 2704305628 | K1 | 0 / – → 0 / – | 3 / ✓ → 3 / ✓ | 3 / ✓ → 3 / ✓ | 3 / ✓ → 3 / ✓ |
| holdout | 2704305628 | K3 | 0 / – → 0 / – | 0 / – → 0 / – | 0 / – → 3 / ✓ | 0 / – → 3 / ✓ |
| holdout | 3175483143 | K1 | 3 / ✓ → 3 / ✓ | 0 / – → 0 / – | 0 / – → 0 / – | 0 / – → 0 / – |
| holdout | 3175483143 | K3 | 3 / ✓ → 3 / ✓ | 0 / – → 0 / – | 0 / – → 0 / – | 0 / – → 0 / – |
| holdout | 2769646919 | K1 | 3 / ✓ → 3 / ✓ | 0 / – → 0 / – | 3 / ✓ → 3 / ✓ | 3 / ✓ → 3 / ✓ |
| holdout | 2769646919 | K3 | 3 / ✓ → 3 / ✓ | 0 / – → 0 / – | 0 / – → 3 / ✓ | 3 / ✓ → 3 / ✓ |
| holdout | 2053419339 | K1 | 3 / ✓ → 3 / ✓ | 0 / – → 3 / ✓ | 3 / ✓ → 3 / ✓ | 3 / ✓ → 3 / ✓ |
| holdout | 2053419339 | K3 | 3 / ✓ → 3 / ✓ | 0 / – → 0 / – | 3 / ✓ → 3 / ✓ | 3 / ✓ → 3 / ✓ |
| holdout | 2139873346 | K1 | 3 / ✓ → 3 / ✓ | 3 / ✓ → 3 / ✓ | 3 / ✓ → 3 / ✓ | 3 / ✓ → 3 / ✓ |
| holdout | 2139873346 | K3 | 3 / ✓ → 3 / ✓ | 3 / ✓ → 3 / ✓ | 3 / ✓ → 3 / ✓ | 3 / ✓ → 3 / ✓ |
| holdout | 3852116362 | K1 | 3 / ✓ → 3 / ✓ | 0 / – → 0 / – | 0 / – → 0 / – | 0 / – → 0 / – |
| holdout | 3852116362 | K3 | 3 / ✓ → 3 / ✓ | 0 / – → 0 / – | 0 / – → 0 / – | 0 / – → 0 / – |

Przejścia porażka→wygrana/dalej brak wygranej: marsz poprawił N-S w 2 testowych i 1 holdout, P w 3 i 2, Plan 4 w 0 i 1. W żadnej z tych par marsz nie odebrał wygranej. K-T: brak zmian wygranej.

## Aktywacja z wyborem

Liczymy jedną aktywację wybranej przez politykę żywej osoby wtedy, gdy z obecnego pola lub po jednym legalnym ruchu z tego **samego** pola możliwe są cios i osłona, a osłona zmienia publiczną prognozę tej rundy z „nie idzie” na krok albo na inny heks. Jeżeli osłona zamyka rundę, używamy natywnego zdarzenia ruchu z tej rundy. Bez przewijania odpowiedzi wroga lub sprawdzania rzutu dla próbnego ciosu. To miara okazji do wyboru na początku aktywacji, nie gwarancja skutku po odpowiedzi wroga ani dowód, że wybór okazał się ciekawy dla gracza; wszystkie pozostałe aktywacje trafiają do kategorii „wymuszone”. Przykład wyboru: Lena C4 ma cios w D4 i osłonę, która zmienia prognozę grupy z B3 na C3; przykład wymuszony: Lena C3 ma obie czynności, ale osłona nie zmienia kroku grupy na C4.

## Jak odtworzyć

- Bez sieci: `npm run pomiar:g4` mierzy bieżący kod G4, składając oficjalnym zloz-zrodla.py do katalogu tymczasowego. `MARSZ` jawnie oznacza, że porównuje z zapisanym wynikiem 112 rzeczywistych przebiegów gałęzi, a nie nowym jej uruchomieniem.
- Z lokalnym checkoutem `g4-samodzielny-marsz` na `3cbb97fbd5e5f9e5f7cd131e434e0eb744d55451`: `npm run pomiar:g4 -- --marsz-repo /ścieżka/do/checkoutu`. Składa drugi natywny runtime poza repo, sprawdza wszystkie SHA-256 z manifestu i ponawia 112 przypadków; rozbieżność z zapisanym śladem jest błędem. Bez .git można użyć wyłącznie eksportu tych samych bajtów źródłowych, ze zgodnym skryptem składania i całym manifestem.
- Dane dokładnego marszu: [marsz-3cbb97fb.json](marsz-3cbb97fb.json), SHA-256 pliku `0a98bbf43c4660fd18bc4cdaac84a84dabf7a0a7a581a04b732ef1070e5aba0f`, pieczęć wierszy `f7c97a01cb906ae288ce7ceac577868163a739c6e41ee603516a77a969edcacf`. Zapis utrwala dokładny commit, SHA manifestu i składacza, ziarna oraz hashe narzędzia, planów, miernika wyborów i adaptera; zmiana któregoś oznacza potrzebę jawnego nowego pomiaru, a nie wykorzystanie starego. W pomiarze bieżącym po scalonym #12 źródłowy manifest: `f16e4924dce4997262d4d1ccae78105c49a40d3470471c2ed1e8f4baabbd891f`. Manifest exact marszu: `eccbb989339dab77d1ee97512f6ddccb68ce8318899cdecf75eaf406e48ebf66`. Obydwa składacze zweryfikowały 145 plików. Nie kopiowaliśmy źródeł do raportu ani nie używaliśmy wydanego HTML.

## Inna oferta

Wejścia: `npm run pomiar:g4 -- --oferta <id>` oraz `node tools/cli.cjs --przeprawa --oferta <id> --seed 36` (także `--batch`). Bez opcji i przy jawnym first-ford CLI zwraca bajtowo ten sam stan. `southern-ford` rzeczywiście przyjmuje legalne rozkazy kampanii i rozpoczyna potyczkę z rojnicami, ale tylko jako klasyczny bród: [battle/core.cjs:71](../../../warianty/g4/nadpisania/battle/core.cjs#L71) włącza ruchome rodziny jedynie dla first-ford z raiders. Obydwa wejścia kończą się kodem 1 i tym samym konkretnym powodem, bez podsuwania klasycznego wyniku jako G4. Wyników dla trzech planów na rojnicach nie ma, nie zmieniano gry.

## Weryfikacja

Dwie niezależnie złożone bazy (aktualny runtime main i exact marsz); pomiar par bez licznika wyboru wyniósł 4,8 s, a pełny lokalny przebieg domyślny poniżej 10 s. Poniżej wyłącznie lokalny log, nie zastępuje Actions:

~~~text
WYNIK: najlepszy 16/16, naiwny 6/16, wszyscy atakują 10/16 (testowe); najlepszy 10/12, naiwny 3/12, wszyscy atakują 6/12 (holdout)
WYNIK4: plan 4 13/16 (testowe), 7/12 (holdout)
WYBOR: średnio z wyborem/wymuszone; K-T 12.13/6.38, N-S 7.81/13.44, P 10.88/10.00, P4 10.56/9.38 (testowe); K-T 13.83/4.67, N-S 7.50/14.08, P 12.42/7.83, P4 12.25/7.25 (holdout)
MARSZ: bez → z; K-T 16/16→16/16, N-S 6/16→8/16, P 10/16→13/16, P4 13/16→13/16 (testowe); K-T 10/12→10/12, N-S 3/12→4/12, P 6/12→8/12, P4 7/12→8/12 (holdout); marsz 3cbb97fb z zapisu 112 przebiegów, nie uruchomiony teraz
~~~

GitHub Actions: do uzupełnienia po publikacji autoryzowanej gałęzi i przebiegu joba pomiaru dla jej konkretnego SHA. Nie sprawdzano na Windows/macOS, na nowych ziarnach, w ślepym teście z człowiekiem ani rzeczywistej grywalności wersji rojnic G4. Starej logiki gry, sześciu składanych źródeł, ścieżek chronionych ani zamrożonych polityk nie zmieniano.
