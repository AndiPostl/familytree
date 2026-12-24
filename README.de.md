# Familienchronik

Lokale Stammbaum- und Personenverwaltung mit Urkundenarchiv, Excel/GEDCOM-Austausch und einer API, die sich auch als MCP-Server für Claude und ChatGPT nutzen lässt. Alle Daten bleiben auf dem eigenen Rechner – außer du gibst sie gezielt frei.

Version 0.1 · Lizenz Apache 2.0 · Installation auf Englisch: [README.md](README.md) · Entwicklerdoku: [ARCHITECTURE.md](ARCHITECTURE.md) · Änderungen: [CHANGELOG.md](CHANGELOG.md)

## Starten

- **App:** `Start.cmd` doppelt anklicken → `http://localhost:3000`
- **Neue Person:** Knopf **Person anlegen** oben rechts. *Person hinzufügen …* im Stammbaum meint dagegen, eine bestehende Person in die aktuelle Ansicht aufzunehmen.
- **Tests:** `Test.cmd` doppelt anklicken (176 Tests)
- **Veröffentlichen:** `Cloud.cmd` doppelt anklicken (siehe unten)

Voraussetzung ist Node.js 22.13 oder neuer – die Startdateien prüfen das und sagen, was zu tun ist. Die Abhängigkeiten sind mit pnpm festgeschrieben: einmalig `npx --yes pnpm@10 install --frozen-lockfile`, danach `npm run build`, `npm run start`, `npm test`.

`Start.cmd` startet die fertig gebaute App und baut sie nur neu, wenn sich am Quelltext etwas geändert hat. `Start.cmd dev` startet stattdessen den Entwicklungsserver, der Änderungen sofort übernimmt.

Beim allerersten Start wird eine erfundene Beispielfamilie „Muster" angelegt, damit die Oberfläche nicht leer ist. Sie lässt sich per Ersetzen-Import oder Wiederherstellung einer Sicherung ersetzen.

## Bedienung

### Stammbaum
- **Hauptlinie:** Ist eine Hauptperson festgelegt, zeigt die Ansicht zunächst nur sie, ihre Vorfahren und ihre Nachkommen. Das Symbol unten rechts an einer Karte („+3“) blendet deren nächste Angehörige ein – Geschwister, Ehepartner, weitere Kinder –, „−“ blendet sie wieder aus; so geht es Karte für Karte weiter. Der Schalter **Hauptlinie / Alle Personen** zeigt alles auf einmal, **Einklappen** führt zur Hauptlinie zurück. Karten von Hand umsortieren lässt sich nur unter *Alle Personen*.
- **Verschieben:** mit gedrückter linker Maustaste ziehen. **Zoomen:** Mausrad (um den Mauszeiger) oder +/−. **Hauptperson in die Mitte:** ⌖. **Einpassen:** ⤢ zeigt den ganzen Baum.
- **Vollbild:** Knopf ⛶ in der Werkzeugleiste, Taste **F** oder der Eintrag im Kontextmenü der leeren Fläche; **Escape** verlässt es. Die Detailansicht schwebt dann rechts über der Zeichenfläche.
- **Kartenfarbe:** Männer hellblau, Frauen hellrosa; ohne Angabe weiß – alle drei im Reiter **Einstellungen** frei wählbar.
- **Generationen:** Jede Reihe liegt auf einem eigenen, dezenten Hintergrundstreifen; die vier Streifenfarben wiederholen sich reihum und sind ebenfalls in den Einstellungen wählbar.
- **Linien:** Verbindungen sind schwarz; Ehen gestrichelt, Elternpaare ohne erfasste Ehe gepunktet. Die Linien der ausgewählten Person werden grün.
- **Kartenaufbau:** feste Zeilen, damit gleiche Angaben auf benachbarten Karten auf gleicher Höhe stehen – auch wenn eine Person keinen Geburtsnamen hat.
  1. Name – größer als der Rest –, daneben kleiner Alter in Klammern und `†` bei Verstorbenen; lange Namen weichen (kleinere Schrift, Initialen, Kürzung), das Alter bleibt immer
  2. Geburtsname (falls vorhanden)
  3. `*` Geburtsdatum · Geburtsort
  4. `†` Sterbedatum · Sterbeort
  5. Wohnort

  In der Kurzansicht bleiben Name, Geburtsname, Lebensjahre und Geburtsort.
