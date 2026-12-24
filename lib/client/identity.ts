import type { Identity, SessionInfo } from '../server/auth';

export type { Identity, SessionInfo };

/**
 * Wer angemeldet ist und was er darf. Antwortet der Server nicht mit einer Auskunft, gilt
 * „nicht angemeldet“ samt seiner Meldung – die Oberfläche zeigt dann nichts an, statt Knöpfe
 * anzubieten, die der Server ohnehin abweist.
 */
export async function getSession(): Promise<SessionInfo> {
  const offline: SessionInfo = { email: '', role: 'viewer', mode: 'local', signedIn: false };
  try {
    const response = await fetch('/api/me', { cache: 'no-store' });
    if (!response.ok) return { ...offline, message: await response.text() || 'Die Anmeldung konnte nicht geprüft werden.' };
    return await response.json() as SessionInfo;
  } catch {
    return { ...offline, message: 'Der Server ist nicht erreichbar.' };
  }
}

/** Meldet ab und lädt die Seite neu – danach steht wieder die Anmeldeseite da. */
export async function signOut() {
  await fetch('/api/auth/logout', { method: 'POST' });
  window.location.assign('/');
}
