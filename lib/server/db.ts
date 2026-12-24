import { env } from 'cloudflare:workers';
import { LOCAL_IDENTITY, identityFrom, parseAdminEmails, requireAdmin, type AuthMode, type Identity } from './auth';
import { HttpError } from './errors';
import { ensureSchema } from './migrations';
import { roleOf } from './services/users';
import { SESSION_COOKIE, isForeignWrite, isLocalRequest, readCookie, readSession } from './session';

export { HttpError, requireAdmin };

export type Bindings = {
  db: D1Database;
  files?: R2Bucket;
  /** Optionaler Zugriffsschutz für API und MCP, gesetzt über `.dev.vars` (API_TOKEN=…). */
  apiToken?: string;
  /** Cloudflare Access: Team-Adresse und Kennung dieser Anwendung. Fehlt beides, gilt lokal Admin. */
  accessTeamDomain?: string;
  accessAudience?: string;
  /** Anmeldung mit Google: Client-Kennung und -Geheimnis der Google-Anwendung, dazu der Sitzungsschlüssel. */
  googleClientId?: string;
  googleClientSecret?: string;
  sessionSecret?: string;
  adminEmails: string[];
  /** Wer gerade zugreift – von `handle()` gesetzt. */
  identity: Identity;
};

export function bindings(): Bindings {
  const value = env as unknown as {
    DB?: D1Database; FILES?: R2Bucket; API_TOKEN?: string;
    ACCESS_TEAM_DOMAIN?: string; ACCESS_AUD?: string; ADMIN_EMAILS?: string;
    GOOGLE_CLIENT_ID?: string; GOOGLE_CLIENT_SECRET?: string; SESSION_SECRET?: string;
  };
  if (!value.DB) throw new HttpError(503, 'Die zentrale lokale Datenbank ist nicht verbunden.');
  return {
    db: value.DB,
    files: value.FILES,
    apiToken: value.API_TOKEN?.trim() || undefined,
    accessTeamDomain: value.ACCESS_TEAM_DOMAIN?.trim() || undefined,
    accessAudience: value.ACCESS_AUD?.trim() || undefined,
    googleClientId: value.GOOGLE_CLIENT_ID?.trim() || undefined,
    googleClientSecret: value.GOOGLE_CLIENT_SECRET?.trim() || undefined,
    sessionSecret: value.SESSION_SECRET?.trim() || undefined,
    adminEmails: parseAdminEmails(value.ADMIN_EMAILS),
    identity: LOCAL_IDENTITY,
  };
}

export function requireFiles(b: Bindings): R2Bucket {
  if (!b.files) throw new HttpError(503, 'Die lokale Urkundenablage ist nicht verbunden.');
  return b.files;
}

/** Welche Anmeldung für diese Installation gilt. */
export function authMode(b: Bindings): AuthMode {
  if (b.accessTeamDomain && b.accessAudience) return 'access';
  if (b.googleClientId && b.googleClientSecret && b.sessionSecret) return 'google';
  return 'local';
}

/**
 * Wer greift zu, und was darf er?
 *
 * 1. Ein gültiges API_TOKEN (`Authorization: Bearer …`) gilt als Administrator – es wird bewusst
 *    vergeben, damit ein Skript oder ein MCP-Client arbeiten kann.
 * 2. Mit Cloudflare Access entscheidet dessen Anmeldung.
 * 3. Mit Google-Anmeldung zählt das Sitzungs-Cookie: Administrator ist, wer in ADMIN_EMAILS
 *    steht; lesen darf, wen ein Administrator in der App freigeschaltet hat. Die Rolle wird bei
 *    jedem Aufruf neu bestimmt – wer entfernt wird, ist sofort draußen.
 * 4. Ohne eingerichtete Anmeldung läuft die App nur auf dem eigenen Rechner. Von außen bleibt
 *    sie zu: Eine vergessene Einstellung darf nie heißen, dass jeder alles ändern kann.
 */
export async function authorize(request: Request, b: Bindings): Promise<Identity> {
  const header = request.headers.get('Authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (b.apiToken && token === b.apiToken) return { role: 'admin', email: 'api-token' };

  // Ab hier zählt die Anmeldung im Browser (oder lokal gar keine). Eine fremde Webseite darf
  // sie nicht für Änderungen missbrauchen.
  if (isForeignWrite(request)) throw new HttpError(403, 'Änderungen sind nur von der Oberfläche der App aus möglich.');

  const mode = authMode(b);
  if (mode === 'access') {
    return identityFrom(request, { teamDomain: b.accessTeamDomain, audience: b.accessAudience, adminEmails: b.adminEmails });
  }

  if (mode === 'google') {
    const email = await readSession(readCookie(request, SESSION_COOKIE), b.sessionSecret!);
    if (!email) throw new HttpError(401, 'Nicht angemeldet.');
    const role = await roleOf(b.db, b.adminEmails, email);
    if (!role) throw new HttpError(403, `Das Konto ${email} ist für diese Familienchronik nicht freigeschaltet.`);
    return { email, role };
  }

  if (!isLocalRequest(request)) {
    throw new HttpError(503, 'Für diese Adresse ist keine Anmeldung eingerichtet. Die App ist deshalb gesperrt.');
  }
  // Auf dem eigenen Rechner: Mit gesetztem API_TOKEN brauchen fremde Aufrufer (Skripte, andere
  // Webseiten) das Token; die eigene Oberfläche ruft same-origin auf und bleibt ohne nutzbar.
  if (b.apiToken && request.headers.get('Sec-Fetch-Site') !== 'same-origin') {
    throw new HttpError(401, 'Zugriff verweigert: gültiges API-Token erforderlich.');
  }
  return LOCAL_IDENTITY;
}

const failure = (error: unknown) => {
  if (error instanceof HttpError) return new Response(error.message, { status: error.status });
  return new Response(error instanceof Error ? error.message : 'Datenbankfehler', { status: 500 });
};

/** Einheitlicher Rahmen aller Routen: Bindings, Schema, Anmeldung und Fehlerbehandlung. */
export async function handle(request: Request, fn: (b: Bindings) => Promise<Response>): Promise<Response> {
  try {
    const b = bindings();
    await ensureSchema(b.db);
    b.identity = await authorize(request, b);
    return await fn(b);
  } catch (error) {
    // Wird ein Aufruf abgewiesen, bevor sein Inhalt gelesen wurde, bleibt der Rest in der
    // Leitung. Der lokale Server verschluckt sich daran und lässt den nächsten Aufruf scheitern –
    // deshalb den ungelesenen Inhalt hier zu Ende lesen.
    if (request.body && !request.bodyUsed) await request.arrayBuffer().catch(() => undefined);
    return failure(error);
  }
}

/** Rahmen für die Routen der Anmeldung selbst – sie müssen ohne Sitzung erreichbar sein. */
export async function handlePublic(fn: (b: Bindings) => Promise<Response>): Promise<Response> {
  try {
    const b = bindings();
    await ensureSchema(b.db);
    return await fn(b);
  } catch (error) {
    return failure(error);
  }
}

export const ok = () => Response.json({ ok: true });

/** Liest einen JSON-Body und wirft bei Unsinn einen 400er. */
export async function readJson<T>(request: Request): Promise<T> {
  try {
    return await request.json() as T;
  } catch {
    throw new HttpError(400, 'Ungültiger JSON-Body.');
  }
}
