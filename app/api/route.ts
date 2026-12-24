import { SERVER_INFO } from '@/lib/server/mcp/server';
import { TOOLS } from '@/lib/server/mcp/tools';

/** Übersicht über die REST-API und den MCP-Endpunkt. */
export function GET(request: Request) {
  const origin = new URL(request.url).origin;
  return Response.json({
    name: SERVER_INFO.title,
    version: SERVER_INFO.version,
    mcp: { url: `${origin}/mcp`, transport: 'streamable-http', tools: TOOLS.map((tool) => tool.name) },
    rest: {
      'GET /api/people': 'Alle Personen',
      'POST /api/people': 'Person anlegen (Objekt mit firstName, lastName, …) oder Liste vollständiger Personen speichern',
      'PUT /api/people': 'Bestand ersetzen (Liste vollständiger Personen)',
      'GET /api/people/{id}': 'Person mit Angehörigen',
      'PATCH /api/people/{id}': 'Felder einer Person ändern',
      'DELETE /api/people/{id}': 'Person löschen',
      'GET /api/marriages': 'Alle Ehen',
      'POST /api/marriages': 'Ehe anlegen ({ personId, partnerId, marriageDate?, marriageDateUncertain?, divorceDate?, place?, sourceUrl?, notes? })',
      'PUT /api/marriages': 'Alle Ehen einer Person ersetzen ({ personId, entries })',
      'DELETE /api/marriages?id=': 'Ehe löschen',
      'GET /api/trees': 'Stammbaumansichten',
      'POST /api/trees': 'Ansicht anlegen ({ name })',
      'PUT /api/trees': 'Mitglieder setzen ({ treeId, personIds, mode: replace|add })',
      'PATCH /api/trees': 'Ansicht umbenennen ({ treeId, name })',
      'DELETE /api/trees?id=': 'Ansicht löschen',
      'GET /api/documents?personId=': 'Urkunden einer Person',
      'POST /api/documents': 'Urkunde anlegen (multipart: personId, documentType, title?, files…)',
      'GET /api/documents/{id}': 'Urkunde',
      'POST /api/documents/{id}': 'Seiten anhängen (multipart: files…)',
      'PATCH /api/documents/{id}': 'Titel, Art oder Seitenreihenfolge ändern',
      'DELETE /api/documents/{id}': 'Urkunde löschen',
      'GET /api/documents/files/{fileId}': 'Seite (Bild/PDF) abrufen',
      'DELETE /api/documents/files/{fileId}': 'Seite löschen',
      'GET /api/gedcom': 'GEDCOM-Export',
      'GET /api/me': 'Wer angemeldet ist und mit welcher Rolle',
      'GET /api/users': 'Konten mit Zugriff (nur Administratoren)',
      'POST /api/users': 'Google-Konto mit Lesezugriff freischalten ({ email })',
      'DELETE /api/users': 'Lesezugriff entfernen ({ email })',
    },
    auth: 'Lokal ohne Anmeldung. Veröffentlicht: Anmeldung mit Google (/api/auth/login) oder Authorization: Bearer <API_TOKEN> für Skripte und MCP-Clients.',
  });
}
