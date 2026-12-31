// Lädt Lobbyregister, EU-Transparenzregister, Treffen der EU-Kommission und Abgeordnete nach docs/daten/.
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { fach, mandatFach } from "../docs/rechnen.js";
import { hole, speichere } from "./holen.mjs";
import { abgeordnete, finder, verbindungen } from "./abgeordnete.mjs";
import { auffaellig, auffaelligeZuwendung, berlin, bloecke, eu, nameNorm, treffen, verbinde, vorjahr, zuwendungen } from "./umwandeln.mjs";

const ordner = fileURLToPath(new URL("../docs/daten/", import.meta.url));
const hand = JSON.parse(await readFile(new URL("zuordnung.json", import.meta.url), "utf8"));
const HILFE = "https://www.lobbyregister.bundestag.de/informationen-und-hilfe/open-data-1049716";
const API = "https://api.lobbyregister.bundestag.de/rest/v2/registerentries";
const EU = "https://transparency-register.europa.eu/odplastorganisationxml_en";
const TREFFEN = "https://ec.europa.eu/transparency-initiative/meetings/data/meetings/dataxml?name=";
const WATCH = "https://api.abgeordnetenwatch.de/api/v2/";
// Bundestag 2025 bis 2029
const WAHLPERIODE = 161;
// Amtsantritt der jetzigen EU-Kommission
const TREFFEN_AB = "2024-12-01";
const text = async url => (await hole(url, { frist: 300_000 })).text();

// Der Bundestag veröffentlicht den Schlüssel für alle auf seiner Hilfeseite und wechselt ihn gelegentlich.
async function schluessel() {
  if (process.env.LOBBYREGISTER_KEY) return process.env.LOBBYREGISTER_KEY;
  const seite = (await text(HILFE)).replace(/<[^>]*>/g, " ").replace(/\s+/g, " ");
  const treffer = /API-Key lautet:\s*([A-Za-z0-9]{20,})/.exec(seite);
  if (!treffer) throw new Error("Lobbyregister: Schlüssel auf der Hilfeseite nicht gefunden");
  return treffer[1];
}

async function* register(key, zeitpunkt) {
  let url = `${API}?format=json${zeitpunkt ? `&pointInTime=${encodeURIComponent(zeitpunkt)}` : ""}`, gelesen = 0, gesamt, vorher;
  while (url) {
    const seite = await (await hole(url, { frist: 120_000, headers: { Authorization: `ApiKey ${key}` } })).json();
    if (!Array.isArray(seite.results) || !seite.totalResultCount) throw new Error("Lobbyregister: Aufbau geändert");
    gesamt ??= seite.totalResultCount;
    for (const r of seite.results) { gelesen++; yield r; }
    if (!seite.results.length || seite.cursor === vorher) break;
    vorher = seite.cursor;
    url = gelesen < gesamt ? seite.nextUrl : null;
  }
  if (gelesen !== gesamt) throw new Error(`Lobbyregister: ${gelesen} von ${gesamt} Einträgen gelesen`);
}

async function watch(pfad) {
  const alle = [];
  for (let gesamt = 1; alle.length < gesamt;) {
    const { meta, data } = await (await hole(`${WATCH}${pfad}range_start=${alle.length}&range_end=1000`)).json();
    if (meta?.status !== "ok" || !data.length) throw new Error(`abgeordnetenwatch: ${pfad} unvollständig`);
    gesamt = meta.result.total;
    alle.push(...data);
  }
  return alle;
}

const heute = new Date(), tag = heute.toISOString().slice(0, 10);
const damals = new Date(heute); damals.setFullYear(damals.getFullYear() - 1);
const key = await schluessel();

const [frueher, aktuell, organisationen, politik, verwaltung, [mandate, taetigkeiten]] = await Promise.all([
  (async () => { const m = new Map(); for await (const r of register(key, `${damals.toISOString().slice(0, 10)}T12:00:00+01:00`)) m.set(r.registerNumber, [...vorjahr(r), zuwendungen(r)]); return m; })(),
  (async () => {
    // Zeilen sofort verkleinern, die Rohdaten sind über 500 MB groß.
    const z = { alle: [], personen: 0 };
    for await (const r of register(key)) {
      const b = berlin(r, null);
      if (b) z.alle.push(b); else if (r.accountDetails.activeLobbyist) z.personen++;
    }
    return z;
  })(),
  text(EU), text(`${TREFFEN}meetingscommissionrepresentatives2429`), text(`${TREFFEN}meetingsdirectorgenerals`),
  // nacheinander, um die Schnittstelle zu schonen
  (async () => [await watch(`candidacies-mandates?parliament_period=${WAHLPERIODE}&type=mandate&`), await watch("sidejobs?")])(),
]);

