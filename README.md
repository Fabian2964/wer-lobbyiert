# Wer lobbyiert?

Zeigt, welche Firmen und Verbände in Berlin und Brüssel Einfluss auf Gesetze nehmen, was sie dafür ausgeben, was sie fordern und welche Abgeordneten aus dem eigenen Wahlkreis dort einen Posten haben. Statische Seite in `docs/`, alle Eingaben bleiben im Browser.

## Daten

Quellen mit Lizenz, Stand und zulässigem Alter stehen in `docs/daten/quellen.json`. `docs/daten/werte.json` ist leer, weil die Seite keine eigenen Rechengrößen braucht.

| Datei in `docs/daten/` | Inhalt |
|---|---|
| `berlin.json` | aktive Organisationen im Lobbyregister des Bundestags |
| `bruessel.json` | Einträge im EU-Transparenzregister mit Sitz in Deutschland, dazu von Hand verbundene ausländische Konzerne |
| `treffen.json` | Treffen der EU-Kommission mit diesen Organisationen seit 1. Dezember 2024 |
| `vorhaben/` | Forderungen und Empfänger der Stellungnahmen je Organisation, auf 64 Dateien verteilt |
| `thema/`, `themen.json` | wer zu welchem Gesetz oder Themenbereich ein Vorhaben nennt |
| `abgeordnete.json` | Mitglieder des Bundestags mit Fraktion, Wahlkreis, Zahl der Posten und Summe der Einkünfte je Jahr |
| `mandat/` | alle gemeldeten Tätigkeiten je Person, auf 16 Dateien verteilt |
| `verbindungen.json` | dieselben Tätigkeiten aus Sicht der Organisation im Lobbyregister |
| `wahlkreise.json`, `orte.json` | 299 Wahlkreise, Gemeinden mit Wahlkreis und Postleitzahlen |
| `worte/` | gekürzte Beschreibung und neueste Stellungnahme je Vorhaben, auf 64 Dateien verteilt |
| `auftraege.json` | wer im Auftrag wessen lobbyiert: Agentur, Auftraggeber, Betrag, Jahr, Zweck |
| `spenden.json` | Großspenden an Parteien seit 2025, Privatpersonen ohne Namen |
| `zahlen.json` | Anzahlen für die Methodik |

Eine gemeinsame Kennung beider Register gibt es nicht. `werkzeug/umwandeln.mjs` verbindet Einträge über gleichen Namen, dann über eine eindeutige Internetadresse. Ausnahmen stehen in `werkzeug/zuordnung.json`, Alltagswörter für die Suche in `docs/stichworte.js`.

Der Schlüssel zur Schnittstelle des Lobbyregisters ist öffentlich und wechselt. `laden.mjs` liest ihn bei jedem Lauf von der Hilfeseite des Bundestags. Ein eigener lässt sich als `LOBBYREGISTER_KEY` setzen.

Abgeordnete stammen von abgeordnetenwatch.de (CC0). `werkzeug/abgeordnete.mjs` ordnet ihre Tätigkeiten über den Namen dem Lobbyregister zu, Ausnahmen stehen unter `abgeordnete` in `zuordnung.json`. Dort steht auch, welche Organisationen der Bund trägt (`bund`) und welche Zuschüsse unplausibel sind (`zuwendung_auffaellig`). Inhalte von bundestag.de darf die Seite ohne Zustimmung nicht übernehmen, sie dienten nur zum Gegenprüfen.

Großspenden kommen aus den Bundestagsdrucksachen. Erscheint eine neue, ihre Nummer und das Datum in `werkzeug/zuordnung.json` unter `drucksachen` ergänzen und `npm run spenden` starten (braucht Python mit `pdfplumber`). Der Lauf listet alle Spender mit Namen auf: Dort darf keine Privatperson stehen. Welche Spender selbst im Lobbyregister stehen, ist unter `spender` von Hand eingetragen.

Der tägliche Lauf in GitHub ist auf Fabians Wunsch abgeschaltet. „Daten aktualisieren“ lässt sich unter Actions von Hand starten, sobald `main` der Standardzweig ist, oder lokal mit `npm run daten`. Nach zwei Monaten ohne neue Daten zeigt die Seite selbst einen Hinweis. `tests/bestand.test.mjs` prüft die Daten, bevor sie gespeichert werden. Meldet der Test einen ungewöhnlich hohen Betrag, den Eintrag im Original ansehen.

## Befehle

| Befehl | Zweck |
|---|---|
| `npm start` | Vorschau unter http://localhost:8123 |
| `npm run daten` | neue Daten laden, dauert etwa zwei Minuten (hinter einem Proxy mit `NODE_USE_ENV_PROXY=1`) |
| `npm run orte` | Wahlkreise, Gemeinden und Postleitzahlen neu laden, nur nach einer neuen Wahlkreiseinteilung nötig |
| `npm run spenden` | Großspenden aus den Drucksachen neu einlesen |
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
- Verbindungen zwischen den Registern und zu den Posten der Abgeordneten können fehlen. Landes- und Ortsverbände zählen nicht als der Bundesverband.
- Postleitzahlen führen zur Gemeinde. In Städten mit mehreren Wahlkreisen wählt der Leser selbst.
- Einkünfte sind Bruttobeträge über 1.000 Euro im Monat oder 3.000 Euro im Jahr, bei Selbständigen der Umsatz.
- Großspenden reichen bis zur jüngsten Drucksache. Spätere Rückgaben oder Beanstandungen stehen dort nicht.
- Beschreibungen der Vorhaben sind Worte der Organisationen, gekürzt und nicht geprüft.
- Keine Rangliste von Parteien oder Personen: Posten messen keinen Einfluss.

## Später

- Entwicklung über mehrere Jahre. Das Lobbyregister lässt sich nur 18 Monate zurück abfragen, das EU-Register halbjährlich bis 2015.
- Treffen der deutschen EU-Abgeordneten, sobald die Angaben vollständiger sind
- Angaben im Impressum
- Suche über die Positionen in Brüssel, nicht nur in Berlin
- Benachrichtigung, wenn zu einem Gesetz neue Forderungen hinzukommen

## Veröffentlichen

Erst wenn `freigabe` in `projekt.json` gesetzt ist, etwa `{ "von": "Fabian", "am": "2027-01-15" }`, stellt GitHub die Seite online. Diesen Eintrag gibt es nur nach Fabians ausdrücklichem Ja.
