import { requestForm } from './api';

/** Lädt die Komplettsicherung (ZIP mit Zeitstempel) herunter. */
export function downloadBackup() {
  const anchor = document.createElement('a');
  anchor.href = '/api/backup';
  anchor.download = '';
  anchor.click();
}

/** Stellt eine Sicherung wieder her – ersetzt den gesamten Bestand. */
export function restoreBackup(file: File) {
  const form = new FormData();
  form.set('file', file);
  return requestForm<{ ok: true; manifest: { exportedAt: string; version: string; counts: Record<string, number> } }>('/api/backup', form, 'POST', 'Die Sicherung konnte nicht wiederhergestellt werden.');
}