- **Anordnung:** Jede Generation ist eine Reihe. Kinder stehen mittig unter ihrem Elternpaar, Eltern mittig über ihren Kindern; wo nichts auszurichten ist, stehen Nachbarn eine Spaltenbreite auseinander. Wo Linien stören, ordnet man die Reihe von Hand um.
- **Generationen:** Am linken Rand steht zu jeder Reihe ihre Nummer, von den Ältesten her gezählt („Generation 1"). Ist eine Hauptperson festgelegt, steht am rechten Rand zusätzlich, was die Reihe aus ihrer Sicht ist – „Elterngeneration", „Großelterngeneration", „Urgroßelterngeneration", ab drei „Ur" gezählt („3×Ur-Großelterngeneration"); nach oben „Kindergeneration", „Enkelgeneration". Beide Beschriftungen sitzen auf halber Höhe der Reihe.
- **Hauptperson:** Über das Kontextmenü einer Karte *Als Hauptperson festlegen*. Sie bekommt einen goldenen Ring mit Stern und hat Vorrang bei der Anordnung: Ihr Elternpaar steht mittig unter ihr, ihre Kinder stehen mittig über ihrem Paar – auch wenn die Eltern noch andere Kinder haben, über die sie sich sonst verteilen würden; *Einpassen* stellt sie genau in die Mitte des Ausschnitts – waagrecht und senkrecht. Je Stammbaumansicht eine.
- **Reihenfolge ändern:** Eine Karte mit gedrückter Maustaste nach links oder rechts ziehen – sie bleibt in ihrer Generation, ein Ehepaar rutscht als Block mit, die Linien folgen laufend. Beim Loslassen wird die neue Reihenfolge der ganzen Reihe gespeichert und die Reihe wieder gleichmäßig verteilt. Gespeichert wird je Stammbaumansicht. Eine so festgelegte Reihe fasst der automatische Optimierer nicht mehr an; *Reihe automatisch anordnen* im Kontextmenü gibt sie zurück.
- **Menüs:** Rechtsklick auf eine Karte (oder Klick auf die leere Fläche) öffnet ein Menü.
  - Auf einer Karte: *Als Hauptperson festlegen* / *Hauptperson aufheben*, *Verwandtschaft anzeigen …*, bei von Hand geordneten Reihen *Reihe automatisch anordnen*, und *Aus dieser Ansicht entfernen* – das löst nur die Zuordnung, der Personeneintrag bleibt.
  - Auf der leeren Fläche: *Person hinzufügen …* öffnet die Personenauswahl, *Alle Karten automatisch anordnen* verwirft sämtliche von Hand gesetzten Stellen.
- Beim Zeiger über einer Ehelinie steht, wie alt die Partner bei der Trauung waren und wie lange die Ehe hielt.

