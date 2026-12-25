// Prüft die geladenen Daten selbst. Läuft täglich nach dem Laden, vor dem Speichern in Git.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";
import { ARTEN, FAECHER, fach } from "../docs/rechnen.js";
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
