import { HttpError, authMode, authorize, handlePublic } from '@/lib/server/db';
import type { SessionInfo } from '@/lib/server/auth';

const reply = (info: SessionInfo) => Response.json(info, { headers: { 'Cache-Control': 'no-store' } });

/**
 * Wer gerade angemeldet ist und was er darf. Die Oberfläche blendet danach alles aus, was ein
 * Betrachter ohnehin nicht darf – die Berechtigung selbst prüft immer der Server.
 *
 * Bei der Anmeldung mit Google antwortet die Route auch ohne Sitzung: Die Oberfläche muss
 * wissen, dass sie die Anmeldeseite zeigen soll.
 */
export const GET = (request: Request) => handlePublic(async (b) => {
  const mode = authMode(b);
  try {
    return reply({ ...await authorize(request, b), mode, signedIn: true });
  } catch (error) {
    if (mode === 'google' && error instanceof HttpError && (error.status === 401 || error.status === 403)) {
      return reply({ email: '', role: 'viewer', mode, signedIn: false, denied: error.status === 403, message: error.status === 403 ? error.message : undefined });
    }
    throw error;
  }
});
