import { clearSessionCookie } from '@/lib/server/session';

/** Abmelden: Das Sitzungs-Cookie wird gelöscht. Bei Google selbst bleibt man angemeldet. */
export function POST(request: Request) {
  const secure = new URL(request.url).protocol === 'https:';
  return Response.json({ ok: true }, { headers: { 'Set-Cookie': clearSessionCookie(secure), 'Cache-Control': 'no-store' } });
}
