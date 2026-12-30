import assert from "node:assert/strict";
import test from "node:test";
import { abgeordnete, ende, finder, rolle, summen, verbindungen, wahlkreise } from "../werkzeug/abgeordnete.mjs";
import { auffaelligeZuwendung, zuwendungen } from "../werkzeug/umwandeln.mjs";
import { amOrt, baueIndex, baueOrte, istPlz, nachPlz, postenRang, sucheAlles, verknuepfe, zahlungen } from "../docs/rechnen.js";

const HEUTE = "2026-06-15";
const mandat = (id, name, mehr) => ({
  id, end_date: null, label: name, politician: { id: id + 100, label: name, abgeordnetenwatch_url: `https://www.abgeordnetenwatch.de/profile/${id}` },
  electoral_data: { mandate_won: "constituency", constituency: { label: "7 - Musterland – Nord (Bundestag 2025 - 2029)" } },
  fraction_membership: [{ valid_until: null, fraction: { label: "BÜNDNIS 90/\u00adDIE GRÜNEN (Bundestag 2025 - 2029)" } }], ...mehr,
});
const job = (mandate, label, org, mehr) => ({ mandates: [{ id: mandate }], label, sidejob_organization: org && { label: org }, category: "29230", income: null, interval: null, job_title_extra: null, ...mehr });
const berliner = [{ nr: "R000001", n: "Beispielverband e.V." }, { nr: "R000002", n: "Doppelt GmbH" }, { nr: "R000003", n: "Doppelt AG" }, { nr: "R000004", n: "Kunde AG" }];

test("Enddatum und Rolle aus dem Freitext", () => {
  assert.equal(ende("Mitglied (bis 03.04.2026)"), "2026-04-03");
  assert.equal(ende("Mitglied (bis Februar 2028)"), "2028-02-29");
  assert.equal(ende("Mitglied (ab 01.01.2026)"), null);
  assert.equal(rolle("Mitglied des Beirates, ehrenamtlich (ab 01.10.2026) "), "Mitglied des Beirates, ehrenamtlich");
});

test("Namen werden nur eindeutig verbunden, Ausnahmen von Hand", () => {
  const f = finder(berliner, { "Alter Name": "R000004", "Weg": "R999999" });
  assert.equal(f("Beispielverband"), "R000001");
  assert.equal(f("Doppelt"), null);
  assert.equal(f("Alter Name"), "R000004");
  assert.equal(f("Weg"), null);
  assert.equal(f(null), null);
});

test("Abgeordnete: Posten, Beträge und Verbindungen", () => {
  const leute = abgeordnete(
    [mandat(1, "Anna Beispiel"), mandat(2, "Weg Gegangen", { end_date: "2026-01-01" })],
    [job(1, "Mitglied des Beirates", "Beispielverband e.V."), job(1, "Mitglied (bis 01.01.2026)", "Kunde AG"),
      job(1, "Beraterin - Kunde AG, Berlin", "Selbständig", { category: "29647", income: "1500.50", job_title_extra: "2026" }),
      job(1, "Beraterin - Kunde AG, Berlin", "Selbständig", { category: "29647", income: "500", job_title_extra: "2026" }),
      job(1, "Aufsichtsrat", "Stadtwerk", { income: "3000", interval: "2" }), job(2, "Vorstand", "Beispielverband e.V.")], finder(berliner), HEUTE);
  assert.equal(leute.length, 1);
  const [a] = leute;
  assert.deepEqual([a.id, a.f, a.wk, a.d, a.l, a.e, a.r], [101, "Grüne", 7, 1, 1, { 2026: 2000.5 }, 1]);
  assert.deepEqual(verbindungen(leute).map(v => [v.nr, v.a, v.bis]), [["R000001", "f", undefined], ["R000004", "e", undefined], ["R000004", "f", "2026-01-01"]]);
  assert.throws(() => abgeordnete([mandat(1, "A")], [job(1, "x", "y", { category: "1" })], finder([]), HEUTE), /unbekannte Kategorie/);
  assert.throws(() => abgeordnete([mandat(1, "A", { fraction_membership: [] })], [], finder([]), HEUTE), /Aufbau geändert/);
});

test("Summen: Spenden zählen nicht als Einkünfte, beendete regelmäßige Zahlungen auch nicht", () => {
  assert.deepEqual(summen([{ a: "z", g: [[900, "", 2026]] }, { a: "e", bis: "2026-01-01", g: [[900, "m", 2025]] }], HEUTE), { l: 0 });
});

test("Zahlungen in Worten", () => {
  assert.deepEqual(zahlungen([[47500, "", 2025], [10000, "", 2026], [20000, "", 2026]]), ["2026: 30.000 €", "2025: 47.500 €"]);
  assert.deepEqual(zahlungen([[5814.8, "m", 2026], [5244.2, "m", 2026]]), ["5.244 bis 5.815 € im Monat"]);
  assert.deepEqual(zahlungen([[3000, "j", null], [70, "", null]]), ["3.000 € im Jahr", "70 €"]);
});

