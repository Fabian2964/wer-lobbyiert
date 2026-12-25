import { standText, zuAlt } from "./aktuell.js";
import { ARTEN, ARTEN_MEHRZAHL, FAECHER, aenderung, baueIndex, beteiligte, euro, fach, ganz, gespraech, jahrText, norm, platz, rangliste, spanne, suche, sucheVorhaben, verknuepfe } from "./rechnen.js";
import { STICHWORTE } from "./stichworte.js";

const $ = id => document.getElementById(id);
const REGISTER = "https://www.lobbyregister.bundestag.de/suche/";
const EU_REGISTER = "https://transparency-register.europa.eu/apply-or-update/organisation-detail_de?id=";
const VORHABEN = "https://www.lobbyregister.bundestag.de/inhalte-der-interessenvertretung/regelungsvorhabensuche/";
const BEISPIELE = ["Volkswagen", "ADAC", "Heizungsgesetz", "Rente", "Google"];

// Baut ein Element. Attribute mit Wert null, false oder undefined entfallen.
function h(name, attribute, ...kinder) {
  const el = document.createElement(name);
  for (const [k, w] of Object.entries(attribute ?? {})) {
    if (w == null || w === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), w); else el.setAttribute(k, w === true ? "" : w);
  }
  el.append(...kinder.flat().filter(k => k != null && k !== false));
  return el;
}
const aussen = (url, text) => h("a", { href: url, rel: "noopener", target: "_blank" }, text, h("span", { class: "nur-vorlesen" }, " (öffnet neues Fenster)"));
const mehrzahl = (n, eins, viele) => `${ganz(n)} ${n === 1 ? eins : viele}`;
const datum = t => standText(t);

const speicher = new Map();
const lade = datei => {
  if (!speicher.has(datei)) speicher.set(datei, fetch(`daten/${datei}`).then(a => {
    if (!a.ok) throw new Error(`${datei}: HTTP ${a.status}`);
    return a.json();
  }).catch(fehler => { speicher.delete(datei); throw fehler; }));
  return speicher.get(datei);
};

let orgs, themen, index, zahlen;

// Kürzt eine Liste und zeigt auf Knopfdruck den Rest. Der Fokus springt zum ersten neuen Eintrag.
function kurzeListe(name, eintraege, zeile, anzahl, attribute) {
  const liste = h(name, attribute), knopf = h("button", { type: "button", class: "mehr-knopf", onclick: () => zeige(true) });
  let da = 0;
  function zeige(fokus) {
    const neu = eintraege.slice(da, da + (da ? 25 : anzahl)).map((x, i) => h("li", null, zeile(x, da + i)));
    da += neu.length;
    liste.append(...neu);
    const rest = eintraege.length - da;
    knopf.hidden = rest <= 0;
    knopf.textContent = `Mehr zeigen (noch ${ganz(rest)})`;
    if (fokus) (neu[0]?.querySelector("a") ?? liste).focus();
  }
  zeige(false);
  return [liste, knopf];
}

function balken(anteil, art) {
  const innen = h("span", { class: `fuellung ${art}` });
  innen.style.width = `${Math.max(1, anteil * 100)}%`;
  return h("span", { class: "balken", "aria-hidden": "true" }, innen);
}
const zeile = (name, wert, hinweis) => h("div", { class: "zeile" }, h("dt", null, name, hinweis && h("small", null, hinweis)), h("dd", null, wert));

