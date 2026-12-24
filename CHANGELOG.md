# Änderungen

Versionsschema: `Version (JJJJMMTT-HHMM)` – die Nummer aus `package.json`, der Zeitstempel der jüngsten Änderung am Quelltext.

## Unveröffentlicht

**Anmeldung**

- Anmeldung mit Google für die veröffentlichte App: Administratoren stehen in `ADMIN_EMAILS`, weitere Konten mit Lesezugriff schalten sie unter *Einstellungen → Zugriff* frei
- Ohne eingerichtete Anmeldung ist die App von außen gesperrt (vorher: jeder Zugriff als Administrator); lokal auf `localhost` bleibt alles wie gehabt
- Schreibende Aufrufe werden nur noch von der eigenen Oberfläche angenommen, nicht von fremden Webseiten

**Datensicherheit**

- Wiederherstellen einer Komplettsicherung behält jetzt Hauptperson und von Hand gesetzte Kartenpositionen je Ansicht sowie Ehebuchlink und „Datum unsicher“ je Ehe
- Excel-Import: echte Datumszellen landen nicht mehr einen Tag zu früh; Ehebuchlink und „unsicher“ gehen beim Import nicht mehr verloren
- Kein doppelter Personeneintrag mehr, wenn das Speichern auf halbem Weg scheitert und wiederholt wird; Speichern- und Import-Knopf sind währenddessen gesperrt
- Beim Löschen einer Person verschwinden auch die Dateien ihrer Urkunden; abgebrochene Uploads hinterlassen keine Reste
- `Start.cmd` legt vor jedem Start eine Kopie des Datenstands in `Sicherungen/` ab
- Niemand kann mehr sein eigener Vorfahr werden; dieselbe Ehe lässt sich nicht doppelt eintragen
- Uploads: nur noch JPEG, PNG, WebP, GIF, AVIF, BMP, TIFF und PDF (keine SVG-Dateien)

**Geschwindigkeit**

- `Start.cmd` startet die fertig gebaute App statt des Entwicklungsservers (`Start.cmd dev` für den alten Weg)
- Der Stammbaum merkt sich seine Anordnung: sofort da beim Laden und nach Änderungen, die den Aufbau nicht berühren; die erste Berechnung ist etwa doppelt so schnell
- Nach dem Speichern wird der Stammbaum einmal statt dreimal neu berechnet

**Stammbaum**

- Mit Hauptperson zeigt die Ansicht zunächst nur die **Hauptlinie** – die Hauptperson mit ihren Vorfahren und Nachkommen. Geschwister, Ehepartner und deren Familien klappt man am Symbol der Karte auf („+3“) und wieder zu („−“); der Schalter *Hauptlinie / Alle Personen* zeigt wie bisher alles, *Einklappen* führt zur Hauptlinie zurück. Der Stand wird je Ansicht im Browser gemerkt
- Die Hauptperson steht beim Öffnen in der Mitte der Zeichenfläche – waagrecht und senkrecht –, in lesbarer Größe; der neue Knopf ⌖ rückt sie jederzeit wieder dorthin. Sie bleibt in der Mitte, wenn die Detailansicht auf- oder zugeht
- Beim Auf- und Zuklappen bleibt die angeklickte Karte an ihrer Stelle, der Rest ordnet sich um sie herum
- Der Stammbaum nutzt das ganze Fenster: volle Breite, Höhe bis zum unteren Rand, schmalere Ränder; der Bedienhinweis steht auf der Zeichenfläche statt in der Werkzeugleiste
- „Einpassen“ zeigt wirklich den ganzen Baum, mittig im Ausschnitt
- Der Versionsstempel im Kopf folgt jetzt von selbst der jüngsten Änderung am Quelltext
- Zwei Leisten statt drei: Suche, Reiter und *Person anlegen* stehen in der Kopfzeile. Export, Import und Komplettsicherung sowie die Richtung des Stammbaums („Jüngste oben“) stehen jetzt unter *Einstellungen*

**Bedienung**

