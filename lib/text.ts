/**
 * Sichere Textform für Werte unbekannter Herkunft – Tabellenzellen, Formularfelder, JSON-Rümpfe.
 *
 * `String(wert)` macht aus einem Objekt die Zeichenkette „[object Object]" und schmuggelt sie
 * dann als scheinbar gültigen Wert weiter (eine als `personId` hochgeladene Datei würde so zu
 * einer Personen-ID „[object File]"). Alles, was kein einfacher Wert ist, wird hier deshalb zu
 * leerem Text – das fangen die Pflichtfeldprüfungen sauber ab.
 */
export function asText(value: unknown): string {
  if (value === undefined || value === null) return '';
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint') return String(value);
  if (value instanceof Date) return value.toISOString();
  return '';
}

/**
 * Vergleichsform für Suchen über Namen: klein geschrieben und ohne Akzente.
 * NFD zerlegt Umlaute in Grundbuchstabe + Akzent; `\p{Mn}` wirft die Akzente weg –
 * so findet „muller" auch „Müller".
 */
export function foldText(value: string): string {
  return value.toLowerCase().normalize('NFD').replace(/\p{Mn}/gu, '').trim();
}