// ---------- Start: Ranglisten ----------
const LISTEN = {
  berlin: { text: "Ausgaben für Lobbyarbeit bei Bundestag und Bundesregierung, letztes gemeldetes Geschäftsjahr.", wert: x => euro(x.wert), farbe: "berlin", hinweis: "Angaben der Organisationen. Auffällige Beträge fehlen hier, siehe Methodik." },
  bruessel: { text: "Ausgaben für Lobbyarbeit bei der EU, Organisationen mit Sitz in Deutschland, letztes gemeldetes Geschäftsjahr.", wert: x => spanne(x.o.eu[0].von, x.o.eu[0].bis), farbe: "bruessel", hinweis: "Angaben der Organisationen. Gemeinnützige und Beratungen nennen in Brüssel keine Lobbyausgaben." },
  treffen: { text: "Treffen mit Mitgliedern der EU-Kommission und ihren Kabinetten seit Dezember 2024, Organisationen mit Sitz in Deutschland.", wert: x => ganz(x.wert), farbe: "bruessel", hinweis: "Für Bundesregierung und Bundestag gibt es keine solche Liste." },
  gesetze: { text: "Bei diesen Gesetzen wollen die meisten Organisationen mitreden.", farbe: "berlin", hinweis: "Zahl der Organisationen, die im Lobbyregister ein Vorhaben zu diesem Gesetz nennen." },
};
const kurz = k => k?.replace(/ (19|20)\d\d$/, "");
// Bekannter Alltagsname, sonst das Kürzel
const rufname = t => { const wort = Object.entries(STICHWORTE).find(([w, k]) => k === t.k && /gesetz$/.test(w))?.[0]; return wort ? `${wort} (${kurz(t.k)})` : kurz(t.k); };
const gesetzName = t => t.art === "g" && t.k ? `${t.n} (${kurz(t.k)})` : t.n;

let gezeigt = 10;
function zeigeListe() {
  const name = document.querySelector("input[name=liste]:checked").value, l = LISTEN[name], gesetze = name === "gesetze";
  const art = $("filter").value === "" ? null : Number($("filter").value);
  $("filter-feld").hidden = gesetze;
  $("liste-text").textContent = l.text;
  $("liste-hinweis").textContent = l.hinweis;
  const alle = gesetze
    ? themen.filter(t => t.art === "g").map(t => ({ n: t.k ? `${rufname(t)}: ${t.n}` : t.n, ziel: `#t=${t.id}`, wert: t.z, text: ganz(t.z) }))
    : rangliste(orgs.values(), name, art).map(x => ({ n: x.o.n, ziel: `#o=${x.o.id}`, wert: x.wert, text: l.wert(x) }));
  $("liste").replaceChildren(...alle.slice(0, gezeigt).map(x => h("li", null, h("a", { href: x.ziel },
    h("span", { class: "name" }, x.n), h("span", { class: "wert" }, x.text), balken(x.wert / alle[0].wert, l.farbe)))));
  if (!alle.length) $("liste").replaceChildren(h("li", { class: "leer" }, "Dazu gibt es keine Angaben."));
  $("liste-mehr").hidden = alle.length <= gezeigt;
}

