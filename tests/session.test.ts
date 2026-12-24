import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { HttpError } from '../lib/server/errors';
import { addViewer, listUsers, removeViewer, roleOf } from '../lib/server/services/users';
import {
  SESSION_COOKIE, canonicalEmail, emailFromClaims, exchangeCode, googleLoginUrl, isEmail, isLocalRequest, readCookie, readSession, sameEmail,
  sessionCookie, signSession,
} from '../lib/server/session';

const SECRET = 'nur-fuer-tests-ein-langer-schluessel';
const NOW = Date.UTC(2026, 0, 1);

describe('canonicalEmail', () => {
  it('gleicht Gmail-Schreibweisen an: Punkte, +Zusatz, googlemail.com', () => {
    assert.equal(canonicalEmail('B.Beispiel30@Gmail.com'), 'bbeispiel30@gmail.com');
    assert.equal(canonicalEmail('bbeispiel30+familie@googlemail.com'), 'bbeispiel30@gmail.com');
    assert.ok(sameEmail('anna.muster@gmail.com', 'AnnaMuster@gmail.com'));
  });

  it('lässt andere Anbieter unverändert – dort zählen Punkte', () => {
    assert.equal(canonicalEmail(' Anna.Muster@Example.AT '), 'anna.muster@example.at');
    assert.ok(!sameEmail('anna.muster@example.at', 'annamuster@example.at'));
  });

  it('erkennt offensichtlich ungültige Adressen', () => {
    assert.ok(isEmail('a@b.at'));
    assert.ok(!isEmail('kein-at-zeichen'));
    assert.ok(!isEmail('a@b'));
    assert.ok(!isEmail('a b@c.at'));
  });
});

describe('Sitzung', () => {
  it('liest eine selbst signierte Sitzung wieder', async () => {
    const token = await signSession('Anna@Example.at', SECRET, NOW);
    assert.equal(await readSession(token, SECRET, NOW + 1000), 'anna@example.at');
  });

  it('weist abgelaufene Sitzungen ab', async () => {
    const token = await signSession('anna@example.at', SECRET, NOW, 60);
    assert.equal(await readSession(token, SECRET, NOW + 59_000), 'anna@example.at');
    assert.equal(await readSession(token, SECRET, NOW + 61_000), null);
  });

  it('weist veränderte oder fremd signierte Sitzungen ab', async () => {
    const token = await signSession('anna@example.at', SECRET, NOW);
    const [, signature] = token.split('.');
    const forged = `${Buffer.from(JSON.stringify({ e: 'admin@example.at', x: 9999999999 })).toString('base64url')}.${signature}`;
    assert.equal(await readSession(forged, SECRET, NOW), null, 'andere Nutzdaten, alte Signatur');
    assert.equal(await readSession(token, 'anderer-schluessel', NOW), null, 'anderer Schlüssel');
    assert.equal(await readSession('unsinn', SECRET, NOW), null);
    assert.equal(await readSession(`${token}.x`, SECRET, NOW), null);
    assert.equal(await readSession(null, SECRET, NOW), null);
  });

  it('setzt das Cookie unzugänglich für Skripte und nur für eigene Aufrufe', async () => {
    const header = sessionCookie('wert', true);
    assert.match(header, /^fc_session=wert;/);
    assert.match(header, /HttpOnly/);
    assert.match(header, /SameSite=Lax/);
    assert.match(header, /Secure/);
    assert.doesNotMatch(sessionCookie('wert', false), /Secure/);
    const request = new Request('https://chronik.example/api/me', { headers: { Cookie: `anderes=1; ${SESSION_COOKIE}=abc.def; drittes=3` } });
    assert.equal(readCookie(request, SESSION_COOKIE), 'abc.def');
    assert.equal(readCookie(request, 'fehlt'), null);
  });
});

describe('isLocalRequest', () => {
  it('erkennt den eigenen Rechner', () => {
    assert.ok(isLocalRequest(new Request('http://localhost:3000/api/me')));
    assert.ok(isLocalRequest(new Request('http://127.0.0.1:3000/api/me')));
  });

  it('gilt nie für eine öffentliche Adresse', () => {
    assert.ok(!isLocalRequest(new Request('https://familienchronik.example.workers.dev/api/me')));
    assert.ok(!isLocalRequest(new Request('https://localhost.example.com/api/me')));
  });

  it('gilt nicht, wenn ein Tunnel oder Proxy die Anfrage von außen weiterreicht', () => {
    assert.ok(!isLocalRequest(new Request('http://localhost:3000/api/me', { headers: { 'X-Forwarded-For': '203.0.113.7' } })));
  });
});

