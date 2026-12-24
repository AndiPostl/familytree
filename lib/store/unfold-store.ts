'use client';

import { useSyncExternalStore } from 'react';

/**
 * Was in einer Stammbaumansicht gerade eingeblendet ist – je Ansicht und im Browser gemerkt.
 * Das ist reine Darstellung: Am Datenbestand ändert das Ein- und Ausklappen nichts, und jede
 * Person, die mitliest, hat ihren eigenen Stand.
 */
export type UnfoldState = {
  /** Alle Personen der Ansicht zeigen statt nur der Hauptlinie. */
  all: boolean;
  /** Personen, deren nächste Angehörige eingeblendet sind. */
  ids: string[];
};

const STORAGE_KEY = 'familienchronik.aufgeklappt';
const CLOSED: UnfoldState = { all: false, ids: [] };

function load(): Record<string, UnfoldState> {
  if (typeof window === 'undefined') return {};
  try {
    const stored = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}') as Record<string, Partial<UnfoldState>>;
    return Object.fromEntries(Object.entries(stored).map(([treeId, entry]) => [treeId, {
      all: entry?.all === true,
      ids: Array.isArray(entry?.ids) ? entry.ids.filter((id): id is string => typeof id === 'string') : [],
    }]));
  } catch {
    return {};
  }
}

let state = load();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function change(treeId: string, next: UnfoldState) {
  if (!treeId) return;
  state = { ...state, [treeId]: next };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch { /* Ohne Speicher gilt der Stand für die Sitzung. */ }
  listeners.forEach((listener) => listener());
}

export function useUnfold(treeId: string): UnfoldState {
  return useSyncExternalStore(subscribe, () => state[treeId] ?? CLOSED, () => CLOSED);
}

/** Klappt die Angehörigen einer Person auf oder wieder zu. */
export function toggleRelatives(treeId: string, personId: string) {
  const current = state[treeId] ?? CLOSED;
  const ids = current.ids.includes(personId) ? current.ids.filter((id) => id !== personId) : [...current.ids, personId];
  change(treeId, { ...current, ids });
}

/** Schaltet zwischen „nur Hauptlinie" und „alle Personen der Ansicht" um. */
export function showEveryone(treeId: string, all: boolean) {
  change(treeId, { ...(state[treeId] ?? CLOSED), all });
}

/** Zurück zur reinen Hauptlinie. */
export function foldAll(treeId: string) {
  change(treeId, { ...(state[treeId] ?? CLOSED), ids: [] });
}
