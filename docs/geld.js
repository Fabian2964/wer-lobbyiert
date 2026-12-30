// Aufträge an Agenturen und Großspenden an Parteien
import { aussen, balken, datum, h, kopf, kurzeListe, mehrzahl } from "./bausteine.js";
import { euro, ganz, spendenJePartei } from "./rechnen.js";

const drucksache = d => { const [periode, nr] = d.split("/"), voll = periode + nr.padStart(5, "0"); return `https://dserver.bundestag.de/btd/${periode}/${voll.slice(2, 5)}/${voll}.pdf`; };
const cent = n => `${n.toLocaleString("de-DE", { maximumFractionDigits: 2, minimumFractionDigits: n % 1 ? 2 : 0 })} €`;
const betrag = s => `${s.ca ? "rund " : ""}${cent(s.b)}`;
const beleg = s => aussen(drucksache(s.d), `Drucksache ${s.d}`);

// ---------- Aufträge ----------
export function karteAuftraege(o, auftraege, orgs) {
  const auftrag = seite => ([wer, nr, name, bis, , zweck]) => {
    const andere = seite === "kunde" ? orgs.get(wer) : orgs.get(nr);
    return h("div", { class: "eintrag" }, h("span", { class: "oben" }, andere ? h("a", { href: `#o=${andere.id}` }, andere.n) : h("span", null, name), bis ? h("span", { class: "wert" }, `bis ${euro(bis)}`) : null),
      zweck ? h("span", { class: "neben" }, zweck) : null);
  };
  const name = a => orgs.get(a[1])?.n ?? a[2], sortiert = (liste, n) => liste.sort((x, y) => (y[3] ?? 0) - (x[3] ?? 0) || n(x).localeCompare(n(y), "de"));
  const fuer = sortiert(auftraege.filter(a => a[0] === o.id), name), von = sortiert(auftraege.filter(a => a[1] === o.id), a => orgs.get(a[0]).n);
  const stufe = "Der Betrag ist die obere Grenze der gemeldeten Stufe für das letzte Geschäftsjahr. Fehlt er, ist keine eindeutige Zahlung angegeben.";
  return [
    ...(fuer.length ? [h("h2", null, "Für wen gearbeitet wird"), h("div", { class: "karte" }, h("p", { class: "einleitung" }, `${mehrzahl(o.b.k, "Auftraggeber", "Auftraggeber")} laut Lobbyregister. ${stufe}`), kurzeListe("ul", fuer, auftrag("agentur"), 5, { class: "liste" }))] : []),
    ...(von.length ? [h("h2", null, "Wer im Auftrag lobbyiert"), h("div", { class: "karte" }, h("p", { class: "einleitung" }, `${mehrzahl(o.b.ag, "Organisation nennt", "Organisationen nennen")} Aufträge von hier. ${stufe}`), kurzeListe("ul", von, auftrag("kunde"), 3, { class: "liste" }))] : []),
  ];
}

// ---------- Großspenden ----------
const KEIN_BEWEIS = "Spenden sind erlaubt und beweisen keinen Einfluss.";
export function karteSpenden(o, spenden) {
  const alle = spenden.filter(s => s.nr === o.id);
  if (!alle.length) return [];
  return [h("h2", null, "Großspenden an Parteien"), h("div", { class: "karte" },
    h("p", { class: "einleitung" }, `${mehrzahl(alle.length, "Einzelspende", "Einzelspenden")} über 35.000 € seit Januar 2025. ${KEIN_BEWEIS}`),
    kurzeListe("ul", alle, s => h("div", { class: "eintrag" }, h("span", { class: "oben" }, h("a", { href: `#p=${encodeURIComponent(s.p)}` }, s.p), h("span", { class: "wert" }, betrag(s))), h("span", { class: "neben" }, `${datum(s.t)}, `, beleg(s))), 5, { class: "liste" }))];
}

export function ansichtSpenden({ id }, { spenden, standSpenden }) {
  const parteien = spendenJePartei(spenden), liste = h("div"), summe = l => l.reduce((s, x) => s + x.b, 0);
  let gewaehlt = id === "alle" ? null : id;
  const knoepfe = parteien.map(p => h("button", { type: "button", onclick: () => { gewaehlt = gewaehlt === p.p ? null : p.p; fuelle(); } },
    h("span", { class: "name" }, p.p, h("small", { class: "darunter" }, `${mehrzahl(p.n, "Spende", "Spenden")}, ${p.jahre.map(([jahr, b]) => `${jahr}: ${euro(Math.round(b))}`.replaceAll(" ", "\u00a0")).join(", ")}`)),
    h("span", { class: "wert" }, euro(Math.round(p.b))), balken(p.b / parteien[0].b, "berlin")));
  const titel = h("h2", null);
  function fuelle() {
    const passend = spenden.filter(s => gewaehlt === null || s.p === gewaehlt).sort((x, y) => y.b - x.b || y.t.localeCompare(x.t));
    knoepfe.forEach((k, i) => k.setAttribute("aria-pressed", String(parteien[i].p === gewaehlt)));
    titel.textContent = gewaehlt === null ? "Alle Großspenden" : `Großspenden: ${gewaehlt}`;
    liste.replaceChildren(...kurzeListe("ul", passend, s => h("div", { class: "eintrag" },
      h("span", { class: "oben" }, s.nr ? h("a", { href: `#o=${s.nr}` }, s.v) : h("span", null, s.v ?? "Privatperson"), h("span", { class: "wert" }, betrag(s))),
      h("span", { class: "neben" }, `${gewaehlt === null ? `${s.p}, ` : ""}${datum(s.t)}, `, beleg(s))), 10, { class: "liste" }));
  }
  fuelle();
  const privat = spenden.filter(s => !s.v).length;
  return [
    kopf("Großspenden an Parteien", `Einzelspenden über 35.000 €, eingegangen seit Januar 2025 und vom Bundestag veröffentlicht bis ${datum(standSpenden)}`),
    h("div", { class: "karte haupt" }, h("p", { class: "gross mittel" }, euro(Math.round(summe(spenden)))), h("p", { class: "unter" }, `in ${ganz(spenden.length)} Spenden, ${ganz(privat)} davon von Privatpersonen. ${KEIN_BEWEIS}`)),
    h("h2", null, "Wer sie bekam"), h("div", { class: "karte" }, h("p", { class: "einleitung" }, "Tippen Sie auf eine Partei, um nur ihre Spenden zu sehen."), h("div", { class: "rangliste gruppen", role: "group", "aria-label": "Nach Partei filtern" }, knoepfe),
      h("p", { class: "hinweis" }, "Kleinere Spenden stehen erst später in den Rechenschaftsberichten der Parteien. Der SSW vertritt die dänische Minderheit und bekommt Zuschüsse aus Dänemark.")),
    titel, h("div", { class: "karte" }, h("p", { class: "einleitung" }, "Die größten zuerst. Privatpersonen nennen wir nicht mit Namen."), liste),
  ];
}
