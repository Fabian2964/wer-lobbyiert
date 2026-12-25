// Lädt Lobbyregister, EU-Transparenzregister und Treffen der EU-Kommission nach docs/daten/. Läuft täglich in GitHub Actions.
import { mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { fach } from "../docs/rechnen.js";
import { hole, speichere } from "./holen.mjs";
import { auffaellig, berlin, bloecke, eu, treffen, verbinde, vorjahr } from "./umwandeln.mjs";

const ordner = fileURLToPath(new URL("../docs/daten/", import.meta.url));
const hand = JSON.parse(await readFile(new URL("zuordnung.json", import.meta.url), "utf8"));
const HILFE = "https://www.lobbyregister.bundestag.de/informationen-und-hilfe/open-data-1049716";
const API = "https://api.lobbyregister.bundestag.de/rest/v2/registerentries";
const EU = "https://transparency-register.europa.eu/odplastorganisationxml_en";
const TREFFEN = "https://ec.europa.eu/transparency-initiative/meetings/data/meetings/dataxml?name=";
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

const heute = new Date(), tag = heute.toISOString().slice(0, 10);
const damals = new Date(heute); damals.setFullYear(damals.getFullYear() - 1);
const key = await schluessel();

const [frueher, aktuell, organisationen, politik, verwaltung] = await Promise.all([
  (async () => { const m = new Map(); for await (const r of register(key, `${damals.toISOString().slice(0, 10)}T12:00:00+01:00`)) m.set(r.registerNumber, vorjahr(r)); return m; })(),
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
]);

// ---------- Berlin ----------
for (const { zeile } of aktuell.alle) {
  const [alt, jahr] = frueher.get(zeile.nr) ?? [null, null];
  if (alt !== null && jahr !== zeile.j) Object.assign(zeile, { vb: alt, vj: jahr });
  delete zeile.x;
  if (auffaellig(zeile.b, zeile.f, zeile.vb)) zeile.x = 1;
}
aktuell.alle.sort((a, b) => a.zeile.nr.localeCompare(b.zeile.nr));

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

// ---------- Speichern: erst die geprüften Hauptdateien, dann die Einzelheiten ----------
const melde = async satz => console.log(`${satz.quelle}: Stand ${satz.stand}, ${satz.eintraege.length} Einträge, ${await speichere(ordner, satz) ? "aktualisiert" : "unverändert"}`);
await melde({ quelle: "lobbyregister", datei: "berlin.json", stand: tag, eintraege: aktuell.alle.map(x => x.zeile) });
await melde({ quelle: "eu-register", datei: "bruessel.json", stand: standEu, eintraege: bruessel });
await melde({ quelle: "eu-treffen", datei: "treffen.json", stand: standTreffen, eintraege: alleTreffen });

const zeilen = o => "{\n" + Object.entries(o).map(([k, v]) => JSON.stringify(k) + ":" + JSON.stringify(v)).join(",\n") + "\n}\n";
async function schreibeAlle(name, dateien) {
  const ziel = `${ordner}${name}/`;
  await mkdir(ziel, { recursive: true });
  for (const alt of await readdir(ziel)) if (!dateien.has(alt)) await rm(ziel + alt);
  for (const [datei, inhalt] of dateien) await writeFile(ziel + datei, zeilen(inhalt));
}
const faecher = new Map();
for (const { zeile, vorhaben, empfaenger } of aktuell.alle) if (vorhaben.length || empfaenger.length) {
  const datei = `${fach(zeile.nr)}.json`;
  if (!faecher.has(datei)) faecher.set(datei, {});
  faecher.get(datei)[zeile.nr] = { e: empfaenger, v: vorhaben.map(v => [v.nr, v.titel, v.gesetze.map(g => g.kurz ?? g.titel).filter(Boolean)]) };
}
await schreibeAlle("vorhaben", faecher);
await schreibeAlle("thema", new Map(gross.map(t => [`${t.id}.json`, Object.fromEntries([...t.wer].sort((a, b) => a[0].localeCompare(b[0])))])));
await writeFile(`${ordner}themen.json`, "[\n" + themenListe.map(t => JSON.stringify(t)).join(",\n") + "\n]\n");

const wege = [...paare.values()].reduce((s, p) => ({ ...s, [p.weg]: (s[p.weg] ?? 0) + 1 }), {});
const zahlen = {
  aktive: aktuell.alle.length + aktuell.personen, organisationen: aktuell.alle.length, einzelpersonen: aktuell.personen,
  euGesamt: alleEu.length, euDeutsch: alleEu.filter(e => e.land === "GERMANY").length, verbunden: paare.size, wege,
  vorhaben: aktuell.alle.reduce((s, x) => s + x.vorhaben.length, 0),
};
await writeFile(`${ordner}zahlen.json`, JSON.stringify(zahlen, null, 1) + "\n");
console.log(zahlen);
