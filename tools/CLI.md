# Najemnicy: Drugie przejście · tekstowy dostęp do tej samej gry

**Uruchomienie:** wypakuj całe źródła obok siebie, otwórz terminal w katalogu z folderami `app`, `battle`, `campaign` i `tools`. Wymagany jest Node.js 22 lub nowszy. Nie instaluj pakietów. Nie potrzeba internetu, przeglądarki, Playwrighta ani konta. Kodowanie UTF-8.

```text
node tools/cli.cjs --seed 246013 --name "Wolni z Łachy"
node tools/cli.cjs --load "kampania.json"
node tools/cli.cjs --help
```

Bez `--seed` nowa kompania dostaje wylosowane ziarno świata. `--fixed` wybiera dom stały, `--free` wyłącza lokalne ugody; bez nich gra zaczyna się jak w zwykłym oknie. Zapis niesie własne ziarno i ustawienia, których nie nakłada się na `--load`.

## Dwie chorągwie (heksy)

- `node tools/przeprawa.cjs --seed 36` otwiera tę samą nową scenę co `dist/Najemnicy.html`. Dziennik pokazuje fakty ostatniej odpowiedzi; morale postaci i rozkazy oddziałów są widoczne przed działaniem. Wcześniejsza bitwa bez morale: `node tools/przeprawa.cjs --heksy-93 --seed 36`. Do bitwy „Starcie na rozdrożu” (#85) przejdź w przeglądarce przyciskiem wyboru bitwy lub uruchom `node tools/przeprawa.cjs --heksy-85 --seed 36`.
- Do historycznego porównania pul #85 użyj `node tools/przeprawa.cjs --heksy-85 --osobne --seed 36`. Ten sam wariant znajduje się w `dist/Najemnicy-Osobne-PA.html` i `wydanie/alternatywy/Najemnicy-Osobne-PA.html`.
- `npm run build` tworzy też `dist/Najemnicy-Kwadraty.html` i `dist/Najemnicy-Kampania.html`. Przy ręcznej budowie kwadratów podaj ścieżkę: `node tools/build-przy-mnie.cjs dist/Najemnicy-Kwadraty.html`. Bez ścieżki stary skrypt może nadpisać plik heksów.
- HTML nie wymaga Node ani internetu. Po rozpakowaniu otwórz właściwy plik w przeglądarce.
- Na heksach `podgląd N` pokazuje skutki rozkazu bez wydawania go. W nowej bitwie `postać IMIĘ` oddziela ruchy wyposażenia od umiejętności postaci.

- `node tools/przeprawa.cjs --ogien --seed 36` otwiera „Ogień na polu” w terminalu. W HTML jest w odrębnym `dist/Najemnicy-Kwadraty.html`, razem z menu małej i średniej walki.

## Pierwsza przeprawa (G4) bez kampanii

Tryb bitwy korzysta z bieżącego wariantu G4. Przy pierwszym uruchomieniu istniejący składacz G4 złoży źródła w katalogu tymczasowym poza repozytorium i sprawdzi hashe z manifestu wariantu. Wymaga Pythona 3.9 lub nowszego, oprócz Node.js 22+. Nie potrzeba instalować pakietów ani mieć połączenia z internetem.

```text
node tools/cli.cjs --przeprawa --seed 36
node tools/cli.cjs --przeprawa --seed 36 --batch
```

Domyślne ziarno to 36, tak jak w samodzielnym HTML.

`pomoc` pokazuje wyłącznie polecenia dostępne w przeprawie. `opis D3` (lub `?D3`) pokazuje opisy pola i jego żetonu oraz efekt podglądu po wskazaniu, nie wykonując ruchu. Możesz też użyć imienia, np. `opis Rudy`. `wybierz Rudy` albo `wybierz F3` wywołuje kliknięcie, aktualizuje ekran i wypisuje to, co zostało pokazane. Jeżeli kliknięcie wykonałoby rozkaz, `wybierz` niczego nie wydaje; użyj wtedy właściwego rozkazu z listy. `dymki` wypisuje m.in. etykiety i objaśnienia wszystkich widocznych symboli. Niedostępne przyciski są opisane bez numeru; jeśli ekran podaje powód, widać go także na liście. Po uruchomieniu od razu widzisz pole bitwy, bez werbunku i podróży. Działają te same `stan`, `rozkazy`, `opis D3`, `instrukcja battle` oraz rozkazy z listy. Po bitwie zostaje jej raport, bez powrotu do kampanii i bez zapisywania gry. Nie łącz `--przeprawa` z `--load`, `--fixed` ani `--free`.

`--batch` przyjmuje rozkazy z wejścia standardowego. Wpisz `stan` i `rozkazy`, aby uzyskać ekran i listę czynności. To samo wejście jest dostępne bez terminala:

```js
const gra = require('./tools/przeprawa.cjs').createFord({seed: 36, name: 'Pierwsza przeprawa'});
console.log(gra.show());
console.log(gra.commands());
console.log(gra.step('opis D3'));
```

## Pomiar G4

`npm run pomiar:g4` składa aktualny wariant tym samym sposobem i od nowa rozgrywa trzy plany: historyczny K-T, naiwny N-S oraz atakowanie najbliższego przez cały oddział. `tools/pomiar-g4-ziarna.json` zawiera osiem ziaren testowych, sześć ziaren holdout i dwa składy użyte na każdym ziarnie. Wygrana oznacza trzy grupy na drugim brzegu bez poległych. Wynik nie bazuje na rozgrywce w HTML ani na zapisanych liczbach. Aby odtworzyć archiwalne badania na zamrożonym G4, użyj odrębnego `npm run test:g4`.

## Zgodność tekstu z przeglądarką

`npm run zgodnosc:przeprawa` odtwarza ustalone ziarna i plany z pomiaru G4, zbiera stan ekranu w prawdziwym Chrome lub Chromium, a następnie porównuje go z trybem tekstowym. Do samej rozgrywki tekstowej przeglądarka nie jest potrzebna. Audyt wykrywa przeglądarkę w PATH; inną binarkę można podać przez `CHROMIUM`. Nie instaluje pakietów ani nie otwiera zewnętrznego adresu. Szczegółowe wyniki zapisuje do `badania/czytelnosc/zgodnosc-tekstowa/raport.md`. Na CI wywołuje go ogólny job `kontrole (npm run kontrole)`. Kod 0 oznacza, że porównanie zostało wykonane, nie że spełniło próg. Linia `ZGODNOŚĆ` podaje luki i nadmiar oraz osobno teksty obecne w HTML, ale ukryte w oknie; raport wymienia ich selektory. Kod 1 oznacza, że pomiar nie mógł się odbyć.

## Rozgrywka

- Wpisuj rozkazy pojedynczymi wierszami. `stan` pokazuje bieżący ekran, `rozkazy` pełny spis dostępnych działań i skrótów. Możesz wpisać numer lub tekst przed dwukropkiem, np. `hire ira`. Numery zmieniają się wraz z widokiem. Działania nawigacyjne są obok rozkazów: wybieraj `map`, `select-offer nazwa`, `prepare`, `deck`, `house-route` tak jak przyciski.
- Rozwijane objaśnienia są w tekście. `dymki` pokazuje opisy z bieżącego widoku. `instrukcja battle`, `instrukcja world`, `instrukcja gear`, `instrukcja team`, `instrukcja deck` to strony pomocy. `ksiega` odtwarza historię rozliczeń poza bitwą.
- **Czas nie ucieka podczas czytania.** Kiedy zegar jest uruchomiony, wyślij `tick 1`: to jeden zwykły takt zegara z aplikacji. W pauzie `step` przesuwa godzinę i wraca do pauzy, jeśli jest dostępny. W drodze albo w trakcie oczekiwania na zbiórkę polecenie `dojazd` powtarza te same godzinne kroki do najbliższego przyjazdu, terminu zbiórki lub wcześniejszego alarmu. Nie uruchamia zatrzymanego zegara, nie rozpoczyna bitwy. Rozkazy `stan` i `rozkazy` nie przesuwają zegara.
- **W trakcie zlecenia** użyj `instrukcja battle`. Na własnej aktywacji pojawia się też rachunek odwrotu; `retreat` czeka na `tak` albo `nie`. Wybranie celu ataku bez potwierdzenia pokazuje możliwe odpowiedzi. Opis ostatniej dostawy jest tylko w bieżącym podsumowaniu, nie w eksporcie JSON.
- **Bitwa.** `pick ira` wybiera gotową osobę; `?D3` lub `opis D3` pokazuje dymek pola bez wykonywania ruchu. Jeśli ustawienie zmienia najbliższy krok grupy, zobaczysz kierunek **przed reakcją wroga**. Szczegóły możliwego powrotu, również warunkową odpowiedź wroga, pokazuje `rozkazy` przy przycisku `return trace:…` wybranej osoby. Długa postać rozkazu nie służy do podglądu. Samo `D3` działa jak kliknięcie: na osiągalnym polu oznacza ruch, a na wrogu wybiera cel i pokazuje prognozę. `attack` zatwierdza wybrany atak, `guard` daje osłonę, `log` otwiera lub zamyka dziennik. `retreat` wymaga `tak` lub `nie`. W spisie są też skróty do legalnych rozkazów wszystkich gotowych osób, np. `move ira D3`, `guard ira`, `attack olin E3`. **Pełny skrót wykonuje czynność bez osobnego wskazywania postaci i celu.** Po ruchu odpowiada ta sama sztuczna inteligencja. Nie ma komendy, która ustawia wynik.
- **Osada.** Z mapy wpisz `deck`, potem `rozkazy`. Na spotkaniu `jobs stay:lena` zostawia Lenę w domu, `jobs join:lena` odwołuje ją, jeśli może przerwać pracę. `jobs level:food:2` oznacza pilne racje (0 odłóż, 1 zwykle, 2 pilne), `jobs tab:log` otwiera dziennik. Kurs z wyprzedzeniem: `jobs course:mill` kieruje ludzi do paliwa, aż wystarczy na kurs do młyna. Nie wysyła domu! `jobs route` otwiera jego trasę z porównaniem. Dla wcześniejszych kampanii zachowano dawny pokład i zasady brodów.
- **Plansza konwoju.** Pierwsze cztery litery imion to skróty. `N:` oznacza naszych, `W:` przeciwnika; † zamiast dwukropka to powalona osoba. R to rodzina, także gdy na heksie stoi człowiek, > wskazuje przewidywany krok, * zamiar odcięcia. Końcem drogi są pola brzegu F z wykrzyknikiem. Zobacz także listę pod mapą. Bieżący zamiar może się zmienić po każdym ruchu. Ta informacja pochodzi z tych samych etykiet i znaczników planszy, co w HTML.
- **Zapis:** `zapisz moja-kampania.json` poza walką zapisuje zwykły plik gry. Wczytasz go także przez import w HTML z tej samej wersji. Zadziała również eksport z HTML do terminala. Wznowienie zatrzymuje zegar. Plik nie zostanie nadpisany. Zapisuj pod nową nazwą przed zakończeniem: `wyjdz` nie zapisuje automatycznie.

## Dla recenzenta

`--batch` czyta ten sam język z wejścia standardowego. Nie wypisuje całego ekranu automatycznie. Proś jawnie o `stan` lub `rozkazy`. Pierwszy niedostępny rozkaz zatrzyma ciąg z kodem 1. Oto początek przykładowej rozgrywki, a nie przepis na wygraną:

```text
hire ira
map
accept first-ford
tick 1
tick 1
tick 1
tick 1
tick 1
tick 1
zapisz pod-brodem.json
begin
stan
opis D3
rozkazy
```

Zapisz wiersze np. w pliku `wejscie.txt`. Uruchomienie w PowerShell: `Get-Content -Encoding UTF8 wejscie.txt | node tools/cli.cjs --seed 246013 --batch`. W cmd lub bash: `node tools/cli.cjs --seed 246013 --batch < wejscie.txt`. Przy powtórce użyj innej nazwy zapisu.

Dla sterowania z JavaScriptu w jednym procesie, bez parsowania interaktywnych komunikatów:

```js
const t = require('./tools/cli.cjs').create({seed:246013, name:'Wolni z Łachy'});
console.log(t.show(), t.commands());
for (const cmd of ['hire ira', 'map', 'accept first-ford']) t.step(cmd);
console.log(t.step('stan'));
```

Tekst bierze etykiety, dymki, komendy i zdarzenia z widoków gry, a pole tłumaczy na mapę znakową. Legenda opisuje widoczne symbole. Nie zobaczysz surowego ziarna bitwy, nieodkrytych parametrów kandydata ani przyszłych losowań. Plik zapisu zawiera oczywiście pełne dane potrzebne do wznowienia, nie jest ekranem gracza. Jeśli oceniasz grę po omacku, nie otwieraj JSON ani kodu.

`app/flow.cjs` łączy `campaign/core.cjs` i `battle/core.cjs` dokładnie jak w oknie gry. Terminal nie ma własnego silnika, losowań, ekonomii, AI ani rozliczenia. Do samodzielnej kontroli: `node --test tests/console.test.cjs` i `node tests/console-check.cjs`. Drugi test tworzy cztery pliki w nowym tymczasowym katalogu i sprawdza ich identyczność bajt po bajcie ze standardowym eksportem po tych samych decyzjach.

## v0.6: osada i rozpoznanie

Na postoju wybierz ofertę, np. `select-offer second-ford`, a potem `stan`. Gdy jest rozpoznanie, opis rozwija się w tekście automatycznie. Wgląd daje osada wędrowna stojąca u celu albo osoba z umiejętnością Bystre oko w odpowiedniej odległości. To nie jest gwarancja kolejnych ruchów.

Na spotkaniu przy podjętym zwykłym zleceniu można wejść do osady (`deck`) i skorzystać z dostępnych w tej chwili `jobs stay:lena` lub `jobs join:lena` dla wybranej osoby. To przykłady, nie obowiązkowa sekwencja. Przy przerwaniu rozpoczętej kuracji sprawdź ostrzeżenie. Wróć do zlecenia przez `map`.

W „Liście z młyna”, przy spotkaniu z domem wędrownym na miejscu, `begin` rozpoczyna zwyczajnie, a `begin-wheel` wybiera przejazd. Oba są decyzją o wejściu od razu. Najpierw sprawdź `rozkazy`. W walce przy podniesieniu, oddaniu, podaniu albo ratunku widnieje najbliższa odpowiedź, nie wynik następnego rzutu. W raporcie `care-from-report` prowadzi do opieki w osadzie, jeśli ta droga jest możliwa.

## v0.7: ostatnia łódź

Po odzysku użyj `stan`: przy każdym przedmiocie zobaczysz wynik, a przy osobistym dostarczeniu także imię. W starym zapisie, w którym takie zdarzenia nie są znane, gra niczego nie odgaduje.

Gdy raport pokazuje skrót do przystani, wybierz `dock`. Na postoju w Młynie tę samą przystań znajdziesz przed przyjęciem następnego zlecenia. `boat-care olin` proponuje pozostawienie Olina w izbie, `boat-trip` odpływa po potwierdzeniu. Do zatwierdzenia służy `tak`, a `nie` wraca do wyboru. Łódź jest jedna. `contracts-tab` pozwala odłożyć decyzję i oglądać oferty.

Po zostawieniu kogoś nie szukaj go w zwykłej rezerwie. Na mapie masz skrót do izby. `step` przeprowadza jedną godzinę. Gotową osobę odbierasz po powrocie oddziału do Młyna, np. `boat-join olin`. Komenda nie wymaga postoju osady w tym miejscu. `rozkazy` pokazują, co jest dostępne w tej chwili. W czasie rejsu oddziału do kolejnego brzegu zegar działa tak samo jak przy innych podróżach w terminalu; po dopłynięciu nadal trzeba wybrać umowę.

## v0.8: na rozstajach

Zawsze zacznij od `rozkazy`; poniższe przykłady zależą od bieżącego stanu kampanii.

- **Na rozstajach:** `select-offer sealed-recovery` wyświetla porównanie trasy. `accept sealed-recovery` przyjmuje pracę. `travel ford` to osobny przejazd **bez** umowy do Brodu, nie przyjęcie pracy ani odbiór racji. Po spotkaniu `house-collect` przenosi zapasy do sakwy, dopiero potem wybierasz dalszy cel.
- **Kurs osady:** `map`, `house-route`, `house-target mill`. Gdy obowiązuje cel, `drop-course` anuluje tylko ten cel. Wybierz `jobs level:fuel:2` lub `jobs course:mill`, żeby zmienić kolejkę. Przygotowanie paliwa nie wprawia domu w ruch. `move-house-paused mill` rozpocznie kurs, ale zatrzyma zegar.
- **Przed posiłkiem:** `deck` pokazuje ostrzeżenie o racjach. Wynik zależy m.in. od tego, kto jest w osadzie oraz która praca ma pierwszeństwo. Nie licz racji z magazynu dopóki ich nie odbierzesz.

## Pierwsza przeprawa: Zajęte ręce

Uruchom `node tools/cli.cjs --przeprawa --seed 36`. Wpisz numer widocznego rozkazu albo `stan` lub `rozkazy`. Wymagane są Node.js 22+ i Python 3; gra nie łączy się z siecią.

Prowadzenie przez nurt zajmuje całą czynność: rodzina rusza na koniec bieżącej rundy, o ile przewodnik nie został trafiony i krok pozostał wolny. Towarzysz może go osłonić, ale przejmie ryzyko tylko wtedy, gdy rabuś może naprawdę go uderzyć. Pobicie ostatniego rabusia nie przenosi rodzin przez nurt: gra sama rozlicza legalny marsz do zmroku. Gra kończy się również od razu, gdy ostatnia rodzina jest na brzegu, nawet jeśli pozostał rabuś.