test("Rangliste der Posten: jede Person einmal, ohne beendete und ohne Organisationen des Bundes", () => {
  const orgs = verknuepfe(berliner.map(b => ({ ...b, a: 1, ...(b.nr === "R000004" ? { bund: 1 } : {}) })), []);
  const v = (m, nr, mehr) => ({ m, nr, a: "f", r: "x", ...mehr });
  assert.deepEqual(postenRang([v(1, "R000001"), v(1, "R000001"), v(2, "R000001"), v(3, "R000001", { bis: "2026-01-01" }), v(3, "R000001", { a: "z" }), v(1, "R000004"), v(1, "R000002")], orgs, HEUTE)
    .map(x => [x.o.id, x.wert]), [["R000001", 2], ["R000002", 1]]);
});

const orte = baueOrte([["1", "Musterstadt", "Musterland", [1, 2], ["10000-10099"]], ["2", "Musterstadt (Oder)", "Kreis X, Musterland", [3], ["20001"]], ["3", "Kleindorf", "Kreis X, Musterland", [3], ["20001"]], ["4", "Merzig", "Saar", [4], ["30000"]]]);
test("Wohnort: Name, Postleitzahl und Personen in einer Suche", () => {
  assert.equal(istPlz(" 10050 "), true);
  assert.equal(istPlz("1005"), false);
  assert.deepEqual(nachPlz(orte, "20001").map(o => o.id).sort(), ["2", "3"]);
  assert.deepEqual(nachPlz(orte, "99999"), []);
  const orgs = verknuepfe([{ nr: "R000001", n: "Musterstadt Flughafen GmbH", a: 0, b: 900_000 }], [{ id: "9-9", n: "Musterstadt", a: 0, von: null }]);
  const index = baueIndex(orgs.values(), [], [{ id: 5, n: "Friederike Merz" }], [{ nr: 4, n: "Merzig – Saar" }]);
  assert.equal(sucheAlles(index, orte, "musterstadt")[0].id, "1");
  assert.equal(sucheAlles(index, orte, "merz")[0].typ, "a");
  assert.equal(sucheAlles(index, orte, "10050")[0].id, "1");
  assert.equal(sucheAlles(index, orte, "Wahlkreis 4")[0].typ, "w");
});

test("Organisationen am Ort: nur bei eindeutigem Namen, auffällige zuletzt", () => {
  const b = (nr, o, betrag, mehr) => ({ nr, n: nr, a: 0, o, b: betrag, ...mehr });
  const orgs = [...verknuepfe([b("R000001", "Musterstadt", 10), b("R000002", "Musterstadt", 900, { x: 1 }), b("R000003", "Kleindorf", 5), b("R000004", "musterstadt", 50)], []).values()];
  assert.deepEqual(amOrt(orgs, orte[0], orte).map(o => o.id), ["R000004", "R000001", "R000002"]);
  assert.equal(amOrt(orgs, orte[1], orte), null);
});

test("Wahlkreise und Postleitzahlen", () => {
  const csv = "# Hinweis\nWahlkreis-Nr;Wahlkreis-Bez;RGS_Land;RGS_RegBez;RGS_Kreis;RGS_Gemeinde;Landname;Kreisname;Gemeindename;PLZ-GemVerwaltung\n1;Nord;01;0;01;000;Musterland;Musterstadt, Stadt;Musterstadt, Stadt;10000\n2;Süd;01;0;01;000;Musterland;Musterstadt, Stadt;Musterstadt, Stadt;10000\n";
  const { kreise, orte } = wahlkreise(csv, "ags,plz\n01001000,10001–10003\n01001000,10009\n");
  assert.deepEqual(kreise, [{ nr: 1, n: "Nord", l: "Musterland" }, { nr: 2, n: "Süd", l: "Musterland" }]);
  assert.deepEqual(orte, [["01001000", "Musterstadt", "Musterland", [1, 2], ["10000-10003", "10009"]]]);
  assert.throws(() => wahlkreise("a;b\n1;2\n", ""), /Spalte/);
});

test("Geld vom Staat: Summe, Reihenfolge, Ausreißer", () => {
  const p = (name, to) => ({ name, publicAllowanceEuro: { from: to - 9_999, to }, description: "Zweck" });
  assert.deepEqual(zuwendungen({ publicAllowances: { relatedFiscalYearEnd: "2025-12-01", publicAllowances: [p("Land", 10_000), p("Bund", 90_000)] } }), { summe: 100_000, jahr: "2025-12", liste: [["Bund", 90_000, "Zweck"], ["Land", 10_000, "Zweck"]] });
  assert.equal(zuwendungen({}), null);
  assert.equal(auffaelligeZuwendung(178_000_000, 170_000), true);
  assert.equal(auffaelligeZuwendung(11_420_000, 500_000), false);
  assert.equal(auffaelligeZuwendung(178_000_000, 0), false);
});
