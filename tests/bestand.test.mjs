// Prüft die geladenen Daten selbst. Läuft täglich nach dem Laden, vor dem Speichern in Git.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { ARTEN, FAECHER, fach, mandatFach } from "../docs/rechnen.js";
import { STICHWORTE } from "../docs/stichworte.js";

const lies = pfad => JSON.parse(readFileSync(new URL(`../docs/daten/${pfad}`, import.meta.url), "utf8"));
const [berlin, bruessel, treffen, themen, zahlen] = ["berlin", "bruessel", "treffen", "themen", "zahlen"].map(n => lies(`${n}.json`));
const nummern = new Set(berlin.map(b => b.nr)), euIds = new Set(bruessel.map(e => e.id));
const orte = readdirSync(new URL("../docs/daten/vorhaben/", import.meta.url));

test("Berlin: eindeutig, Stufen von 10.000 Euro, Summen stimmen", () => {
  assert.equal(nummern.size, berlin.length);
  assert.equal(berlin.length, zahlen.organisationen);
  assert.equal(zahlen.organisationen + zahlen.einzelpersonen, zahlen.aktive);
  for (const b of berlin) {
    assert.match(b.nr, /^R\d{6}$/);
    assert.ok(b.n && ARTEN[b.a] && b.d <= b.p, b.nr);
    assert.ok(b.b === null || b.b % 10_000 === 0, `${b.nr}: ${b.b}`);
    assert.ok(b.b === null || b.x || b.b < 30_000_000, `${b.nr}: ungewöhnlich hoch, bitte ansehen`);
    assert.ok(b.b === null || b.j, `${b.nr}: Betrag ohne Jahr`);
  }
});

test("Brüssel: Spannen geordnet, Verbindungen und Treffen vollständig", () => {
  assert.equal(euIds.size, bruessel.length);
  const gezaehlt = new Map();
  for (const t of treffen) for (const id of t.ids) {
    const z = gezaehlt.get(id) ?? [0, 0];
    z[t.a === "g" ? 1 : 0]++;
    gezaehlt.set(id, z);
    assert.ok(euIds.has(id), id);
  }
  for (const e of bruessel) {
    assert.ok(e.von === null || e.bis === null || e.von < e.bis, e.id);
    assert.deepEqual([e.tk, e.tg], gezaehlt.get(e.id) ?? [0, 0], e.id);
    for (const nr of e.r ?? []) assert.ok(nummern.has(nr), `${e.id}: ${nr}`);
  }
  assert.equal(bruessel.filter(e => e.r).length, zahlen.verbunden);
});

test("Vorhaben und Themen passen zu den Einträgen", () => {
  assert.equal(orte.length, FAECHER);
  let summe = 0;
  for (const datei of orte) for (const [nr, akte] of Object.entries(lies(`vorhaben/${datei}`))) {
    assert.equal(`${fach(nr)}.json`, datei);
    assert.ok(nummern.has(nr), nr);
    summe += akte.v.length;
  }
  assert.equal(summe, zahlen.vorhaben);
  assert.equal(berlin.reduce((s, b) => s + b.v, 0), summe);
  for (const t of themen) {
    const wer = Object.entries(lies(`thema/${t.id}.json`));
    assert.equal(wer.length, t.z, t.id);
    assert.equal(wer.reduce((s, [, [n]]) => s + n, 0), t.v, t.id);
  }
});

test("Alltagswörter führen fast alle zu einem Ziel", () => {
  const ziele = new Set(themen.flatMap(t => [t.id, t.k])), tot = Object.entries(STICHWORTE).filter(([, z]) => !ziele.has(z));
  assert.ok(tot.length <= 5, tot.join("; "));
});

const [leute, verbindungen, kreise, gemeinden] = ["abgeordnete", "verbindungen", "wahlkreise", "orte"].map(n => lies(`${n}.json`));
test("Abgeordnete: vollständig, Posten führen zu vorhandenen Organisationen", () => {
  const jeId = new Map(leute.map(a => [a.id, a])), nrn = new Set(kreise.map(k => k.nr));
  assert.equal(jeId.size, leute.length);
  // 630 Sitze, einzelne sind bis zum Nachrücken unbesetzt
  assert.ok(leute.length >= 615 && leute.length <= 630, String(leute.length));
  assert.equal(leute.length, zahlen.abgeordnete);
  const direkt = leute.filter(a => a.d).map(a => a.wk);
  assert.equal(new Set(direkt).size, direkt.length, "zwei Direktmandate in einem Wahlkreis");
  const posten = new Map(readdirSync(new URL("../docs/daten/mandat/", import.meta.url)).flatMap(d => Object.entries(lies(`mandat/${d}`)).map(([id, p]) => { assert.equal(`${mandatFach(Number(id))}.json`, d); return [Number(id), p]; })));
  for (const a of leute) {
    assert.ok(a.n && a.f && /^[a-z0-9-]+$/.test(a.u), a.n);
    assert.ok(a.wk === null || nrn.has(a.wk), a.n);
    assert.ok(posten.has(a.id), a.n);
    for (const [jahr, n] of Object.entries(a.e ?? {})) assert.ok(jahr >= "2025" && n < 5_000_000, `${a.n}: ${jahr} ${n}, bitte ansehen`);
  }
  for (const v of verbindungen) assert.ok(nummern.has(v.nr) && jeId.has(v.m) && v.r, `${v.nr} ${v.m}`);
  assert.equal([...posten.values()].flat().filter(p => p.nr && p.a !== "k").length, verbindungen.length);
});

test("Geld vom Staat: nur mit Jahr, Einzelposten passen zur Summe", () => {
  const akten = Object.assign({}, ...orte.map(d => lies(`vorhaben/${d}`)));
  for (const b of berlin.filter(b => b.z)) {
    const { g, gn } = akten[b.nr], summe = g.reduce((s, x) => s + x[1], 0);
    assert.ok(b.zj && b.z % 10_000 === 0, b.nr);
    assert.ok(gn > g.length ? summe <= b.z : summe === b.z, b.nr);
  }
});

test("Orte: alle 299 Wahlkreise erreichbar", () => {
  assert.equal(kreise.length, 299);
  assert.ok(gemeinden.length > 10_500, String(gemeinden.length));
  assert.equal(new Set(gemeinden.flatMap(o => o[3])).size, 299);
  assert.ok(gemeinden.every(o => o[4].length), "Ort ohne Postleitzahl");
});
