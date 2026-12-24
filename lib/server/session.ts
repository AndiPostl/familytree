import { HttpError } from './errors';

/**
 * Anmeldung mit einem Google-Konto (OpenID Connect, „Authorization Code Flow“) und die
 * Sitzung danach.
 *
 * Ablauf: `/api/auth/login` schickt den Browser zu Google, Google schickt ihn mit einem
 * einmaligen Code nach `/api/auth/callback` zurück. Der Server tauscht den Code – zusammen mit
 * dem Client-Geheimnis – direkt bei Google gegen die bestätigte E-Mail-Adresse und legt ein
 * signiertes Sitzungs-Cookie ab. Die App speichert weder Passwörter noch Google-Tokens.
 *
 * Dieses Modul kennt keine Cloudflare-Bindings und läuft deshalb auch in den Node-Tests.
 */

export const SESSION_COOKIE = 'fc_session';
export const STATE_COOKIE = 'fc_oauth_state';
/** Eine Anmeldung hält 30 Tage; wer entfernt wird, verliert den Zugriff trotzdem sofort. */
export const SESSION_TTL_SECONDS = 30 * 24 * 60 * 60;
const STATE_TTL_SECONDS = 10 * 60;

const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
const GOOGLE_ISSUERS = ['https://accounts.google.com', 'accounts.google.com'];

const encoder = new TextEncoder();

const toBase64Url = (bytes: Uint8Array) => {
  let binary = '';
  bytes.forEach((byte) => { binary += String.fromCharCode(byte); });
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const fromBase64Url = (value: string) => {
  const padded = value.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(value.length / 4) * 4, '=');
  return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
};

async function hmacKey(secret: string) {
  return crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

// ---------------------------------------------------------------- E-Mail-Adressen

/**
 * Vergleichsform einer Adresse. Gmail unterscheidet weder Punkte noch „+zusatz“ noch
 * googlemail.com – `b.beispiel30@gmail.com` und `bbeispiel30@gmail.com` sind dasselbe Konto.
 * Ohne diese Angleichung käme jemand nicht hinein, nur weil die Adresse anders getippt wurde.
 */
export function canonicalEmail(value: string): string {
  const email = value.trim().toLowerCase();
  const at = email.lastIndexOf('@');
  if (at < 1) return email;
  const local = email.slice(0, at);
  const domain = email.slice(at + 1);
  if (domain !== 'gmail.com' && domain !== 'googlemail.com') return email;
  return `${local.split('+')[0].replace(/\./g, '')}@gmail.com`;
}

export const sameEmail = (a: string, b: string) => canonicalEmail(a) === canonicalEmail(b);

export const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());

// ---------------------------------------------------------------- Sitzung

/** Erzeugt den Wert des Sitzungs-Cookies: Nutzdaten und HMAC-Signatur. */
export async function signSession(email: string, secret: string, now = Date.now(), ttlSeconds = SESSION_TTL_SECONDS): Promise<string> {
  const payload = toBase64Url(encoder.encode(JSON.stringify({ e: email.toLowerCase(), x: Math.floor(now / 1000) + ttlSeconds })));
  const signature = await crypto.subtle.sign('HMAC', await hmacKey(secret), encoder.encode(payload));
  return `${payload}.${toBase64Url(new Uint8Array(signature))}`;
}

