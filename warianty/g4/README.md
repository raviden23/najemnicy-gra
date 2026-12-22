# Zamrożone źródła G4

Manifest przypina 149 plików nakładki G4 i v0.9; pliku wejściowego solo szukaj w `nadpisania/app/solo.cjs`. `ZRODLA.json` przypina dokładne bajty wszystkich używanych źródeł. Jeśli plik bazowy zmieni się albo zniknie, skrypt wskazuje jego nazwę, oczekiwany SHA-256 oraz odczytany SHA-256 lub brak pliku; kończy bez zapisania katalogu docelowego. Wtedy wskaż czysty, zachowany checkout v0.9 przez `--base`; składanie nie łączy zmian automatycznie.

```sh
python3 warianty/g4/zloz-zrodla.py --out ../zrodla-g4
(cd ../zrodla-g4 && node tools/build-solo.cjs ../Najemnicy-Pierwsza-przeprawa-G4-R.html)
```

Wydanie #30 bez późniejszego marszu miało SHA-256 `2e9b05c627508105f3ba241b9941bbcfc6d608a44c6ff245e0443bb027cff667` (commit `108e34aeec427e160c1dd3af2b9959acbdf7376d`). Wcześniejsze wydanie części C (`372accbb3da2a1a67480f2816b1f17ec00c47e0ae27aebcbd431ff5161b08c5d`) pozostaje dostępne dokładnie w commicie `bcb479ae35f4084769ba453bad4444fb1b41a264`. Pierwotne G4 przed aktualizacją czytelności miało SHA-256 `ac15af828b30e4cf6d512ed19c1c1da52daa666e8f49d6e530a837cb7f2ca08c`; pozostaje w historii w commicie #7. Aby nie zmieniać przez Git końców linii w zamrożonych źródłach, odtwarzaj ich dokładne bajty. Jeśli bazowe drzewo ewoluowało, wybierz czysty checkout v0.9 z `--base`. [Osobna procedura A/B4/B4N i offline UI](../../badania/g4/README.md).

Odtworzenie nie przypisuje G4 obsługi całej kampanii ani oddzielnego CLI. W głównym `app/`, `battle/`, `campaign/`, `tools/` działa dotychczasowe v0.9. Aby zagrać, pobierz i otwórz plik HTML w przeglądarce. Gra działa offline, bez instalacji lub konta. To osobna bitwa bez zapisu i wznawiania; odświeżenie rozpoczyna ją od nowa.

- [G4-M — Najemnicy-Pierwsza-przeprawa.html](../../wydanie/Najemnicy-Pierwsza-przeprawa.html), zachowany wariant z marszem rodzin. SHA-256: `6e537c66573df7022d90ff660dd46e87ed63c436a684da1dd8a898f1facd4ee6`.
- [G4-R — Najemnicy-Pierwsza-przeprawa-G4-R.html](../../wydanie/Najemnicy-Pierwsza-przeprawa-G4-R.html), wariant roboczy do odbioru, nie wydanie końcowe. SHA-256: `cf33467e433a00ee0e166f1859196f6bf2b6f80497f7101670661ec258226443`. Zachowuje zasady G4-M, a przed zatwierdzeniem rozkazu wyraźniej pokazuje jego koszt, warunkowe zagrożenie i dostępność ratunku. Możliwe zagrożenie nie przesądza o ruchu przeciwnika.

Bieżące `npm run test:g4` składa źródła do katalogu tymczasowego, buduje bieżący HTML i uruchamia testy prawdziwych zasad. `npm run build:g4` składa osobną bitwę do `dist/Najemnicy-Pierwsza-przeprawa.html`; sam nie zmienia pliku w `wydanie/`. Wynik w `dist/` ma SHA-256 wariantu G4-R podany wyżej. Zachowany plik G4-M zawiera marsz rodzin po walce (#32) i kartę rozliczenia (#30).

Historyczny panel A/B4/B4N pozostaje na commicie scalającym #7: `git worktree add ../g4-zamrozone bb6c6a2290c8a99662630b66091d8a5ec60f59eb`, a następnie z jego katalogu `npm run test:g4`. Na tym samym historycznym commicie `npm --prefix warianty/g4 run test:ui` odtwarza offline porównanie starego HTML.

Część C używa tych samych reguł. Nakładki `battle/ford-screen.cjs`, `battle/pl.json`, `battle/reply.cjs` i `battle/trails.cjs` dodają tekst celu, polskie opisy i atrybuty prezentacji oraz etykiety śladu. [Dowody odbioru i spis tekstów](../../badania/czytelnosc/przeprawa-c/).

#29 zmienia tylko prezentację Pierwszej przeprawy: przy celu widać rzeczywisty cios, a ostatni cios dostępny po zakończeniu bitwy przechodzi do istniejącego raportu. Warunkowy znak upadku korzysta z legalnego ciosu i prognozy silnika, bez losowania. [Testy i dokładne pomiary](../../badania/g4/zagrozenie-a/STAN.md).

#32 dodaje samodzielny marsz po pojawieniu się rezerwy i ustaniu walki. Ratunek osoby powalonej nadal pozostaje dostępny. [Odbiór marszu](../../badania/g4/decyzja/RAPORT.md). Starszy G4-Z: commit `be63e1952ab3598324c8cdb98083ff52ca99da12`, SHA-256 `f5a05e703140b6622639fbf7836f6a7ff0f16e568ad8b52f02f544dc1bdf3222`.
