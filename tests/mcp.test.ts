import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Bindings } from '../lib/server/db';
import { handleMcp } from '../lib/server/mcp/server';
import { TOOLS } from '../lib/server/mcp/tools';

// Die Protokollpfade brauchen keine Datenbank – die Bindings werden nie angefasst.
const bindings = { db: {} } as unknown as Bindings;

const post = (body: unknown) => handleMcp(new Request('http://localhost/mcp', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }), bindings);
const rpc = (id: number, method: string, params?: unknown) => ({ jsonrpc: '2.0', id, method, params });

describe('MCP-Server', () => {
  it('beantwortet initialize mit Serverinfo und Sitzungskennung', async () => {
    const response = await post(rpc(1, 'initialize', { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '1' } }));
    assert.equal(response.status, 200);
    assert.ok(response.headers.get('Mcp-Session-Id'));
    const body = await response.json() as { result: { protocolVersion: string; serverInfo: { name: string }; capabilities: { tools: unknown } } };
    assert.equal(body.result.protocolVersion, '2025-06-18');
    assert.equal(body.result.serverInfo.name, 'familienchronik');
    assert.ok(body.result.capabilities.tools);
  });

  it('fällt bei unbekannter Protokollversion auf die neueste zurück', async () => {
    const body = await (await post(rpc(1, 'initialize', { protocolVersion: '1999-01-01' }))).json() as { result: { protocolVersion: string } };
    assert.equal(body.result.protocolVersion, '2025-06-18');
  });

  it('listet alle Tools mit Schema', async () => {
    const body = await (await post(rpc(2, 'tools/list'))).json() as { result: { tools: { name: string; inputSchema: { type: string } }[] } };
    assert.equal(body.result.tools.length, TOOLS.length);
    body.result.tools.forEach((tool) => assert.equal(tool.inputSchema.type, 'object'));
    assert.ok(body.result.tools.some((tool) => tool.name === 'search_people'));
  });

  it('meldet unbekannte Methoden und Tools als JSON-RPC-Fehler', async () => {
    const unknownMethod = await (await post(rpc(3, 'foo/bar'))).json() as { error: { code: number } };
    assert.equal(unknownMethod.error.code, -32601);
    const unknownTool = await (await post(rpc(4, 'tools/call', { name: 'gibtsnicht', arguments: {} }))).json() as { error: { code: number } };
    assert.equal(unknownTool.error.code, -32602);
  });

  it('quittiert Benachrichtigungen ohne Inhalt', async () => {
    const response = await post({ jsonrpc: '2.0', method: 'notifications/initialized' });
    assert.equal(response.status, 202);
  });

  it('verarbeitet Stapel und ungültiges JSON', async () => {
    const batch = await (await post([rpc(1, 'ping'), rpc(2, 'ping')])).json() as { id: number }[];
    assert.deepEqual(batch.map((entry) => entry.id), [1, 2]);
    const broken = await handleMcp(new Request('http://localhost/mcp', { method: 'POST', body: '{nix' }), bindings);
    assert.equal(broken.status, 400);
    const get = await handleMcp(new Request('http://localhost/mcp', { method: 'GET' }), bindings);
    assert.equal(get.status, 405);
  });
});
