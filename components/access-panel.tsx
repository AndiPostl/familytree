'use client';

import { SyntheticEvent, useEffect, useState } from 'react';
import { Eye, LoaderCircle, ShieldCheck, Trash2, UserPlus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { addViewer, getUsers, removeViewer, type AccessUser } from '@/lib/client/users';

/**
 * Zugriffsliste der veröffentlichten App. Administratoren stehen fest in der Konfiguration;
 * hier schalten sie Google-Konten frei, die den Stammbaum ansehen, aber nichts ändern dürfen.
 */
export function AccessPanel({ currentEmail }: { currentEmail: string }) {
  const [users, setUsers] = useState<AccessUser[] | null>(null);
  const [email, setEmail] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => getUsers()
    .then((result) => setUsers(result.users))
    .catch((cause: unknown) => setError(cause instanceof Error ? cause.message : 'Die Zugriffsliste konnte nicht geladen werden.'));
  // Die Liste liegt am Server – der Zustand wird erst gesetzt, wenn dessen Antwort da ist.
  useEffect(() => { void load(); }, []);

  /** Eine Änderung ausführen, danach neu laden – Fehler erscheinen unter dem Formular. */
  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setError('');
    try {
      await action();
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Die Änderung hat nicht geklappt.');
    } finally {
      setBusy(false);
    }
  };

  const submit = (event: SyntheticEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = email.trim();
    if (!value || busy) return;
    void run(async () => { await addViewer(value); setEmail(''); });
  };

  return <div className="px-4 pb-6 sm:px-6">
    <div className="max-w-2xl">
      <h2 className="mt-4 flex items-center gap-2 font-serif text-2xl font-semibold text-[#123f34]"><ShieldCheck className="size-5 text-[#5c8a78]" />Zugriff</h2>
      <p className="mt-1 text-sm text-[#5f766c]">
        Nur die hier genannten Google-Konten kommen in die Familienchronik. Administratoren dürfen alles ändern und
        stehen fest in der Konfiguration. Weitere Konten bekommen Lesezugriff: Sie sehen alles, können aber nichts ändern.
      </p>

      {!users
        ? <div className="mt-5 grid h-20 place-items-center">{error ? null : <LoaderCircle className="size-5 animate-spin text-[#39725f]" />}</div>
        : <ul className="mt-5 divide-y divide-[#e7eee9] rounded-xl border border-[#dce7e0]">
          {users.map((user) => <li key={`${user.role}-${user.email}`} className="flex items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-[#19352d]">{user.email}{user.email === currentEmail && <span className="ml-2 text-xs font-normal text-[#71877e]">(du)</span>}</p>
              <p className="mt-0.5 flex items-center gap-1 text-xs text-[#71877e]">
                {user.role === 'admin' ? <><ShieldCheck className="size-3.5" />Administrator</> : <><Eye className="size-3.5" />Nur lesen</>}
              </p>
            </div>
            {user.role === 'viewer' && <Button
              size="sm" variant="ghost" className="text-[#9c2f22] hover:bg-[#fdf1ef] hover:text-[#9c2f22]" disabled={busy}
              onClick={() => void run(() => removeViewer(user.email))} aria-label={`Lesezugriff für ${user.email} entfernen`}
            ><Trash2 />Entfernen</Button>}
          </li>)}
        </ul>}

      <form onSubmit={submit} className="mt-4 flex flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1">
          <label htmlFor="access-email" className="text-sm font-medium text-[#39584d]">Google-Konto mit Lesezugriff hinzufügen</label>
          <Input
            id="access-email" type="email" inputMode="email" autoComplete="off" placeholder="name@gmail.com"
            value={email} onChange={(event) => setEmail(event.target.value)} className="mt-1 h-10"
          />
        </div>
        <Button type="submit" className="h-10 bg-[#124a3b] hover:bg-[#0c382d]" disabled={busy || !email.trim()}><UserPlus />Lesezugriff geben</Button>
      </form>
      {error && <p role="alert" className="mt-3 rounded-xl bg-[#fdf1ef] px-4 py-3 text-sm text-[#9c2f22]">{error}</p>}
    </div>
  </div>;
}
