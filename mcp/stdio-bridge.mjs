#!/usr/bin/env node
// Brücke zwischen MCP über stdio (Claude Desktop, andere Desktop-Clients) und dem
// HTTP-Endpunkt der laufenden Familienchronik. Keine Abhängigkeiten – nur Node.js.
//
// Verwendung (claude_desktop_config.json):
//   "familienchronik": { "command": "<pfad>\\node.exe", "args": ["<pfad>\\StammbaumApp\\mcp\\stdio-bridge.mjs"] }
// Umgebungsvariablen: MCP_URL (Standard http://localhost:3000/mcp), API_TOKEN (optional)

import { createInterface } from 'node:readline';

const url = process.env.MCP_URL ?? 'http://localhost:3000/mcp';
const token = process.env.API_TOKEN;
let sessionId = null;

const write = (message) => process.stdout.write(`${JSON.stringify(message)}\n`);

async function forward(message) {
  const headers = { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' };
  if (sessionId) headers['Mcp-Session-Id'] = sessionId;
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(url, { method: 'POST', headers, body: JSON.stringify(message) });
  sessionId = response.headers.get('Mcp-Session-Id') ?? sessionId;
  if (response.status === 202 || response.status === 204) return null;
  const text = await response.text();
  if (!response.ok) {
    try { return JSON.parse(text); } catch { throw new Error(`HTTP ${response.status}: ${text}`); }
  }
  return text ? JSON.parse(text) : null;
}

// Anfragen laufen nacheinander, damit die Antworten in der Reihenfolge der Anfragen kommen.
let queue = Promise.resolve();

async function handle(line) {
  const trimmed = line.trim();
  if (!trimmed) return;
  let message;
  try {
    message = JSON.parse(trimmed);
  } catch {
    write({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'Ungültiges JSON' } });
    return;
  }
  try {
    const reply = await forward(message);
    if (reply !== null) write(reply);
  } catch (error) {
    const id = Array.isArray(message) ? null : message.id ?? null;
    if (id !== null) write({ jsonrpc: '2.0', id, error: { code: -32000, message: `Familienchronik nicht erreichbar (${url}): ${error.message}` } });
    else process.stderr.write(`${error.message}\n`);
  }
}

const lines = createInterface({ input: process.stdin, crlfDelay: Infinity });
lines.on('line', (line) => { queue = queue.then(() => handle(line)); });
// Nach dem Ende der Eingabe laufen offene Anfragen noch zu Ende; danach endet der
// Prozess von selbst (kein process.exit – das stört das Schließen der Handles unter Windows).
lines.on('close', () => { queue.then(() => { process.exitCode = 0; }); });
