import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { LOCAL_IDENTITY, identityFrom, parseAdminEmails, requireAdmin } from '../lib/server/auth';
import { HttpError } from '../lib/server/errors';

const request = (headers: Record<string, string> = {}) => new Request('https://example.test/api/people', { headers });

describe('parseAdminEmails', () => {
  it('liest eine kommagetrennte Liste, unabhängig von Schreibweise und Leerzeichen', () => {
    assert.deepEqual(parseAdminEmails(' Anna@Example.AT , bert@example.at '), ['anna@example.at', 'bert@example.at']);
  });

  it('bleibt leer, wenn nichts gesetzt ist', () => {
    assert.deepEqual(parseAdminEmails(undefined), []);
    assert.deepEqual(parseAdminEmails(''), []);
    assert.deepEqual(parseAdminEmails(' , , '), []);
  });
});

describe('requireAdmin', () => {
  it('lässt Administratoren durch', () => {
    assert.doesNotThrow(() => requireAdmin({ identity: { email: 'a@b.at', role: 'admin' } }));
  });

  it('weist Betrachter mit 403 ab', () => {
    try {
      requireAdmin({ identity: { email: 'a@b.at', role: 'viewer' } });
      assert.fail('hätte werfen müssen');
    } catch (error) {
      assert.ok(error instanceof HttpError);
      assert.equal(error.status, 403);
      assert.match(error.message, /Administratoren/);
    }
  });
});

describe('identityFrom', () => {
  it('gilt lokal als Administrator, solange keine Anmeldung davorsteht', async () => {
    assert.deepEqual(await identityFrom(request(), { adminEmails: [] }), LOCAL_IDENTITY);
    assert.deepEqual(await identityFrom(request(), { teamDomain: 'x.cloudflareaccess.com', adminEmails: [] }), LOCAL_IDENTITY,
      'ohne Zielgruppe ist die Prüfung nicht vollständig – dann gilt weiter lokal');
  });

  it('verlangt mit eingerichteter Anmeldung ein Token', async () => {
    const config = { teamDomain: 'x.cloudflareaccess.com', audience: 'abc', adminEmails: [] };
    await assert.rejects(() => identityFrom(request(), config), (error: HttpError) => error.status === 401);
    await assert.rejects(
      () => identityFrom(request({ 'Cf-Access-Jwt-Assertion': 'kein.gueltiges' }), config),
      (error: HttpError) => error.status === 401 && /Ungültiges Anmelde-Token/.test(error.message),
    );
  });
});
