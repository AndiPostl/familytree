'use client';

import { useEffect, useState } from 'react';
import { GitBranch, LogIn, RotateCcw } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import type { SessionInfo } from '@/lib/client/identity';

/** Stichwörter, mit denen `/api/auth/callback` zurückkommt – nie eine E-Mail-Adresse. */
const REASONS: Record<string, string> = {
  abgelehnt: 'Dieses Google-Konto ist für die Familienchronik nicht freigeschaltet. Bitte eine Administratorin oder einen Administrator um Lesezugriff bitten.',
  abgebrochen: 'Die Anmeldung wurde abgebrochen.',
  ungueltig: 'Die Anmeldung hat nicht geklappt – bitte noch einmal versuchen.',
  fehlgeschlagen: 'Google hat die Anmeldung nicht bestätigt – bitte noch einmal versuchen.',
};

/**
 * Steht anstelle der App, solange niemand angemeldet ist. Mit Google-Anmeldung führt der Knopf
 * zu Google; in jedem anderen Fall erklärt die Seite, warum die App gerade nichts zeigt.
 */
export function LoginScreen({ session }: { session: SessionInfo }) {
  // Diese Seite entsteht erst im Browser (vorher ist nicht bekannt, ob jemand angemeldet ist) –
  // das Stichwort aus der Adresszeile lässt sich deshalb gleich beim ersten Zeichnen lesen.
  const [reason] = useState(() => {
    const key = typeof window === 'undefined' ? null : new URLSearchParams(window.location.search).get('anmeldung');
    return key ? REASONS[key] ?? REASONS.ungueltig : '';
  });

  // Stichwort aus der Adresszeile nehmen, damit es beim Neuladen nicht stehen bleibt.
  useEffect(() => {
    if (window.location.search) window.history.replaceState(null, '', window.location.pathname);
  }, []);

  const google = session.mode === 'google';
  const message = reason || (session.denied ? session.message : '') || (!google ? session.message : '');

  return <main className="grid min-h-screen place-items-center bg-[#f2f6f3] p-4 text-[#19352d]">
    <div className="w-full max-w-md rounded-[26px] border border-[#dce7e0] bg-white p-8 text-center shadow-[0_18px_60px_rgba(30,64,52,.08)]">
      <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-[#124a3b] text-white shadow-sm"><GitBranch className="size-7" /></span>
      <h1 className="mt-5 font-serif text-3xl font-semibold tracking-tight">Familienchronik</h1>
      <p className="mt-2 text-sm text-[#5f766c]">
        {google
          ? 'Der Stammbaum ist nur für freigeschaltete Konten sichtbar. Bitte mit dem Google-Konto anmelden.'
          : 'Die App kann gerade nichts anzeigen.'}
      </p>
      {message && <p role="alert" className="mt-5 rounded-xl bg-[#fdf1ef] px-4 py-3 text-left text-sm text-[#9c2f22]">{message}</p>}
      {google
        // Bewusst ein gewöhnlicher Link: Die Anmeldung ist keine Seite der App, sondern eine
        // Weiterleitung zu Google – sie braucht einen vollständigen Seitenwechsel.
        // oxlint-disable-next-line next/no-html-link-for-pages
        ? <a href="/api/auth/login" className={buttonVariants({ className: 'mt-6 h-11 w-full bg-[#124a3b] text-base hover:bg-[#0c382d]' })}><LogIn />{session.denied || reason ? 'Mit anderem Google-Konto anmelden' : 'Mit Google anmelden'}</a>
        : <Button variant="outline" className="mt-6 h-11 w-full border-[#d6e2dc]" onClick={() => window.location.reload()}><RotateCcw />Erneut versuchen</Button>}
    </div>
  </main>;
}