- „Einpassen“, „100 %“ und die Zoomknöpfe beziehen sich auf den sichtbaren Teil der Zeichenfläche
- Kein Springen des Ausschnitts mehr beim Verschieben einer Karte; `Strg+F` löst nicht mehr das Vollbild aus
- Fehler beim Laden und Speichern werden angezeigt, statt still zu verpuffen
- Altersangabe bei Verstorbenen: „† 95 Jahre“, bei Säuglingen „† unter 1 Jahr“

**Veröffentlichen**

- Der GitHub-Workflow legt Datenbank und Dateispeicher bei Cloudflare selbst an und trägt die Datenbank-ID ein; `Cloud.cmd`, Punkt 2, macht dasselbe lokal – kein Abtippen der ID mehr
- Client-ID, Clientschlüssel und Sitzungsschlüssel der Google-Anmeldung lassen sich als Repository-Secrets hinterlegen; der Workflow reicht sie an Cloudflare weiter
- Die Administratoren (`ADMIN_EMAILS`) sind jetzt ebenfalls ein Geheimnis und stehen nicht mehr in `deploy/wrangler.jsonc`
- Englische Installationsanleitung in `README.md`; das deutsche Handbuch liegt in `README.de.md`. Lizenz: Apache 2.0
- Ohne Cloudflare-Secrets prüft der Workflow nur und veröffentlicht nicht

**Technik**

- Ordner `.openai` und das zugehörige Vite-Plugin entfernt; die Namen der Bindings stehen direkt in `vite.config.ts`
- React 19.2.9, Vite 8.1.7, SheetJS 0.20.3 (Sicherheitskorrekturen); `Start.cmd`, `Test.cmd` und `Cloud.cmd` prüfen die Node.js-Version

## 0.1 – 2026-09-03

Erste veröffentlichte Version.

