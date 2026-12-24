import { buildGedcom } from '@/lib/gedcom';
import { handle } from '@/lib/server/db';
import { listMarriages } from '@/lib/server/services/marriages';
import { listPeople } from '@/lib/server/services/people';

export const GET = (request: Request) => handle(request, async (b) => {
  const [people, marriages] = await Promise.all([listPeople(b.db), listMarriages(b.db)]);
  return new Response(`﻿${buildGedcom(people, marriages)}`, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Disposition': `attachment; filename="Familienchronik_${new Date().toISOString().slice(0, 10)}.ged"`,
    },
  });
});
