import { standText, zuAlt } from "./aktuell.js";
import { ansichtAbgeordnet, ansichtOrt, ansichtWahlkreis, karteAbgeordneteHier } from "./abgeordnete.js";
import { aussen, balken, datum, h, kopf, kurzeListe, lade, mehrzahl, zeile } from "./bausteine.js";
import { ansichtSpenden, karteAuftraege, karteSpenden } from "./geld.js";
import { ARTEN, ARTEN_MEHRZAHL, FAECHER, aenderung, baueIndex, baueOrte, beteiligte, euro, fach, ganz, gespraech, jahrText, norm, platz, postenRang, rangliste, spanne, suche, sucheAlles, sucheVorhaben, verknuepfe } from "./rechnen.js";
import { STICHWORTE } from "./stichworte.js";

const $ = id => document.getElementById(id);
const REGISTER = "https://www.lobbyregister.bundestag.de/suche/";
const EU_REGISTER = "https://transparency-register.europa.eu/apply-or-update/organisation-detail_de?id=";
const VORHABEN = "https://www.lobbyregister.bundestag.de/inhalte-der-interessenvertretung/regelungsvorhabensuche/";
const MEDIEN = "https://www.lobbyregister.bundestag.de/media/";
const BEISPIELE = ["Köln", "Volkswagen", "ADAC", "Heizungsgesetz", "Rente"];

const HEUTE = new Date().toISOString().slice(0, 10);
let orgs, themen, index, zahlen, leute, kreise, verbindungen, spenden, standSpenden;
// Die Liste aller Gemeinden ist groß und wird erst nach dem Start geladen.
let orte = [];
const ladeOrte = async () => orte.length ? orte : orte = baueOrte(await lade("orte.json"));
const daten = () => ({ orgs, leute, kreise, verbindungen, orte, spenden, standSpenden, heute: HEUTE });

