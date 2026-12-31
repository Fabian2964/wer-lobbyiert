import assert from "node:assert/strict";
import test from "node:test";
import { artBerlin, artEu, auffaellig, auftraege, berlin, bloecke, entziffere, eu, kuerze, MEDIEN, ministerium, nameNorm, spende, titelRein, treffen, verbinde, worte } from "../werkzeug/umwandeln.mjs";

const eintrag = mehr => ({
  registerNumber: "R000001", accountDetails: { activeLobbyist: true },
  lobbyistIdentity: {
    identity: "ORGANIZATION", name: " Beispiel\nAG ", address: { city: "Bonn" }, contactDetails: { websites: [{ website: "https://www.beispiel.de/x" }] },
    legalRepresentatives: [{ firstName: "A", lastName: "B", entrustedPerson: true, recentGovernmentFunctionPresent: true }, { firstName: "C", lastName: "D", entrustedPerson: false }],
    entrustedPersons: [{ firstName: "A", lastName: "B" }, { firstName: "E", lastName: "F" }],
  },
  activitiesAndInterests: { activity: { de: "Sonstiges Unternehmen" } },
  financialExpenses: { financialExpensesEuro: { from: 90_001, to: 100_000 }, relatedFiscalYearEnd: "2025-12-01" },
  employeesInvolvedInLobbying: { employeeFTE: 1.5 },
  regulatoryProjects: { regulatoryProjects: [{ regulatoryProjectNumber: "RV1", title: "Titel", affectedLaws: [{ shortTitle: "GEG", title: "Gesetz", url: "https://x" }], fieldsOfInterest: [{ code: "FOI_X", de: "X" }] }] },
  statements: { statements: [{ recipientGroups: [
    { sendingDate: "2026-01-02", recipients: { parliament: [{}, {}], federalGovernment: [{ department: { title: "Bundesministerium für Wirtschaft und Energie (BMWE)" } }] } },
    { sendingDate: "2026-02-03", recipients: { federalGovernment: [{ department: { title: "Bundesministerium für Wirtschaft und Klimaschutz (20. WP)" } }] } }] }] },
  ...mehr,
});

test("Lobbyregister: eine Zeile je aktiver Organisation", () => {
  const { zeile, vorhaben, empfaenger } = berlin(eintrag(), [50_000, "2024-12"]);
  assert.deepEqual(zeile, { nr: "R000001", n: "Beispiel AG", o: "Bonn", a: 0, b: 100_000, j: "2025-12", f: 1.5, p: 2, d: 1, v: 1, s: 1, l: "2026-02-03", vb: 50_000, vj: "2024-12" });
  assert.equal(vorhaben[0].gesetze[0].kurz, "GEG");
  assert.deepEqual(empfaenger, [["Wirtschaftsministerium", 2], ["Bundestag", 1]]);
  assert.equal(berlin(eintrag({ accountDetails: { activeLobbyist: false } })), null);
  assert.equal(berlin(eintrag({ lobbyistIdentity: { identity: "NATURAL" } })), null);
  assert.throws(() => berlin({ registerNumber: "R1" }), /Aufbau geändert/);
});

test("fehlende Beträge bleiben fehlend", () => {
  assert.equal(berlin(eintrag({ financialExpenses: null })).zeile.b, null);
});

test("Eingabefehler fallen auf", () => {
  assert.equal(auffaellig(32_620_000, 2, 390_000), true);
  assert.equal(auffaellig(3_750_000, 0.8, undefined), true);
  assert.equal(auffaellig(2_530_000, 0.03, 770_000), false);
  assert.equal(auffaellig(400_000, 1, 10_000), false);
  assert.equal(auffaellig(null, 1, 10_000), false);
});