// ---------- Berlin ----------
for (const { zeile, staat } of aktuell.alle) {
  const [alt, jahr, staatAlt] = frueher.get(zeile.nr) ?? [null, null, null];
  if (staat?.summe) Object.assign(zeile, { z: staat.summe, zj: staat.jahr }, hand.zuwendung_auffaellig.includes(zeile.nr) || auffaelligeZuwendung(staat.summe, staatAlt?.jahr !== staat.jahr ? staatAlt?.summe : 0) ? { zx: 1 } : {});
  if (hand.bund.includes(zeile.nr)) zeile.bund = 1;
  if (alt !== null && jahr !== zeile.j) Object.assign(zeile, { vb: alt, vj: jahr });
  delete zeile.x;
  if (auffaellig(zeile.b, zeile.f, zeile.vb)) zeile.x = 1;
}
aktuell.alle.sort((a, b) => a.zeile.nr.localeCompare(b.zeile.nr));

// k = Zahl der Auftraggeber, ag = Zahl der beauftragten Agenturen
const jeNr = new Map(aktuell.alle.map(x => [x.zeile.nr, x.zeile])), agenturen = new Map();
// Fehlt die R-Nummer, hilft ein gleicher und eindeutiger Name.
const jeName = new Map();
for (const { zeile } of aktuell.alle) { const n = nameNorm(zeile.n); jeName.set(n, jeName.has(n) ? null : zeile.nr); }
const auftraege = aktuell.alle.flatMap(x => x.auftraege).map(([wer, roh, name, ...rest]) => {
  const nr = jeNr.has(roh) ? roh : jeName.get(nameNorm(name));
  return nr && nr !== wer ? [wer, nr, null, ...rest] : [wer, null, name, ...rest];
});
for (const [wer, nr] of auftraege) if (nr) agenturen.set(nr, (agenturen.get(nr) ?? new Set()).add(wer));
for (const x of aktuell.alle) {
  const kunden = new Set(auftraege.filter(a => a[0] === x.zeile.nr).map(a => a[1] ?? a[2])).size;
  if (kunden) x.zeile.k = kunden;
  if (agenturen.has(x.zeile.nr)) x.zeile.ag = agenturen.get(x.zeile.nr).size;
}

// ---------- Brüssel ----------
const standEu = /<exportDate>(\d{4}-\d{2}-\d{2})/.exec(organisationen)?.[1], gemeldet = Number(/<numberOfIR>(\d+)</.exec(organisationen)?.[1]);
const alleEu = [...bloecke(organisationen, "interestRepresentative")].map(eu);
if (!standEu || alleEu.length !== gemeldet) throw new Error(`EU-Register: ${alleEu.length} von ${gemeldet} Einträgen gelesen`);
const deutsch = alleEu.filter(e => !e.person && (e.land === "GERMANY" || hand.verbinden[e.id]));
const paare = verbinde(aktuell.alle, deutsch, hand);
const bekannt = new Set(deutsch.map(e => e.id));

const alleTreffen = [], ZAEHLER = new Map();
for (const [xml, stelle] of [[politik, "politik"], [verwaltung, "verwaltung"]])
  for (const block of bloecke(xml, "meeting")) {
    const t = treffen(block, stelle);
    t.ids = t.ids.filter(id => bekannt.has(id));
    if (t.t < TREFFEN_AB || t.t > tag || !t.ids.length) continue;
    alleTreffen.push(t);
    for (const id of t.ids) { const z = ZAEHLER.get(id) ?? [0, 0]; z[stelle === "politik" ? 0 : 1]++; ZAEHLER.set(id, z); }
  }
alleTreffen.sort((a, b) => b.t.localeCompare(a.t) || a.w.localeCompare(b.w) || (a.s ?? "").localeCompare(b.s ?? ""));
const standTreffen = [politik, verwaltung].map(x => /file_generated_on="([\d-]+)"/.exec(x)?.[1]).sort()[0];

const bruessel = deutsch.map(({ web, person, land, ...e }) => {
  const [tk = 0, tg = 0] = ZAEHLER.get(e.id) ?? [], p = paare.get(e.id);
  return { ...e, ...(land === "GERMANY" ? {} : { land }), tk, tg, ...(p ? { r: p.nr } : {}) };
}).sort((a, b) => a.id.localeCompare(b.id));

