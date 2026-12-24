import { HttpError } from './errors';

/**
 * Anmeldung über Cloudflare Access (Zero Trust).
 *
 * Vor der App steht Cloudflares Anmeldung; nur zugelassene E-Mail-Adressen kommen überhaupt
 * durch. Cloudflare legt dann bei jedem Aufruf ein signiertes JWT bei (`Cf-Access-Jwt-Assertion`).
 * Hier wird nur noch geprüft, dass es echt und gültig ist – die App braucht deshalb weder
 * Passwörter noch Sitzungen.
 *
 * Ohne Access (lokale Entwicklung) gilt Administrator: Auf dem eigenen Rechner ist ohnehin
 * niemand sonst da, und ein Anmeldezwang würde die Arbeit nur behindern.
 */

export type Role = 'admin' | 'viewer';

export type Identity = { email: string; role: Role };

/** Wie die Installation ihre Nutzer erkennt: gar nicht (eigener Rechner), Cloudflare Access oder Google. */
export type AuthMode = 'local' | 'access' | 'google';

/**
 * Was die Oberfläche über die Anmeldung wissen muss. `signedIn: false` heißt: Anmeldeseite
 * zeigen; `denied` heißt zusätzlich: Das angemeldete Konto ist nicht freigeschaltet.
 */
export type SessionInfo = Identity & { mode: AuthMode; signedIn: boolean; denied?: boolean; message?: string };

/** Die lokale Kennung, wenn keine Anmeldung davorsteht. */
export const LOCAL_IDENTITY: Identity = { email: 'lokal', role: 'admin' };

type Jwks = { keys: JsonWebKey[] };

/** Öffentliche Schlüssel je Team – sie ändern sich selten, ein Zwischenspeicher genügt. */
const jwksCache = new Map<string, { at: number; keys: CryptoKey[] }>();
const JWKS_TTL = 10 * 60 * 1000;

const decodeBase64Url = (value: string) => {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
  return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
};
const decodeJson = (value: string) => JSON.parse(new TextDecoder().decode(decodeBase64Url(value))) as Record<string, unknown>;

async function publicKeys(teamDomain: string): Promise<CryptoKey[]> {
  const cached = jwksCache.get(teamDomain);
  if (cached && Date.now() - cached.at < JWKS_TTL) return cached.keys;
  const response = await fetch(`https://${teamDomain}/cdn-cgi/access/certs`);
  if (!response.ok) throw new HttpError(503, 'Die Anmeldung ist gerade nicht erreichbar.');
  const jwks = await response.json() as Jwks;
  const keys = await Promise.all(jwks.keys.map((key) =>
    crypto.subtle.importKey('jwk', key, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify'])));
  jwksCache.set(teamDomain, { at: Date.now(), keys });
  return keys;
}

/**
 * Prüft das Access-Token: Signatur gegen die öffentlichen Schlüssel des Teams, dazu Ablauf und
 * Zielgruppe (`aud` – die Kennung genau dieser Anwendung). Ohne die Prüfung von `aud` würde ein
 * Token für eine ganz andere Anwendung desselben Kontos hier ebenfalls gelten.
 */
export async function identityFrom(request: Request, config: { teamDomain?: string; audience?: string; adminEmails: string[] }): Promise<Identity> {
  const { teamDomain, audience, adminEmails } = config;
  if (!teamDomain || !audience) return LOCAL_IDENTITY;

  const token = request.headers.get('Cf-Access-Jwt-Assertion') ?? '';
  if (!token) throw new HttpError(401, 'Nicht angemeldet.');
  const [head, body, signature] = token.split('.');
  if (!head || !body || !signature) throw new HttpError(401, 'Ungültiges Anmelde-Token.');

  const signed = new TextEncoder().encode(`${head}.${body}`);
  const bytes = decodeBase64Url(signature);
  const keys = await publicKeys(teamDomain);
  const valid = await keys.reduce<Promise<boolean>>(
    async (previous, key) => (await previous) || crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, bytes, signed),
    Promise.resolve(false),
  );
  if (!valid) throw new HttpError(401, 'Das Anmelde-Token ist nicht gültig.');

  const claims = decodeJson(body);
  const expires = typeof claims.exp === 'number' ? claims.exp : 0;
  if (expires * 1000 < Date.now()) throw new HttpError(401, 'Die Anmeldung ist abgelaufen – bitte die Seite neu laden.');
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audiences.includes(audience)) throw new HttpError(401, 'Das Anmelde-Token gehört zu einer anderen Anwendung.');

  const email = typeof claims.email === 'string' ? claims.email.toLowerCase() : '';
  if (!email) throw new HttpError(401, 'Das Anmelde-Token enthält keine E-Mail-Adresse.');
  return { email, role: adminEmails.includes(email) ? 'admin' : 'viewer' };
}

/**
 * Schreibende Zugriffe sind Administratoren vorbehalten; Betrachter dürfen nur lesen.
 * Steht hier und nicht in `db.ts`, damit auch Module ohne Cloudflare-Bindings es nutzen können.
 */
export function requireAdmin(context: { identity: Identity }) {
  if (context.identity.role !== 'admin') {
    throw new HttpError(403, 'Nur Administratoren dürfen Daten ändern. Diese Ansicht ist schreibgeschützt.');
  }
}

/** Kommagetrennte Liste aus der Umgebung, klein geschrieben und ohne Leerzeichen. */
export const parseAdminEmails = (value?: string): string[] =>
  (value ?? '').split(',').map((entry) => entry.trim().toLowerCase()).filter(Boolean);
