# Architektur und Entwicklerhandbuch

Dieses Dokument richtet sich an Entwickler:innen. Die Bedienung steht im [Handbuch](README.de.md), die Installation auf Englisch im [README](README.md).

## Überblick

Familienchronik ist eine lokale Web-App (React 19, Vite, [vinext](https://github.com/cloudflare/vinext)) auf der Cloudflare-Workers-Laufzeit mit **D1** (SQLite) für Daten und **R2** für Dateien. Lokal laufen beide über Miniflare in `.wrangler/state/`. Dieselbe Codebasis lässt sich auf Cloudflare deployen.

```
Browser                          Server (Worker)
┌──────────────────────┐         ┌──────────────────────────────┐
│ app/page.tsx         │  REST   │ app/api/*/route.ts  (dünn)   │
│  ├ components/*      │ ──────▶ │   └ lib/server/services/*    │──▶ D1 (SQLite)
│  └ lib/store/*       │         │ app/mcp/route.ts             │──▶ R2 (Dateien)
│      └ lib/client/*  │  MCP    │   └ lib/server/mcp/*         │
└──────────────────────┘ ◀────── └──────────────────────────────┘
                                   lib/server/migrations.ts (Schema)
          gemeinsam: lib/types.ts, lib/age.ts, lib/tree-layout.ts, lib/gedcom.ts, lib/zip.ts …
```

## Schichten

| Schicht | Ort | Regeln |
|---|---|---|
| **Typen** | `lib/types.ts` | Einzige Quelle für `Person`, `Marriage`, `TreeView`, `PersonDocument` … Keine Abhängigkeiten. |
| **Reine Module** | `lib/age.ts`, `lib/checks.ts`, `lib/kinship.ts`, `lib/marriage-facts.ts`, `lib/reports.ts`, `lib/tree-layout.ts`, `lib/excel-import.ts`, `lib/gedcom.ts`, `lib/zip.ts`, `lib/marriages.ts`, `lib/person-format.ts` | Keine Seiteneffekte, **relative Imports** (kein `@/`), damit sie in Node-Tests laufen. Hier liegt die Fachlogik. |
| **Browser-Clients** | `lib/client/*` | Ein Modul je Ressource, dünne `fetch`-Wrapper über `requestJson`/`requestForm`. |
| **Store** | `lib/store/family-store.ts`, `settings-store.ts` | Zustand der Oberfläche mit `useSyncExternalStore`. Komponenten lesen per `useFamily(selector)` und ändern **nur über exportierte Aktionen**, die nach dem API-Aufruf nachladen. |
| **Komponenten** | `components/*` | Darstellung. Bekommen Daten und Callbacks per Props; keine `fetch`-Aufrufe außer über Clients. `components/ui/*` sind generierte shadcn/Base-UI-Bausteine – nur die tatsächlich verwendeten liegen im Repo. |
| **Seite** | `app/page.tsx` | Verdrahtet Store, Layout und Dialoge. Enthält keine Fachlogik. |
| **Anmeldung** | `lib/server/session.ts`, `lib/server/auth.ts`, `authorize()` in `db.ts` | Drei Betriebsarten, siehe `authMode()`: **google** (Sitzungs-Cookie nach OpenID-Connect-Anmeldung; `session.ts` signiert und prüft es per HMAC, Routen unter `app/api/auth/*`), **access** (JWT von Cloudflare Access, `auth.ts`) und **local** (nur `localhost`, Administrator). Ohne eingerichtete Anmeldung antwortet jede nicht lokale Adresse mit 503 – nie mit Daten. Administratoren stehen in `ADMIN_EMAILS`; Lesekonten liegen in der Tabelle `app_users` (`services/users.ts`) und werden bei jedem Aufruf neu geprüft. `requireAdmin` steht in `auth.ts` und nicht in `db.ts`, damit auch Module ohne Cloudflare-Bindings – etwa die MCP-Schicht in den Tests – es nutzen können. |
| **Server-Rahmen** | `lib/server/db.ts` | `handle(request, fn)` liefert Bindings, führt Migrationen aus, prüft das API-Token und übersetzt `HttpError` in Antworten. |
| **Services** | `lib/server/services/*` | Fachlogik mit D1/R2. Werden von REST-Routen **und** MCP-Tools genutzt. Werfen `HttpError` mit sprechenden deutschen Meldungen. |
| **Routen** | `app/api/**/route.ts`, `app/mcp/route.ts` | Nur: Eingabe prüfen, Service aufrufen, antworten. |
| **MCP** | `lib/server/mcp/server.ts` (Protokoll), `tools.ts` (Tool-Katalog) | JSON-RPC 2.0 über HTTP POST, ohne Abhängigkeiten. |

## Datenmodell

```
people ──< marriages (person_a_id < person_b_id, immer sortiert → jede Ehe genau einmal; source_url = Ehebuch online)
people ──< documents (source_url = Online-Quelle) ──< document_files (position = Seitenreihenfolge, object_key → R2)
tree_views ──< tree_members >── people
app_meta: schema_version, people_seeded
app_users: Google-Konten mit Lesezugriff (nicht Teil der Komplettsicherung – die Liste gehört zur Installation)
```

- Verwandtschaft: `people.father_id`, `people.mother_id`. Ehen sind eigene Zeilen, nie ein Feld an der Person.
- Datumsfelder sind Text und werden **immer** als `JJJJ`, `JJJJ-MM` oder `JJJJ-MM-TT` gespeichert – nur so stimmen Sortierung (`ORDER BY birth_date`, Reihenfolge im Layout) und Vergleiche. Nie `Date`-Objekte speichern.
- Ein- und Ausgabe laufen dagegen in deutscher Schreibweise: `formatDate` erzeugt `TT.MM.JJJJ`, `toIsoDate` bringt jede Eingabe zurück in die Speicherform. `parseDate` versteht beide. Umgewandelt wird beim Öffnen des Formulars, beim Absenden und serverseitig in `personFromInput` bzw. beim Schreiben der Ehen – so kann keine unnormalisierte Angabe in die Datenbank gelangen.
- IDs sind Text (UUID oder aus dem Import übernommen, z. B. `P001`).
- `people.baptism_date` und `people.burial_place` existieren noch in der Datenbank, werden aber seit dem Entfernen der Felder weder gelesen noch geschrieben. SQLite kann Spalten nicht ohne Neuaufbau der Tabelle entfernen; die alten Werte bleiben so unangetastet erhalten.

## Schema-Migrationen

`lib/server/migrations.ts` enthält eine geordnete Liste `MIGRATIONS`. Beim ersten Request eines Workers läuft `ensureSchema()`: Es liest `app_meta.schema_version` und führt alle höheren Versionen aus, jede genau einmal.

**Neue Migration anlegen:**
1. Eintrag mit nächster `version` und `run(db)` anhängen. Nur `CREATE … IF NOT EXISTS`, `addColumn()` (fängt „duplicate column" ab) und idempotente Datenkorrekturen verwenden – die Migration muss auch auf einer per `db/schema.sql` frisch angelegten Datenbank gefahrlos laufen.
2. `db/schema.sql` auf den Endzustand bringen (für frische Datenbanken).
3. Spalten in `lib/server/services/*` (Row-Typ, `COLUMNS`, `UPSERT`, `toX()`) und in `lib/types.ts` nachziehen.
4. Test für reine Anteile ergänzen (siehe `splitBirthName` in `tests/relatives.test.ts`).

## Stammbaum-Layout (`lib/tree-layout.ts`)

**Hauptlinie (`lib/main-line.ts`, `lib/store/unfold-store.ts`):** Mit Hauptperson gehen nicht alle Personen der Ansicht ins Layout, sondern nur die sichtbaren: `unfold()` liefert die Hauptlinie (Hauptperson, Vorfahren, Nachkommen) und dazu die nächsten Angehörigen jeder aufgeklappten, selbst sichtbaren Person. Was aufgeklappt ist, liegt je Ansicht im `localStorage` – reine Darstellung, nichts davon erreicht den Server. Umsortieren von Hand ist nur mit allen Personen möglich, weil die gespeicherte Reihenfolge für die ganze Reihe gilt. Die Zeichenfläche hält beim Umbau die angeklickte Karte (sonst die Hauptperson) an ihrer Stelle.

**Gedächtnis (`lib/layout-cache.ts`):** Die Suche nach einer kreuzungsarmen Reihenfolge ist der teuerste Schritt der App (ein bis zwei Sekunden bei hundert Personen). `cachedTreeLayout` merkt sich deshalb je Datenstand die gefundene Reihenfolge (`TreeLayout.orderKey`) im `localStorage` und gibt sie beim nächsten Mal als `LayoutOptions.order` mit – das Layout übernimmt sie nur, wenn sie Reihe für Reihe zu den heutigen Blöcken passt, und liefert dann exakt dasselbe Bild ohne Suche. In den Schlüssel (`layoutKey`) geht alles ein, wovon die Anordnung abhängt; wer das Verfahren ändert, zählt `LAYOUT_ALGORITHM` hoch.

Vier Schritte, jeweils reine Funktionen auf Personen und Ehen:
1. **Ebenen** – Breitensuche über Eltern (−1), Kinder (+1), Partner (0). Eltern stehen dadurch immer genau eine Ebene über ihren Kindern, auch Schwiegereltern.
2. **Blöcke** – Ehepaare und Eltern gemeinsamer Kinder werden zu Blöcken zusammengefasst (Kette: erste Ehe links, weitere rechts), damit sie nebeneinander stehen.
3. **Reihenfolge und Koordinaten** – wechselnde Durchgänge „Kinder unter die Eltern" / „Eltern über die Kinder" bestimmen nur noch die *Reihenfolge* der Blöcke je Reihe. Die Koordinaten kommen aus `assignCenters`: wechselnde Durchgänge „Kinder unter die Eltern" / „Eltern über die Kinder" zu einer *festen* Reihenfolge, jeweils mit Überlappungsauflösung durch `packRow`; der letzte Durchgang ist „Kinder unter die Eltern". Die Hauptperson (`rootId`) bekommt in `focusRoot` Vorrang: Ihr Elternpaar wird mittig unter sie gesetzt (die Eltern selbst, nicht der ganze Block – der Vater kann eine zweite Frau daneben haben), ihre Kinder mittig über ihr Paar; die weiter entfernten Reihen folgen nach außen nach. Außerdem bestimmt sie, worauf das Einpassen zentriert und wie die Generationen am linken Rand beschriftet werden. Von Hand geordnete Reihen (`positions`, gespeichert in `tree_members.pos_x`) sind gesperrt: Ihre Blöcke werden nach der gespeicherten x-Position sortiert, Blöcke ohne Angabe reihen sich an ihrem automatischen Platz ein, und der Optimierer lässt die Reihe in Ruhe. `orientation` spiegelt nur die Reihenfolge der Reihen, `cardWidth`/`cardHeight` steuern Kurz- und Detailansicht.

4. **Kreuzungen abbauen** – `findCrossings(layout)` bewertet ein fertiges Layout geometrisch: Es meldet Linien verschiedener Familien, die sich **kreuzen** (`×`) oder so **ineinander münden** (`⊢`), dass sie als eine Linie gelesen werden. Der Optimierer verschiebt Blöcke innerhalb ihrer Reihe (auch über mehrere Positionen), bewertet jede Umstellung und behält die beste; gleichwertige Zwischenschritte sind erlaubt, weil sich manche Kreuzung erst über zwei Umstellungen löst. Zurückgegeben wird stets die beste gesehene Aufstellung – schlechter als der Ausgangszustand wird es nie.

`connectionsFrom(positions, ctx)` leitet Fläche und sämtliche Linien allein aus den Kartenpositionen ab – getrennt vom Anordnen. Während des Ziehens zeichnet `layoutWithPositions` damit in Echtzeit neu, ohne den teuren Optimierer erneut laufen zu lassen; beim Loslassen wird die ganze Reihe als neue Reihenfolge gespeichert und regulär neu gepackt.

**Kreuzungsfreiheit ist nicht garantiert und kann es nicht sein:** Ein Familiengraph ist nicht immer planar. Was übrig bleibt, wird deshalb sichtbar gemacht – `ParentLink.hops` nennt die x-Stellen, an denen eine Sammellinie eine fremde Linie überquert, und `busPath` in `components/family-tree.tsx` zeichnet dort einen kleinen Bogen.

Personen mit „Elternteil ausdrücklich unbekannt“ bekommen in `withUnknownParents` eine abgeleitete Platzhalterperson (ID-Präfix `unbekannt:`), die wie ein echter Elternteil in Ebenen, Blöcke und Verbindungen eingeht. Sie steht nur in `layout.placeholders` – die übergebene Personenliste bleibt unberührt, deshalb erscheint sie nirgends sonst.

Das Ergebnis (`TreeLayout`) enthält Positionen, Paar-Verbindungen und Eltern-Kind-Linien; `components/family-tree.tsx` zeichnet nur noch und kümmert sich um Kamera, Zoom und Auswahl.

## Plausibilitätsregeln (`lib/checks.ts`)

`findIssues(people, marriages)` liefert je Person eine Liste von Befunden; wer keinen hat, fehlt in der Map. Die Oberfläche färbt die Treffer nur ein – die Regeln stehen ausschließlich hier.

Der wichtigste Entwurfspunkt: Historische Daten sind oft nur jahresgenau, und eine Prüfung, die dabei Fehlalarm schlägt, macht die Markierung wertlos. Aus einer Jahresdifferenz folgt deshalb nur eine Spanne – `atMost` ist die Obergrenze des möglichen Alters, `atLeast` die Untergrenze (eins weniger, sobald Tag oder Monat fehlt). Eine Untergrenze wird gegen ein Höchstalter geprüft, eine Obergrenze gegen ein Mindestalter; gemeldet wird nur, was in jedem Fall zutrifft.

Eine neue Regel braucht einen Eintrag in `IssueRule`, einen `issues.push` im passenden Zweig und einen Test in `tests/checks.test.ts` – inklusive eines Grenzfalls mit nur einer Jahreszahl.

## Lint

`npm run lint` (oxlint, typgestützt) läuft ohne Befund. Wo eine Regel sachlich nicht passt, steht die Ausnahme als `oxlint-disable`-Kommentar direkt in der Datei – immer mit Begründung darüber, nie stillschweigend. Es gibt vier: `role`-Attribute im SVG (dort gibt es keine HTML-Elemente), `<img>` für hochgeladene Urkundenscans (eigene API, kein Bildoptimierer in dieser Umgebung), `autoFocus` in Feldern, die erst durch einen Klick entstehen, und der Effekt, der den Baum nach dem Messen des Containers einpasst.

## Tests

`Test.cmd` bzw. `npm test` übersetzt `tests/**/*.ts` plus die reinen Module nach CommonJS (`tsconfig.test.json` → `.test-build/`) und führt sie mit dem eingebauten `node:test` aus. Es gibt bewusst keine Test-Abhängigkeiten.

| Datei | Prüft |
|---|---|
| `tests/age.test.ts` | Datumsparser, Altersberechnung, Formatierung |
| `tests/tree-layout.test.ts` | Ebenen, Blöcke, Zentrierung, beide Orientierungen, keine Überlappung |
| `tests/tree-crossings.test.ts` | Keine kreuzenden oder ineinander mündenden Linien (`findCrossings`), Paare auf der Seite ihrer Eltern, Spuren zwischen den Reihen |
| `tests/excel-import.test.ts` | Spaltenerkennung, Datumsformate, mehrere Ehen, Fehlermeldungen |
| `tests/import-logic.test.ts` | Store-Import gegen ein Fake-`fetch`: ID-Wiederverwendung, Namensverweise, Ehen beidseitig, Ersetzen |
| `tests/gedcom.test.ts` | GEDCOM-Struktur, Namen, Familien |
| `tests/zip.test.ts` | ZIP-Schreiber/-Leser, CRC, Beschädigung |
| `tests/relatives.test.ts` | Verwandte, Vorfahren/Nachkommen, Suche, Statistik, Notiz-Migration |
| `tests/checks.test.ts` | Plausibilitätsregeln, Toleranz bei unvollständigen Daten |
| `tests/text.test.ts` | Textnormalisierung: sichere Textform, Akzentfaltung für die Namenssuche |
| `tests/marriage-source.test.ts` | Der Ehebuch-Link hängt an der richtigen Ehe |
| `tests/marriage-facts.test.ts` | Alter bei der Trauung, Ende der Ehe, unvollständige Daten |
| `tests/tree-positions.test.ts` | Gleichmäßiger Abstand, Achse auf der Hauptperson, von Hand geordnete Reihen |
| `tests/main-line.test.ts` | Hauptlinie, Auf- und Zuklappen der Angehörigen |
| `tests/kinship.test.ts` | Verwandtschaftsgrad und -bezeichnung, Halbgeschwister, Seitenlinie |
| `tests/reports.test.ts` | Vornamenhäufigkeit, Personen je Ort, Zusammenfassen von Schreibweisen |
| `tests/auth.test.ts` | Rollenableitung, 403 für Betrachter, Token-Prüfung ohne gültige Anmeldung |
| `tests/people-service.test.ts` | Eingabevalidierung der API |
| `tests/mcp.test.ts` | MCP-Protokoll: initialize, tools/list, Fehlercodes, Stapel |

**Regel:** Fachlogik gehört in ein reines Modul und bekommt einen Test. Was nur mit D1/R2 oder React funktioniert, bleibt dünn.

## Konventionen

- Sprache: Oberfläche, Fehlermeldungen und Kommentare auf Deutsch; Bezeichner auf Englisch.
- Kommentare erklären das *Warum*, nicht das *Was*.
- Fehler im Server als `HttpError(status, meldung)`; im Browser landen Meldungen über `notify()` in der Statusleiste.
- Kein Zustand außerhalb des Stores in `page.tsx`, außer rein lokalem UI-Zustand (offene Dialoge, Formulare).
- Datenänderungen laufen über Aktionen im Store, nie direkt aus Komponenten gegen die API (Ausnahme: das Urkunden-Panel, dessen Zustand nur die aktuelle Person betrifft).

## Neue Funktion hinzufügen – Beispiel „Spitzname"

1. `lib/types.ts`: Feld `nickname?: string` an `Person`, `EMPTY_PERSON`, `PERSON_TEXT_FIELDS`.
2. Migration `addColumn(db, 'people', 'nickname')` + `db/schema.sql`.
3. `lib/server/services/people.ts`: Row-Typ, `COLUMNS`, `UPSERT`, `personStatement`, `toPerson`.
4. `components/person-dialog.tsx` (Eingabe), `components/person-details.tsx` (Anzeige).
5. Optional: `lib/excel-import.ts` (Spalte), `lib/export.ts` (Export), `lib/gedcom.ts` (`NICK`), `lib/server/mcp/tools.ts` (`personFields`).
6. Tests für Import/Export ergänzen.

## MCP-Tool hinzufügen

In `lib/server/mcp/tools.ts` einen Eintrag in `TOOLS` ergänzen: `name`, `title`, `description` (für das Sprachmodell!), `inputSchema` (JSON Schema, `additionalProperties: false`), `annotations` (`readOnlyHint`/`destructiveHint`) und `run(b, args)`. Fachliche Fehler als `HttpError` werfen – sie landen als `isError`-Ergebnis beim Client, nicht als Protokollfehler. `tests/mcp.test.ts` prüft automatisch, dass jedes Tool ein Objekt-Schema hat.

## Versionierung

`Start.cmd` startet die gebaute App (`wrangler dev` auf `dist/`); `scripts/needs-build.mjs` entscheidet anhand eines Fingerabdrucks der Quelldateien, ob vorher neu gebaut wird, und `scripts/backup-state.mjs` kopiert den Datenstand nach `Sicherungen/`.

`package.json` trägt die Versionsnummer (`0.1.0`). `scripts/stamp-version.mjs` schreibt `lib/version.ts` mit Version und Zeitstempel `JJJJMMTT-HHMM`; der Zeitstempel ist die jüngste Änderung an den Quelldateien (`scripts/source-files.mjs`), nicht der Zeitpunkt des Builds. Es läuft vor jedem Build – in `Start.cmd`, `Cloud.cmd` und bei `npm run build`. Die Kennung erscheint im Kopf der App, in `/api` und im MCP-`serverInfo`.

## Veröffentlichung auf GitHub

- `.github/workflows/deploy.yml` prüft bei jedem Push (Tests, Lint, Typen, Build) und veröffentlicht von `main` aus. `scripts/cloud-resources.mjs` legt davor D1-Datenbank und R2-Speicher an, falls sie fehlen, und setzt die Datenbank-ID in `deploy/wrangler.jsonc` ein – im Workflow nur für den Durchgang, lokal (`Cloud.cmd`, Punkt 2) bleibend.
- Geheimnisse stehen in keiner Datei: Cloudflare-Token, die Administratoren (`ADMIN_EMAILS`) und die drei Werte der Google-Anmeldung liegen als Repository-Secrets bei GitHub bzw. als Secrets bei Cloudflare.
- `.gitignore` schließt `node_modules`, `.wrangler` (Datenbank und Dateien!), `dist`, `.test-build` und `.dev.vars` (Token) aus.
- Die Beispieldaten in `lib/server/seed.ts` und `tests/fixtures.ts` sind erfunden. Eigene Familiendaten liegen ausschließlich in `.wrangler/state/` und werden nicht versioniert.
- Lizenz: Apache 2.0 (`LICENSE`).