- Personen mit Geburtsname, Namenszusatz, Wohnort, ehelich/unehelich, ausdrücklich unbekannten Eltern (eigene Karte im Stammbaum), Tauf-/Sterbe-/Begräbnisangaben, Quellen; automatische Altersberechnung auch bei unvollständigen Daten
- Beliebig viele Ehen je Person mit Datum, Ende und Ort
- Stammbaum mit eigener Kamera (Ziehen, Zoomen, Einpassen), Generationen korrekt geschichtet, Kinder mittig unter Eltern, umschaltbare Orientierung und Kurz-/Detailkarten, grüne Auswahl, gelbe Suchtreffer
- Urkunden mit mehreren Seiten oder Quellenlink (z. B. Matricula), Drag & Drop, Seitenreihenfolge, Betrachter mit Zoom, Vollbild und Download; Datumsangaben im Stammbaum verlinken auf die Urkunde
- Mehrere Stammbaumansichten: anlegen, umbenennen, löschen, Personen zuordnen
- Excel-Import/-Export (Roundtrip), GEDCOM-5.5.1-Export, Komplettsicherung als ZIP mit Wiederherstellung
- REST-API und MCP-Server (13 Tools) für Claude und ChatGPT, optionales API-Token
- Datumsangaben durchgehend als TT.MM.JJJJ (gespeichert weiterhin sortierbar als JJJJ-MM-TT)
- Kreuzungsarme Anordnung: Der Layout-Optimierer probiert Umstellungen innerhalb einer Reihe durch und behält die beste; was sich nicht auflösen lässt (nicht jeder Familiengraph ist kreuzungsfrei zeichenbar), wird an der Kreuzungsstelle mit einem kleinen Bogen markiert
- Plausibilitätsprüfung über den gesamten Bestand (zu junge Ehe, zu junge Elternschaft, Alter über 100, Mutter über 45) – Treffer werden im Stammbaum, in der Personenliste und in der Detailansicht rot markiert
- Stammbaumkarten nach Geschlecht eingefärbt: Männer hellblau, Frauen hellrosa
- Kartenzeilen an festen Plätzen (Name mit Alter, Geburtsname, Geburt, Tod, Wohnort) – ohne Geburtsnamen rutscht nichts mehr hoch
- Rechtsklick im Stammbaum öffnet ein Menü zum Entfernen aus der Ansicht
- Je Ehe ein Link ins Ehebuch – im Stammbaum über dem Ehezeichen, in der Detailansicht und in der Excel-Spalte `Ehebuchlink`
- Vollbildmodus für den Stammbaum (Knopf, Taste F, Kontextmenü); die Detailansicht schwebt darin rechts
- Rollen Administrator und Betrachter über Cloudflare Access; schreibende Zugriffe werden am Server geprüft
- Konfiguration und GitHub-Workflow für das Deployment auf Cloudflare
- Reiter „Berichte": häufigste Vornamen, Personen je Ort
- Stammbaumansichten lassen sich unter neuem Namen kopieren
- Einpassen stellt die Hauptperson in die Mitte des Ausschnitts; Standardreihenfolge „Jüngste oben" (Eltern unter der Hauptperson)
- Kinder wieder mittig unter ihren Eltern (die Rasteranordnung ist zurückgenommen); mehr Abstand zwischen den Karten; die Hauptperson hat Vorrang: Eltern mittig unter ihr, Kinder mittig über ihrem Paar
- Ein Kind mit nur einem Elternteil im Baum steht direkt über bzw. unter diesem – kein Abrücken mehr
- Lange Namen werden gekürzt, ohne dass das Alter abgeschnitten wird („Johann M. S. Muster (72) †“)
- Ehezeichen und Jahr der Trauung zweizeilig und größer zwischen den Partnern
- Generationsbeschriftung: links die Nummer von den Ältesten her, rechts die Bezeichnung aus Sicht der Hauptperson – auf halber Höhe der Reihe
- Personennamen größer auf den Karten; Alter und Kreuz kleiner daneben
- Der grüne Punkt für Angehörige der Auswahl ist entfernt
- Verbindungslinien schwarz und dicker; jede Generation auf einem eigenen Hintergrundstreifen
- Farben der Personenkarten und der Generationsstreifen im Reiter „Einstellungen" wählbar
- Felder Taufdatum und Begräbnisort entfernt (die Spalten bleiben in der Datenbank, werden aber nicht mehr gelesen)
- „Person anlegen" statt „Person hinzufügen" für einen neuen Datensatz
- Anordnung im Raster: gleichmäßiger Abstand in jeder Generation, alle Reihen auf eine Achse zentriert
- Hauptperson je Stammbaumansicht (Kontextmenü): goldener Ring, der Baum ist auf sie zentriert
- Reihenfolge innerhalb einer Generation mit der Maus ändern – Ehepaare als Block, Linien folgen in Echtzeit, gespeichert je Ansicht, rückgängig über das Kontextmenü
- Verwandtschaftsansicht mit Bezeichnung und Grad (Vorfahren, Geschwister, Nachkommen, Seitenlinie)
- Kontextmenü auch auf der leeren Fläche: Personen zur Ansicht hinzufügen, alle Karten wieder automatisch anordnen
- Reiter „Einstellungen" mit den Grenzwerten der Plausibilitätsprüfung
- Alter der Partner bei der Trauung und Dauer der Ehe – als Feld in der Detailansicht, als Tooltip an der Ehelinie
- Platzhalterkarten für unbekannte Eltern sehen aus wie gewöhnliche Karten (Farbe nach Geschlecht, Name fett oben)
- Häkchen „unklar" bei Geburts-, Sterbe- und Heiratsdatum – das Datum erscheint dann überall als `1961 ?`
- Geburts- und Sterbeurkunde direkt im Bearbeitungsformular: Quellenlink und Drag-&-Drop-Feld neben dem jeweiligen Datum
- Ortsangaben in der Detailansicht öffnen Google Maps
- Die Personenauswahl einer Stammbaumansicht ist durchsuchbar, zeigt die Eltern je Person und kann sie mit einem Klick ergänzen
- Auswahlfelder für Vater, Mutter und Ehepartner sind durchsuchbar (Vor-, Nach- und Geburtsname, Umlaute egal) und nach Nachname sortiert
- Versionierte Schema-Migrationen, 135 Tests mit `node:test` – inklusive Prüfung auf kreuzende oder ineinander mündende Verbindungslinien
