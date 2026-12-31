// Macht aus den Rohdaten der Register kompakte Zeilen für die Seite. Ohne Netz, deshalb testbar.

// ---------- Allgemein ----------
export const sauber = t => t?.replace(/[\u0000-\u001f\u007f\s]+/g, " ").trim() || null;

export function entziffere(t) {
  if (t == null) return null;
  const zeichen = n => n > 31 && n <= 0x10ffff ? String.fromCodePoint(n) : " ";
  return sauber(t.replace(/&#x([0-9a-f]+);/gi, (_, h) => zeichen(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => zeichen(Number(d)))
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&"));
}

// Arten, in denen die Seite gruppiert. Reihenfolge wie ARTEN in docs/rechnen.js.
const ART_BERLIN = [
  [/^Sonstiges Unternehmen/, 0],
  [/Wirtschaftsverband|Arbeitgeberverband|Außenhandelskammer/, 1],
  [/Berufsverband|Arbeitnehmerverband|Kammern/, 2],
  [/NGO|Gemeinnützigkeit|Kirche|Privatrechtliche Organisation$|Plattform/, 3],
  [/Beratungsunternehmen|Anwaltskanzlei/, 4],
];
const ART_EU = [
  [/^Companies/, 0], [/^Trade and business/, 1], [/^Trade unions/, 2],
  [/^Non-governmental|churches/, 3], [/consultancies|Law firms/, 4],
];
const art = (tabelle, text) => tabelle.find(([muster]) => muster.test(text ?? ""))?.[1] ?? 5;
export const artBerlin = text => art(ART_BERLIN, text);
export const artEu = text => art(ART_EU, text);

// ---------- Lobbyregister des Bundestags ----------
export const vorjahr = r => [r.financialExpenses?.financialExpensesEuro?.to ?? null, r.financialExpenses?.relatedFiscalYearEnd?.slice(0, 7) ?? null];

// Geld von Bund, Ländern, Gemeinden und EU im letzten gemeldeten Geschäftsjahr. Wie bei den Ausgaben zählt die obere Grenze der Stufe.
export function zuwendungen(r) {
  const p = r.publicAllowances, liste = (p?.publicAllowances ?? []).map(a => [sauber(a.name), a.publicAllowanceEuro?.to ?? 0, sauber(a.description)?.slice(0, 160) ?? null]);
  if (!liste.length) return null;
  return { summe: liste.reduce((s, a) => s + a[1], 0), jahr: p.relatedFiscalYearEnd?.slice(0, 7) ?? null, liste: liste.sort((a, b) => b[1] - a[1]) };
}
// Fördersummen schwanken stark, etwa bei einem neuen Werk. Von selbst fällt deshalb nur ein Sprung auf mehr als das Hundertfache auf, alles andere steht in zuordnung.json.
export const auffaelligeZuwendung = (summe, frueher) => summe >= 10_000_000 && frueher > 0 && summe > frueher * 100;

// Offensichtliche Tippfehler nicht in Ranglisten zeigen: Sprung auf mehr als das Zehnfache
// oder, ohne Vergleichswert, mehr als 3 Millionen Euro je Vollzeitstelle.
export function auffaellig(betrag, fte, frueher) {
  if (!(betrag >= 500_000)) return false;
  if (frueher > 0) return betrag > frueher * 10;
  return fte > 0 && betrag / fte > 3_000_000;
}

// Ministerien wechseln mit jeder Regierung den Zuschnitt. Gezählt wird unter dem bleibenden Alltagsnamen.
const HAEUSER = [
  [/kanzleramt/, "Bundeskanzleramt"], [/Auswärtiges/, "Auswärtiges Amt"], [/wirtschaftliche Zusammenarbeit/, "Entwicklungsministerium"],
  [/Arbeit und Soziales/, "Arbeitsministerium"], [/Landwirtschaft/, "Landwirtschaftsministerium"], [/Umwelt/, "Umweltministerium"], [/Wirtschaft/, "Wirtschaftsministerium"],
  [/Finanzen/, "Finanzministerium"], [/Gesundheit/, "Gesundheitsministerium"], [/Justiz/, "Justizministerium"], [/Wohnen/, "Bauministerium"], [/Verkehr/, "Verkehrsministerium"],
  [/Digitalisierung/, "Digitalministerium"], [/Familie/, "Familienministerium"], [/Forschung/, "Forschungsministerium"], [/Innern/, "Innenministerium"], [/Verteidigung/, "Verteidigungsministerium"],
];
export const ministerium = titel => HAEUSER.find(([muster]) => muster.test(titel))?.[1] ?? sauber(titel);

export function berlin(r, frueher) {
  const wer = r.lobbyistIdentity;
  if (!wer || !r.accountDetails || !r.activitiesAndInterests) throw new Error(`Lobbyregister: Aufbau geändert (${r.registerNumber})`);
  if (!r.accountDetails.activeLobbyist || wer.identity !== "ORGANIZATION") return null;
  const [betrag, jahr] = vorjahr(r);
  const [alt, altJahr] = frueher ?? [null, null];
  const fte = r.employeesInvolvedInLobbying?.employeeFTE ?? null;
  const personen = new Map();
  for (const p of [...(wer.legalRepresentatives ?? []), ...(wer.entrustedPersons ?? [])]) {
    if (p.entrustedPerson === false) continue;
    const name = `${p.firstName} ${p.lastName}`;
    personen.set(name, personen.get(name) || !!p.recentGovernmentFunctionPresent);
  }
  const stellung = r.statements?.statements ?? [];
  const empfaenger = new Map();
  let letzte = null;
  for (const s of stellung) for (const g of s.recipientGroups ?? []) {
    if (g.sendingDate > (letzte ?? "")) letzte = g.sendingDate;
    const ziele = new Set([
      ...(g.recipients?.parliament ?? []).map(() => "Bundestag"),
      ...(g.recipients?.federalGovernment ?? []).map(x => x.department?.title ? ministerium(x.department.title) : null),
    ]);
    for (const z of ziele) if (z) empfaenger.set(z, (empfaenger.get(z) ?? 0) + 1);
  }
  const vorhaben = (r.regulatoryProjects?.regulatoryProjects ?? []).map(p => ({
    nr: p.regulatoryProjectNumber,
    titel: titelRein(p.title),
    gesetze: (p.affectedLaws ?? []).map(g => ({ kurz: sauber(g.shortTitle), titel: sauber(g.title), url: g.url })),
    bereiche: (p.fieldsOfInterest ?? []).map(b => ({ code: b.code, name: b.de })),
  })).sort((a, b) => b.nr.localeCompare(a.nr));
  const zeile = {
    nr: r.registerNumber, n: sauber(wer.name), o: sauber(wer.address?.city), a: artBerlin(r.activitiesAndInterests.activity?.de),
    b: betrag, j: jahr, f: fte, p: personen.size, d: [...personen.values()].filter(Boolean).length,
    v: vorhaben.length, s: stellung.length, l: letzte,
  };
  if (alt !== null && altJahr !== jahr) Object.assign(zeile, { vb: alt, vj: altJahr });
  if (auffaellig(betrag, fte, zeile.vb)) zeile.x = 1;
  if (r.registerEntryDetails?.fiscalYearUpdate?.updateMissing) zeile.u = 1;
  return {
    zeile, vorhaben,
    web: (wer.contactDetails?.websites ?? []).map(w => w.website),
    staat: zuwendungen(r),
    worte: worte(r),
    auftraege: auftraege(r),
    empfaenger: [...empfaenger].sort((a, b) => b[1] - a[1]).slice(0, 4),
  };
}

// Kürzt am Wortende. Die Originale sind bis zu 1.000 Zeichen lang und im Register verlinkt.
export function kuerze(text, laenge) {
  const t = sauber(text);
  if (!t || t.length <= laenge) return t;
  return t.slice(0, t.lastIndexOf(" ", laenge)).replace(/[\s,;:.(–-]+$/, "") + " …";
}
// Interne Zählnummern wie "24.002_" oder "SG2504290015 " vor dem Titel weglassen.
export const titelRein = t => sauber(t)?.replace(/^(\d\d\.\d{3}_|SG\d{10} )\s*/, "") || null;

// Was die Organisation selbst zu einem Vorhaben schreibt, dazu ihre neueste Stellungnahme: { Vorhaben: [Text, Datei] }
export const MEDIEN = "https://www.lobbyregister.bundestag.de/media/";
const nurWorte = t => t.toLowerCase().replace(/[^\p{L}\d]+/gu, " ").trim();
export function worte(r) {
  const datei = new Map();
  for (const s of r.statements?.statements ?? []) if (s.pdfUrl?.startsWith(MEDIEN)) datei.set(s.regulatoryProjectNumber, s.pdfUrl.slice(MEDIEN.length));
  const ergebnis = {};
  for (const p of r.regulatoryProjects?.regulatoryProjects ?? []) {
    const text = kuerze(p.description, 300), pdf = datei.get(p.regulatoryProjectNumber);
    const neu = text && nurWorte(text) !== nurWorte(titelRein(p.title) ?? "") ? text : null;
    if (neu || pdf) ergebnis[p.regulatoryProjectNumber] = pdf ? [neu, pdf] : [neu];
  }
  return ergebnis;
}

// Aufträge anderer: [Agentur, R-Nummer oder null, Name, Betrag, Geschäftsjahr, Zweck]. Privatpersonen als Auftraggeber fehlen.
// Der Betrag ist die obere Grenze der Stufe von 50.000 Euro. Steht bei mehreren Auftraggebern derselbe, kann er für alle zusammen gelten und fehlt.
export function auftraege(r) {
  return (r.contracts?.contracts ?? []).flatMap(k => {
    const kunden = (k.clients?.clientOrganizations ?? []).filter(o => o.referenceRegisterNumber !== r.registerNumber);
    const geld = kunden.map(o => o.financialResourcesReceived?.to || null);
    return kunden.map((o, i) => {
      const betrag = geld.filter(g => g === geld[i]).length > 1 ? null : geld[i];
      return [r.registerNumber, o.referenceRegisterNumber ?? null, sauber(o.referenceName ?? o.name), betrag, betrag ? o.financialResourcesReceived.lastFiscalYearEnd?.slice(0, 7) ?? null : null, kuerze(k.description, 220)];
    });
  }).filter(a => a[2]);
}

// ---------- Großspenden an Parteien (Bundestagsdrucksachen) ----------
const FIRMA = /GmbH|\b(AG|SE|KG|OHG|Aktiengesellschaft)\b|e\. ?V\.|\bVerband\b|stiftung\b|Kulturministeriet/i;
const PARTEI = [[/GRÜNE/i, "Grüne"], [/^AfD$/i, "AfD"], [/^Volt/i, "Volt"], [/LINKE/i, "Die Linke"], [/Todenhöfer/i, "Team Todenhöfer"]];
export function spende([partei, betrag, spender, eingang], drucksache, hand = {}) {
  const b = Number(betrag.replace(/circa|Euro/g, "").replace(/\s/g, "").replace(/\./g, "").replace(",", ".")), tage = [...eingang.matchAll(/(\d{1,2})\.(\d{1,2})\.\s*(\d{4})/g)];
  if (!(b > 35_000) || !tage.length) throw new Error(`Drucksache ${drucksache}: Zeile nicht lesbar (${partei}, ${betrag}, ${eingang})`);
  const [, tag, monat, jahr] = tage.at(-1), p = sauber(partei);
  // Der Name endet vor der Anschrift. Was nach "c/o" steht, gehört nicht zum Spender.
  const zeilen = spender.replace(/\s*c\/o[\s\S]*/, "").split("\n"), ende = zeilen.findIndex((z, i) => i > 0 && /\d/.test(z));
  const name = sauber(zeilen.slice(0, ende < 0 ? undefined : ende).join(" ")).replace(/^Firma /, "").replace(/- (?=[A-ZÄÖÜ])/g, "-").replace(/[,/]$/, "");
  // Privatpersonen nennt die Seite nicht mit Namen.
  const v = /Sydslesvig/.test(name) ? "Staat Dänemark (Südschleswig-Ausschuss)" : FIRMA.test(name) ? name : null;
  return { p: PARTEI.find(([muster]) => muster.test(p))?.[1] ?? p, b, ...(/circa/.test(betrag) ? { ca: 1 } : {}), t: `${jahr}-${monat.padStart(2, "0")}-${tag.padStart(2, "0")}`, v, ...(v && hand[v] ? { nr: hand[v] } : {}), d: drucksache };
}

// ---------- EU-Transparenzregister ----------
export function* bloecke(xml, name) {
  const auf = `<${name}>`, zu = `</${name}>`;
  for (let i = 0; (i = xml.indexOf(auf, i)) >= 0;) {
    const j = xml.indexOf(zu, i);
    if (j < 0) throw new Error(`${name}: Datei unvollständig`);
    yield xml.slice(i, j);
    i = j;
  }
}
const feld = (text, muster) => entziffere(muster.exec(text)?.[1]);
const zahl = t => t === null ? null : Number(t);

export function eu(block) {
  const id = feld(block, /<identificationCode>(.*?)</), name = feld(block, /<originalName>([\s\S]*?)</);
  if (!id || !name) throw new Error("EU-Register: Aufbau geändert");
  const jahr = /<closedYear[\s\S]*?<\/closedYear>/.exec(block)?.[0] ?? "";
  const kosten = /<costs[\s\S]*?<\/costs>/.exec(jahr)?.[0] ?? "";
  const vertritt = feld(block, /<interestRepresented>([\s\S]*?)</) ?? "";
  return {
    id, n: name, k: feld(block, /<acronym>([\s\S]*?)</), o: feld(block, /<headOffice>[\s\S]*?<city>([\s\S]*?)</),
    land: feld(block, /<headOffice>[\s\S]*?<country>(.*?)</),
    a: artEu(feld(block, /<registrationCategory>([\s\S]*?)</)),
    // Von: untere Grenze, bis: obere Grenze der gemeldeten Spanne in Euro.
    von: zahl(feld(kosten, /<min>(.*?)</)) ?? (kosten.includes("<max>") ? 0 : null), bis: zahl(feld(kosten, /<max>(.*?)</)),
    j: feld(jahr, /<endDate>(\d{4}-\d{2})/),
    f: Math.round((zahl(feld(block, /<membersFTE>(.*?)</)) ?? 0) * 100) / 100,
    ep: zahl(feld(block, /<EPAccreditedNumber>(.*?)</)) ?? 0,
    // Warum keine Ausgaben genannt sind: g = gemeinnützig (nur Gesamtetat), k = arbeitet für Kunden
    ...(vertritt.startsWith("Does not") ? { w: "g" } : vertritt.startsWith("Advances") ? { w: "k" } : {}),
    web: feld(block, /<webSiteURL>([\s\S]*?)</),
    person: /<registrationCategory>Self-employed/.test(block),
  };
}

// ---------- Verbindung beider Register ----------
export const nameNorm = n => n.toLowerCase().replace(/ß/g, "ss").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .replace(/\(.*?\)/g, " ").replace(/aktiengesellschaft/g, " ")
  .replace(/\b(e\.? ?v\.?|ag|se|g?gmbh|mbh|kgaa|kg|co|ohg|eg|ug|inc|ltd|llc|haftungsbeschrankt|gemeinnutzige|gruppe|group)\b\.?/g, " ")
  .replace(/[^a-z0-9]+/g, " ").trim();
export const adresse = w => w?.toLowerCase().trim().replace(/^https?:\/\//, "").replace(/^www\d?\./, "").split(/[/?#]/)[0] || null;

// Liefert je EU-Kennung die R-Nummern: von Hand, dann gleicher Name, dann gleiche und eindeutige Internetadresse.
export function verbinde(berliner, bruesseler, hand) {
  const sammle = (liste, schluessel) => {
    const m = new Map();
    for (const x of liste) for (const s of new Set([schluessel(x)].flat())) if (s) m.set(s, [...(m.get(s) ?? []), x]);
    return m;
  };
  const namen = sammle(berliner, x => nameNorm(x.zeile.n)), netz = sammle(berliner, x => x.web.map(adresse));
  const netzEu = sammle(bruesseler, x => adresse(x.web)), da = new Set(berliner.map(x => x.zeile.nr));
  const ergebnis = new Map();
  for (const e of bruesseler) {
    const fest = hand.verbinden[e.id]?.filter(nr => da.has(nr));
    if (fest?.length) { ergebnis.set(e.id, { nr: fest, weg: "hand" }); continue; }
    if (hand.trennen[e.n]) continue;
    const gleich = namen.get(nameNorm(e.n));
    if (gleich?.length === 1) { ergebnis.set(e.id, { nr: [gleich[0].zeile.nr], weg: "name" }); continue; }
    const seite = netz.get(adresse(e.web));
    if (seite?.length === 1 && netzEu.get(adresse(e.web)).length === 1) ergebnis.set(e.id, { nr: [seite[0].zeile.nr], weg: "netz" });
  }
  return ergebnis;
}

// ---------- Treffen mit der EU-Kommission ----------
export function treffen(block, stelle) {
  const tag = feld(block, /<date>(\d{4}-\d{2}-\d{2})</);
  if (!tag) throw new Error("Treffen: Aufbau geändert");
  const amt = feld(block, /<(?:cabinet|dgname)>([\s\S]*?)</) ?? "", kuerzel = feld(block, /<dgacronym>([\s\S]*?)</);
  const titel = [...block.matchAll(/<title>([\s\S]*?)</g)].map(m => entziffere(m[1]));
  const politik = stelle === "politik";
  return {
    t: tag,
    // c = Kommissarin oder Kommissar selbst, k = Kabinett, g = Generaldirektion
    a: politik ? (titel.some(x => /President|Commissioner|High Representative/.test(x)) ? "c" : "k") : "g",
    w: politik ? amt.replace(/^Cabinet of (the )?/, "").replace(/^(Executive Vice-President|High Representative\/ ?Vice-President|Commissioner|President) /, "") : kuerzel ?? amt,
    s: feld(block, /<subject>([\s\S]*?)</),
    ids: [...new Set([...block.matchAll(/<id>([\s\S]*?)</g)].map(m => entziffere(m[1])))],
  };
}
