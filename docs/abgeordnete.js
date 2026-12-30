// Ansichten zu Abgeordneten, Wahlkreisen und Orten.
import { aussen, h, kopf, kurzeListe, lade, mehrzahl } from "./bausteine.js";
import { amOrt, euro, ganz, laeuft, mandatFach, zahlungen } from "./rechnen.js";

const PROFIL = "https://www.abgeordnetenwatch.de/profile/";
const KEIN_BEWEIS = "Ein Posten ist erlaubt und beweist keinen Einfluss.";
const ART = { e: "Bezahlte Tätigkeit", b: "Beteiligung", z: "Spende oder bezahlte Reise", k: "Vorteil", v: "Beruf vor dem Mandat" };
const tag = d => d.split("-").reverse().map(Number).join(".");
const mandat = a => !a.wk ? "über die Landesliste gewählt" : a.d ? "direkt gewählt" : "über die Landesliste gewählt";
const rund = n => ganz(Math.round(n));
const nachPosten = (a, b) => b.l - a.l || a.n.localeCompare(b.n, "de");

function einkuenfte(a) {
  const jahre = Object.entries(a.e ?? {}).sort((x, y) => y[0] - x[0]).map(([jahr, n]) => `${jahr}: ${rund(n)} €`);
  if (!jahre.length) return a.r ? "regelmäßige Zahlungen" : null;
  return jahre.join(", ") + (a.r ? ", dazu regelmäßige Zahlungen" : "");
}
// Laufende Posten einer Person, jede Organisation einmal
const postenVon = (a, { verbindungen, orgs, heute }) => [...new Set(verbindungen.filter(v => v.m === a.id && v.a === "f" && laeuft(v, heute)).map(v => v.nr))].filter(nr => orgs.has(nr)).map(nr => orgs.get(nr));

function karte(a, daten) {
  const posten = postenVon(a, daten), geld = einkuenfte(a);
  return h("li", { class: "karte person" },
    h("h3", null, h("a", { href: `#a=${a.id}` }, a.n)),
    h("p", { class: "unter" }, `${a.f}, ${mandat(a)}`),
    h("p", { class: "fakt" }, posten.length ? [h("strong", null, `${mehrzahl(posten.length, "Posten", "Posten")} bei Lobbyorganisationen: `), posten.slice(0, 3).map(o => o.n).join(", ") + (posten.length > 3 ? ` und ${posten.length - 3} weitere` : "")] : "Kein Posten bei einer Lobbyorganisation gefunden"),
    h("p", { class: "fakt" }, geld ? [h("strong", null, "Einkünfte neben dem Mandat: "), geld] : "Keine meldepflichtigen Einkünfte neben dem Mandat"));
}
const ihreAbgeordneten = (nr, daten) => {
  const wer = [...daten.leute.values()].filter(a => a.wk === nr).sort((a, b) => b.d - a.d || nachPosten(a, b));
  return wer.length ? h("ul", { class: "personen" }, wer.map(a => karte(a, daten)))
    : h("p", { class: "karte" }, "Aus diesem Wahlkreis sitzt zurzeit niemand im Bundestag. Seit der Wahlrechtsreform zieht nicht mehr jeder Wahlkreissieger ein.");
};
const lage = k => `Wahlkreis ${k.nr}, ${k.l}`;
const erklaerung = () => h("p", { class: "hinweis" }, `${KEIN_BEWEIS} Als Einkünfte zählen Bruttobeträge, bei Selbständigen der Umsatz und nicht der Gewinn.`);

export function ansichtWahlkreis(k, daten) {
  return [kopf(k.n, lage(k)), h("h2", null, "Ihre Abgeordneten"), ihreAbgeordneten(k.nr, daten), erklaerung()];
}

export function ansichtOrt(ort, daten) {
  const teile = [kopf(ort.n, ort.lage)], namen = nr => [...daten.leute.values()].filter(a => a.wk === nr).sort((a, b) => b.d - a.d).map(a => a.n);
  if (ort.w.length === 1) teile.push(h("h2", null, "Ihre Abgeordneten"), h("p", { class: "einleitung" }, `${daten.kreise.get(ort.w[0]).n}, Wahlkreis ${ort.w[0]}`), ihreAbgeordneten(ort.w[0], daten), erklaerung());
  else teile.push(h("h2", null, "Welcher Wahlkreis ist Ihrer?"), h("div", { class: "karte" }, h("p", { class: "einleitung" }, `${ort.n} verteilt sich auf ${ganz(ort.w.length)} Wahlkreise. Ihrer steht auf der Wahlbenachrichtigung.`),
    h("ul", { class: "liste" }, ort.w.map(nr => h("li", null, h("a", { href: `#w=${nr}`, class: "eintrag ganz" }, h("strong", null, daten.kreise.get(nr).n), h("span", { class: "neben" }, namen(nr).join(", ") || "zurzeit niemand im Bundestag")))))));
  const hier = amOrt(daten.orgs.values(), ort, daten.orte);
  if (hier?.length) teile.push(h("h2", null, `Wer aus ${ort.n} lobbyiert`), h("div", { class: "karte" },
    h("p", { class: "einleitung" }, `${mehrzahl(hier.length, "Organisation", "Organisationen")} mit Sitz hier im Lobbyregister${hier.length > 1 ? ", die höchsten Ausgaben zuerst" : ""}.`),
    kurzeListe("ul", hier, o => h("div", { class: "eintrag" }, h("span", { class: "oben" }, h("a", { href: `#o=${o.id}` }, o.n), h("span", { class: "wert" }, o.b.x ? "auffällig" : euro(o.b.b)))), 5, { class: "liste" })));
  return teile;
}

