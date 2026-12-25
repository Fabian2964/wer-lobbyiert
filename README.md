# Wer lobbyiert?

Zeigt, welche Firmen und Verbände in Berlin und Brüssel Einfluss auf Gesetze nehmen, was sie dafür ausgeben und was sie fordern. Statische Seite in `docs/`, alle Eingaben bleiben im Browser.

## Daten

Quellen mit Lizenz, Stand und zulässigem Alter stehen in `docs/daten/quellen.json`. `docs/daten/werte.json` ist leer, weil die Seite keine eigenen Rechengrößen braucht.

| Datei in `docs/daten/` | Inhalt |
|---|---|
| `berlin.json` | aktive Organisationen im Lobbyregister des Bundestags |
| `bruessel.json` | Einträge im EU-Transparenzregister mit Sitz in Deutschland, dazu von Hand verbundene ausländische Konzerne |
| `treffen.json` | Treffen der EU-Kommission mit diesen Organisationen seit 1. Dezember 2024 |
| `vorhaben/` | Forderungen und Empfänger der Stellungnahmen je Organisation, auf 64 Dateien verteilt |
| `thema/`, `themen.json` | wer zu welchem Gesetz oder Themenbereich ein Vorhaben nennt |
| `zahlen.json` | Anzahlen für die Methodik |

Eine gemeinsame Kennung beider Register gibt es nicht. `werkzeug/umwandeln.mjs` verbindet Einträge über gleichen Namen, dann über eine eindeutige Internetadresse. Ausnahmen stehen in `werkzeug/zuordnung.json`, Alltagswörter für die Suche in `docs/stichworte.js`.

Der Schlüssel zur Schnittstelle des Lobbyregisters ist öffentlich und wechselt. `laden.mjs` liest ihn bei jedem Lauf von der Hilfeseite des Bundestags. Ein eigener lässt sich als `LOBBYREGISTER_KEY` setzen.

GitHub lädt täglich neu. `tests/bestand.test.mjs` prüft die Daten, bevor sie gespeichert werden. Meldet der Test einen ungewöhnlich hohen Betrag, den Eintrag im Original ansehen.

## Befehle

| Befehl | Zweck |
|---|---|
| `npm start` | Vorschau unter http://localhost:8123 |
| `npm run daten` | neue Daten laden, dauert etwa zwei Minuten (hinter einem Proxy mit `NODE_USE_ENV_PROXY=1`) |
| `npm test` | Rechenkern, Umwandlung und Datenbestand testen |
| `npm run pruefen` | zeigt, was für den Entwurf noch fehlt |
| `npm run pruefen:veroeffentlichen` | zeigt, was vor der Veröffentlichung noch fehlt |
| `npm run test:e2e` | Bedienung und Barrierefreiheit, legt Bilder in `bilder/` ab |

## Grenzen

- Alle Beträge sind Selbstauskünfte. Berlin meldet in Stufen von 10.000 Euro, Brüssel in Spannen.
- Berlin und Brüssel lassen sich nicht zusammenzählen, Agenturen und Auftraggeber auch nicht.
- Gewerkschaften, Arbeitgeberverbände, Kirchen, Parteien und öffentliche Stellen sind in Berlin weitgehend befreit.
- Einzelpersonen im Lobbyregister sind gezählt, aber nicht gezeigt.
- Treffen gibt es nur für die EU-Kommission. Für Bundesregierung und Bundestag fehlt eine solche Liste.
- Verbindungen zwischen den Registern können fehlen.

## Später

- Entwicklung über mehrere Jahre. Das Lobbyregister lässt sich nur 18 Monate zurück abfragen, das EU-Register halbjährlich bis 2015.
- Für wen Agenturen arbeiten
- Suche über die Positionen in Brüssel, nicht nur in Berlin
- Benachrichtigung, wenn zu einem Gesetz neue Forderungen hinzukommen

## Veröffentlichen

Erst wenn `freigabe` in `projekt.json` gesetzt ist, etwa `{ "von": "Fabian", "am": "2027-01-15" }`, stellt GitHub die Seite online. Diesen Eintrag gibt es nur nach Fabians ausdrücklichem Ja.
