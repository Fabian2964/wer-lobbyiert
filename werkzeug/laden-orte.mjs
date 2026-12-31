// Lädt Wahlkreise, Gemeinden und Postleitzahlen. Nur nötig, wenn sich Wahlkreise ändern, also vor einer Bundestagswahl.
import { fileURLToPath } from "node:url";
import { hole, speichere } from "./holen.mjs";
import { wahlkreise } from "./abgeordnete.mjs";

const ordner = fileURLToPath(new URL("../docs/daten/", import.meta.url));
const GEMEINDEN = "https://www.bundeswahlleiterin.de/dam/jcr/aa868597-0e60-476c-bd2b-279c1e9a142a/btw25_wkr_gemeinden_20241130_utf8.csv";
// P439 = Amtlicher Gemeindeschlüssel, P281 = Postleitzahl
const PLZ = "https://query.wikidata.org/sparql?query=" + encodeURIComponent("SELECT ?ags ?plz WHERE { ?g wdt:P439 ?ags; wdt:P281 ?plz . }");
const [csv, plz] = await Promise.all([
  hole(GEMEINDEN).then(a => a.text()),
  hole(PLZ, { frist: 120_000, headers: { Accept: "text/csv", "User-Agent": "themenkompass-datenladen/1.0" } }).then(a => a.text()),
]);
const { kreise, orte } = wahlkreise(csv, plz);
if (kreise.length !== 299) throw new Error(`Wahlkreise: ${kreise.length} statt 299`);
await speichere(ordner, { quelle: "wahlkreise", datei: "wahlkreise.json", stand: "2024-11-30", eintraege: kreise });
await speichere(ordner, { quelle: "postleitzahlen", datei: "orte.json", stand: new Date().toISOString().slice(0, 10), eintraege: orte });
console.log(`${kreise.length} Wahlkreise, ${orte.length} Gemeinden, ${new Set(orte.flatMap(o => o[4])).size} Postleitzahlen`);
