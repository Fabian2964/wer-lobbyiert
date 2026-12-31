// Macht aus den Daten von abgeordnetenwatch kompakte Zeilen. Ohne Netz, deshalb testbar.
import { nameNorm, sauber } from "./umwandeln.mjs";

// Kategorien der Schnittstelle, benannt nach den Überschriften auf bundestag.de.
// f = Funktion, e = bezahlte Tätigkeit, b = Beteiligung, z = Spende oder Zuwendung, v = Beruf vor dem Mandat, k = Vereinbarung oder Vorteil
const KATEGORIE = { 29228: "f", 29229: "f", 29230: "f", 29231: "b", 29232: "z", 29233: "k", 29234: "v", 29647: "e" };
const RHYTHMUS = { 1: "m", 2: "j" };
const MONATE = ["januar", "februar", "märz", "april", "mai", "juni", "juli", "august", "september", "oktober", "november", "dezember"];

// „(bis 31.10.2025)“ oder „(bis Oktober 2025)“ als Datum. Null, wenn nichts dasteht.
export function ende(text) {
  const tag = /\bbis (?:zum )?(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(text);
  if (tag) return `${tag[3]}-${tag[2].padStart(2, "0")}-${tag[1].padStart(2, "0")}`;
  const monat = /\bbis (?:Ende )?([A-Za-zä]+) (\d{4})/.exec(text), nr = MONATE.indexOf(monat?.[1].toLowerCase()) + 1;
  return nr ? `${monat[2]}-${String(nr).padStart(2, "0")}-${new Date(monat[2], nr, 0).getDate()}` : null;
}
export const rolle = text => sauber(text.replace(/\s*\((?:[^()]*\b(?:ab|bis|seit|vom|Tätigkeit vor)\b[^()]*)\)/g, "").replace(/, Rückkehrrecht$/, ""));
const fraktion = m => m.fraction_membership.find(f => !f.valid_until)?.fraction.label.replace(/ \(.*$/, "").replace(/\u00ad/g, "").replace("BÜNDNIS 90/DIE GRÜNEN", "Grüne").replace("Die Linke", "Linke");

// Sucht zu einem Namen den einen Eintrag im Lobbyregister. Mehrdeutige Namen bleiben ohne Verbindung.
export function finder(berliner, hand = {}) {
  const namen = new Map(), feste = new Map(Object.entries(hand).map(([n, nr]) => [nameNorm(n), nr])), da = new Set(berliner.map(b => b.nr));
  for (const b of berliner) namen.set(nameNorm(b.n), [...(namen.get(nameNorm(b.n)) ?? []), b.nr]);
  return name => {
    const n = name && nameNorm(name);
    if (!n) return null;
    if (feste.has(n)) return da.has(feste.get(n)) ? feste.get(n) : null;
    return namen.get(n)?.length === 1 ? namen.get(n)[0] : null;
  };
}

export function abgeordnete(mandate, taetigkeiten, finde, heute) {
  const leute = new Map();
  for (const m of mandate) {
    if (m.end_date && m.end_date <= heute) continue;
    const f = fraktion(m), wk = /^(\d+) - /.exec(m.electoral_data?.constituency?.label ?? "")?.[1];
    if (!f || !m.politician?.id) throw new Error(`abgeordnetenwatch: Aufbau geändert (${m.label})`);
    leute.set(m.id, {
      id: m.politician.id, n: sauber(m.politician.label), f, wk: wk ? Number(wk) : null, d: m.electoral_data.mandate_won === "constituency" ? 1 : 0,
      u: m.politician.abgeordnetenwatch_url.split("/").pop(), posten: new Map(),
    });
  }
  for (const t of taetigkeiten) for (const { id } of t.mandates ?? []) {
    const wer = leute.get(id);
    if (!wer) continue;
    const art = t.category === null ? "f" : KATEGORIE[t.category];
    if (!art) throw new Error(`abgeordnetenwatch: unbekannte Kategorie ${t.category}`);
    const o = sauber(t.sidejob_organization?.label)?.replace(/,$/, "") ?? null, was = rolle(t.label), bis = ende(t.label);
    // Bei Selbständigen steht der Kunde hinter der Tätigkeit: „Inhaber - EnBW Energie Baden-Württemberg AG, Karlsruhe“
    const kunde = art === "e" ? / - (.+?)(?:, [^,]+)?$/.exec(was)?.[1] : null;
    const nr = finde(o) ?? finde(kunde), schluessel = [art, o, was, bis].join("|");
    const p = wer.posten.get(schluessel) ?? wer.posten.set(schluessel, { a: art, o, r: was, ...(nr ? { nr } : {}), ...(bis ? { bis } : {}), g: [] }).get(schluessel);
    const betrag = Number(t.income);
    if (betrag > 0) p.g.push([betrag, RHYTHMUS[t.interval] ?? "", Number(/20\d\d(?!.*20\d\d)/.exec(t.job_title_extra ?? "")?.[0]) || null]);
  }
  return [...leute.values()].map(({ posten, ...x }) => {
    const liste = [...posten.values()].sort((a, b) => !a.nr - !b.nr || !!a.bis - !!b.bis || (a.o ?? "").localeCompare(b.o ?? "", "de"));
    for (const p of liste) if (!p.g.length) delete p.g;
    return { ...x, ...summen(liste, heute), posten: liste };
  }).sort((a, b) => a.id - b.id);
}

export const laeuft = (p, heute) => !p.bis || p.bis >= heute;
// l = laufende Posten bei Organisationen aus dem Lobbyregister, e = Summe einmaliger Zahlungen je Jahr, r = laufende regelmäßige Zahlungen
export function summen(posten, heute) {
  const e = {};
  let r = 0;
  for (const p of posten) if ("feb".includes(p.a)) for (const [betrag, rhythmus, jahr] of p.g ?? []) {
    if (rhythmus) r ||= laeuft(p, heute) ? 1 : 0; else if (jahr) e[jahr] = Math.round(((e[jahr] ?? 0) + betrag) * 100) / 100;
  }
  return { l: new Set(posten.filter(p => p.a === "f" && p.nr && laeuft(p, heute)).map(p => p.nr)).size, ...(Object.keys(e).length ? { e } : {}), ...(r ? { r } : {}) };
}

// Gegenrichtung für die Ansicht der Organisation: wer dort einen Posten hat, bezahlt wurde oder Zuwendungen bekam.
export const verbindungen = leute => leute.flatMap(x => x.posten.filter(p => p.nr && p.a !== "k").map(p => ({ m: x.id, nr: p.nr, a: p.a, r: p.r, ...(p.bis ? { bis: p.bis } : {}), ...(p.g ? { g: p.g } : {}) })))
  .sort((a, b) => a.nr.localeCompare(b.nr) || a.m - b.m || a.r.localeCompare(b.r, "de"));

// ---------- Wahlkreise und Orte ----------
// Fortlaufende Postleitzahlen kurz: ["50667", "50668-50670"]
const bereiche = liste => liste.reduce((b, p) => {
  if (b.length && Number(p) === Number(b.at(-1)[1]) + 1) b.at(-1)[1] = p; else b.push([p, p]);
  return b;
}, []).map(([von, bis]) => von === bis ? von : `${von}-${bis}`);

export function wahlkreise(csv, plzCsv) {
  const zeilen = csv.replace(/^\ufeff/, "").split(/\r?\n/).filter(z => z && !z.startsWith("#")).map(z => z.split(";"));
  const kopf = zeilen.shift(), feld = (z, n) => { const i = kopf.indexOf(n); if (i < 0) throw new Error(`Wahlkreise: Spalte ${n} fehlt`); return z[i]; };
  const plz = new Map();
  for (const z of plzCsv.split(/\r?\n/).slice(1)) {
    const [ags, p] = z.split(","), [von, bis = von] = (p ?? "").split(/\s*[–-]\s*/);
    if (!/^\d{8}$/.test(ags) || !/^\d{5}$/.test(von) || !/^\d{5}$/.test(bis)) continue;
    for (let n = Number(von); n <= Number(bis) && n - von < 2000; n++) (plz.get(ags) ?? plz.set(ags, new Set()).get(ags)).add(String(n).padStart(5, "0"));
  }
  const kreise = new Map(), orte = new Map();
  for (const z of zeilen) {
    const nr = Number(feld(z, "Wahlkreis-Nr")), name = sauber(feld(z, "Gemeindename"));
    if (!nr) continue;
    kreise.set(nr, { nr, n: sauber(feld(z, "Wahlkreis-Bez")), l: feld(z, "Landname") });
    if (!name) continue;
    const ags = ["RGS_Land", "RGS_RegBez", "RGS_Kreis", "RGS_Gemeinde"].map(s => feld(z, s)).join("");
    const o = orte.get(ags) ?? orte.set(ags, { ags, n: name.replace(/, .*$/, ""), l: feld(z, "Landname"), k: sauber(feld(z, "Kreisname")).replace(/, .*$/, ""), w: new Set(), p: plz.get(ags) ?? new Set() }).get(ags);
    o.w.add(nr);
    if (/^\d{5}$/.test(feld(z, "PLZ-GemVerwaltung"))) o.p.add(feld(z, "PLZ-GemVerwaltung"));
  }
  return {
    kreise: [...kreise.values()].sort((a, b) => a.nr - b.nr),
    // Ohne Postleitzahl sind nur unbewohnte Forste und Seen.
    orte: [...orte.values()].filter(o => o.p.size).map(({ ags, n, l, k, w, p }) => [ags, n, k === n ? l : `${k}, ${l}`, [...w].sort((a, b) => a - b), bereiche([...p].sort())]).sort((a, b) => a[0].localeCompare(b[0])),
  };
}
