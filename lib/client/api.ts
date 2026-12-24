// Gemeinsame HTTP-Hilfen für alle Browser-Clients der REST-API.

type JsonOptions = Omit<RequestInit, 'body'> & { body?: unknown };

/** Wie `fetch`, aber mit einer verständlichen Meldung, wenn der Server gar nicht antwortet. */
async function send(path: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(path, init);
  } catch {
    throw new Error('Der Server ist nicht erreichbar. Läuft die App noch?');
  }
}

async function fail(response: Response, fallback: string): Promise<never> {
  const message = await response.text();
  throw new Error(message || fallback);
}

export async function requestJson<T>(path: string, options: JsonOptions = {}, fallback = 'Die lokale Datenbank konnte nicht erreicht werden.'): Promise<T> {
  const { body, ...rest } = options;
  const init: RequestInit = { ...rest, cache: 'no-store' };
  if (body !== undefined) {
    const headers = new Headers(rest.headers);
    headers.set('Content-Type', 'application/json');
    init.headers = headers;
    init.body = JSON.stringify(body);
  }
  const response = await send(path, init);
  if (!response.ok) await fail(response, fallback);
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export async function requestForm<T>(path: string, form: FormData, method: 'POST' | 'PUT' | 'PATCH' = 'POST', fallback = 'Die Datei konnte nicht gespeichert werden.'): Promise<T> {
  const response = await send(path, { method, body: form });
  if (!response.ok) await fail(response, fallback);
  return response.json() as Promise<T>;
}
