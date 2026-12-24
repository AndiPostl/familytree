import { asText } from '../text';
import { HttpError } from './errors';

/**
 * Quellenlinks müssen echte Web-Adressen sein – sie werden später als Link geöffnet.
 * Gilt für Urkunden ebenso wie für den Link ins Ehebuch einer Ehe.
 */
export function validSourceUrl(value: unknown): string | null {
  if (value === undefined || value === null) return null;
  const text = asText(value).trim();
  if (!text) return null;
  if (!/^https?:\/\/\S+$/i.test(text)) throw new HttpError(400, 'Der Quellenlink muss mit http:// oder https:// beginnen.');
  return text;
}
