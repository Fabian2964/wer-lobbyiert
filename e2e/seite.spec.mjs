import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

// Allgemeine Prüfungen, gelten für jede Themenseite.
for (const farbe of ["light", "dark"]) {
  test(`ist barrierefrei und zeigt keine Fehler (${farbe})`, async ({ page }) => {
    const fehler = [];
    page.on("console", m => m.type() === "error" && fehler.push(m.text()));
    page.on("pageerror", e => fehler.push(e.message));
    await page.emulateMedia({ colorScheme: farbe, reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.locator("body[data-bereit]")).toBeAttached();
    for (const auf of await page.locator("details > summary").all()) await auf.click();
    // Vor axe prüfen: Testwerkzeuge fügen eigene Stile ein, die die Inhaltsrichtlinie in WebKit meldet.
    expect(fehler).toEqual([]);
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(violations.map(v => `${v.id}: ${v.nodes.map(n => n.target).join(" | ")}`)).toEqual([]);
  });

  test(`legt ein Bild ab (${farbe})`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme: farbe, reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.locator("body[data-bereit]")).toBeAttached();
    await page.screenshot({ path: `bilder/${info.project.name}-${farbe}.png`, fullPage: true });
  });
}

test("passt auf 320 Pixel Breite", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 });
  await page.goto("/");
  await expect(page.locator("body[data-bereit]")).toBeAttached();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
});

test("sendet nichts nach außen", async ({ page }) => {
  const fremd = [];
  page.on("request", r => new URL(r.url()).origin !== "http://localhost:8123" && fremd.push(r.url()));
  await page.goto("/");
  await expect(page.locator("body[data-bereit]")).toBeAttached();
  expect(fremd).toEqual([]);
});

const ergebnis = page => page.locator("#ergebnis");
async function sucht(page, wort) {
  await page.goto("/");
  await expect(page.locator("body[data-bereit]")).toBeAttached();
  await page.getByRole("combobox", { name: "Wohnort, Abgeordnete, Firma oder Gesetz" }).fill(wort);
}

test("Firma eingeben, Berlin und Brüssel nebeneinander sehen", async ({ page }) => {
  await sucht(page, "vw");
  await page.getByRole("option", { name: /^Volkswagen AG/ }).click();
  await expect(ergebnis(page).getByRole("heading", { name: "Volkswagen AG" })).toBeFocused();
  await expect(ergebnis(page).getByRole("heading", { name: /^Berlin/ })).toBeVisible();
  await expect(ergebnis(page).getByRole("heading", { name: /^Brüssel/ })).toBeVisible();
  await expect(ergebnis(page).locator(".gross").first()).toHaveText(/€$/);
  await expect(ergebnis(page).getByRole("link", { name: /Eintrag im Lobbyregister/ })).toHaveAttribute("href", /R001681$/);
  await page.goBack();
  await expect(page.locator("#start")).toBeVisible();
  await expect(ergebnis(page)).toBeHidden();
});

test("Gesetz nur mit der Tastatur finden und nach Gruppe filtern", async ({ page }) => {
  await sucht(page, "Heizungsgesetz");
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("option").first()).toHaveAttribute("aria-selected", "true");
  await page.keyboard.press("Enter");
  await expect(ergebnis(page).getByRole("heading", { name: "Heizungsgesetz (GEG)" })).toBeFocused();
  const gruppe = ergebnis(page).getByRole("button", { name: /^Gemeinnützige/ });
  await gruppe.focus();
  await page.keyboard.press("Space");
  await expect(gruppe).toHaveAttribute("aria-pressed", "true");
  await ergebnis(page).locator(".eintrag a").first().click();
  await expect(ergebnis(page)).toContainText("Gemeinnützige oder Initiative");
});

test("freie Suche in allen Forderungen, auch ohne Treffer", async ({ page }) => {
  await sucht(page, "Tempolimit");
  await page.getByRole("option", { name: /Alle Forderungen/ }).click();
  await expect(ergebnis(page).locator(".forderung").first()).toContainText(/tempolimit/i);
  await sucht(page, "qqqxyz");
  await page.keyboard.press("Enter");
  await expect(ergebnis(page)).toContainText("kein Vorhaben");
});