// ---------- Ergebnis: Organisation ----------
function karteBerlin(o) {
  const b = o.b, titel = h("h3", { class: "ort berlin" }, "Berlin", h("small", null, "Bundestag und Bundesregierung"));
  if (!b) return h("div", { class: "karte" }, titel, h("p", { class: "ohne" }, "Kein Eintrag gefunden"),
    h("p", { class: "hinweis" }, "Im Lobbyregister des Bundestags steht unter diesem Namen niemand. Gewerkschaften, Arbeitgeberverbände, Kirchen und öffentliche Stellen sind von der Pflicht dazu weitgehend befreit."));
  const plusminus = aenderung(b), p = platz(orgs.values(), b);
  return h("div", { class: "karte" }, titel,
    h("p", { class: b.b == null ? "ohne" : "gross" }, euro(b.b)),
    h("p", { class: "unter" }, b.b == null ? "zu den Ausgaben" : `Ausgaben ${jahrText(b.j)}`),
    b.x ? h("p", { class: "achtung" }, h("strong", null, "Auffällige Angabe. "), b.vb ? `Für das Jahr davor waren es ${euro(b.vb)}. ` : "Der Betrag ist sehr hoch für so wenige Stellen. ", "Möglich ist ein Eingabefehler im Register.") : null,
    plusminus !== null ? h("p", { class: "unter" }, plusminus === 0 ? "etwa so viel wie im Jahr davor" : `${plusminus > 0 ? "+" : "−"}${ganz(Math.abs(plusminus))} % gegenüber ${euro(b.vb)} (${jahrText(b.vj)})`) : null,
    p ? h("p", { class: "unter" }, `Platz ${ganz(p.platz)} von ${ganz(p.von)} mit Ausgaben`) : null,
    h("dl", null,
      zeile("Vollzeitstellen", b.f == null ? "keine Angabe" : ganz(b.f)),
      zeile("Lobbyisten mit Namen", ganz(b.p)),
      b.d ? zeile("davon mit früherem oder heutigem Amt", ganz(b.d), "in Parlament, Regierung oder Verwaltung, höchstens fünf Jahre her") : null,
      zeile("Stellungnahmen", ganz(b.s), b.l && `zuletzt verschickt am ${datum(b.l)}`)),
    b.u ? h("p", { class: "hinweis" }, "Laut Register ist die jährliche Aktualisierung überfällig.") : null,
    h("p", { class: "quelle" }, aussen(REGISTER + b.nr, "Eintrag im Lobbyregister")));
}

const LAENDER = new Intl.DisplayNames("de", { type: "region" });
const LAND = { "UNITED STATES": "US", IRELAND: "IE", NETHERLANDS: "NL", LUXEMBOURG: "LU", BELGIUM: "BE", "UNITED KINGDOM": "GB", SWITZERLAND: "CH", FRANCE: "FR", AUSTRIA: "AT", SWEDEN: "SE", DENMARK: "DK", ITALY: "IT", SPAIN: "ES", JAPAN: "JP" };
function karteBruessel(o) {
  const e = o.eu[0], titel = h("h3", { class: "ort bruessel" }, "Brüssel", h("small", null, "Einrichtungen der EU"));
  if (!e) return h("div", { class: "karte" }, titel, h("p", { class: "ohne" }, "Kein Eintrag gefunden"),
    h("p", { class: "hinweis" }, "Im Transparenzregister der EU haben wir keinen zugehörigen Eintrag gefunden. Möglich ist, dass ein Dachverband oder ein Mutterkonzern unter anderem Namen auftritt."));
  const andere = o.b && norm(e.n) !== norm(o.n);
  return h("div", { class: "karte" }, titel,
    e.von == null ? h("p", { class: "ohne" }, "Keine Lobbyausgaben genannt") : h("p", { class: "gross" }, spanne(e.von, e.bis)),
    h("p", { class: "unter" }, e.von != null ? `Ausgaben${e.j ? ` ${jahrText(e.j)}` : ""}` : e.w === "g" ? "Gemeinnützige melden dort nur ihren Gesamtetat." : e.w === "k" ? "Beratungen melden dort nur Einnahmen von Kunden." : "Der Eintrag enthält keinen Betrag."),
    andere ? h("p", { class: "unter" }, `Eingetragen als „${e.n}“${e.land && LAND[e.land] ? `, ${LAENDER.of(LAND[e.land])}` : ""}`) : null,
    e.r?.length > 1 ? h("p", { class: "unter" }, "Der Eintrag gilt für den ganzen Konzern.") : null,
    h("dl", null,
      zeile("Vollzeitstellen", ganz(e.f)),
      zeile("Zugangspässe zum EU-Parlament", ganz(e.ep)),
      zeile("Treffen mit Kommissaren und Kabinetten", ganz(e.tk), "seit Dezember 2024"),
      zeile("Treffen mit Fachabteilungen", ganz(e.tg), "der EU-Kommission, seit Dezember 2024")),
    h("p", { class: "quelle" }, aussen(EU_REGISTER + e.id, "Eintrag im EU-Register")));
}

