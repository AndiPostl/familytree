import { APP_VERSION_LABEL } from '../../version';
import type { Bindings } from '../db';
import { requireAdmin } from '../auth';
import { HttpError } from '../errors';
import { TOOLS, findTool } from './tools';

/**
 * MCP-Server über „Streamable HTTP“: ein JSON-RPC-2.0-Endpunkt, der Anfragen mit einer
 * JSON-Antwort beantwortet. Ohne Server-Push, daher genügt reines POST.
 * Spezifikation: https://modelcontextprotocol.io/specification
 */

export const SERVER_INFO = { name: 'familienchronik', title: 'Familienchronik', version: APP_VERSION_LABEL };
const SUPPORTED_VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];

type JsonRpcId = string | number | null;
type JsonRpcRequest = { jsonrpc?: string; id?: JsonRpcId; method?: string; params?: Record<string, unknown> };

const INSTRUCTIONS = [
  'Familienchronik ist eine lokale Stammbaum-Datenbank. Personen haben IDs; Verwandtschaft läuft über fatherId/motherId und Ehen.',
  'Beginne mit search_people oder get_statistics, um dich zu orientieren. get_person liefert Eltern, Kinder, Geschwister und Ehen.',
  'Datumsangaben als TT.MM.JJJJ, MM.JJJJ oder JJJJ; JJJJ-MM-TT wird ebenfalls angenommen. Gelesen werden sie als TT.MM.JJJJ zurückgegeben. Löschen erfordert confirm=true.',
].join(' ');

function rpcError(id: JsonRpcId, code: number, message: string, data?: unknown) {
  return { jsonrpc: '2.0', id, error: { code, message, ...(data === undefined ? {} : { data }) } };
}

function rpcResult(id: JsonRpcId, result: unknown) {
  return { jsonrpc: '2.0', id, result };
}

async function dispatch(b: Bindings, message: JsonRpcRequest): Promise<Record<string, unknown> | null> {
  const id = message.id ?? null;
  if (message.jsonrpc !== '2.0' || typeof message.method !== 'string') return rpcError(id, -32600, 'Ungültige JSON-RPC-Anfrage.');
  const params = message.params ?? {};
  const isNotification = message.id === undefined;

  switch (message.method) {
    case 'initialize': {
      const requested = typeof params.protocolVersion === 'string' ? params.protocolVersion : SUPPORTED_VERSIONS[0];
      return rpcResult(id, {
        protocolVersion: SUPPORTED_VERSIONS.includes(requested) ? requested : SUPPORTED_VERSIONS[0],
        capabilities: { tools: { listChanged: false } },
        serverInfo: SERVER_INFO,
        instructions: INSTRUCTIONS,
      });
    }
    case 'ping':
      return rpcResult(id, {});
    case 'tools/list':
      return rpcResult(id, {
        tools: TOOLS.map(({ name, title, description, inputSchema, annotations }) => ({ name, title, description, inputSchema, annotations })),
      });
    case 'tools/call': {
      const name = typeof params.name === 'string' ? params.name : '';
      const args = (params.arguments && typeof params.arguments === 'object' ? params.arguments : {}) as Record<string, unknown>;
      let tool;
      try {
        tool = findTool(name);
      } catch {
        return rpcError(id, -32602, `Unbekanntes Tool „${name}“.`);
      }
      try {
        if (tool.writes) requireAdmin(b);
        const result = await tool.run(b, args);
        const text = typeof result === 'string' ? result : JSON.stringify(result, null, 2);
        return rpcResult(id, {
          content: [{ type: 'text', text }],
          ...(typeof result === 'object' && result !== null && !Array.isArray(result) ? { structuredContent: result } : {}),
        });
      } catch (error) {
        // Fachliche Fehler gehören laut Spezifikation ins Tool-Ergebnis, nicht in einen JSON-RPC-Fehler.
        const message = error instanceof Error ? error.message : 'Unbekannter Fehler';
        return rpcResult(id, { content: [{ type: 'text', text: message }], isError: true });
      }
    }
    case 'resources/list':
      return rpcResult(id, { resources: [] });
    case 'prompts/list':
      return rpcResult(id, { prompts: [] });
    default:
      if (isNotification || message.method.startsWith('notifications/')) return null;
      return rpcError(id, -32601, `Methode „${message.method}“ wird nicht unterstützt.`);
  }
}

export async function handleMcp(request: Request, b: Bindings): Promise<Response> {
  if (request.method === 'GET') {
    // Kein Server-Push – Clients erhalten ihre Antworten direkt auf den POST.
    return new Response('Dieser MCP-Server antwortet nur auf POST (Streamable HTTP ohne Server-Stream).', { status: 405, headers: { Allow: 'POST, DELETE' } });
  }
  if (request.method === 'DELETE') return new Response(null, { status: 200 });
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: { Allow: 'POST, DELETE' } });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(rpcError(null, -32700, 'JSON konnte nicht gelesen werden.'), { status: 400 });
  }

  const headers = new Headers({ 'Content-Type': 'application/json' });
  const session = request.headers.get('Mcp-Session-Id') ?? crypto.randomUUID();
  headers.set('Mcp-Session-Id', session);

  try {
    if (Array.isArray(body)) {
      const results = (await Promise.all(body.map((message) => dispatch(b, message as JsonRpcRequest)))).filter((entry) => entry !== null);
      return results.length ? new Response(JSON.stringify(results), { headers }) : new Response(null, { status: 202, headers });
    }
    const result = await dispatch(b, body as JsonRpcRequest);
    return result ? new Response(JSON.stringify(result), { headers }) : new Response(null, { status: 202, headers });
  } catch (error) {
    if (error instanceof HttpError) return Response.json(rpcError(null, -32000, error.message), { status: error.status, headers });
    return Response.json(rpcError(null, -32603, error instanceof Error ? error.message : 'Interner Fehler'), { status: 500, headers });
  }
}