### Verwandtschaft
*Verwandtschaft anzeigen …* im Kontextmenü einer Karte listet alle über Eltern oder Kinder verbundenen Personen: Vorfahren, Geschwister (Halbgeschwister eigens benannt), Nachkommen und die Seitenlinie (Onkel und Tanten, Neffen und Nichten, Cousins). Zu jeder Person steht die Bezeichnung aus Sicht der Ausgangsperson (lange Linien gezählt: „Ururgroßmutter", ab drei „3×Urgroßmutter") und der **Grad** nach bürgerlichem Recht – er zählt die vermittelnden Geburten: Eltern 1, Großeltern und Geschwister 2, Onkel 3, Cousins 4. Angeheiratete gehören nicht dazu. Ein Klick auf einen Eintrag wählt die Person im Stammbaum aus.
- **Auswählen:** Klick auf eine Karte (grün). **Abwählen:** Klick auf leere Fläche. Die Verbindungslinien der ausgewählten Person werden grün.
- **Suche:** Treffer werden gelb markiert, nichts wird ausgeblendet.
- **Reihenfolge:** Standard „Jüngste oben" – die Eltern stehen unter der Hauptperson, die Kinder darüber, der Baum wächst nach oben; unter *Einstellungen → Richtung des Stammbaums* lässt sich auf „Älteste oben" umstellen.
- **Kurz- oder Detailansicht:** Kurz = Name, Geburtsname, Geburts–Sterbejahr mit Alter, Geburtsort. Detail = zusätzlich volle Daten, Wohnort und Sterbeort. Der Browser merkt sich beide Schalter.
- Gestrichelt = Ehe, mit dem Ehezeichen und darunter dem Jahr der Trauung zwischen den beiden Karten; gepunktet = Elternpaar ohne erfasste Ehe. Wo sich zwei Linien überkreuzen müssen, macht ein kleiner Bogen sichtbar, dass sie nichts miteinander zu tun haben. Gelber Punkt = Person der Ansicht ohne Verknüpfung.
- Ist ein Elternteil als **„Unbekannt“** vermerkt, erscheint dafür eine gestrichelte Karte „Vater unbekannt“ bzw. „Mutter unbekannt“ an der richtigen Stelle im Baum. Sie ist nur gezeichnet – es gibt dazu keinen Personeneintrag, sie taucht also nicht in Personenliste, Auswahlfeldern oder Exporten auf. Je Kind entsteht eine eigene Karte, weil sich bei unehelichen Geschwistern meist nicht belegen lässt, ob es derselbe Vater war.

### Berichte
Der Reiter **Berichte** wertet den gesamten Bestand aus:
- **Häufigste Vornamen** – gezählt wird der Rufname, also das erste Wort im Vornamensfeld; Schreibvarianten mit und ohne Akzent fallen zusammen.
- **Personen je Ort** – alle, die einen Ort als Geburts-, Wohn-, Sterbe- oder Trauungsort haben, mit Angabe der Rolle. Ein Klick öffnet die Person im Stammbaum.

### Angaben prüfen
Die Grenzwerte lassen sich im Reiter **Einstellungen** anpassen; dort steht auch, wie viele Personen damit gerade auffallen. Sie gelten je Browser und ändern nichts an den gespeicherten Daten.

Die App rechnet über den gesamten Bestand vier Plausibilitätsregeln durch und markiert jeden Treffer **rot** – im Stammbaum als roter Rahmen mit „!"-Marke (Grund als Tooltip), in der Personenliste als rote Zeile mit dem Grund darunter, in der Detailansicht als roter Kasten:

- bei der ersten Eheschließung jünger als 17 (einstellbar)
- beim ersten Kind jünger als 17 (einstellbar)
- älter als 100 Jahre geworden (einstellbar)
- als Mutter nach dem 45. Lebensjahr noch ein Kind bekommen (einstellbar)

Historische Daten sind oft nur jahresgenau. Gemeldet wird deshalb nur, was auch bei ungünstigster Auslegung der unvollständigen Angabe noch zutrifft – eine 1900 geborene Mutter mit einem Kind von 1946 bleibt unmarkiert, weil daraus je nach Geburtstag auch 45 Jahre werden können. Ein hohes Alter zählt nur mit hinterlegtem Sterbedatum; fehlt es, ist das eine Lücke und keine Auffälligkeit.

