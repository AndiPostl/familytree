import { handle } from '@/lib/server/db';
import { listRecordLinks } from '@/lib/server/services/documents';

/** Kurzliste aller Urkunden (Person, Art, Quellenlink, Seitenzahl) – für die Stammbaumkarten. */
export const GET = (request: Request) => handle(request, async (b) => Response.json(await listRecordLinks(b.db)));
