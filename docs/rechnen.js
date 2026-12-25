// Rechenkern ohne Bezug zur Oberfläche.
import { FIRMEN, STICHWORTE } from "./stichworte.js";

export const ARTEN = ["Unternehmen", "Wirtschaftsverband", "Berufsverband oder Gewerkschaft", "Gemeinnützige oder Initiative", "Beratung oder Kanzlei", "Andere Organisation"];
export const ARTEN_MEHRZAHL = ["Unternehmen", "Wirtschaftsverbände", "Berufsverbände und Gewerkschaften", "Gemeinnützige und Initiativen", "Beratungen und Kanzleien", "Andere Organisationen"];

// Einzelheiten liegen auf 64 Dateien verteilt, damit das Handy nur eine kleine lädt.
export const FAECHER = 64;
export const fach = nr => String(Number(nr.slice(1)) % FAECHER).padStart(2, "0");

// ---------- Zahlen in Worten ----------
export const ganz = n => n.toLocaleString("de-DE");
const mio = n => (n / 1e6).toLocaleString("de-DE", { maximumFractionDigits: 2 });
export const euro = n => n == null ? "keine Angabe" : n >= 1e6 ? `${mio(n)} Mio. €` : `${ganz(n)} €`;

// Das EU-Register nennt Spannen wie 700.000 bis 799.999 Euro.
export function spanne(von, bis) {
  if (von == null) return null;
  if (bis == null) return `über ${euro(von)}`;
  const oben = bis % 10 === 9 ? bis + 1 : bis;
  if (!von) return `unter ${euro(oben)}`;
  return von >= 1e6 ? `${mio(von)} bis ${euro(oben)}` : `${ganz(von)} bis ${euro(oben)}`;
}

// "2025-12" ist das Kalenderjahr 2025, alles andere ein abweichendes Geschäftsjahr.
export function jahrText(ende) {
  const [jahr, monat] = ende.split("-").map(Number);
  return monat === 12 ? String(jahr) : `Geschäftsjahr bis ${new Date(jahr, monat - 1, 1).toLocaleDateString("de-DE", { month: "long", year: "numeric" })}`;
}

// Veränderung zum Vorjahr in Prozent. Null, wenn einer der beiden Werte fehlt oder unglaubwürdig ist.
export function aenderung(zeile) {
  if (!zeile.vb || zeile.b == null || zeile.x) return null;
  if (zeile.vb >= 500_000 && zeile.vb > zeile.b * 10) return null;
  return Math.round((zeile.b / zeile.vb - 1) * 100);
}

// ---------- Beide Register zusammenführen ----------
export function verknuepfe(berlin, bruessel) {
  const orgs = new Map(berlin.map(b => [b.nr, { id: b.nr, n: b.n, a: b.a, b, eu: [] }]));
  for (const e of bruessel) {
    const ziele = (e.r ?? []).filter(nr => orgs.has(nr));
    if (!ziele.length) orgs.set(e.id, { id: e.id, n: e.n, a: e.a, b: null, eu: [e] });
    for (const nr of ziele) orgs.get(nr).eu.push(e);
  }
  for (const o of orgs.values()) o.eu.sort((x, y) => (y.von ?? -1) - (x.von ?? -1) || y.tk - x.tk);
  return orgs;
}

// ---------- Ranglisten ----------
export const RANG = {
  berlin: { liste: orgs => orgs.filter(o => o.b?.b > 0 && !o.b.x), wert: o => o.b.b },
  // Nur Sitz in Deutschland: Ausländische Einträge sind bloß enthalten, wenn sie von Hand verbunden wurden.
  bruessel: { liste: orgs => eigene(orgs).filter(o => o.eu[0].von > 0), wert: o => o.eu[0].von },
  treffen: { liste: orgs => eigene(orgs).filter(o => o.eu[0].tk > 0), wert: o => o.eu[0].tk },
};
// Ein EU-Eintrag kann für mehrere Berliner Einträge eines Konzerns stehen. Er zählt nur beim ersten.
function eigene(orgs) {
  const da = new Set(), ergebnis = [];
  for (const o of orgs) for (const e of o.eu) {
    if (e.land || da.has(e.id) || (o.b && e.r[0] !== o.id)) continue;
    da.add(e.id);
    ergebnis.push({ ...o, n: e.n, a: e.a, eu: [e] });
  }
  return ergebnis;
}
export function rangliste(orgs, name, art = null) {
  const { liste, wert } = RANG[name];
  return liste([...orgs]).filter(o => art === null || o.a === art)
    .map(o => ({ o, wert: wert(o) })).sort((x, y) => y.wert - x.wert || x.o.n.localeCompare(y.o.n, "de"));
}
export function platz(orgs, zeile) {
  if (!(zeile.b > 0) || zeile.x) return null;
  const alle = RANG.berlin.liste([...orgs]);
  return { platz: alle.filter(o => o.b.b > zeile.b).length + 1, von: alle.length };
}

// ---------- Suche ----------
export const norm = t => t.toLowerCase().replace(/ß/g, "ss").replace(/ä/g, "ae").replace(/ö/g, "oe").replace(/ü/g, "ue")
  .normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

const GEWICHT = o => Math.log10(10 + (o.b?.x ? 0 : o.b?.b ?? 0) + (o.eu[0]?.von ?? 0)) + (o.b?.v ? .5 : 0);