test("auffällige Angabe ist gekennzeichnet und fehlt in der Rangliste", async ({ page, request }) => {
  const auffaellig = (await (await request.get("/daten/berlin.json")).json()).filter(b => b.x);
  test.skip(!auffaellig.length, "zurzeit keine auffällige Angabe");
  await page.goto(`/#o=${auffaellig[0].nr}`);
  await expect(ergebnis(page)).toContainText("Auffällige Angabe.");
  await page.goto("/#");
  await expect(page.locator("#liste li")).toHaveCount(10);
  await expect(page.locator(`#liste a[href$="${auffaellig[0].nr}"]`)).toHaveCount(0);
});

test("Ranglisten wechseln, filtern und verlängern", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#liste li")).toHaveCount(10);
  for (const name of ["Brüssel", "Treffen", "Gesetze", "Posten", "Berlin"]) {
    await page.getByRole("radio", { name }).check();
    await expect(page.locator("#liste li")).toHaveCount(10);
  }
  await page.getByRole("button", { name: "Mehr zeigen" }).click();
  await expect(page.locator("#liste li")).toHaveCount(35);
  await page.getByLabel("Zeigen").selectOption("Unternehmen");
  await expect(page.locator("#liste li")).toHaveCount(10);
});

test("unbekannte oder verstümmelte Adresse führt zur Übersicht", async ({ page }) => {
  for (const adresse of ["/#o=R999999", "/#s=%E0%A4%A", "/#a=1", "/#w=999", "/#l=xyz", "/#p=xyz"]) {
    await page.goto(adresse);
    await expect(page.locator("#liste li")).toHaveCount(10);
    await page.goto("about:blank");
  }
});

test("Wohnort eingeben, Wahlkreis wählen, eigene Abgeordnete und deren Posten sehen", async ({ page }) => {
  await sucht(page, "Köln");
  await expect(page.locator("body[data-orte]")).toBeAttached();
  await page.getByRole("option", { name: /^Köln\s*Nordrhein-Westfalen/ }).click();
  await expect(ergebnis(page).getByRole("heading", { name: "Köln", exact: true })).toBeFocused();
  await expect(ergebnis(page).getByRole("heading", { name: "Wer aus Köln lobbyiert" })).toBeVisible();
  await ergebnis(page).getByRole("link", { name: /^Köln II / }).click();
  await expect(ergebnis(page)).toContainText("Wahlkreis 93");
  await ergebnis(page).locator(".person a").first().click();
  await expect(ergebnis(page).getByRole("heading", { name: "Einkünfte neben dem Mandat" })).toBeVisible();
  await expect(ergebnis(page).getByRole("link", { name: /abgeordnetenwatch/ })).toHaveAttribute("href", /^https:\/\/www\.abgeordnetenwatch\.de\/profile\//);
});

test("Postleitzahl führt zum Ort, unbekannte zu einem Hinweis", async ({ page }) => {
  await sucht(page, "67227");
  await page.getByRole("option", { name: /^Frankenthal/ }).click();
  await expect(ergebnis(page).getByRole("heading", { name: "Ihre Abgeordneten" })).toBeVisible();
  await sucht(page, "00000");
  await expect(page.getByText("Bitte geben Sie den Ortsnamen ein.")).toBeVisible();
});

test("Organisation zeigt Abgeordnete, von dort geht es zur Person und zurück", async ({ page }) => {
  await page.goto("/#o=R000328");
  const karte = ergebnis(page).locator("h2:text('Abgeordnete mit Verbindung hierher') + .karte");
  const name = await karte.locator("a").first().textContent();
  await karte.locator("a").first().click();
  await expect(ergebnis(page).locator(".titel")).toHaveText(name);
  await expect(ergebnis(page).locator('a[href="#o=R000328"]').first()).toBeVisible();
});

test("Großspenden: von der Startseite zur Partei und zum Spender", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: /^Großspenden an Parteien/ }).click();
  await expect(ergebnis(page).getByRole("heading", { name: "Großspenden an Parteien" })).toBeFocused();
  await ergebnis(page).getByRole("button", { name: /^CDU/ }).click();
  await expect(ergebnis(page).getByRole("heading", { name: "Großspenden: CDU" })).toBeVisible();
  await expect(ergebnis(page).getByRole("link", { name: /^Drucksache/ }).first()).toHaveAttribute("href", /^https:\/\/dserver\.bundestag\.de\/btd\/2[01]\/\d{3}\/\d{7}\.pdf$/);
  await sucht(page, "Parteispenden");
  await page.keyboard.press("Enter");
  await expect(ergebnis(page)).toContainText("beweisen keinen Einfluss");
  await page.goto("/#o=R005553");
  await ergebnis(page).locator('a[href^="#p="]').first().click();
  await expect(ergebnis(page).getByRole("button", { pressed: true })).toHaveCount(1);
});

