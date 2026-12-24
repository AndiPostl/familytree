/** Fehler mit HTTP-Status – wird von `handle()` in eine passende Antwort übersetzt. */
export class HttpError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = 'HttpError';
  }
}
