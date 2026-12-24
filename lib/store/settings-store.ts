'use client';

import { useSyncExternalStore } from 'react';
import { DEFAULT_CHECK_LIMITS, type CheckLimits } from '../checks';
import type { TreeCardStyle, TreeOrientation } from '../types';

/** Persönliche Darstellungseinstellungen, im Browser gespeichert. */
/** Farben des Stammbaums – Kartenhintergründe nach Geschlecht und die Generationsstreifen. */
export type TreeColors = {
  male: string;
  female: string;
  neutral: string;
  /** Hintergrundstreifen je Generation, der Reihe nach wiederholt. */
  bands: string[];
};

export const DEFAULT_COLORS: TreeColors = {
  male: '#eaf3f7',
  female: '#fbeef0',
  neutral: '#ffffff',
  // Dezent, aber unterscheidbar: Grau, Grün, Creme, Blau – bewusst blasser als die Karten.
  bands: ['#f4f6f3', '#e8efe9', '#f6f1e6', '#e8eef3'],
};

export type Settings = {
  orientation: TreeOrientation;
  cardStyle: TreeCardStyle;
  colors: TreeColors;
  /** Grenzwerte der Plausibilitätsprüfung – siehe Reiter „Einstellungen". */
  checkLimits: CheckLimits;
};

const STORAGE_KEY = 'familienchronik.settings';
// Jüngste oben: Die Eltern stehen unter der Hauptperson, die Kinder darüber – der Baum wächst nach oben.
const DEFAULTS: Settings = { orientation: 'youngest-top', cardStyle: 'compact', colors: DEFAULT_COLORS, checkLimits: DEFAULT_CHECK_LIMITS };

function load(): Settings {
  if (typeof window === 'undefined') return DEFAULTS;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULTS;
    const stored = JSON.parse(raw) as Partial<Settings>;
    // Grenzwerte einzeln zusammenführen: Ein älterer Stand kennt neue Regeln noch nicht.
    return {
      ...DEFAULTS, ...stored,
      checkLimits: { ...DEFAULT_CHECK_LIMITS, ...stored.checkLimits },
      colors: { ...DEFAULT_COLORS, ...stored.colors, bands: stored.colors?.bands?.length ? stored.colors.bands : DEFAULT_COLORS.bands },
    };
  } catch {
    return DEFAULTS;
  }
}

let settings: Settings = load();
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useSettings(): Settings {
  return useSyncExternalStore(subscribe, () => settings, () => DEFAULTS);
}

export function updateSettings(patch: Partial<Settings>) {
  settings = { ...settings, ...patch };
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
  } catch { /* Ohne Speicher gilt die Einstellung für die Sitzung. */ }
  listeners.forEach((listener) => listener());
}