test("Agentur führt zum Auftraggeber und zurück, Forderung mit Beschreibung und Stellungnahme", async ({ page }) => {
  await page.goto("/#o=R002027");
  const kunden = ergebnis(page).locator("h2:text('Für wen gearbeitet wird') + .karte");
  await expect(kunden.locator("li")).toHaveCount(5);
  await kunden.locator("a").first().click();
  await expect(ergebnis(page).locator("h2:text('Wer im Auftrag lobbyiert') + .karte")).toContainText("von Beust");
  await page.goto("/#o=R000888");
  await expect(ergebnis(page).locator(".worte").first()).not.toBeEmpty();
  await expect(ergebnis(page).getByRole("link", { name: /^Stellungnahme/ }).first()).toHaveAttribute("href", /^https:\/\/www\.lobbyregister\.bundestag\.de\/media\/.+\.pdf$/);
});

test("Wahlkreis ohne Abgeordnete sagt das", async ({ page, request }) => {
  const [leute, kreise] = await Promise.all(["abgeordnete", "wahlkreise"].map(async d => (await request.get(`/daten/${d}.json`)).json()));
  const leer = kreise.find(k => !leute.some(a => a.wk === k.nr));
  test.skip(!leer, "jeder Wahlkreis ist vertreten");
  await page.goto(`/#w=${leer.nr}`);
  await expect(ergebnis(page)).toContainText("zurzeit niemand im Bundestag");
});

// Ergebnisansichten durchlaufen dieselben Prüfungen wie die Startseite.
for (const [name, adresse] of [["firma", "/#o=R001681"], ["gesetz", "/#t=g3ae653bc8c"], ["ort", "/#l=05315000"], ["wahlkreis", "/#w=107"], ["person", "/#a=79103"], ["posten", "/#o=R000328"], ["spenden", "/#p=alle"], ["agentur", "/#o=R002027"], ["auftraggeber", "/#o=R000994"], ["spender", "/#o=R005553"]]) for (const farbe of ["light", "dark"])
  test(`Ansicht ${name} ist barrierefrei, passt auf 320 Pixel und liegt als Bild vor (${farbe})`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme: farbe, reducedMotion: "reduce" });
    await page.goto(adresse);
    await expect(page.locator("body[data-bereit]")).toBeAttached();
    await expect(ergebnis(page).locator(".titel")).toBeVisible();
    await page.screenshot({ path: `bilder/${info.project.name}-${name}-${farbe}.png`, fullPage: true });
    await page.setViewportSize({ width: 320, height: 640 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(violations.map(v => `${v.id}: ${v.nodes.map(n => n.target).join(" | ")}`)).toEqual([]);
  });

test("Vorschlagsliste ist barrierefrei", async ({ page }) => {
  await sucht(page, "Pflege");
  await expect(page.getByRole("option").first()).toBeVisible();
  const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.map(v => v.id)).toEqual([]);
});