// Mehrere Treffen am selben Tag mit derselben Stelle zum selben Thema in einer Zeile zeigen.
const gebuendelt = alle => [...alle.reduce((m, t) => {
  const s = [t.t, t.a, t.w, t.s].join("|");
  return m.set(s, { ...t, mal: (m.get(s)?.mal ?? 0) + 1 });
}, new Map()).values()];
const treffenZeile = t => h("div", { class: "eintrag" }, h("span", { class: "neben" }, `${datum(t.t)}, ${gespraech(t)}${t.mal > 1 ? `, ${t.mal} Treffen` : ""}`), h("span", { lang: "en" }, t.s ?? "ohne Angabe des Themas"));

async function zeigeOrg(o) {
  const teile = [
    kopf(o.n, [ARTEN[o.a], o.b?.o ?? o.eu[0]?.o].filter(Boolean).join(" · ")),
    h("div", { class: "spalten" }, karteBerlin(o), karteBruessel(o)),
  ];
  const [akte, treffen] = await Promise.all([
    o.b && (o.b.v || o.b.s) ? lade(`vorhaben/${fach(o.id)}.json`).then(f => f[o.id]) : null,
    o.eu.some(e => e.tk + e.tg) ? lade("treffen.json").then(alle => alle.filter(t => t.ids.some(id => o.eu.some(e => e.id === id)))) : [],
  ]);
  if (akte?.v.length) teile.push(h("h2", null, "Was gefordert wird"), h("div", { class: "karte" },
    h("p", { class: "einleitung" }, `${ganz(akte.v.length)} Vorhaben im Lobbyregister${akte.v.length > 1 ? ", die neuesten zuerst" : ""}. Die Titel stammen von der Organisation.`),
    kurzeListe("ul", akte.v, ([rv, titel, gesetze]) => h("div", { class: "eintrag" }, h("a", { href: VORHABEN + rv, rel: "noopener", target: "_blank" }, titel),
      gesetze.length ? h("span", { class: "neben" }, gesetze.slice(0, 3).map(kurz).join(", ") + (gesetze.length > 3 ? ` und ${gesetze.length - 3} weitere` : "")) : null), 5, { class: "liste" })));
  if (akte?.e.length) teile.push(h("h2", null, "Wer die Stellungnahmen bekam"), h("div", { class: "karte" }, h("ul", { class: "rangliste" },
    akte.e.map(([wer, n]) => h("li", null, h("div", null, h("span", { class: "name" }, wer), h("span", { class: "wert" }, ganz(n)), balken(n / akte.e[0][1], "berlin")))))));
  if (treffen.length) teile.push(h("h2", null, "Treffen mit der EU-Kommission"), h("div", { class: "karte" },
    h("p", { class: "einleitung" }, "Die neuesten zuerst, Themen im Wortlaut der Kommission."), kurzeListe("ul", gebuendelt(treffen), treffenZeile, 5, { class: "liste" })));
  return teile;
}

