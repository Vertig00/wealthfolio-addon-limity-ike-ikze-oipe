# AGENTS.md: addon Wealthfolio "Limity IKE / IKZE / OIPE"

## Cel
Addon do Wealthfolio, który pokazuje roczne limity wpłat na IKE, IKZE (podstawowy i dla pozarolniczej działalności) oraz OIPE (subkonto polskie). Dane pobiera programowo z Monitora Polskiego. Zakres: pobranie limitów i zapisanie ich w Wealthfolio jako contribution limits na cały rok (1 stycznia – 31 grudnia). Nie licz wpłat z activities, nie dodawaj ustawień ani innych kont.

## Źródła danych (kolejność)
Zmiana po implementacji: kwoty są w PDF załączonym do obwieszczenia, nie w HTML Monitora. Dlatego główne źródło to strony gov.pl (`SOURCES` w `src/limits.ts`), które podają kwoty w tekście, a Monitor służy jako referencja.
1. Obwieszczenia w Monitorze Polskim (referencja):
   - IKE 2026: `https://monitorpolski.gov.pl/MP/2025/1202`
   - IKZE 2026: `https://monitorpolski.gov.pl/MP/2025/1156`
   - OIPE 2026: `https://monitorpolski.gov.pl/MP/2025/1151`
   - Wzorzec dla kolejnych lat: `https://monitorpolski.gov.pl/MP/{rok}/{poz}`. Pozycji dla nowego roku nie zgaduj: znajdź je w wyszukiwarce Monitora Polskiego lub na gov.pl (`/web/rodzina/ike-limit-wplat`, `/ikze-limit-wplat`, `/oipe`).
2. Fallback (wzór z ustaw, gdy pobranie się nie powiedzie): IKE i OIPE = 3 × prognozowane przeciętne wynagrodzenie; IKZE = 1,2× (etat) lub 1,8× (pozarolnicza działalność). Nie może być niższy niż limit z poprzedniego roku. Przykład 2026: wynagrodzenie 9 420 zł, więc IKE = OIPE = 28 260 zł, IKZE = 11 304 zł / 16 956 zł.

Znane wartości 2026 do testów: IKE 28 260 zł, IKZE 11 304 zł, IKZE (działalność) 16 956 zł, OIPE 28 260 zł.

## Zapis do contribution limits
Każdy limit trafia do Wealthfolio jako osobny wpis na rok podatkowy:
- `groupName`: `IKE`, `IKZE`, `IKZE (działalność)`, `OIPE`
- `contributionYear`: rok, np. 2026
- `limitAmount`: kwota z Monitora (lub z fallbacku)
- Zakres dat: cały rok kalendarzowy (1 stycznia – 31 grudnia). Sprawdź w `packages/addon-sdk/src/host-api.ts` i `crates/core/src/limits/limits_model.rs`, czy `NewContributionLimit` wymaga pól dat i `accountIds`. Jeśli wymaga `accountIds`, ustal z użytkownikiem, do których kont przypisać limit (IKE/IKZE/OIPE są zwykle przypisane do konkretnych rachunków), zamiast zgadywać.

Logika w addonie:
1. Pobierz `ctx.api.contributionLimits.getAll()`.
2. Dla każdego z czterech limitów znajdź wpis o tym samym `groupName` i `contributionYear`. Jeśli istnieje i kwota się różni, wykonaj `update(id, ...)`. Jeśli nie istnieje, wykonaj `create(...)`.
3. Nie kasuj istniejących wpisów. Użytkownik mógł dodać własne.
4. Pokaż w UI, które wpisy zostały utworzone lub zaktualizowane.

## Pliki do utworzenia
```
wealthfolio-addon-limity-ike-ikze-oipe/
├── manifest.json
├── package.json
├── tsconfig.json
├── vite.config.ts
├── README.md
├── src/
│   ├── addon.tsx          # enable(ctx): rejestracja route i strony
│   ├── limits.ts          # pobieranie, parsowanie, fallback (czysta logika)
│   ├── limits.test.ts     # testy limits.ts
│   └── LimitsPage.tsx     # UI: tabela limitów, źródło, data pobrania
```
Zasada: `limits.ts` nie zależy od SDK ani React. Dzięki temu testujesz go zwykłym Node.

