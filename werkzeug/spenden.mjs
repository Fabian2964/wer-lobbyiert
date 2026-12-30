// Lädt die Großspenden an Parteien aus den Bundestagsdrucksachen nach docs/daten/spenden.json.
// Von Hand starten, wenn eine neue Drucksache erschienen ist, und ihre Nummer in zuordnung.json ergänzen.
import { execFile } from "node:child_process";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { hole, speichere } from "./holen.mjs";
import { spende } from "./umwandeln.mjs";

const hand = JSON.parse(await readFile(new URL("zuordnung.json", import.meta.url), "utf8"));
const lager = await mkdtemp(join(tmpdir(), "drucksachen-")), nummern = new Map();
for (const nr of hand.drucksachen.nummern) {
  const [periode, lauf] = nr.split("/"), voll = periode + lauf.padStart(5, "0"), datei = join(lager, `${voll}.pdf`);
  const antwort = await hole(`https://dserver.bundestag.de/btd/${periode}/${voll.slice(2, 5)}/${voll}.pdf`);
  await writeFile(datei, Buffer.from(await antwort.arrayBuffer()));
  nummern.set(datei, nr);
}
const { stdout } = await promisify(execFile)("python3", [fileURLToPath(new URL("tabellen.py", import.meta.url)), ...nummern.keys()], { maxBuffer: 1e8 });
const alle = JSON.parse(stdout).filter(([, partei]) => !partei.startsWith("Partei")).map(([datei, ...zeile]) => spende(zeile.with(3, hand.drucksachen.korrekturen[`${nummern.get(datei)} ${zeile[3]}`] ?? zeile[3]), nummern.get(datei), hand.spender));
const zukunft = alle.find(s => s.t > hand.drucksachen.stand);
if (zukunft) throw new Error(`Drucksache ${zukunft.d}: Eingang ${zukunft.t} liegt nach dem Stand, bitte unter korrekturen klären`);
const eintraege = alle.filter(s => s.t >= "2025-01-01").sort((a, b) => b.t.localeCompare(a.t) || b.b - a.b);
await speichere(fileURLToPath(new URL("../docs/daten/", import.meta.url)), { quelle: "parteispenden", datei: "spenden.json", stand: hand.drucksachen.stand, eintraege });
console.log(`${alle.length} Spenden gelesen, ${eintraege.length} seit 2025, ${eintraege.filter(s => s.v).length} von Organisationen`);
console.log("Bitte ansehen, ob eine Privatperson darunter ist:\n" + [...new Set(eintraege.map(s => s.v).filter(Boolean))].sort().join("\n"));
