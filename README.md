# Limity IKE / IKZE / OIPE (addon Wealthfolio)

Pobiera roczne limity wpłat ze stron KNF i zapisuje je w Wealthfolio jako contribution limits na cały rok. Źródła w Monitorze Polskim: IKE 2027 poz. 1081, IKZE 2027 poz. 1062, OIPE 2027 poz. 1146. Gdy strony są niedostępne albo ich nie da się odczytać, używa wzoru z ustawy (wynagrodzenie prognozowane z roku podane w `src/limits.ts`).

## Uruchomienie

```
npm install
npm test
npm run build
npm run bundle
```

Zainstaluj `limity-ike-ikze-oipe.zip` w Wealthfolio. Przy pierwszym użyciu zatwierdź dostęp do `gov.pl`.

## Nowy rok

Dodaj wynagrodzenie prognozowane do `WAGE` w `src/limits.ts`. Sprawdź, czy strony gov.pl mają sekcję nowego roku.