### Stammbaumansichten
Eine Ansicht ist eine Auswahl von Personen aus der zentralen Datenbank, etwa je Familienzweig eine. Unter **Ansichten verwalten** lassen sich Ansichten anlegen, **kopieren** (unter neuem Namen, mit Mitgliedern, Reihenfolgen und Hauptperson), umbenennen, löschen und aktivieren; **Personen auswählen** bestimmt die Mitglieder der aktiven Ansicht.

Die Auswahlliste ist durchsuchbar (Name, Geburtsname, Ort, Elternteil) und nennt zu jeder Person ihre Eltern – ohne das lassen sich zwei gleichnamige Einträge ohne Lebensdaten nicht auseinanderhalten. **Eltern ergänzen** nimmt die Eltern aller bereits gewählten Personen dazu, eine Generation je Klick.

### Personen
Je Person: Vorname, Nachname, **Geburtsname**, **Namenszusatz** (z. B. „vulgo Berghof“ – erscheint nicht im Stammbaum), Geschlecht, **ehelich/unehelich**, Geburtsdatum/-ort, Wohnort, Sterbedatum/-ort, Beruf, Notizen, Quellen, Vater, Mutter und **beliebig viele Ehen** (Datum, Ende, Ort, **Link ins Ehebuch**). Bei Vater und Mutter unterscheidet die Auswahl zwischen „Nicht eingetragen“ (noch nicht erforscht) und „Unbekannt“ (ausdrücklich so vermerkt, etwa bei unehelicher Geburt). Die Auswahlfelder für Vater, Mutter und Ehepartner sind **durchsuchbar** – über Vor-, Nach- und Geburtsnamen, wobei Umlaute und Groß-/Kleinschreibung egal sind („huetterer" findet nichts, „hutt" schon). Sortiert wird nach Nachname, dann Vorname; die Lebensdaten stehen dabei, damit Namensvettern unterscheidbar sind.

Neben Geburts-, Sterbe- und Heiratsdatum steht je ein Häkchen **„unklar"**. Ist es gesetzt, erscheint das Datum überall mit einem nachgestellten Fragezeichen (`1961 ?`). Das ist etwas anderes als ein unvollständiges Datum: `1961` heißt „Tag und Monat unbekannt", `1961 ?` heißt „auch das Jahr ist nicht gesichert". Standardmäßig ist das Häkchen nicht gesetzt.

Geburts- und Sterbeurkunde lassen sich **direkt im Bearbeitungsformular** erfassen – Quellenlink und Dateien liegen gleich neben dem zugehörigen Datum. Bei einer neu angelegten Person werden die Dateien erst mit dem Speichern hochgeladen. Alles Weitere (weitere Urkundenarten, Seitenreihenfolge, Titel) bleibt im Urkundenbereich der Detailansicht.

Datumsangaben werden als **TT.MM.JJJJ** eingegeben und angezeigt. Ist nur der Monat oder das Jahr bekannt, genügt `MM.JJJJ` bzw. `JJJJ` – zum Beispiel `07.08.1884`, `08.1884` oder `1884`. Das Alter wird automatisch berechnet (`†` = erreichtes Lebensalter, `ca.` = unvollständiges Datum, `† unbekannt` = Sterbedatum fehlt).

### Orte
In der Detailansicht öffnen alle Ortsangaben – Geburts-, Wohn-, Sterbe- und Trauungsort – mit einem Klick die Google-Maps-Suche in einem neuen Tab. Gesucht wird der eingetragene Text; bei Angaben wie „Bergweg 12" hilft es, den Ort mitzuschreiben.