// ---------- Ergebnis: Gesetz, Thema oder freie Suche ----------
function zeigeBeteiligte(titel, unter, eintraege, mehr) {
  const alle = beteiligte(orgs, eintraege), jeArt = ARTEN.map((_, i) => alle.filter(x => x.o.a === i));
  const vorhaben = alle.reduce((s, x) => s + x.anzahl, 0), liste = h("div");
  if (!alle.length) return [kopf(titel, unter), h("p", { class: "karte" }, "Dazu steht im Lobbyregister kein Vorhaben. Versuchen Sie ein anderes Wort oder einen kürzeren Begriff.")];
  let gewaehlt = null;
  const knoepfe = jeArt.map((x, i) => x.length ? h("button", { type: "button", "aria-pressed": "false", onclick: () => { gewaehlt = gewaehlt === i ? null : i; fuelle(); } },
    h("span", { class: "name" }, ARTEN_MEHRZAHL[i]), h("span", { class: "wert" }, ganz(x.length)), balken(x.length / Math.max(...jeArt.map(a => a.length)), "berlin")) : null);
  function fuelle() {
    knoepfe.forEach((k, i) => k?.setAttribute("aria-pressed", String(gewaehlt === i)));
    liste.replaceChildren(...kurzeListe("ul", gewaehlt === null ? alle : jeArt[gewaehlt], ({ o, anzahl, titel }) => h("div", { class: "eintrag" },
      h("span", { class: "oben" }, h("a", { href: `#o=${o.id}` }, o.n), h("span", { class: "wert" }, o.b.x ? "auffällig" : euro(o.b.b))),
      titel.map(t => h("span", { class: "forderung" }, t)),
      anzahl > titel.length ? h("span", { class: "neben" }, `und ${ganz(anzahl - titel.length)} weitere`) : null), 8, { class: "liste" }));
  }
  fuelle();
  return [
    kopf(titel, unter),
    h("div", { class: "karte haupt" }, h("p", { class: "gross" }, ganz(alle.length)), h("p", { class: "unter" }, `${alle.length === 1 ? "Organisation will" : "Organisationen wollen"} in Berlin mitreden, mit ${ganz(vorhaben)} Vorhaben.`), mehr),
    ...(knoepfe.filter(Boolean).length < 2 ? [] : [h("h2", null, "Wer mitredet"), h("div", { class: "karte" }, h("p", { class: "einleitung" }, "Tippen Sie auf eine Gruppe, um nur sie zu sehen."), h("div", { class: "rangliste gruppen", role: "group", "aria-label": "Nach Gruppe filtern" }, knoepfe))]),
    h("h2", null, "Was gefordert wird"), h("div", { class: "karte" }, h("p", { class: "einleitung" }, "Die Finanzstärksten zuerst. Der Betrag gilt für die gesamte Lobbyarbeit in Berlin, nicht nur für dieses Thema."), liste),
  ];
}
async function zeigeThema(t) {
  const link = t.url?.startsWith("https://") ? h("p", { class: "quelle" }, aussen(t.url, "Gesetz im Wortlaut")) : null;
  return zeigeBeteiligte(t.art === "g" && t.k ? rufname(t) : t.n, t.art === "g" ? t.n : "Themenbereich im Lobbyregister", await lade(`thema/${t.id}.json`), link);
}
async function zeigeSuche(wort) {
  const faecher = await Promise.all(Array.from({ length: FAECHER }, (_, i) => lade(`vorhaben/${String(i).padStart(2, "0")}.json`)));
  return zeigeBeteiligte(`„${wort}“`, `Suche in den Titeln aller ${ganz(zahlen.vorhaben)} Vorhaben in Berlin`, sucheVorhaben(faecher, wort));
}
const kopf = (titel, unter) => h("div", { class: "kopf" }, h("a", { href: "#", class: "zurueck" }, "Zur Übersicht"), h("h2", { class: "titel", tabindex: "-1" }, titel), unter ? h("p", null, unter) : null);

