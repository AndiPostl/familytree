import assert from 'node:assert/strict';
import { afterEach, beforeEach, describe, it } from 'node:test';
import type { ImportRow } from '../lib/excel-import';
import { getFamilyState, loadAll, runImport } from '../lib/store/family-store';
import { EMPTY_PERSON, type Marriage, type Person, type TreeView } from '../lib/types';
import { marriage, person } from './fixtures';

/**
 * Regressionstest für die Import-Logik des Stores: Die REST-API wird durch ein
 * Fake-`fetch` ersetzt, das den Bestand liefert und alle Schreibzugriffe aufzeichnet.
 */

type Call = { method: string; path: string; body?: unknown };

function fakeApi(state: { people: Person[]; marriages: Marriage[]; trees: TreeView[] }) {
  const calls: Call[] = [];
  const json = (value: unknown) => new Response(JSON.stringify(value), { headers: { 'Content-Type': 'application/json' } });
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = String(input);
    const method = init?.method ?? 'GET';
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method, path, body });
    if (path === '/api/me') return json({ email: 'lokal', role: 'admin', mode: 'local', signedIn: true });
    if (path.startsWith('/api/people')) {
      if (method === 'GET') return json(state.people);
      if (method === 'POST') { (body as Person[]).forEach((incoming) => { state.people = [...state.people.filter((p) => p.id !== incoming.id), incoming]; }); return json({ ok: true }); }
      if (method === 'PUT') { state.people = body as Person[]; return json({ ok: true }); }
    }
    if (path.startsWith('/api/marriages')) {
      if (method === 'GET') return json(state.marriages);
      if (method === 'PUT') {
        const { personId, entries } = body as { personId: string; entries: { id?: string; partnerId: string; marriageDate?: string }[] };
        state.marriages = [...state.marriages.filter((m) => m.personAId !== personId && m.personBId !== personId),
          ...entries.map((entry) => marriage(personId, entry.partnerId, { id: entry.id ?? `${personId}-${entry.partnerId}`, marriageDate: entry.marriageDate }))];
        return json({ ok: true });
      }
    }
    if (path.startsWith('/api/trees')) {
      if (method === 'GET') return json(state.trees);
      if (method === 'PUT') {
        const { treeId, personIds, mode } = body as { treeId: string; personIds: string[]; mode: string };
        state.trees = state.trees.map((tree) => tree.id === treeId ? { ...tree, personIds: mode === 'add' ? [...new Set([...tree.personIds, ...personIds])] : personIds } : tree);
        return json({ ok: true });
      }
    }
    return new Response('nicht vorgesehen: ' + method + ' ' + path, { status: 500 });
  }) as typeof fetch;
  return calls;
}

const row = (sourceKey: string, firstName: string, lastName: string, extra: Partial<ImportRow> = {}): ImportRow => ({
  sourceKey, person: { ...EMPTY_PERSON, firstName, lastName }, partnerRefs: [], ...extra,
});

describe('runImport', () => {
  const originalFetch = globalThis.fetch;
  let state: { people: Person[]; marriages: Marriage[]; trees: TreeView[] };
  let calls: Call[];

  beforeEach(async () => {
    state = {
      people: [person('ID1', 'Anna', 'Muster', { birthDate: '1950' }), person('ID2', 'Karl', 'Muster'), person('ID3', 'Josef', 'Berger'), person('ID4', 'Josef', 'Berger', { birthDate: '1890' })],
      marriages: [marriage('ID1', 'ID2', { id: 'ehe-1', marriageDate: '1972-06-10' })],
      trees: [{ id: 'hauptstammbaum', name: 'Haupt', positions: {}, personIds: ['ID1', 'ID2'], createdAt: '', updatedAt: '' }],
    };
    calls = fakeApi(state);
    await loadAll();
    calls.length = 0;
  });
  afterEach(() => { globalThis.fetch = originalFetch; });

  it('aktualisiert Personen mit bekannter ID statt sie zu duplizieren', async () => {
    await runImport([row('id1', 'Anna', 'Muster', { person: { ...EMPTY_PERSON, firstName: 'Anna', lastName: 'Muster', occupation: 'Lehrerin' } })], false);
    assert.equal(state.people.length, 4, 'keine neue Person');
    assert.equal(state.people.find((p) => p.id === 'ID1')?.occupation, 'Lehrerin');
  });

  it('vergibt neuen Personen eine UUID und nimmt sie in die aktive Ansicht auf', async () => {
    await runImport([row('P9', 'Lisa', 'Muster', { motherRef: 'ID1', fatherRef: 'Karl Muster' })], false);
    const lisa = state.people.find((p) => p.firstName === 'Lisa')!;
    assert.ok(lisa.id.length > 10);
    assert.equal(lisa.motherId, 'ID1', 'Verweis über ID');
    assert.equal(lisa.fatherId, 'ID2', 'Verweis über eindeutigen Namen');
    assert.ok(state.trees[0].personIds.includes(lisa.id));
  });

  it('löst mehrdeutige Namen nicht auf', async () => {
    await runImport([row('P9', 'Lisa', 'Muster', { fatherRef: 'Josef Berger' })], false);
    assert.equal(state.people.find((p) => p.firstName === 'Lisa')?.fatherId, undefined, 'zwei Josef Berger → kein Verweis');
  });

  it('legt Ehen für beide Seiten an und behält bestehende', async () => {
    await runImport([row('P9', 'Eva', 'Neu', { partnerRefs: [{ ref: 'ID2', date: '2001-01-01' }] })], false);
    const eva = state.people.find((p) => p.firstName === 'Eva')!;
    const karlsMarriages = state.marriages.filter((m) => m.personAId === 'ID2' || m.personBId === 'ID2');
    assert.equal(karlsMarriages.length, 2, 'Karl: alte Ehe mit Anna + neue mit Eva');
    assert.ok(karlsMarriages.some((m) => m.marriageDate === '1972-06-10'));
    assert.ok(karlsMarriages.some((m) => (m.personAId === eva.id || m.personBId === eva.id) && m.marriageDate === '2001-01-01'));
  });

  it('ersetzt beim Ersetzen-Import den Bestand', async () => {
    await runImport([row('ID1', 'Anna', 'Muster'), row('P9', 'Neu', 'Person')], true);
    assert.deepEqual(state.people.map((p) => p.firstName).sort(), ['Anna', 'Neu']);
    assert.ok(calls.some((call) => call.method === 'PUT' && call.path.startsWith('/api/people')), 'PUT /api/people verwendet');
    assert.equal(getFamilyState().people.length, 2);
  });
});