// ---------- Themen und Gesetze ----------
const themen = new Map();
const merke = (art, id, name, mehr, nr, titel) => {
  const t = themen.get(id) ?? themen.set(id, { id, art, n: name, ...mehr, wer: new Map() }).get(id);
  const w = t.wer.get(nr) ?? t.wer.set(nr, [0, []]).get(nr);
  w[0]++;
  if (w[1].length < 3 && !w[1].includes(titel)) w[1].push(titel);
};
const gesetzId = g => "g" + createHash("sha1").update(g.titel).digest("hex").slice(0, 10);
const kuerze = t => t.replace(/\s*\((Artikel|BGBl)[\s\S]*$/, "").replace(/ - $/, "");
for (const { zeile, vorhaben } of aktuell.alle) for (const v of vorhaben) {
  for (const b of v.bereiche) merke("b", b.code.toLowerCase().replace(/[^a-z_]/g, ""), b.name, {}, zeile.nr, v.titel);
  for (const g of v.gesetze) if (g.titel) merke("g", gesetzId(g), kuerze(g.titel), { k: g.kurz, url: g.url }, zeile.nr, v.titel);
}
const gross = [...themen.values()].filter(t => t.art === "b" ? t.id !== "foi_other" : t.wer.size >= 3);
const themenListe = gross.map(({ wer, ...t }) => ({ ...t, z: wer.size, v: [...wer.values()].reduce((s, w) => s + w[0], 0) })).sort((a, b) => b.z - a.z || a.id.localeCompare(b.id));

// ---------- Abgeordnete ----------
const leute = abgeordnete(mandate, taetigkeiten, finder(aktuell.alle.map(x => x.zeile), hand.abgeordnete), tag);
if (leute.length < 600) throw new Error(`abgeordnetenwatch: nur ${leute.length} Abgeordnete`);

// ---------- Speichern: erst die geprüften Hauptdateien, dann die Einzelheiten ----------
const melde = async satz => console.log(`${satz.quelle}: Stand ${satz.stand}, ${satz.eintraege.length} Einträge, ${await speichere(ordner, satz) ? "aktualisiert" : "unverändert"}`);
await melde({ quelle: "lobbyregister", datei: "berlin.json", stand: tag, eintraege: aktuell.alle.map(x => x.zeile) });
await melde({ quelle: "eu-register", datei: "bruessel.json", stand: standEu, eintraege: bruessel });
await melde({ quelle: "eu-treffen", datei: "treffen.json", stand: standTreffen, eintraege: alleTreffen });

await melde({ quelle: "abgeordnete", datei: "abgeordnete.json", stand: tag, eintraege: leute.map(({ posten, ...x }) => x) });
const zeilen = o => "{\n" + Object.entries(o).map(([k, v]) => JSON.stringify(k) + ":" + JSON.stringify(v)).join(",\n") + "\n}\n";
async function schreibeAlle(name, dateien) {
  const ziel = `${ordner}${name}/`;
  await mkdir(ziel, { recursive: true });
  for (const alt of await readdir(ziel)) if (!dateien.has(alt)) await rm(ziel + alt);
  for (const [datei, inhalt] of dateien) await writeFile(ziel + datei, zeilen(inhalt));
}
const faecher = new Map();
for (const { zeile, vorhaben, empfaenger, staat } of aktuell.alle) if (vorhaben.length || empfaenger.length || staat?.summe) {
  const datei = `${fach(zeile.nr)}.json`;
  if (!faecher.has(datei)) faecher.set(datei, {});
  faecher.get(datei)[zeile.nr] = { e: empfaenger, v: vorhaben.map(v => [v.nr, v.titel, v.gesetze.map(g => g.kurz ?? g.titel).filter(Boolean)]), ...(staat?.summe ? { g: staat.liste.slice(0, 5), gn: staat.liste.length } : {}) };
}
await schreibeAlle("vorhaben", faecher);
const wortFaecher = new Map();
for (const { zeile, worte } of aktuell.alle) if (Object.keys(worte).length) {
  const datei = `${fach(zeile.nr)}.json`;
  if (!wortFaecher.has(datei)) wortFaecher.set(datei, {});
  wortFaecher.get(datei)[zeile.nr] = worte;
}
await schreibeAlle("worte", wortFaecher);
await writeFile(`${ordner}auftraege.json`, "[\n" + auftraege.map(a => JSON.stringify(a)).join(",\n") + "\n]\n");
const mandatFaecher = new Map();
for (const x of leute) {
  const datei = `${mandatFach(x.id)}.json`;
  if (!mandatFaecher.has(datei)) mandatFaecher.set(datei, {});
  mandatFaecher.get(datei)[x.id] = x.posten;
}
await schreibeAlle("mandat", mandatFaecher);
await writeFile(`${ordner}verbindungen.json`, "[\n" + verbindungen(leute).map(v => JSON.stringify(v)).join(",\n") + "\n]\n");
await schreibeAlle("thema", new Map(gross.map(t => [`${t.id}.json`, Object.fromEntries([...t.wer].sort((a, b) => a[0].localeCompare(b[0])))])));
await writeFile(`${ordner}themen.json`, "[\n" + themenListe.map(t => JSON.stringify(t)).join(",\n") + "\n]\n");

const wege = [...paare.values()].reduce((s, p) => ({ ...s, [p.weg]: (s[p.weg] ?? 0) + 1 }), {});
const zahlen = {
  aktive: aktuell.alle.length + aktuell.personen, organisationen: aktuell.alle.length, einzelpersonen: aktuell.personen,
  euGesamt: alleEu.length, euDeutsch: alleEu.filter(e => e.land === "GERMANY").length, verbunden: paare.size, wege,
  vorhaben: aktuell.alle.reduce((s, x) => s + x.vorhaben.length, 0),
  abgeordnete: leute.length, mitPosten: leute.filter(x => x.l).length, agenturen: aktuell.alle.filter(x => x.zeile.k).length, auftraege: auftraege.length, mitZuwendung: aktuell.alle.filter(x => x.staat?.summe).length,
};
await writeFile(`${ordner}zahlen.json`, JSON.stringify(zahlen, null, 1) + "\n");
console.log(zahlen);
