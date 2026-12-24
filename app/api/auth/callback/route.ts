import { HttpError, authMode, handlePublic } from '@/lib/server/db';
import { roleOf } from '@/lib/server/services/users';
import { STATE_COOKIE, callbackUrl, clearStateCookie, exchangeCode, readCookie, sessionCookie, signSession } from '@/lib/server/session';

/**
 * Rückkehr von Google. Erst wenn Google die Adresse bestätigt hat UND sie hier freigeschaltet
 * ist, gibt es eine Sitzung. Bei jedem Fehler geht es ohne Sitzung zurück zur Anmeldeseite –
 * der Grund steht als kurzes Stichwort in der Adresse, nie eine E-Mail-Adresse.
 */
export const GET = (request: Request) => handlePublic(async (b) => {
  if (authMode(b) !== 'google') throw new HttpError(404, 'Die Anmeldung mit Google ist hier nicht eingerichtet.');
  const url = new URL(request.url);
  const secure = url.protocol === 'https:';

  const back = (reason?: string, session?: string) => {
    const headers = new Headers({ Location: reason ? `/?anmeldung=${reason}` : '/', 'Cache-Control': 'no-store' });
    headers.append('Set-Cookie', clearStateCookie(secure));
    if (session) headers.append('Set-Cookie', sessionCookie(session, secure));
    return new Response(null, { status: 302, headers });
  };

  if (url.searchParams.get('error')) return back('abgebrochen');
  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const expected = readCookie(request, STATE_COOKIE);
  if (!code || !state || !expected || state !== expected) return back('ungueltig');

  let email: string;
  try {
    email = await exchangeCode(code, callbackUrl(request), { clientId: b.googleClientId!, clientSecret: b.googleClientSecret! });
  } catch {
    return back('fehlgeschlagen');
  }
  if (!await roleOf(b.db, b.adminEmails, email)) return back('abgelehnt');
  return back(undefined, await signSession(email, b.sessionSecret!));
});