### Urkunden
Jede Urkunde kann aus **mehreren Seiten** (Fotos oder PDF), einem **Quellenlink** ins Netz oder beidem bestehen.
- **Ablegen:** Art und optionalen Titel wählen, Dateien in den gestrichelten Bereich ziehen oder auswählen. Mehrere Dateien auf einmal ergeben *eine* Urkunde. Dateien auf eine bestehende Urkunde ziehen hängt Seiten an.
- **Online-Quelle:** Statt oder zusätzlich zum Bild lässt sich ein Link hinterlegen – etwa auf das Kirchenbuch bei [Matricula](https://data.matricula-online.eu/). Mit „Nur Link“ entsteht eine Urkunde ganz ohne Datei.
- **Ordnen:** Beim Überfahren einer Seite erscheinen Pfeile zum Verschieben; × löscht die Seite. Titel und Art sind nachträglich änderbar.
- **Ansehen:** Klick auf eine Seite – oder auf das **Geburts-, Sterbe- oder Heiratsdatum**, sowohl in der Detailansicht als auch direkt auf der Stammbaumkarte – öffnet den Betrachter (bei reinen Quellenlinks stattdessen die Website): blättern (Pfeiltasten), zoomen (Mausrad, +/−), verschieben, **Vollbild**, **Download** der Originaldatei.

### Excel-Import und Export
Unter **Einstellungen → Daten: Export und Import**. Die Exportdatei hat dieselben Spalten wie die Importvorlage und kann wieder eingelesen werden. Personen mit bekannter `ID` werden aktualisiert statt doppelt angelegt; importierte Personen erscheinen in der aktiven Ansicht.

Spalten: `ID`, `Vorname`, `Nachname`, `Geburtsname`, `Namenszusatz`, `Geschlecht`, `Ehelich`, `Geburtsdatum`, `Geburtsort`, `Wohnort`, `Sterbedatum`, `Sterbeort`, `Beruf`, `Notizen`, `Quellen`, `VaterID`, `MutterID` (der Wert `unbekannt` steht für „ausdrücklich unbekannt“), `PartnerID`, `Heiratsdatum`, `Scheidungsdatum`, `Trauungsort`, `Ehebuchlink` (weitere Ehen: `PartnerID2`, `Heiratsdatum2`, …).

Datumsspalten werden als `TT.MM.JJJJ` geschrieben; beim Einlesen werden zusätzlich `JJJJ-MM-TT` und `TT/MM/JJJJ` verstanden. Namen funktionieren als Verweis nur, wenn sie eindeutig sind.

**GEDCOM** (5.5.1, UTF-8) für Ahnenblatt, Gramps, MyHeritage, Ancestry u. a.

### Komplettsicherung und Umzug
**Einstellungen → Komplettsicherung → Herunterladen** lädt eine ZIP-Datei `Familienchronik_JJJJMMTT-HHMM.zip` mit allen Personen, Ehen, Ansichten und **allen Urkunden-Dateien**. **Sicherung wiederherstellen …** spielt sie wieder ein und ersetzt dabei den gesamten Bestand – so wandert die Chronik auf einen anderen Rechner oder in ein Cloud-Deployment.

## API

Solange die App läuft, liefert `http://localhost:3000/api` eine JSON-Übersicht aller Endpunkte. Auszug:

| Methode | Pfad | Zweck |
|---|---|---|
| GET | `/api/people` | alle Personen |
| POST | `/api/people` | Person anlegen (`{ "firstName": "…", "lastName": "…", … }`) |
| GET / PATCH / DELETE | `/api/people/{id}` | Person mit Angehörigen lesen, ändern, löschen |
| GET / POST / PUT / DELETE | `/api/marriages` | Ehen |
| GET / POST / PUT / PATCH / DELETE | `/api/trees` | Stammbaumansichten |
| GET / POST | `/api/documents` | Urkunden (multipart: `personId`, `documentType`, `title`, `files`) |
| POST / PATCH / DELETE | `/api/documents/{id}` | Seiten anhängen, ändern, löschen |
| GET | `/api/documents/files/{fileId}` | Seite abrufen (`?download` erzwingt Download) |
| GET | `/api/gedcom` | GEDCOM-Export |
| GET / POST | `/api/backup` | Komplettsicherung laden / wiederherstellen |

## Rollen: Verwalten und Ansehen

Lokal auf dem eigenen Rechner (`localhost`) läuft die App ohne Anmeldung, und jeder Zugriff gilt als **Administrator**. Im Internet kommt nur hinein, wer sich mit einem freigeschalteten **Google-Konto** anmeldet (siehe *Veröffentlichen*). Ist dort keine Anmeldung eingerichtet, bleibt die App für alle gesperrt. Es gibt zwei Rollen:

| | Administrator | Betrachter |
|---|---|---|
| Stammbaum, Personen, Berichte, Verwandtschaft ansehen | ja | ja |
| Excel- und GEDCOM-Export | ja | ja |
| Farben und Prüfwerte einstellen | ja | ja (gelten je Browser) |
| Personen, Ehen, Urkunden anlegen und ändern | ja | **nein** |
| Ansichten verwalten, Karten umordnen, Hauptperson setzen | ja | **nein** |
| Komplettsicherung laden und wiederherstellen | ja | **nein** |

**Wer ist was?** Administratoren stehen fest im Geheimnis `ADMIN_EMAILS` (Google-Adressen, kommagetrennt). Sie schalten in der App unter **Einstellungen → Zugriff** weitere Google-Konten frei; diese sind Betrachter. Wird ein Konto dort entfernt, ist es beim nächsten Aufruf draußen. Bei Gmail-Adressen spielen Punkte und Groß-/Kleinschreibung keine Rolle.

Betrachtern werden die entsprechenden Knöpfe gar nicht erst angeboten; oben rechts steht **Leseansicht**. Verlassen kann sich darauf niemand – jeder schreibende Aufruf wird zusätzlich am Server geprüft und mit 403 abgewiesen. Auch die schreibenden MCP-Werkzeuge sind gesperrt.

## Veröffentlichen (GitHub → Cloudflare)

Die App läuft auf der Cloudflare-Workers-Laufzeit; für eine Familienchronik bleibt das in aller Regel im kostenlosen Kontingent (100.000 Aufrufe/Tag, 5 GB D1, 10 GB R2). SSL und Hostname kommen von Cloudflare.

**Wo gebe ich die Befehle ein?** Am einfachsten `Cloud.cmd` doppelt anklicken – das Menü führt durch die Schritte 1 bis 3 und bringt sein eigenes Node.js mit. Wer lieber selbst tippt, nimmt dort Punkt 5; das öffnet ein Fenster, in dem `node` und `npx` bereitstehen. (Ein frisch geöffnetes PowerShell kennt beides nicht, solange Node.js nicht regulär installiert ist.)

**Adresse:** Ohne eigene Domain ist die App unter `https://familienchronik.<konto>.workers.dev` erreichbar – `familienchronik` ist der Name aus `deploy/wrangler.jsonc`, `<konto>` die workers.dev-Subdomain des Cloudflare-Kontos (im Dashboard unter *Workers & Pages* rechts zu sehen und dort einmalig wählbar). Die genaue Adresse steht am Ende jedes Deployments in der Ausgabe.

**1. Datenbank und Dateispeicher** legt das Deployment selbst an, falls es sie noch nicht gibt (`scripts/cloud-resources.mjs` – im GitHub-Workflow bei jedem Durchgang, lokal mit `Cloud.cmd`, Punkt 2). Einzige Voraussetzung: **R2 muss im Cloudflare-Konto einmalig aktiviert sein** (im Dashboard links *Storage & databases → R2 → Overview* und den Bestellvorgang abschließen; im kostenlosen Kontingent fällt nichts an, Cloudflare verlangt dafür aber eine hinterlegte Zahlungsart). Die Tabellen legt die App beim ersten Aufruf selbst an.

**2. Anmeldung mit Google einrichten** – am einfachsten mit `Cloud.cmd`, Punkt 4, nachdem die App einmal veröffentlicht ist (ihre Adresse wird gebraucht):

1. In der [Google Cloud Console](https://console.cloud.google.com/apis/credentials) eine **OAuth-Client-ID** vom Typ *Webanwendung* anlegen. Als *autorisierte Weiterleitungs-URI* `https://ADRESSE-DER-APP/api/auth/callback` eintragen.
2. Client-ID, Clientschlüssel und einen zufälligen Sitzungsschlüssel als Geheimnisse bei Cloudflare hinterlegen – sie stehen in keiner Datei:

```bash
wrangler secret put GOOGLE_CLIENT_ID --config deploy/wrangler.jsonc
```

```bash
wrangler secret put GOOGLE_CLIENT_SECRET --config deploy/wrangler.jsonc
```

```bash
wrangler secret put SESSION_SECRET --config deploy/wrangler.jsonc
```

3. Die Administratoren als viertes Geheimnis `ADMIN_EMAILS` hinterlegen (Google-Adressen, kommagetrennt) – `Cloud.cmd`, Punkt 4, fragt danach; von Hand: `wrangler secret put ADMIN_EMAILS --config deploy/wrangler.jsonc`. Die Adressen stehen in keiner Datei und damit auch nicht im Repository. Alle weiteren Konten schalten die Administratoren in der App frei.

Wer über GitHub veröffentlicht, braucht dafür kein lokales `wrangler login`: Die Werte als Repository-Secrets `ADMIN_EMAILS`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` und `SESSION_SECRET` anlegen – der Workflow hinterlegt sie bei jedem Deployment bei Cloudflare. Ein Sitzungsschlüssel entsteht mit `node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"`. Die Schritte in der Google Cloud Console sind Klick für Klick in der [englischen Anleitung](README.md#4-set-up-google-sign-in) beschrieben.

Solange die drei Geheimnisse fehlen, antwortet die veröffentlichte App mit „keine Anmeldung eingerichtet“ und zeigt **niemandem** Daten. Ein neuer `SESSION_SECRET` meldet alle ab.

*Alternative:* Statt Google lässt sich Cloudflare Access davorschalten (Zero Trust → Access → Self-hosted). Dann `ACCESS_TEAM_DOMAIN` und `ACCESS_AUD` in `deploy/wrangler.jsonc` setzen; wer nicht in `ADMIN_EMAILS` steht, ist Betrachter. Access hat Vorrang vor Google.

**3. GitHub** – Repository anlegen, unter *Settings → Secrets and variables → Actions* hinterlegen:
- `CLOUDFLARE_API_TOKEN` – im Cloudflare-Dashboard oben rechts auf das Profilsymbol, dann *Settings → User settings → API credentials → API tokens → Create token* (direkt: <https://dash.cloudflare.com/profile/api-tokens>); dort mit der Vorlage „Edit Cloudflare Workers“ anlegen und die Berechtigung **Account → D1 → Edit** ergänzen (die Vorlage enthält Workers und R2, aber nicht D1)
- `CLOUDFLARE_ACCOUNT_ID` – die Konto-ID, im Dashboard unter *Workers & Pages* rechts
- `ADMIN_EMAILS`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SESSION_SECRET` für die Anmeldung (siehe Schritt 2)

Ab dem ersten Push auf `main` läuft `.github/workflows/deploy.yml`: Tests, Lint, Typprüfung, Build – und erst danach das Deployment. Fehlen die beiden Cloudflare-Secrets, wird geprüft, aber nicht veröffentlicht (Hinweis im Protokoll). Unter *Actions → Test und Deployment → Run workflow* lässt sich ein Durchgang auch von Hand starten.

**Wichtig:** Die Datenbank in der Cloud ist anfangs leer. Die eigenen Daten kommen mit *Einstellungen → Komplettsicherung → Herunterladen* (lokal) und *Wiederherstellen …* (in der veröffentlichten App) hinüber.

Ohne GitHub geht es auch von Hand – erst `npm run build`, dann:

```bash
wrangler deploy --config deploy/wrangler.jsonc
```

Die Datei liegt bewusst in `deploy/` und nicht im Hauptordner: dort würde der lokale Start sie mitlesen und mit den Einstellungen aus `vite.config.ts` zusammenwerfen.

**4. Eigener Hostname** – die Domain in dasselbe Cloudflare-Konto legen, dann in `deploy/wrangler.jsonc` die `routes`-Zeile einkommentieren und anpassen. Das Zertifikat stellt Cloudflare aus.

## MCP-Server für Claude und ChatGPT

`http://localhost:3000/mcp` ist ein MCP-Server („Streamable HTTP") mit den Tools `search_people`, `get_person`, `create_person`, `update_person`, `delete_person`, `add_marriage`, `remove_marriage`, `get_lineage`, `list_tree_views`, `create_tree_view`, `set_tree_members`, `export_gedcom`, `get_statistics`. Die App muss dafür laufen.

**Claude Code**

```bash
claude mcp add --transport http familienchronik http://localhost:3000/mcp
```

**Claude Desktop** spricht lokale Server über stdio an; `mcp/stdio-bridge.mjs` übersetzt (ohne Zusatzpakete). In `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "familienchronik": {
      "command": "node",
      "args": ["<Pfad zum Projekt>/mcp/stdio-bridge.mjs"],
      "env": { "MCP_URL": "http://localhost:3000/mcp" }
    }
  }
}
```

**ChatGPT** (Connectors, Entwicklermodus) verbindet sich nur mit öffentlich erreichbaren HTTPS-Adressen – dafür einen Tunnel starten (z. B. `cloudflared tunnel --url http://localhost:3000`) und die Tunnel-Adresse mit `/mcp` eintragen.

**Zugriffsschutz:** Für Skripte und MCP-Clients `.dev.vars` mit `API_TOKEN=ein-langes-geheimes-passwort` anlegen (veröffentlicht: `wrangler secret put API_TOKEN --config deploy/wrangler.jsonc`). Aufrufer mit `Authorization: Bearer <token>` gelten als Administrator. Auf dem eigenen Rechner bleibt die Oberfläche im Browser ohne Token nutzbar; von außen kommt ohne Token nur hinein, wer angemeldet ist.

## Datenspeicherung

Alle Personen, Ehen und Urkunden liegen in `.wrangler/state/` im Projektordner (nicht versioniert). Der Ordner sieht nach Zwischenspeicher aus, ist aber der gesamte Datenbestand – bitte nicht löschen. Schemaänderungen werden beim Start automatisch und nur einmal eingespielt.

**Sicherungen:**

- **Automatisch:** `Start.cmd` legt vor jedem Start eine Kopie des Datenstands in `Sicherungen/Datenstand_JJJJ-MM-TT_HHMMSS/` ab, sofern sich seit der letzten etwas geändert hat. Die zehn jüngsten bleiben erhalten. Zurückholen: App schließen, den Ordner `.wrangler/state` durch den Ordner `state` aus der gewünschten Kopie ersetzen, App starten.
- **Von Hand:** *Einstellungen → Komplettsicherung* (ZIP, siehe oben) – die richtige Wahl für den Umzug auf einen anderen Rechner oder in die Cloud und für eine Kopie außerhalb dieses Rechners.

Die Kopien in `Sicherungen/` liegen auf derselben Festplatte. Gegen einen Plattenschaden hilft nur eine Komplettsicherung, die woanders aufbewahrt wird.

Der Browser merkt sich je Ansicht die berechnete Anordnung des Stammbaums (`localStorage`). Das beschleunigt nur das Laden; gelöscht werden darf es jederzeit.

## Mitwirken

Aufbau, Konventionen und Anleitungen für neue Funktionen, Migrationen und MCP-Tools stehen in [ARCHITECTURE.md](ARCHITECTURE.md). Vor einem Pull Request: `npm test` und `npm run lint`.