// ---------- Adresse der Seite bestimmt die Ansicht, damit Zurück und Teilen funktionieren ----------
let lauf = 0;
async function zeigeAnsicht(fokus) {
  const [, art, roh] = /^#([ots])=(.+)$/.exec(location.hash) ?? [], meiner = ++lauf;
  let wert = null;
  try { wert = roh && decodeURIComponent(roh); } catch { /* verstümmelte Adresse: Startseite zeigen */ }
  const ziel = art === "o" ? orgs.get(wert) : art === "t" ? themen.find(t => t.id === wert) : art === "s" ? wert : null;
  $("start").hidden = !!ziel;
  $("ergebnis").hidden = !ziel;
  $("umfang").hidden = $("beispiele").hidden = !!ziel;
  if (!ziel) {
    document.title = "Wer lobbyiert?";
    $("ergebnis").replaceChildren();
    if (wert) $("meldung").textContent = "Diesen Eintrag gibt es nicht mehr.";
    if (fokus) $("eingabe").value = "", $("leeren").hidden = true;
    return;
  }
  $("ergebnis").setAttribute("aria-busy", "true");
  let teile;
  try {
    teile = await (art === "o" ? zeigeOrg(ziel) : art === "t" ? zeigeThema(ziel) : zeigeSuche(ziel));
  } catch (fehler) {
    console.error(fehler);
    teile = [kopf("Das hat nicht geklappt", ""), h("p", { class: "karte" }, "Die Daten konnten nicht geladen werden. Bitte laden Sie die Seite neu.")];
  }
  if (meiner !== lauf) return;
  $("ergebnis").replaceChildren(...teile);
  $("ergebnis").removeAttribute("aria-busy");
  const titel = $("ergebnis").querySelector(".titel");
  document.title = `${titel.textContent}: Wer lobbyiert?`;
  if (fokus) { titel.focus({ preventScroll: true }); $("ergebnis").scrollIntoView({ block: "start" }); }
}

// ---------- Suchfeld mit Vorschlägen ----------
const TYP = { o: "Organisation", g: "Gesetz", b: "Thema" };
let treffer = [], aktiv = -1;
const zielVon = x => x.typ === "o" ? `#o=${x.id}` : x.typ === "s" ? `#s=${encodeURIComponent(x.n)}` : `#t=${x.id}`;
function schliesse() {
  $("vorschlaege").hidden = true;
  $("eingabe").setAttribute("aria-expanded", "false");
  $("eingabe").removeAttribute("aria-activedescendant");
  aktiv = -1;
}
function waehle(x) {
  $("eingabe").value = x.typ === "o" || x.typ === "s" ? x.n : gesetzName(x.t);
  $("leeren").hidden = false;
  schliesse();
  const ziel = zielVon(x);
  if (location.hash === ziel) zeigeAnsicht(true); else location.hash = ziel;
}
function markiere(neu) {
  aktiv = neu;
  [...$("vorschlaege").children].forEach((li, i) => li.setAttribute("aria-selected", String(i === aktiv)));
  const li = $("vorschlaege").children[aktiv];
  if (li) { $("eingabe").setAttribute("aria-activedescendant", li.id); li.scrollIntoView({ block: "nearest" }); }
}
function schlageVor() {
  const wort = $("eingabe").value.trim();
  $("leeren").hidden = !$("eingabe").value;
  if (norm(wort).length < 2) { treffer = []; schliesse(); return; }
  treffer = suche(index, wort, 7);
  if (norm(wort).length >= 3) treffer.push({ typ: "s", n: wort });
  aktiv = -1;
  $("eingabe").removeAttribute("aria-activedescendant");
  $("vorschlaege").replaceChildren(...treffer.map((x, i) => h("li", { id: `v${i}`, role: "option", "aria-selected": "false", onpointerdown: e => e.preventDefault(), onclick: () => waehle(x) },
    x.typ === "s" ? h("span", null, `Alle Forderungen nach „${x.n}“ durchsuchen`) : [h("span", null, x.typ === "o" ? x.n : gesetzName(x.t)), h("small", null, TYP[x.typ])])));
  $("vorschlaege").hidden = !treffer.length;
  $("eingabe").setAttribute("aria-expanded", String(!!treffer.length));
  $("meldung").textContent = treffer.length ? mehrzahl(treffer.length, "Vorschlag", "Vorschläge") : "Keine Vorschläge";
}
$("eingabe").addEventListener("input", schlageVor);
$("eingabe").addEventListener("focus", () => $("eingabe").select());
$("eingabe").addEventListener("blur", schliesse);
$("eingabe").addEventListener("keydown", e => {
  const offen = !$("vorschlaege").hidden;
  if (e.key === "Escape") schliesse();
  if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
  e.preventDefault();
  if (!offen) schlageVor();
  if (treffer.length) markiere(e.key === "ArrowDown" ? (aktiv + 1) % treffer.length : (aktiv <= 0 ? treffer.length : aktiv) - 1);
});
$("form").addEventListener("submit", e => {
  e.preventDefault();
  if (!index) return;
  if ($("vorschlaege").hidden) schlageVor();
  const x = treffer[Math.max(0, aktiv)];
  if (x) { waehle(x); $("eingabe").blur(); }
});
$("leeren").addEventListener("click", () => { $("eingabe").value = ""; schlageVor(); $("eingabe").focus(); });