// ---------- Start: Ranglisten ----------
const LISTEN = {
  berlin: { text: "Ausgaben für Lobbyarbeit bei Bundestag und Bundesregierung, letztes gemeldetes Geschäftsjahr.", wert: x => euro(x.wert), farbe: "berlin", hinweis: "Angaben der Organisationen. Auffällige Beträge fehlen hier, siehe Methodik." },
  bruessel: { text: "Ausgaben für Lobbyarbeit bei der EU, Organisationen mit Sitz in Deutschland, letztes gemeldetes Geschäftsjahr.", wert: x => spanne(x.o.eu[0].von, x.o.eu[0].bis), farbe: "bruessel", hinweis: "Angaben der Organisationen. Gemeinnützige und Beratungen nennen in Brüssel keine Lobbyausgaben." },
  treffen: { text: "Treffen mit Mitgliedern der EU-Kommission und ihren Kabinetten seit Dezember 2024, Organisationen mit Sitz in Deutschland.", wert: x => ganz(x.wert), farbe: "bruessel", hinweis: "Für Bundesregierung und Bundestag gibt es keine solche Liste." },
  gesetze: { text: "Bei diesen Gesetzen wollen die meisten Organisationen mitreden.", farbe: "berlin", hinweis: "Zahl der Organisationen, die im Lobbyregister ein Vorhaben zu diesem Gesetz nennen." },
  posten: { text: "So viele Bundestagsabgeordnete haben bei diesen Organisationen einen Posten, etwa im Vorstand oder Beirat.", wert: x => ganz(x.wert), farbe: "berlin", hinweis: "Ein Posten ist erlaubt und beweist keinen Einfluss. Was der Bund trägt oder gegründet hat, fehlt hier: Dort sitzen Abgeordnete meist im Auftrag des Parlaments." },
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
    : (name === "posten" ? postenRang(verbindungen, orgs, HEUTE, art) : rangliste(orgs.values(), name, art)).map(x => ({ n: x.o.n, ziel: `#o=${x.o.id}`, wert: x.wert, text: l.wert(x) }));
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
      zeile("Stellungnahmen", ganz(b.s), b.l && `zuletzt verschickt am ${datum(b.l)}`),
      b.z ? zeile("Geld vom Staat", b.zx ? "auffällig" : euro(b.z), b.zx ? `gemeldet sind ${euro(b.z)}, möglich ist ein Eingabefehler` : `Zuschüsse ${jahrText(b.zj)}, nicht für die Lobbyarbeit`) : null),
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
  const [akte, worte, auftraege, treffen] = await Promise.all([
    o.b && (o.b.v || o.b.s || o.b.z) ? lade(`vorhaben/${fach(o.id)}.json`).then(f => f[o.id]) : null,
    // Beschreibungen und Aufträge sind Zugaben: Fehlen sie, bleibt der Rest lesbar.
    o.b?.v ? lade(`worte/${fach(o.id)}.json`).then(f => f[o.id] ?? {}).catch(() => ({})) : {},
    o.b?.k || o.b?.ag ? lade("auftraege.json").catch(() => []) : [],
    o.eu.some(e => e.tk + e.tg) ? lade("treffen.json").then(alle => alle.filter(t => t.ids.some(id => o.eu.some(e => e.id === id)))) : [],
  ]);
  teile.push(...karteAbgeordneteHier(o, daten()));
  teile.push(...karteAuftraege(o, auftraege, orgs));
  if (akte?.v.length) teile.push(h("h2", null, "Was gefordert wird"), h("div", { class: "karte" },
    h("p", { class: "einleitung" }, `${ganz(akte.v.length)} Vorhaben im Lobbyregister${akte.v.length > 1 ? ", die neuesten zuerst" : ""}. Titel und Beschreibungen stammen von der Organisation.`),
    kurzeListe("ul", akte.v, ([rv, titel, gesetze]) => h("div", { class: "eintrag" }, h("a", { href: VORHABEN + rv, rel: "noopener", target: "_blank" }, titel),
      worte[rv]?.[0] ? h("span", { class: "worte" }, worte[rv][0]) : null,
      gesetze.length ? h("span", { class: "neben" }, gesetze.slice(0, 3).map(kurz).join(", ") + (gesetze.length > 3 ? ` und ${gesetze.length - 3} weitere` : "")) : null,
      worte[rv]?.[1] ? h("span", { class: "datei" }, aussen(MEDIEN + worte[rv][1], "Stellungnahme (PDF)")) : null), 3, { class: "liste" })));
  if (akte?.e.length) teile.push(h("h2", null, "Wer die Stellungnahmen bekam"), h("div", { class: "karte" }, h("ul", { class: "rangliste" },
    akte.e.map(([wer, n]) => h("li", null, h("div", null, h("span", { class: "name" }, wer), h("span", { class: "wert" }, ganz(n)), balken(n / akte.e[0][1], "berlin")))))));
  teile.push(...karteSpenden(o, spenden));
  if (akte?.g && !o.b.zx) teile.push(h("h2", null, "Woher das Geld vom Staat kommt"), h("div", { class: "karte" },
    h("p", { class: "einleitung" }, akte.gn > akte.g.length ? `Die ${akte.g.length} größten von ${ganz(akte.gn)} Zuschüssen von Bund, Ländern, Gemeinden und EU.` : "Zuschüsse von Bund, Ländern, Gemeinden und EU, wie im Lobbyregister angegeben."),
    kurzeListe("ul", akte.g, ([wer, betrag, zweck]) => h("div", { class: "eintrag" }, h("span", { class: "oben" }, h("span", null, wer), h("span", { class: "wert" }, euro(betrag))), zweck ? h("span", { class: "neben" }, zweck.length >= 160 ? `${zweck} …` : zweck) : null), 3, { class: "liste" })));
  if (treffen.length) teile.push(h("h2", null, "Treffen mit der EU-Kommission"), h("div", { class: "karte" },
    h("p", { class: "einleitung" }, "Die neuesten zuerst, Themen im Wortlaut der Kommission."), kurzeListe("ul", gebuendelt(treffen), treffenZeile, 3, { class: "liste" })));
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