export async function ansichtAbgeordnet(a, daten) {
  const { orgs, kreise, heute } = daten, posten = (await lade(`mandat/${mandatFach(a.id)}.json`))[a.id] ?? [];
  const jetzt = posten.filter(p => laeuft(p, heute) && p.a !== "v"), lobby = jetzt.filter(p => p.nr && orgs.has(p.nr) && p.a === "f");
  const bezahlt = posten.filter(p => p.g && "feb".includes(p.a)), k = kreise.get(a.wk), geld = einkuenfte(a);
  const wo = p => p.nr && orgs.has(p.nr) ? h("a", { href: `#o=${p.nr}` }, p.o ?? orgs.get(p.nr).n) : h("strong", null, p.o ?? "ohne Angabe");
  const was = p => [p.a === "b" || p.a === "f" || p.a === "v" ? null : ART[p.a], p.r, p.bis && p.bis < heute && `bis ${tag(p.bis)}`].filter(Boolean).join(", ");
  const zeile = p => h("div", { class: "eintrag" }, wo(p), h("span", { class: "neben" }, was(p)), p.g ? h("span", null, zahlungen(p.g).join(", ")) : null);
  const block = (titel, liste, anzahl, text) => liste.length ? [h("h2", null, titel), h("div", { class: "karte" }, text ? h("p", { class: "einleitung" }, text) : null, kurzeListe("ul", liste, zeile, anzahl, { class: "liste" }))] : [];
  const da = new Set([...lobby, ...bezahlt]), extra = jetzt.filter(p => "zk".includes(p.a)), weitere = jetzt.filter(p => !da.has(p) && !extra.includes(p));
  const summe = p => p.g.reduce((s, [n, r]) => s + n * (r === "m" ? 12 : 1), 0);
  return [
    kopf(a.n, [a.f, mandat(a)].join(", ")),
    k ? h("p", { class: "quelle" }, h("a", { href: `#w=${k.nr}` }, `Wahlkreis ${k.n}`)) : null,
    ...(lobby.length ? block("Posten bei Lobbyorganisationen", lobby, 8, `${KEIN_BEWEIS} Tippen Sie auf eine Organisation, um ihre Forderungen zu sehen.`)
      : [h("h2", null, "Posten bei Lobbyorganisationen"), h("p", { class: "karte" }, "Wir haben keinen laufenden Posten bei einer Organisation aus dem Lobbyregister gefunden.")]),
    h("h2", null, "Einkünfte neben dem Mandat"),
    h("div", { class: "karte" }, h("p", { class: "ohne" }, geld ?? "Keine gemeldet"),
      h("p", { class: "unter" }, geld ? "Bruttobeträge seit der Wahl 2025, bei Selbständigen der Umsatz und nicht der Gewinn, bei Beteiligungen die Ausschüttung." : "Meldepflichtig sind Einkünfte über 1.000 € im Monat oder 3.000 € im Jahr."),
      bezahlt.length ? kurzeListe("ul", bezahlt.sort((x, y) => summe(y) - summe(x)), zeile, 5, { class: "liste" }) : null),
    ...block("Weitere Posten und Tätigkeiten", weitere, 5),
    ...block("Spenden, Reisen und Vorteile", [...extra, ...posten.filter(p => "zk".includes(p.a) && !extra.includes(p))], 5),
    ...block("Früher", posten.filter(p => p.a === "v" || !(laeuft(p, heute) || da.has(p) || "zk".includes(p.a))), 3, "Berufe vor dem Mandat und beendete Posten."),
    h("p", { class: "quelle" }, aussen(PROFIL + a.u, "Profil bei abgeordnetenwatch.de")),
  ].filter(Boolean);
}

// Gegenrichtung: Abgeordnete in der Ansicht einer Organisation
export function karteAbgeordneteHier(o, { verbindungen, leute, heute }) {
  const alle = verbindungen.filter(v => v.nr === o.id && leute.has(v.m)).map(v => ({ ...v, wer: leute.get(v.m) }))
    .sort((x, y) => !laeuft(x, heute) - !laeuft(y, heute) || "febzv".indexOf(x.a) - "febzv".indexOf(y.a) || x.wer.n.localeCompare(y.wer.n, "de"));
  if (!alle.length) return [];
  const mit = new Set(alle.filter(v => v.a === "f" && laeuft(v, heute)).map(v => v.m)).size;
  return [h("h2", null, "Abgeordnete mit Verbindung hierher"), h("div", { class: "karte" },
    h("p", { class: "einleitung" }, `${mit ? `${mehrzahl(mit, "Abgeordnete oder Abgeordneter hat", "Abgeordnete haben")} hier einen Posten. ` : ""}${o.b.bund ? "Der Bund trägt oder gründete diese Organisation, Abgeordnete sitzen hier meist im Auftrag des Parlaments." : KEIN_BEWEIS}`),
    kurzeListe("ul", alle, v => h("div", { class: "eintrag" }, h("span", null, h("a", { href: `#a=${v.m}` }, v.wer.n), ` (${v.wer.f})`),
      h("span", { class: "neben" }, [v.a === "f" ? null : ART[v.a], v.r === "Beteiligung" ? null : v.r, v.bis && v.bis < heute && `bis ${tag(v.bis)}`].filter(Boolean).join(", ")),
      v.g ? h("span", null, zahlungen(v.g).join(", ")) : null), 5, { class: "liste" }))];
}
