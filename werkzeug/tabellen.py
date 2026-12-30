"""Liest die Tabellen aus den Drucksachen zu Großspenden und gibt sie als JSON aus. Aufruf durch spenden.mjs, braucht pdfplumber."""
import json, sys
import pdfplumber

zeilen = []
for pfad in sys.argv[1:]:
    with pdfplumber.open(pfad) as pdf:
        for seite in pdf.pages:
            for tabelle in seite.extract_tables():
                zeilen += [[pfad, *[(z or "").strip() for z in reihe]] for reihe in tabelle if len(reihe) == 5]
json.dump(zeilen, sys.stdout, ensure_ascii=False)