export function baueIndex(orgs, themen) {
  const jeId = new Map(themen.flatMap(t => [[t.id, t], ...(t.k ? [[t.k, t]] : [])]));
  const wege = new Map();
  for (const [wort, ziel] of Object.entries(STICHWORTE)) {
    const t = jeId.get(ziel);
    if (t) wege.set(t.id, [...(wege.get(t.id) ?? []), norm(wort)]);
  }
  return [
    ...[...orgs].map(o => ({
      typ: "o", id: o.id, n: o.n, o, g: GEWICHT(o),
      worte: [norm(o.n), ...(FIRMEN[o.id] ?? []).map(norm), ...o.eu.flatMap(e => [norm(e.n), ...(e.k ? [norm(e.k)] : [])])],
    })),
    ...themen.filter(t => !t.n.startsWith("Sonstiges im")).map(t => ({
      typ: t.art, id: t.id, n: t.n, t, g: Math.log10(10 + t.z) + 3,
      worte: [norm(t.n), ...(t.k ? [norm(t.k), norm(t.k.replace(/ (19|20)\d\d$/, ""))] : []), ...(wege.get(t.id) ?? [])],
      wort: wege.get(t.id),
    })),
  ];
}

// Güte: 4 genau, 3 Anfang, 2 Wortanfänge, 1 mitten im Wort. Bei gleicher Güte zählt die Größe.
function guete(wort, frage, teile) {
  if (wort === frage) return 4;
  if (wort.startsWith(frage)) return wort[frage.length] === " " ? 3.4 : 3;
  const mitRand = ` ${wort}`;
  if (teile.every(t => mitRand.includes(` ${t}`))) return ` ${wort} `.includes(` ${frage} `) ? 2.8 : 2;
  return frage.length >= 5 && teile.every(t => wort.includes(t)) ? 1 : 0;
}
export function suche(index, eingabe, anzahl = 8) {
  const frage = norm(eingabe), teile = frage.split(" ");
  if (frage.length < 2) return [];
  return index.map(x => ({ x, p: Math.max(...x.worte.map(w => guete(w, frage, teile))) }))
    .filter(t => t.p > 0).map(t => ({ ...t, p: t.p * 2 + t.x.g }))
    .sort((a, b) => b.p - a.p || a.x.n.localeCompare(b.x.n, "de")).slice(0, anzahl).map(t => t.x);
}

// Freie Suche in den Titeln aller Vorhaben. Ergebnis wie eine Themendatei: { nr: [Anzahl, [Titel]] }
export function sucheVorhaben(faecher, eingabe) {
  const teile = norm(eingabe).split(" ").filter(Boolean), ergebnis = {};
  if (!teile.length) return ergebnis;
  for (const f of faecher) for (const [nr, { v }] of Object.entries(f)) {
    const titel = v.map(x => x[1]).filter(t => { const w = norm(t); return teile.every(s => w.includes(s)); });
    if (titel.length) ergebnis[nr] = [titel.length, [...new Set(titel)].slice(0, 3)];
  }
  return ergebnis;
}

// Wer mitredet, die Finanzstärksten zuerst. Auffällige Angaben zählen bei der Reihenfolge nicht.
export function beteiligte(orgs, eintraege) {
  return Object.entries(eintraege).filter(([nr]) => orgs.has(nr)).map(([nr, [anzahl, titel]]) => ({ o: orgs.get(nr), anzahl, titel }))
    .sort((x, y) => geld(y.o) - geld(x.o) || y.anzahl - x.anzahl || x.o.n.localeCompare(y.o.n, "de"));
}
const geld = o => o.b.x ? -1 : o.b.b ?? -1;

export const DIENSTE = {
  AGRI: "Landwirtschaft", BUDG: "Haushalt", CLIMA: "Klimapolitik", CNECT: "Digitales", COMM: "Kommunikation", COMP: "Wettbewerb",
  DEFIS: "Verteidigung und Raumfahrt", DGT: "Übersetzung", EAC: "Bildung und Kultur", ECFIN: "Wirtschaft und Finanzen", ECHO: "Katastrophenschutz und humanitäre Hilfe",
  EMPL: "Beschäftigung und Soziales", ENER: "Energie", ENEST: "Erweiterung und östliche Nachbarschaft", ENV: "Umwelt", FISMA: "Finanzmärkte", FPI: "Außenpolitische Instrumente",
  GROW: "Binnenmarkt und Industrie", HERA: "Gesundheitskrisen", HOME: "Migration und Inneres", IDEA: "Beratungsdienst IDEA", INTPA: "Internationale Partnerschaften",
  JRC: "Gemeinsame Forschungsstelle", JUST: "Justiz und Verbraucher", MARE: "Meere und Fischerei", MENA: "Nahost, Nordafrika und Golf", MOVE: "Verkehr", REFOR: "Reformen",
  REGIO: "Regionalpolitik", RSB: "Ausschuss für Regulierungskontrolle", RTD: "Forschung", SANTE: "Gesundheit und Lebensmittel", SG: "Generalsekretariat", SJ: "Juristischer Dienst", TAXUD: "Steuern und Zoll", TRADE: "Handel",
};
export const gespraech = t => t.a === "c" ? t.w : t.a === "k" ? `Kabinett von ${t.w}` : DIENSTE[t.w] ? `Fachabteilung ${DIENSTE[t.w]}` : `Fachabteilung ${t.w}`;