// ---------- Methodik ----------
function zeigeQuellen(quellen) {
  $("quellen").replaceChildren(...quellen.map(q => h("li", null, aussen(q.url, q.name), ` Stand ${standText(q.stand)}. Lizenz: ${q.lizenz.name}.`)));
  $("warnung").hidden = !quellen.some(q => q.rolle === "Hauptdaten" && zuAlt(q));
  $("umfang").textContent = `${ganz(zahlen.organisationen)} Organisationen in Berlin mit ${ganz(zahlen.vorhaben)} Vorhaben. Stand ${standText(quellen.map(q => q.stand).sort()[0])}.`;
  $("personen-text").textContent = `Im Lobbyregister stehen ${ganz(zahlen.aktive)} aktive Einträge. ${ganz(zahlen.einzelpersonen)} davon sind Einzelpersonen. Sie zeigen wir aus Datenschutzgründen nicht. Aus dem EU-Register sind Organisationen mit Sitz in Deutschland enthalten, dazu ausgewählte ausländische Konzerne mit Eintrag in Berlin.`;
  $("verbindung-text").textContent = `Eine gemeinsame Kennung gibt es nicht. ${ganz(zahlen.verbunden)} Einträge haben wir verbunden: ${ganz(zahlen.wege.name)} über denselben Namen, ${ganz(zahlen.wege.netz)} über dieselbe Internetadresse und ${ganz(zahlen.wege.hand)} von Hand. Eine Verbindung kann im Einzelfall fehlen.`;
}

try {
  const [berlin, bruessel, liste, quellen, z] = await Promise.all(["berlin.json", "bruessel.json", "themen.json", "quellen.json", "zahlen.json"].map(lade));
  themen = liste; zahlen = z;
  orgs = verknuepfe(berlin, bruessel);
  index = baueIndex(orgs.values(), themen);
  zeigeQuellen(quellen);
  $("beispiele").append("Beispiele: ", ...BEISPIELE.map(b => h("button", { type: "button", onclick: () => waehle(suche(index, b, 1)[0]) }, b)));
  $("filter").append(h("option", { value: "" }, "alle"), ...ARTEN_MEHRZAHL.map((a, i) => h("option", { value: i }, a)));
  $("listen").addEventListener("change", () => { gezeigt = 10; $("filter").value = ""; zeigeListe(); });
  $("filter").addEventListener("change", () => { gezeigt = 10; zeigeListe(); });
  $("liste-mehr").addEventListener("click", () => { const ab = gezeigt; gezeigt += 25; zeigeListe(); $("liste").children[ab]?.querySelector("a").focus(); });
  zeigeListe();
  addEventListener("hashchange", () => zeigeAnsicht(true));
  await zeigeAnsicht(false);
  document.body.dataset.bereit = "";
} catch (fehler) {
  console.error(fehler);
  $("liste-text").textContent = "Die Daten konnten nicht geladen werden. Bitte laden Sie die Seite neu.";
}

// In einem iframe meldet die Seite nur ihre Höhe.
if (parent !== window) {
  new ResizeObserver(() => parent.postMessage({ typ: "wer-lobbyiert:hoehe", hoehe: document.body.scrollHeight }, "*")).observe(document.body);
}