## manifest.json
Szkielet zgodny z szablonem SDK (`@wealthfolio/addon-sdk` ^3.14.1). Sprawdź aktualną wersję przed użyciem:
```json
{
  "id": "limity-ike-ikze-oipe",
  "name": "Limity IKE / IKZE / OIPE",
  "version": "1.0.0",
  "description": "Roczne limity wpłat na IKE, IKZE i OIPE z Monitora Polskiego",
  "author": "...",
  "main": "dist/addon.js",
  "sdkVersion": "3.14.1",
  "minWealthfolioVersion": "3.14.0",
  "enabled": true,
  "network": {
    "allowedHosts": ["monitorpolski.gov.pl", "gov.pl"]
  },
  "contributes": {
    "routes": [{ "id": "limity-ike-ikze-oipe" }],
    "links": {
      "sidebar": [
        { "id": "limity-ike-ikze-oipe", "route": "limity-ike-ikze-oipe", "label": "Limity IKE/IKZE/OIPE", "icon": "squares-four", "order": 100 }
      ]
    }
  },
  "permissions": [
    {
      "category": "contribution-limits",
      "functions": ["getAll", "create", "update"],
      "purpose": "Zapisanie rocznych limitów IKE, IKZE i OIPE jako contribution limits"
    }
  ],
  "hostDependencies": {
    "@tanstack/react-query": "^5.90.0",
    "@wealthfolio/addon-sdk": "^3.14.1",
    "@wealthfolio/ui": "^3.14.1",
    "react": "^19.2.0",
    "react-dom": "^19.2.0"
  },
  "license": "MIT"
}
```
Uprawnienie `contribution-limits` jest wymagane do zapisu limitów. Dostęp do sieci jest w `network.allowedHosts`. Nie dodawaj innych kategorii bez potrzeby.

## Zasady implementacji
- Używaj istniejących API z `@wealthfolio/addon-sdk`. Przed napisaniem kodu sprawdź w dokumentacji (`wealthfolio.ai/docs/addons/api-reference` lub `packages/addon-sdk/src`), jak wykonać żądanie HTTP przez broker hosta. Nie wywołuj `fetch` wprost, jeśli SDK oferuje własną metodę.
- Route id w `manifest.json` musi być identyczny z route id zarejestrowanym w `enable(ctx)`.
- Ścieżki i ID trzymaj w `limits.ts` jako stałe. Lata i pozycje MP to jedyne miejsca do zmiany przy nowym roku.
- Parsowanie: wyciągnij kwotę z tekstu obwieszczenia regexem, np. `wynosi\s+([\d\s,]+)\s*zł`. Liczby z separatorami tysięcy (spacje, nbsp) i przecinkami zamieniaj na liczbę. Jeśli regex nie trafi, zwróć błąd i przejdź do fallbacku.
- Wynik: `{ konto, limit, zrodlo: 'monitor' | 'wzor', pobranoO }`. Pokaż w UI, skąd jest wartość.
- Cache: zapamiętaj wynik w react-query (np. staleTime 24 h). Limity zmieniają się raz w roku.
- Błędy sieci nie mogą wywalić strony. Pokaż wartość z fallbacku i ostrzeżenie.

## Testy (wymagane, bo jest tu logika parsowania i wzór)
`limits.test.ts` (Node test lub Vitest) sprawdza minimum:
- parsowanie tekstu z kwotą `28 260 zł` → 28260
- fallback: wynagrodzenie 9420 daje IKE 28260, IKZE 11304, IKZE działalność 16956
- zasada, że limit nie spada względem poprzedniego roku

## Kroki
1. Utwórz szkielet projektu i zainstaluj zależności (`npm install`).
2. Napisz `limits.ts` i `limits.test.ts`. Uruchom testy i dopiero potem przejdź dalej.
3. Napisz `addon.tsx` i `LimitsPage.tsx`.
4. `npm run build`, potem `npm run dev:server` (`@wealthfolio/addon-dev-tools`) i sprawdź stronę w Wealthfolio.
5. Spakuj: `zip -r limity-ike-ikze-oipe.zip manifest.json dist/ README.md`. Zainstaluj jako lokalny addon.

## Poza zakresem
- Porównanie wpłat z limitem, czyli `calculateDeposits` w UI (wymagałoby uprawnienia `activities`)
- Powiadomienia, cron, zapis historii limitów
- Obsługa PPE (choć Monitor ogłasza też jego limit)
- Lata wcześniejsze niż 2026 (dodaj na żądanie)

## Ryzyka do zgłoszenia
- Struktura HTML Monitora Polskiego może się zmienić, wtedy parser przestanie działać i uruchomi się fallback.
- Limity 2027 istnieją już dla IKZE (12 039,60 / 18 059,40 zł wg KNF), ale IKE i OIPE 2027 nie zostały zweryfikowane. Przed dodaniem roku 2027 sprawdź źródło.
- Wersje SDK i nazwy API zmieniają się często. Zweryfikuj je przed pisaniem kodu, nie zakładaj ich z tego pliku.