describe('Google-Anmeldung', () => {
  const CLIENT = 'client-123.apps.googleusercontent.com';
  const claims = (extra: Record<string, unknown> = {}) => ({
    iss: 'https://accounts.google.com', aud: CLIENT, exp: NOW / 1000 + 600, email: 'Anna@Gmail.com', email_verified: true, ...extra,
  });
  const status = (expected: number) => (error: unknown) => error instanceof HttpError && error.status === expected;

  it('baut die Anmeldeadresse mit Rücksprung und Zufallswert', () => {
    const url = new URL(googleLoginUrl(CLIENT, 'https://chronik.example/api/auth/callback', 'zufall'));
    assert.equal(url.origin, 'https://accounts.google.com');
    assert.equal(url.searchParams.get('client_id'), CLIENT);
    assert.equal(url.searchParams.get('redirect_uri'), 'https://chronik.example/api/auth/callback');
    assert.equal(url.searchParams.get('response_type'), 'code');
    assert.equal(url.searchParams.get('scope'), 'openid email');
    assert.equal(url.searchParams.get('state'), 'zufall');
  });

  it('übernimmt nur eine von Google bestätigte Adresse für genau diese Anwendung', () => {
    assert.equal(emailFromClaims(claims(), CLIENT, NOW), 'anna@gmail.com');
    assert.throws(() => emailFromClaims(claims({ iss: 'https://boese.example' }), CLIENT, NOW), status(401));
    assert.throws(() => emailFromClaims(claims({ aud: 'andere-anwendung' }), CLIENT, NOW), status(401));
    assert.throws(() => emailFromClaims(claims({ exp: NOW / 1000 - 1 }), CLIENT, NOW), status(401));
    assert.throws(() => emailFromClaims(claims({ email_verified: false }), CLIENT, NOW), status(401));
    assert.throws(() => emailFromClaims(claims({ email: '' }), CLIENT, NOW), status(401));
  });

  it('tauscht den Code bei Google gegen die Adresse', async () => {
    const idToken = ['kopf', Buffer.from(JSON.stringify(claims())).toString('base64url'), 'signatur'].join('.');
    let sent = '';
    const fetcher = (async (_input: RequestInfo | URL, init?: RequestInit) => {
      sent = String(init?.body);
      return new Response(JSON.stringify({ id_token: idToken }), { headers: { 'Content-Type': 'application/json' } });
    }) as typeof fetch;
    const email = await exchangeCode('code-1', 'https://chronik.example/api/auth/callback', { clientId: CLIENT, clientSecret: 'geheim' }, fetcher, NOW);
    assert.equal(email, 'anna@gmail.com');
    const body = new URLSearchParams(sent);
    assert.equal(body.get('code'), 'code-1');
    assert.equal(body.get('grant_type'), 'authorization_code');
    assert.equal(body.get('client_secret'), 'geheim');
  });

  it('scheitert sauber, wenn Google ablehnt', async () => {
    const fetcher = (async () => new Response('invalid_grant', { status: 400 })) as typeof fetch;
    await assert.rejects(() => exchangeCode('alt', 'https://chronik.example/api/auth/callback', { clientId: CLIENT, clientSecret: 'geheim' }, fetcher, NOW), status(401));
  });
});

/** Winzige Nachbildung von D1 – gerade genug für die Tabelle `app_users`. */
function fakeUsersDb() {
  const rows: { email: string; added_by: string | null; created_at: string }[] = [];
  const statement = (sql: string, args: unknown[] = []) => ({
    bind: (...values: unknown[]) => statement(sql, values),
    all: async () => ({ results: [...rows].sort((a, b) => a.email.localeCompare(b.email)) }),
    run: async () => {
      if (sql.startsWith('INSERT')) rows.push({ email: String(args[0]), added_by: String(args[2]), created_at: String(args[3]) });
      if (sql.startsWith('DELETE')) rows.splice(0, rows.length, ...rows.filter((row) => row.email !== args[0]));
    },
  });
  const db = {
    prepare: (sql: string) => statement(sql),
    batch: async (statements: { run: () => Promise<void> }[]) => { for (const entry of statements) await entry.run(); },
  };
  return db as unknown as D1Database;
}

describe('Zugriffsliste', () => {
  const ADMINS = ['anna.muster@gmail.com', 'b.beispiel30@gmail.com'];
  const status = (expected: number) => (error: unknown) => error instanceof HttpError && error.status === expected;

  it('kennt Administratoren aus der Konfiguration, unabhängig von der Gmail-Schreibweise', async () => {
    const db = fakeUsersDb();
    assert.equal(await roleOf(db, ADMINS, 'anna.muster@gmail.com'), 'admin');
    assert.equal(await roleOf(db, ADMINS, 'bbeispiel30@gmail.com'), 'admin');
    assert.equal(await roleOf(db, ADMINS, 'fremd@gmail.com'), null, 'ohne Freischaltung kein Zugriff');
  });

  it('gibt hinzugefügten Konten Lesezugriff und nimmt ihn wieder', async () => {
    const db = fakeUsersDb();
    await addViewer(db, ADMINS, ' Tante.Erna@Gmail.com ', 'anna.muster@gmail.com');
    assert.equal(await roleOf(db, ADMINS, 'tanteerna@gmail.com'), 'viewer');
    assert.deepEqual((await listUsers(db, ADMINS)).map((user) => `${user.role}:${user.email}`),
      ['admin:anna.muster@gmail.com', 'admin:b.beispiel30@gmail.com', 'viewer:tante.erna@gmail.com']);
    await removeViewer(db, 'tante.erna@gmail.com');
    assert.equal(await roleOf(db, ADMINS, 'tante.erna@gmail.com'), null);
  });

  it('lehnt ungültige, doppelte und Administrator-Adressen ab', async () => {
    const db = fakeUsersDb();
    await assert.rejects(() => addViewer(db, ADMINS, 'keine-adresse', 'a'), status(400));
    await assert.rejects(() => addViewer(db, ADMINS, 'annamuster@gmail.com', 'a'), status(400));
    await addViewer(db, ADMINS, 'onkel@example.at', 'a');
    await assert.rejects(() => addViewer(db, ADMINS, 'Onkel@Example.at', 'a'), status(400));
    await assert.rejects(() => removeViewer(db, 'unbekannt@example.at'), status(404));
  });
});