const xml = `<x><interestRepresentative><identificationCode>1-2</identificationCode><name><originalName>M&amp;S&#x1F; GmbH</originalName></name><acronym>MS</acronym>
<registrationCategory>Companies &amp; groups</registrationCategory><headOffice><city>Ulm</city><country>GERMANY</country></headOffice><webSiteURL>https://ms.de</webSiteURL>
<interestRepresented>Promotes their own interests or the collective interests of their members</interestRepresented><membersFTE>2.5</membersFTE><EPAccreditedNumber>3</EPAccreditedNumber>
<financialData><closedYear><startDate>2025-01-01</startDate><endDate>2025-12-31</endDate><costs><range><min>100000</min><max>199999</max></range></costs></closedYear></financialData></interestRepresentative></x>`;
test("EU-Register: Spanne, Jahr und ungültige Zeichen", () => {
  const [block] = [...bloecke(xml, "interestRepresentative")], e = eu(block);
  assert.deepEqual([e.id, e.n, e.von, e.bis, e.j, e.f, e.ep, e.land, e.a], ["1-2", "M&S GmbH", 100_000, 199_999, "2025-12", 2.5, 3, "GERMANY", 0]);
  assert.equal(eu(block.replace(/<costs>.*<\/costs>/, "")).von, null);
  assert.equal(eu(block.replace("<min>100000</min>", "")).von, 0);
  assert.throws(() => [...bloecke("<a>offen", "a")], /unvollständig/);
  assert.equal(entziffere("a&#0;b &lt;c&gt;"), "a b <c>");
});

test("Treffen: Kommissar, Kabinett, Fachabteilung", () => {
  const roh = titel => `<date>2026-01-02</date><cabinet>Cabinet of Commissioner Dan Jørgensen</cabinet><title>${titel}</title><subject>Energy</subject><id>1-2</id><id>1-2</id>`;
  assert.deepEqual(treffen(roh("Commissioner"), "politik"), { t: "2026-01-02", a: "c", w: "Dan Jørgensen", s: "Energy", ids: ["1-2"] });
  assert.equal(treffen(roh("Cabinet member"), "politik").a, "k");
  assert.equal(treffen("<date>2026-01-02</date><dgname>Energy</dgname><dgacronym>ENER</dgacronym>", "verwaltung").w, "ENER");
});

test("verbindet Namen und eindeutige Adressen, von Hand getrennte nicht", () => {
  const b = (nr, n, web) => ({ zeile: { nr, n }, web: [web] }), e = (id, n, web) => ({ id, n, web });
  const paare = verbinde([b("R1", "Muster Aktiengesellschaft", "a.de"), b("R2", "Zwei GmbH", "https://www.zwei.de/start"), b("R3", "Drei", "d.de"), b("R4", "Hand", "h.de")],
    [e("1", "Muster AG", "x.eu"), e("2", "Second Ltd", "http://zwei.de"), e("3", "Drei", "d.de"), e("4", "Fremder Name", "f.de")], { verbinden: { 4: ["R4"] }, trennen: { Drei: "andere" } });
  assert.deepEqual([...paare].map(([id, p]) => [id, p.nr[0], p.weg]).sort(), [["1", "R1", "name"], ["2", "R2", "netz"], ["4", "R4", "hand"]]);
  assert.equal(nameNorm("Bundesverband Öl e. V. (BÖ)"), "bundesverband ol");
});

test("Arten und Ministerien", () => {
  assert.equal(artBerlin("Etwas Neues"), 5);
  assert.equal(artEu("Trade unions and professional associations"), 2);
  assert.equal(ministerium("Bundesministerium für Umwelt, Klimaschutz, Naturschutz und nukleare Sicherheit"), "Umweltministerium");
  assert.equal(ministerium("Bundesministerium für wirtschaftliche Zusammenarbeit und Entwicklung"), "Entwicklungsministerium");
  assert.equal(ministerium("Bundeskanzleramt (BKAmt)"), "Bundeskanzleramt");
});

