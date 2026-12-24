'use client';

import { Palette, RotateCcw, TriangleAlert } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { CHECK_LIMIT_RANGES, DEFAULT_CHECK_LIMITS, type CheckLimits } from '@/lib/checks';
import { DEFAULT_COLORS, type TreeColors } from '@/lib/store/settings-store';

type Props = {
  limits: CheckLimits;
  onChange: (patch: Partial<CheckLimits>) => void;
  /** Wie viele Personen mit den aktuellen Werten auffallen – die Wirkung ist sofort sichtbar. */
  flaggedCount: number;
  totalCount: number;
  colors: TreeColors;
  onColorsChange: (colors: TreeColors) => void;
};

/** Ein Farbfeld mit Beschriftung – der Browser bringt den Farbwähler mit. */
function ColorField({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (value: string) => void }) {
  return <label htmlFor={id} className="flex items-center justify-between gap-3 rounded-xl border border-[#dce7e0] px-4 py-3">
    <span className="text-sm font-medium text-[#39584d]">{label}</span>
    <span className="flex items-center gap-2">
      <span className="font-mono text-xs text-[#71877e]">{value}</span>
      <input id={id} type="color" value={value} onChange={(event) => onChange(event.target.value)} className="h-8 w-12 cursor-pointer rounded border border-[#dce7e0] bg-white p-0.5" />
    </span>
  </label>;
}

const KEYS = Object.keys(CHECK_LIMIT_RANGES) as (keyof CheckLimits)[];

/**
 * Einstellungen der Plausibilitätsprüfung.
 *
 * Die Grenzwerte sind Ermessenssache: Was in einem Bauerndorf des 18. Jahrhunderts normal war,
 * ist es heute nicht. Deshalb sind sie einstellbar statt fest verdrahtet. Sie liegen im Browser,
 * gelten also je Gerät und ändern nichts an den gespeicherten Daten.
 */
export function SettingsPanel({ limits, onChange, flaggedCount, totalCount, colors, onColorsChange }: Props) {
  const dirty = KEYS.some((key) => limits[key] !== DEFAULT_CHECK_LIMITS[key]);
  const colorsDirty = JSON.stringify(colors) !== JSON.stringify(DEFAULT_COLORS);
  const setBand = (index: number, value: string) => onColorsChange({ ...colors, bands: colors.bands.map((band, position) => position === index ? value : band) });

  return <div className="p-4 sm:p-6">
    <div className="max-w-2xl">
      <h2 className="font-serif text-2xl font-semibold text-[#123f34]">Plausibilitätsprüfung</h2>
      <p className="mt-1 text-sm text-[#5f766c]">
        Die App rechnet diese Regeln über den gesamten Bestand und markiert jeden Treffer rot – im Stammbaum,
        in der Personenliste und in der Detailansicht. Die Grenzwerte gelten nur für diesen Browser und ändern
        nichts an den gespeicherten Daten.
      </p>

      <div className="mt-5 flex items-center gap-2 rounded-xl bg-[#f3f7f4] px-4 py-3 text-sm text-[#39584d]">
        <TriangleAlert className={`size-4 shrink-0 ${flaggedCount ? 'text-[#c0392b]' : 'text-[#5c8a78]'}`} />
        <span>
          {flaggedCount
            ? <>Derzeit {flaggedCount} von {totalCount} Personen markiert.</>
            : <>Derzeit fällt keine der {totalCount} Personen auf.</>}
        </span>
      </div>

      <dl className="mt-5 grid gap-4">
        {KEYS.map((key) => {
          const range = CHECK_LIMIT_RANGES[key];
          return <div key={key} className="grid gap-2 rounded-xl border border-[#dce7e0] p-4 sm:grid-cols-[1fr_auto] sm:items-center">
            <div className="min-w-0">
              <dt><label htmlFor={`limit-${key}`} className="text-sm font-medium text-[#39584d]">{range.label}</label></dt>
              <dd className="mt-0.5 text-sm text-[#71877e]">{range.hint} Standard: {DEFAULT_CHECK_LIMITS[key]} Jahre.</dd>
            </div>
            <div className="flex items-center gap-2">
              <Input
                id={`limit-${key}`} type="number" inputMode="numeric" min={range.min} max={range.max}
                value={limits[key]} className="h-10 w-24"
                onChange={(event) => {
                  const value = Number(event.target.value);
                  // Leere oder unsinnige Eingaben würden die Regel stillschweigend abschalten.
                  if (Number.isFinite(value) && value >= range.min && value <= range.max) onChange({ [key]: value });
                }}
              />
              <span className="text-sm text-[#71877e]">Jahre</span>
            </div>
          </div>;
        })}
      </dl>

      <Button
        variant="outline" className="mt-4 border-[#d6e2dc]" disabled={!dirty}
        onClick={() => onChange(DEFAULT_CHECK_LIMITS)}
      ><RotateCcw />Auf Standardwerte zurücksetzen</Button>

      <h2 className="mt-10 flex items-center gap-2 font-serif text-2xl font-semibold text-[#123f34]"><Palette className="size-5 text-[#5c8a78]" />Farben im Stammbaum</h2>
      <p className="mt-1 text-sm text-[#5f766c]">
        Die Karten sind nach Geschlecht eingefärbt, jede Generation bekommt einen eigenen Hintergrundstreifen – die vier
        Streifenfarben wiederholen sich reihum. Auch diese Einstellung gilt nur für diesen Browser.
      </p>
      <h3 className="mt-5 text-sm font-semibold text-[#39584d]">Personenkarten</h3>
      <div className="mt-2 grid gap-2 sm:grid-cols-3">
        <ColorField id="color-male" label="Männer" value={colors.male} onChange={(value) => onColorsChange({ ...colors, male: value })} />
        <ColorField id="color-female" label="Frauen" value={colors.female} onChange={(value) => onColorsChange({ ...colors, female: value })} />
        <ColorField id="color-neutral" label="Ohne Angabe" value={colors.neutral} onChange={(value) => onColorsChange({ ...colors, neutral: value })} />
      </div>
      <h3 className="mt-5 text-sm font-semibold text-[#39584d]">Generationsstreifen</h3>
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        {colors.bands.map((band, index) => <ColorField key={index} id={`color-band-${index}`} label={`${index + 1}. Streifen`} value={band} onChange={(value) => setBand(index, value)} />)}
      </div>
      <Button
        variant="outline" className="mt-4 border-[#d6e2dc]" disabled={!colorsDirty}
        onClick={() => onColorsChange(DEFAULT_COLORS)}
      ><RotateCcw />Farben zurücksetzen</Button>
    </div>
  </div>;
}
