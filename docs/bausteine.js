// Bausteine der Oberfläche, von allen Ansichten genutzt.
import { standText } from "./aktuell.js";
import { ganz } from "./rechnen.js";

// Baut ein Element. Attribute mit Wert null, false oder undefined entfallen.
export function h(name, attribute, ...kinder) {
  const el = document.createElement(name);
  for (const [k, w] of Object.entries(attribute ?? {})) {
    if (w == null || w === false) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), w); else el.setAttribute(k, w === true ? "" : w);
  }
  el.append(...kinder.flat(2).filter(k => k != null && k !== false));
  return el;
}
export const aussen = (url, text) => h("a", { href: url, rel: "noopener", target: "_blank" }, text, h("span", { class: "nur-vorlesen" }, " (öffnet neues Fenster)"));
export const mehrzahl = (n, eins, viele) => `${ganz(n)} ${n === 1 ? eins : viele}`;
export const datum = t => standText(t);

const speicher = new Map();
export const lade = datei => {
  if (!speicher.has(datei)) speicher.set(datei, fetch(`daten/${datei}`).then(a => {
    if (!a.ok) throw new Error(`${datei}: HTTP ${a.status}`);
    return a.json();
  }).catch(fehler => { speicher.delete(datei); throw fehler; }));
  return speicher.get(datei);
};

// Kürzt eine Liste und zeigt auf Knopfdruck den Rest. Der Fokus springt zum ersten neuen Eintrag.
export function kurzeListe(name, eintraege, zeile, anzahl, attribute) {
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

export function balken(anteil, art) {
  const innen = h("span", { class: `fuellung ${art}` });
  innen.style.width = `${Math.max(1, anteil * 100)}%`;
  return h("span", { class: "balken", "aria-hidden": "true" }, innen);
}
export const zeile = (name, wert, hinweis) => h("div", { class: "zeile" }, h("dt", null, name, hinweis && h("small", null, hinweis)), h("dd", null, wert));

export const kopf = (titel, unter) => h("div", { class: "kopf" }, h("a", { href: "#", class: "zurueck" }, "Zur Übersicht"), h("h2", { class: "titel", tabindex: "-1" }, titel), unter ? h("p", null, unter) : null);