// ---------- Adresse der Seite bestimmt die Ansicht, damit Zurück und Teilen funktionieren ----------
let lauf = 0;
async function zeigeAnsicht(fokus) {
  const [, art, roh] = /^#([otsalwp])=(.+)$/.exec(location.hash) ?? [], meiner = ++lauf;
  let wert = null;
  try { wert = roh && decodeURIComponent(roh); } catch { /* verstümmelte Adresse: Startseite zeigen */ }
  if (art === "l") await ladeOrte().catch(console.error);
  if (meiner !== lauf) return;
  const ziel = art === "a" ? leute.get(Number(wert)) : art === "w" ? kreise.get(Number(wert)) : art === "l" ? orte.find(o => o.id === wert) : art === "o" ? orgs.get(wert) : art === "t" ? themen.find(t => t.id === wert) : art === "s" ? wert : art === "p" && (wert === "alle" || spenden.some(s => s.p === wert)) ? { id: wert } : null;
  $("start").hidden = !!ziel;
  $("ergebnis").hidden = !ziel;
  $("vorspann").hidden = $("umfang").hidden = $("beispiele").hidden = !!ziel;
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
    teile = await ({ a: ansichtAbgeordnet, w: ansichtWahlkreis, l: ansichtOrt, p: ansichtSpenden }[art]?.(ziel, daten()) ?? (art === "o" ? zeigeOrg(ziel) : art === "t" ? zeigeThema(ziel) : zeigeSuche(ziel)));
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
const TYP = { o: "Organisation", g: "Gesetz", b: "Thema", a: "im Bundestag", w: "Wahlkreis", l: "Wohnort", p: "Parteispenden" };
const beschriftung = x => x.t ? gesetzName(x.t) : x.n;
const zusatz = x => x.typ === "l" ? x.lage : x.typ === "a" ? `${x.a.f}, ${TYP.a}` : x.typ === "w" ? `Wahlkreis ${x.id}` : TYP[x.typ];
let treffer = [], aktiv = -1;
const zielVon = x => x.typ === "s" ? `#s=${encodeURIComponent(x.n)}` : `#${x.t ? "t" : x.typ}=${encodeURIComponent(x.id)}`;
function schliesse() {
  $("vorschlaege").hidden = true;
  $("eingabe").setAttribute("aria-expanded", "false");
  $("eingabe").removeAttribute("aria-activedescendant");
  aktiv = -1;
}
function waehle(x) {
  $("eingabe").value = beschriftung(x);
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
  $("suchhinweis").textContent = "";
  if (norm(wort).length < 2) { treffer = []; schliesse(); return; }
  treffer = sucheAlles(index, orte, wort);
  const ziffern = /^\d+$/.test(wort);
  if (ziffern && orte.length && !treffer.length) $("suchhinweis").textContent = wort.length < 5 ? "Bitte alle fünf Ziffern der Postleitzahl eingeben." : "Zu dieser Postleitzahl fehlt uns der Ort. Bitte geben Sie den Ortsnamen ein.";
  if (!ziffern && norm(wort).length >= 3) treffer.push({ typ: "s", n: wort });
  aktiv = -1;
  $("eingabe").removeAttribute("aria-activedescendant");
  $("vorschlaege").replaceChildren(...treffer.map((x, i) => h("li", { id: `v${i}`, role: "option", "aria-selected": "false", onpointerdown: e => e.preventDefault(), onclick: () => waehle(x) },
    x.typ === "s" ? h("span", null, `Alle Forderungen nach „${x.n}“ durchsuchen`) : [h("span", null, beschriftung(x)), h("small", null, zusatz(x))])));
  $("vorschlaege").hidden = !treffer.length;
  $("eingabe").setAttribute("aria-expanded", String(!!treffer.length));
  $("meldung").textContent = treffer.length ? mehrzahl(treffer.length, "Vorschlag", "Vorschläge") : $("suchhinweis").textContent ? "" : "Keine Vorschläge";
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
  $("umfang").textContent = `${ganz(zahlen.organisationen)} Organisationen, ${ganz(zahlen.vorhaben)} Vorhaben, ${ganz(zahlen.abgeordnete)} Abgeordnete. Stand ${standText(quellen.filter(q => q.rolle === "Hauptdaten").map(q => q.stand).sort()[0])}.`;
  $("personen-text").textContent = `Im Lobbyregister stehen ${ganz(zahlen.aktive)} aktive Einträge. ${ganz(zahlen.einzelpersonen)} davon sind Einzelpersonen. Sie zeigen wir aus Datenschutzgründen nicht. Aus dem EU-Register sind Organisationen mit Sitz in Deutschland enthalten, dazu ausgewählte ausländische Konzerne mit Eintrag in Berlin.`;
  $("posten-text").textContent = `Von ${ganz(zahlen.abgeordnete)} Abgeordneten haben ${ganz(zahlen.mitPosten)} zurzeit mindestens einen Posten bei einer Organisation aus dem Lobbyregister. Zugeordnet wird über den Namen, in Einzelfällen von Hand. Ein Posten kann deshalb fehlen.`;
  $("auftrag-text").textContent = `${ganz(zahlen.agenturen)} Organisationen, darunter viele Agenturen, nennen im Lobbyregister ${ganz(zahlen.auftraege)} Aufträge anderer. Der Zweck ist gekürzt. Nennt ein Auftrag mehrere Auftraggeber mit demselben Betrag, zeigen wir ihn nicht, weil er für alle zusammen gelten kann. Privatpersonen als Auftraggeber fehlen.`;
  $("verbindung-text").textContent = `Eine gemeinsame Kennung gibt es nicht. ${ganz(zahlen.verbunden)} Einträge haben wir verbunden: ${ganz(zahlen.wege.name)} über denselben Namen, ${ganz(zahlen.wege.netz)} über dieselbe Internetadresse und ${ganz(zahlen.wege.hand)} von Hand. Eine Verbindung kann im Einzelfall fehlen.`;
}

try {
  const [berlin, bruessel, liste, quellen, z, mdb, wk, v, sp] = await Promise.all(["berlin", "bruessel", "themen", "quellen", "zahlen", "abgeordnete", "wahlkreise", "verbindungen", "spenden"].map(d => lade(`${d}.json`)));
  themen = liste; zahlen = z; verbindungen = v; spenden = sp; standSpenden = quellen.find(q => q.id === "parteispenden").stand;
  leute = new Map(mdb.map(a => [a.id, a])); kreise = new Map(wk.map(k => [k.nr, k]));
  orgs = verknuepfe(berlin, bruessel);
  index = baueIndex(orgs.values(), themen, mdb, wk, spenden);
  zeigeQuellen(quellen);
  $("beispiele").append("Beispiele: ", ...BEISPIELE.map(b => h("button", { type: "button", onclick: async () => { await ladeOrte().catch(console.error); const x = sucheAlles(index, orte, b, 1)[0]; if (x) waehle(x); } }, b)));
  $("filter").append(h("option", { value: "" }, "alle"), ...ARTEN_MEHRZAHL.map((a, i) => h("option", { value: i }, a)));
  $("listen").addEventListener("change", () => { gezeigt = 10; $("filter").value = ""; zeigeListe(); });
  $("filter").addEventListener("change", () => { gezeigt = 10; zeigeListe(); });
  $("liste-mehr").addEventListener("click", () => { const ab = gezeigt; gezeigt += 25; zeigeListe(); $("liste").children[ab]?.querySelector("a").focus(); });
  zeigeListe();
  addEventListener("hashchange", () => zeigeAnsicht(true));
  await zeigeAnsicht(false);
  document.body.dataset.bereit = "";
  await ladeOrte().catch(console.error);
  document.body.dataset.orte = "";
  if (document.activeElement === $("eingabe") && $("eingabe").value && !$("eingabe").disabled && aktiv < 0) schlageVor();
} catch (fehler) {
  console.error(fehler);
  $("liste-text").textContent = "Die Daten konnten nicht geladen werden. Bitte laden Sie die Seite neu.";
}

// In einem iframe meldet die Seite nur ihre Höhe.
if (parent !== window) {
  new ResizeObserver(() => parent.postMessage({ typ: "wer-lobbyiert:hoehe", hoehe: document.body.scrollHeight }, "*")).observe(document.body);
}
