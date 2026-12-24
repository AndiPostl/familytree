'use client';

import { useEffect, useState } from 'react';
import type { PersonDocument } from '../types';
import { getDocuments } from './documents';

/**
 * Lädt die Urkunden einer Person und hält sie für Panel und Viewer bereit.
 *
 * Der geladene Stand merkt sich, zu wem er gehört. Wechselt die Person, gilt er nicht mehr –
 * so erscheinen während des Ladens keine fremden Urkunden, ohne dass der Effekt beim Rendern
 * erst den Zustand leeren und damit einen zweiten Durchlauf auslösen müsste.
 */
export function useDocuments(personId: string) {
  const [loaded, setLoaded] = useState<{ personId: string; documents: PersonDocument[] }>({ personId, documents: [] });
  useEffect(() => {
    let cancelled = false;
    const store = (documents: PersonDocument[]) => { if (!cancelled) setLoaded({ personId, documents }); };
    getDocuments(personId).then(store).catch(() => store([]));
    return () => { cancelled = true; };
  }, [personId]);

  const documents = loaded.personId === personId ? loaded.documents : [];
  const setDocuments = (update: (current: PersonDocument[]) => PersonDocument[]) =>
    setLoaded({ personId, documents: update(documents) });
  return { documents, setDocuments };
}
