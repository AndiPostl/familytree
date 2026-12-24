'use client';

import { useCallback, useEffect, useState, type RefObject } from 'react';

/** Ältere WebKit-Fassungen der Fullscreen-API – Safari kennt sie teils nur mit Präfix. */
type WebkitElement = HTMLElement & { webkitRequestFullscreen?: () => Promise<void> | void };
type WebkitDocument = Document & { webkitFullscreenElement?: Element | null; webkitExitFullscreen?: () => Promise<void> | void };

/**
 * Vollbild für ein Element – mit Rückfall.
 *
 * Wo die Fullscreen-API fehlt oder abgelehnt wird (Safari auf dem iPhone erlaubt sie nur für
 * Videos), bleibt `native` false und der Aufrufer legt das Element per CSS über die Seite.
 * Nach außen sieht beides gleich aus: `active` sagt, ob Vollbild gilt.
 */
export function useFullscreen(ref: RefObject<HTMLElement | null>) {
  const [active, setActive] = useState(false);
  const [native, setNative] = useState(false);

  // Verlässt der Browser das Vollbild von sich aus (Escape, Wischgeste), muss der Zustand folgen.
  useEffect(() => {
    const sync = () => {
      const doc = document as WebkitDocument;
      const element = document.fullscreenElement ?? doc.webkitFullscreenElement ?? null;
      if (!element) { setNative(false); setActive((current) => (native ? false : current)); }
    };
    document.addEventListener('fullscreenchange', sync);
    document.addEventListener('webkitfullscreenchange', sync);
    return () => {
      document.removeEventListener('fullscreenchange', sync);
      document.removeEventListener('webkitfullscreenchange', sync);
    };
  }, [native]);

  const exit = useCallback(() => {
    const doc = document as WebkitDocument;
    if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    else if (doc.webkitFullscreenElement) void doc.webkitExitFullscreen?.();
    setNative(false);
    setActive(false);
  }, []);

  const enter = useCallback(async () => {
    const element = ref.current as WebkitElement | null;
    // Auch ohne echtes Vollbild wird umgeschaltet – der CSS-Rückfall füllt dann den Bildschirm.
    setActive(true);
    if (!element) return;
    try {
      if (element.requestFullscreen) { await element.requestFullscreen(); setNative(true); }
      else if (element.webkitRequestFullscreen) { await element.webkitRequestFullscreen(); setNative(true); }
    } catch {
      setNative(false);
    }
  }, [ref]);

  const toggle = useCallback(() => { if (active) exit(); else void enter(); }, [active, enter, exit]);
  return { active, native, enter, exit, toggle };
}