/** Liefert die E-Mail-Adresse einer gültigen, nicht abgelaufenen Sitzung – sonst `null`. */
export async function readSession(token: string | null | undefined, secret: string, now = Date.now()): Promise<string | null> {
  if (!token) return null;
  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra !== undefined) return null;
  try {
    // `verify` vergleicht in konstanter Zeit – ein eigener Zeichenvergleich wäre angreifbar.
    const valid = await crypto.subtle.verify('HMAC', await hmacKey(secret), fromBase64Url(signature), encoder.encode(payload));
    if (!valid) return null;
    const data = JSON.parse(new TextDecoder().decode(fromBase64Url(payload))) as { e?: unknown; x?: unknown };
    if (typeof data.e !== 'string' || typeof data.x !== 'number') return null;
    if (data.x * 1000 < now) return null;
    return data.e;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------- Cookies

export function readCookie(request: Request, name: string): string | null {
  const header = request.headers.get('Cookie') ?? '';
  for (const part of header.split(';')) {
    const index = part.indexOf('=');
    if (index === -1) continue;
    if (part.slice(0, index).trim() === name) return decodeURIComponent(part.slice(index + 1).trim());
  }
  return null;
}

/**
 * `HttpOnly` hält das Cookie von Skripten fern, `SameSite=Lax` schickt es bei fremden
 * Formularen und Skriptaufrufen nicht mit – das ist der Schutz vor untergeschobenen Anfragen.
 */
export function cookie(name: string, value: string, maxAgeSeconds: number, secure: boolean, path = '/'): string {
  return [`${name}=${encodeURIComponent(value)}`, `Path=${path}`, `Max-Age=${maxAgeSeconds}`, 'HttpOnly', 'SameSite=Lax', ...(secure ? ['Secure'] : [])].join('; ');
}

export const sessionCookie = (value: string, secure: boolean) => cookie(SESSION_COOKIE, value, SESSION_TTL_SECONDS, secure);
export const clearSessionCookie = (secure: boolean) => cookie(SESSION_COOKIE, '', 0, secure);
export const stateCookie = (value: string, secure: boolean) => cookie(STATE_COOKIE, value, STATE_TTL_SECONDS, secure, '/api/auth');
export const clearStateCookie = (secure: boolean) => cookie(STATE_COOKIE, '', 0, secure, '/api/auth');

// ---------------------------------------------------------------- Lokal oder im Netz

/**
 * Läuft die App auf dem eigenen Rechner? Nur dann darf sie ohne Anmeldung laufen.
 * Entscheidend ist die aufgerufene Adresse; ein Tunnel oder Proxy, der die Anfrage von außen
 * weiterreicht, verrät sich durch seine Weiterleitungs-Kopfzeilen und gilt nicht als lokal.
 */
export function isLocalRequest(request: Request): boolean {
  const host = new URL(request.url).hostname.toLowerCase();
  const local = host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host === '::1' || host.endsWith('.localhost');
  if (!local) return false;
  return !['X-Forwarded-For', 'X-Forwarded-Host', 'Forwarded'].some((header) => request.headers.has(header));
}

/**
 * Schreibender Aufruf aus einer fremden Webseite? Der Browser schickt die Anmeldung (Cookie)
 * auch dann mit, wenn eine andere Seite ein Formular an die App absendet – und lokal braucht es
 * gar keine. Browser kennzeichnen die Herkunft aber selbst: über `Sec-Fetch-Site` und `Origin`.
 * Skripte und MCP-Clients senden beides nicht und sind nicht gemeint.
 */
export function isForeignWrite(request: Request): boolean {
  if (['GET', 'HEAD', 'OPTIONS'].includes(request.method.toUpperCase())) return false;
  const site = request.headers.get('Sec-Fetch-Site');
  if (site && site !== 'same-origin' && site !== 'none') return true;
  const origin = request.headers.get('Origin');
  if (!origin) return false;
  try {
    return new URL(origin).host !== new URL(request.url).host;
  } catch {
    return true;
  }
}

// ---------------------------------------------------------------- Google

export type GoogleConfig = { clientId: string; clientSecret: string };

export const randomState = () => toBase64Url(crypto.getRandomValues(new Uint8Array(24)));

export const callbackUrl = (request: Request) => `${new URL(request.url).origin}/api/auth/callback`;

/** Adresse der Google-Anmeldung. `state` kommt unverändert zurück und wird gegen das Cookie geprüft. */
export function googleLoginUrl(clientId: string, redirectUri: string, state: string): string {
  const url = new URL(GOOGLE_AUTH_URL);
  url.searchParams.set('client_id', clientId);
  url.searchParams.set('redirect_uri', redirectUri);
  url.searchParams.set('response_type', 'code');
  url.searchParams.set('scope', 'openid email');
  url.searchParams.set('state', state);
  // Immer die Kontoauswahl zeigen – sonst meldet Google stillschweigend das falsche Konto an.
  url.searchParams.set('prompt', 'select_account');
  return url.toString();
}

/**
 * Prüft die Angaben aus Googles ID-Token. Das Token kommt über eine direkte, verschlüsselte
 * Verbindung von Google selbst (nicht über den Browser); geprüft werden deshalb Aussteller,
 * Empfänger, Ablauf und dass Google die Adresse bestätigt hat.
 */
export function emailFromClaims(claims: Record<string, unknown>, clientId: string, now = Date.now()): string {
  if (typeof claims.iss !== 'string' || !GOOGLE_ISSUERS.includes(claims.iss)) throw new HttpError(401, 'Die Anmeldung stammt nicht von Google.');
  const audiences = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!audiences.includes(clientId)) throw new HttpError(401, 'Die Anmeldung gehört zu einer anderen Anwendung.');
  if (typeof claims.exp !== 'number' || claims.exp * 1000 < now) throw new HttpError(401, 'Die Anmeldung ist abgelaufen – bitte erneut anmelden.');
  if (claims.email_verified !== true && claims.email_verified !== 'true') throw new HttpError(401, 'Google hat diese E-Mail-Adresse nicht bestätigt.');
  if (typeof claims.email !== 'string' || !claims.email) throw new HttpError(401, 'Die Anmeldung enthält keine E-Mail-Adresse.');
  return claims.email.toLowerCase();
}

/** Tauscht den einmaligen Code bei Google gegen die bestätigte E-Mail-Adresse. */
export async function exchangeCode(code: string, redirectUri: string, config: GoogleConfig, fetcher: typeof fetch = fetch, now = Date.now()): Promise<string> {
  const response = await fetcher(GOOGLE_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, client_id: config.clientId, client_secret: config.clientSecret, redirect_uri: redirectUri, grant_type: 'authorization_code' }).toString(),
  });
  if (!response.ok) throw new HttpError(401, 'Google hat die Anmeldung nicht bestätigt – bitte erneut versuchen.');
  const data = await response.json() as { id_token?: string };
  const body = data.id_token?.split('.')[1];
  if (!body) throw new HttpError(401, 'Google hat keine Kennung geliefert.');
  let claims: Record<string, unknown>;
  try {
    claims = JSON.parse(new TextDecoder().decode(fromBase64Url(body))) as Record<string, unknown>;
  } catch {
    throw new HttpError(401, 'Die Antwort von Google ist nicht lesbar.');
  }
  return emailFromClaims(claims, config.clientId, now);
}
