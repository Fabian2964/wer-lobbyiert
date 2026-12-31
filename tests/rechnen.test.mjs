import assert from "node:assert/strict";
import test from "node:test";
import { aenderung, baueIndex, beteiligte, euro, fach, gespraech, jahrText, platz, rangliste, spanne, suche, sucheVorhaben, verknuepfe } from "../docs/rechnen.js";

const berliner = (nr, n, b, mehr) => ({ nr, n, a: 1, b, j: "2024-12", f: 5, p: 3, d: 0, v: 1, s: 0, ...mehr });
const ids = liste => liste.map(x => x.o.id);

// Veröffentlichtes Beispiel: dpa und Finanzwende, 5. Januar 2026, für 2024: GDV 15,3, vzbv 12,7, VDA 9,9 Millionen Euro.
// https://www.boersen-zeitung.de/banken-finanzen/versicherer-geben-laut-lobbyregister-am-meisten-fuer-lobbyarbeit-aus
// Beträge aus dem Lobbyregister zum Stichtag 25. Dezember 2025.
test("Rangliste Berlin entspricht dem veröffentlichten Stand für 2024", () => {
  const orgs = [...verknuepfe([
    berliner("R001243", "VDA", 9_910_000), berliner("R000774", "GDV", 15_300_000), berliner("R001211", "vzbv", 12_740_000, { a: 3 }),
    berliner("R003724", "Eingabefehler", 32_620_000, { x: 1 }), berliner("R000001", "Ohne Angabe", null),
  ], []).values()];
  const liste = rangliste(orgs, "berlin");
  assert.deepEqual(liste.map(x => [x.o.n, (x.wert / 1e6).toFixed(1)]), [["GDV", "15.3"], ["vzbv", "12.7"], ["VDA", "9.9"]]);
  assert.deepEqual(ids(rangliste(orgs, "berlin", 3)), ["R001211"]);
  assert.deepEqual(platz(orgs, orgs[0].b), { platz: 3, von: 3 });
  assert.equal(platz(orgs, orgs[3].b), null);
  assert.equal(platz(orgs, orgs[4].b), null);
});

test("Beträge und Spannen stehen in Worten", () => {
  assert.equal(euro(15_840_000), "15,84 Mio. €");
  assert.equal(euro(290_000), "290.000 €");
  assert.equal(euro(0), "0 €");
  assert.equal(euro(null), "keine Angabe");
  assert.equal(spanne(2_750_000, 2_999_999), "2,75 bis 3 Mio. €");
  assert.equal(spanne(900_000, 999_999), "900.000 bis 1 Mio. €");
  assert.equal(spanne(700_000, 799_999), "700.000 bis 800.000 €");
  assert.equal(spanne(0, 9_999), "unter 10.000 €");
  assert.equal(spanne(10_000_000, null), "über 10 Mio. €");
  assert.equal(spanne(null, null), null);
  assert.equal(jahrText("2025-12"), "2025");
  assert.equal(jahrText("2026-02"), "Geschäftsjahr bis Februar 2026");
});

test("Veränderung nur bei glaubwürdigen Werten", () => {
  assert.equal(aenderung({ b: 2_310_000, vb: 2_800_000 }), -18);
  assert.equal(aenderung({ b: 100, vb: 0 }), null);
  assert.equal(aenderung({ b: null, vb: 100 }), null);
  assert.equal(aenderung({ b: 32_620_000, vb: 390_000, x: 1 }), null);
  assert.equal(aenderung({ b: 10_000, vb: 2_100_000 }), null);
});

const euZeile = (id, n, von, mehr) => ({ id, n, k: null, a: 0, von, bis: von + 9, tk: 1, tg: 0, ...mehr });
test("Konzern mit mehreren Berliner Einträgen zählt in Brüssel einmal, Ausland gar nicht", () => {
  const orgs = verknuepfe([berliner("R000001", "Konzern AG", 1), berliner("R000002", "Tochter GmbH", 1), berliner("R000003", "Fremd GmbH", 1)],
    [euZeile("1-1", "Konzern", 500, { r: ["R000001", "R000002"] }), euZeile("2-2", "Fremd Inc", 900, { land: "UNITED STATES", r: ["R000003"] }), euZeile("3-3", "Nur EU", 100)]);
  assert.equal(orgs.get("R000002").eu[0].id, "1-1");
  assert.equal(orgs.get("3-3").b, null);
  assert.deepEqual(ids(rangliste(orgs.values(), "bruessel")), ["R000001", "3-3"]);
});

