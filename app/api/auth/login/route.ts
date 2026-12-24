import { HttpError, authMode, handlePublic } from '@/lib/server/db';
import { callbackUrl, googleLoginUrl, randomState, stateCookie } from '@/lib/server/session';

/** Schickt den Browser zur Google-Anmeldung. Der Zufallswert `state` bindet die Antwort an diesen Browser. */
export const GET = (request: Request) => handlePublic(async (b) => {
  if (authMode(b) !== 'google') throw new HttpError(404, 'Die Anmeldung mit Google ist hier nicht eingerichtet.');
  const state = randomState();
  const secure = new URL(request.url).protocol === 'https:';
  return new Response(null, {
    status: 302,
    headers: {
      Location: googleLoginUrl(b.googleClientId!, callbackUrl(request), state),
      'Set-Cookie': stateCookie(state, secure),
      'Cache-Control': 'no-store',
    },
  });
});