test("Forderungen: gekürzte Beschreibung und neueste Stellungnahme", () => {
  assert.equal(kuerze("Ein kurzer Satz, der weitergeht", 18), "Ein kurzer Satz …");
  assert.equal(kuerze("Kurz\nund knapp", 50), "Kurz und knapp");
  assert.equal(titelRein("24.002_Beispielgesetz"), "Beispielgesetz");
  assert.equal(titelRein("1. Änderung des Beispielgesetzes"), "1. Änderung des Beispielgesetzes");
  const p = (nr, title, description) => ({ regulatoryProjectNumber: nr, title, description }), s = (nr, pdfUrl) => ({ regulatoryProjectNumber: nr, pdfUrl });
  assert.deepEqual(worte({
    regulatoryProjects: { regulatoryProjects: [p("RV1", "A", "Mehr Geld"), p("RV2", "B", "B."), p("RV3", "C", null)] },
    statements: { statements: [s("RV1", `${MEDIEN}1.pdf`), s("RV1", `${MEDIEN}2.pdf`), s("RV3", "https://fremd.example/x.pdf")] },
  }), { RV1: ["Mehr Geld", "2.pdf"] });
});

test("Aufträge: Betrag je Auftraggeber, gleiche Beträge in einem Auftrag bleiben offen", () => {
  const kunde = (name, to, mehr) => ({ name, financialResourcesReceived: { from: 1, to, lastFiscalYearEnd: "2025-12-31" }, ...mehr });
  const vertrag = clientOrganizations => ({ description: "Beratung", clients: { clientOrganizations, clientPersons: [{ lastName: "Muster" }] } });
  assert.deepEqual(auftraege({ registerNumber: "R1", contracts: { contracts: [
    vertrag([kunde("Eins AG", 50_000)]), vertrag([kunde("Zwei AG", 100_000), kunde("Drei AG", 100_000), kunde("Vier AG", 50_000)]),
    vertrag([{ referenceName: "Fünf AG", referenceRegisterNumber: "R5", financialResourcesReceived: { to: 0 } }, { referenceName: "Ich selbst", referenceRegisterNumber: "R1" }]),
  ] } }), [
    ["R1", null, "Eins AG", 50_000, "2025-12", "Beratung"], ["R1", null, "Zwei AG", null, null, "Beratung"], ["R1", null, "Drei AG", null, null, "Beratung"],
    ["R1", null, "Vier AG", 50_000, "2025-12", "Beratung"], ["R1", "R5", "Fünf AG", null, null, "Beratung"],
  ]);
  assert.deepEqual(auftraege({ registerNumber: "R1" }), []);
});

test("Großspenden: Organisationen mit Namen, Privatpersonen ohne", () => {
  const lies = (spender, partei = "CDU", betrag = "50 000,00 Euro", tag = "02.01.2026") => spende([partei, betrag, spender, tag, ""], "21/1", { "Muster 4 GmbH": "R9" });
  assert.deepEqual(lies("Muster 4 GmbH\nWeg 1\n10000 Ort"), { p: "CDU", b: 50_000, t: "2026-01-02", v: "Muster 4 GmbH", nr: "R9", d: "21/1" });
  assert.equal(lies("Dr. Erika Muster\nc/o Muster GmbH\nWeg 1").v, null);
  assert.equal(lies("Dr. Erika Muster, c/o Muster\nHolding GmbH\nWeg 1").v, null);
  assert.equal(lies("Max Muster\nStiftungsweg 3\nOrt").v, null);
  assert.equal(lies("Firma Beispiel\nBeteiligungs GmbH\nWeg 1").v, "Beispiel Beteiligungs GmbH");
  assert.equal(lies("Muster-\nVerband e. V.\nWeg 1").v, "Muster-Verband e. V.");
  const rund = lies("A B\nWeg 1", "GRÜNE/ BÜNDNIS 90", "circa\n58 750,50 Euro", "9.10./24.10. 2025");
  assert.deepEqual([rund.p, rund.b, rund.ca, rund.t], ["Grüne", 58_750.5, 1, "2025-10-24"]);
  assert.throws(() => lies("A", "CDU", "unklar"), /nicht lesbar/);
});