test("Suche findet Kurznamen, Alltagswörter und Umlaute", () => {
  const orgs = verknuepfe([berliner("R001681", "Volkswagen AG", 2_310_000), berliner("R000009", "Verband für Übung e.V.", 10_000), berliner("R000010", "Sozialdienst Köln e.V.", 90_000)],
    [euZeile("9-9", "Verein der Beispiele", 1, { k: "VdB" })]);
  const index = baueIndex(orgs.values(), [{ id: "g1", art: "g", n: "Gesetz zur Einsparung von Energie", k: "GEG", z: 241 }, { id: "foi_other_x", art: "b", n: "Sonstiges im Bereich X", z: 900 }]);
  const erster = wort => suche(index, wort, 1)[0]?.id;
  assert.equal(erster("VW"), "R001681");
  assert.equal(erster("volksw"), "R001681");
  assert.equal(erster("Heizungsgesetz"), "g1");
  assert.equal(erster("geg"), "g1");
  assert.equal(erster("ubung verband"), undefined);
  assert.equal(erster("uebung"), "R000009");
  assert.equal(erster("Übung"), "R000009");
  assert.equal(erster("vdb"), "9-9");
  assert.equal(erster("Aldi"), undefined);
  assert.equal(erster("Sonstiges"), undefined);
  assert.deepEqual(suche(index, "x"), []);
});

test("Freie Suche und Beteiligte: Finanzstärkste zuerst, auffällige zuletzt", () => {
  const faecher = [{ R000001: { e: [], v: [["RV1", "Tempolimit auf Autobahnen", []], ["RV2", "Maut", []]] } }, { R000002: { e: [], v: [["RV3", "Kein Tempolimit", []]] }, R000003: { e: [], v: [["RV4", "TEMPOLIMIT jetzt", []]] } }];
  const gefunden = sucheVorhaben(faecher, "tempolimit");
  assert.deepEqual(gefunden.R000001, [1, ["Tempolimit auf Autobahnen"]]);
  const orgs = verknuepfe([berliner("R000001", "A", 10), berliner("R000002", "B", 500), berliner("R000003", "C", 9_000_000, { x: 1 })], []);
  assert.deepEqual(ids(beteiligte(orgs, gefunden)), ["R000002", "R000001", "R000003"]);
  assert.deepEqual(sucheVorhaben(faecher, " "), {});
});

test("Einzelheiten und Gesprächspartner", () => {
  assert.equal(fach("R001681"), "17");
  assert.equal(gespraech({ a: "k", w: "Henna Virkkunen" }), "Kabinett von Henna Virkkunen");
  assert.equal(gespraech({ a: "g", w: "ENER" }), "Fachabteilung Energie");
  assert.equal(gespraech({ a: "g", w: "NEU" }), "Fachabteilung NEU");
});

test("Großspenden je Partei, mit Jahren und in der Suche", async () => {
  const { baueIndex, spendenJePartei, suche } = await import("../docs/rechnen.js");
  const spenden = [{ p: "Blau", b: 40_000, t: "2025-02-01" }, { p: "Gelb", b: 90_000, t: "2026-02-01" }, { p: "Blau", b: 60_000, t: "2026-03-01" }];
  assert.deepEqual(spendenJePartei(spenden), [{ p: "Blau", b: 100_000, n: 2, jahre: [["2025", 40_000], ["2026", 60_000]] }, { p: "Gelb", b: 90_000, n: 1, jahre: [["2026", 90_000]] }]);
  const index = baueIndex([], [], [], [], spenden);
  assert.equal(suche(index, "Parteispenden")[0].id, "alle");
  assert.equal(suche(index, "gelb")[0].id, "Gelb");
});
